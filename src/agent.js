// Scan agent for branch offices: scans the subnets of its location there (ARP only works inside the network)
// and sends the results to the central WhatsOnMyNet over HTTPS. Stores nothing but a small state file.
//
// Environment:
//   WOMN_AGENT_SERVER       https://womn.firma.local:8743  (address of the central server)
//   WOMN_AGENT_TOKEN        token from Settings → Scan agents
//   WOMN_AGENT_CA           certificate of the central server (base64 of its PEM, shown in the central settings) –
//                           needed for the self-signed certificate; empty = normal check against public CAs
//   WOMN_AGENT_INTERVAL     seconds between two questions to the server (default 60)
import fs from 'node:fs';
import https from 'node:https';
import tls from 'node:tls';
import crypto from 'node:crypto';
import path from 'node:path';
import { config } from './config.js';
import { log } from './lib/log.js';
import { useEphemeralKey } from './lib/crypto.js';
import { openDatabase } from './db.js';
import { createSettings } from './settings.js';
import { createInventory } from './inventory.js';
import { createScanner } from './scan/engine.js';
import { dueDay } from './scan/nightly.js';

const ALIVE = '/tmp/womn-agent.ok';

export function agentConfig(env = process.env) {
  const server = String(env.WOMN_AGENT_SERVER || '').trim().replace(/\/+$/, '');
  const token = String(env.WOMN_AGENT_TOKEN || '').trim();
  if (!/^https:\/\/[^\s/]+(:\d+)?$/i.test(server)) throw new Error('WOMN_AGENT_SERVER must be https://<central server>[:port]');
  if (!/^[A-Za-z0-9_-]{20,200}$/.test(token)) throw new Error('WOMN_AGENT_TOKEN is missing or invalid - create one under Settings → Scan agents');
  let ca = '';
  let fingerprint = '';
  let isCa = false;
  let pin = '';
  const raw = String(env.WOMN_AGENT_CA || '').trim();
  if (raw) {
    try {
      ca = raw.startsWith('-----BEGIN') ? raw : Buffer.from(raw, 'base64').toString('utf8');
      const x = new crypto.X509Certificate(ca);
      fingerprint = x.fingerprint256;
      isCa = x.ca;
      pin = isCa ? '' : spkiOf(x.publicKey);
    } catch { throw new Error('WOMN_AGENT_CA is not a certificate - copy it again from the central server (Settings → Scan agents)'); }
  }
  return { server, token, ca, fingerprint, isCa, pin, interval: Math.max(15, Math.min(3600, Number(env.WOMN_AGENT_INTERVAL) || 60)) };
}

/** SHA-256 of a public key (SubjectPublicKeyInfo), base64 */
const spkiOf = (publicKey) => crypto.createHash('sha256').update(publicKey.export({ type: 'spki', format: 'der' })).digest('base64');

/**
 * HTTPS agent. With WOMN_AGENT_CA the central certificate is the only trusted one (pinned): the chain is checked
 * against it and the server must present a certificate with its key - then the name in it does not matter (the agent
 * may use an IP address). Without, the normal check against public CAs applies. The TLS check always happens
 * before anything - the token included - is sent.
 */
export function makeHttpsAgent(cfg) {
  if (!cfg.ca) return new https.Agent({ keepAlive: false });
  // The root certificate of a company CA (the central server has a certificate of the own CA): checked against it
  // in the normal way, the name included - the agent then has to use the name in the certificate
  if (cfg.isCa) return new https.Agent({ keepAlive: false, ca: [cfg.ca] });
  return new https.Agent({
    keepAlive: false,
    ca: [cfg.ca],
    checkServerIdentity: (_host, cert) => {
      let ok = false;
      try { ok = !!cert?.raw && spkiOf(new crypto.X509Certificate(cert.raw).publicKey) === cfg.pin; } catch { ok = false; }
      return ok ? undefined : new Error('the server presents another certificate than WOMN_AGENT_CA');
    },
  });
}

// TLS errors that mean "the server presents another certificate than the trusted one" - e.g. the self-signed
// certificate of the central server was renewed (new names, expiry) with the same key
const CHAIN_ERRORS = new Set(['DEPTH_ZERO_SELF_SIGNED_CERT', 'SELF_SIGNED_CERT_IN_CHAIN', 'UNABLE_TO_VERIFY_LEAF_SIGNATURE', 'UNABLE_TO_GET_ISSUER_CERT',
  'UNABLE_TO_GET_ISSUER_CERT_LOCALLY', 'CERT_SIGNATURE_FAILURE', 'CERT_UNTRUSTED', 'CERT_HAS_EXPIRED']);

/**
 * The certificate the server presents now, accepted only when it has the pinned key; nothing is sent over this
 * connection (closed right after the handshake). Then it is the only trusted certificate - as WOMN_AGENT_CA was.
 */
export function fetchRenewed(cfg, timeoutMs = 15000) {
  return new Promise((resolve, reject) => {
    const u = new URL(`${cfg.server}/`);
    const host = u.hostname.replace(/^\[|\]$/g, '');
    const socket = tls.connect({ host, port: Number(u.port || 443), servername: /^[\d.]+$/.test(host) || host.includes(':') ? undefined : host,
      rejectUnauthorized: false, minVersion: 'TLSv1.2' });
    const done = (fn) => { socket.destroy(); fn(); };
    socket.setTimeout(timeoutMs, () => done(() => reject(new Error('timeout'))));
    socket.once('error', (e) => done(() => reject(e)));
    socket.once('secureConnect', () => {
      const raw = socket.getPeerCertificate()?.raw;
      done(() => {
        let x = null;
        try { x = raw ? new crypto.X509Certificate(raw) : null; } catch { x = null; }
        const pin = x ? spkiOf(x.publicKey) : '';
        if (!pin || !trustedPins(cfg).includes(pin)) reject(new Error('the server presents another certificate than WOMN_AGENT_CA'));
        else resolve(x);
      });
    });
  });
}

/** The keys the agent trusts: the one of WOMN_AGENT_CA and those the central server announced (cfg.trust) */
const trustedPins = (cfg) => [...new Set([cfg.pin, ...(cfg.trust || []).map((k) => k.pin)].filter(Boolean))];
const pinId = (pin) => Buffer.from(pin, 'base64').toString('hex').slice(0, 16);

/** The keys announced in the answer to a poll ([{ id, pin }]), checked; null when the answer has none */
export function cleanTrust(list) {
  if (!Array.isArray(list)) return null;
  return list.filter((k) => /^[0-9a-f]{16}$/.test(k?.id) && /^[A-Za-z0-9+/]{43}=$/.test(k?.pin)).slice(0, 3).map((k) => ({ id: k.id, pin: k.pin }));
}

export function createClient(cfg) {
  let agent = makeHttpsAgent(cfg);
  // The central server presents another certificate than the trusted one: taken over when its key is trusted - the
  // one of WOMN_AGENT_CA (renewed self-signed certificate) or one the server announced before (new certificate)
  async function request(method, p, body) {
    try {
      return await requestOnce(method, p, body);
    } catch (e) {
      if (!trustedPins(cfg).length || !CHAIN_ERRORS.has(e.code)) throw e;
      const x = await fetchRenewed(cfg);
      if (x.fingerprint256 === cfg.fingerprint) throw e;
      cfg.ca = x.toString();
      cfg.fingerprint = x.fingerprint256;
      cfg.isCa = false;
      cfg.pin = spkiOf(x.publicKey);
      agent = makeHttpsAgent(cfg);
      log.info('The central server presents a new certificate with a key it announced before (or a renewed one) - trusted from now on, WOMN_AGENT_CA can stay');
      return requestOnce(method, p, body);
    }
  }
  function requestOnce(method, p, body) {
    return new Promise((resolve, reject) => {
      const data = body === undefined ? null : Buffer.from(JSON.stringify(body));
      const u = new URL(p, `${cfg.server}/`);
      const req = https.request(u, { method, agent, timeout: 60000, headers: {
        Authorization: `Bearer ${cfg.token}`, Accept: 'application/json', 'X-WOMN-Request': '1', 'X-WOMN-Agent-Version': config.version,
        'X-WOMN-Trust': trustedPins(cfg).slice(0, 4).map(pinId).join(','),
        'User-Agent': `WhatsOnMyNet-Agent/${config.version}`, ...(data ? { 'Content-Type': 'application/json', 'Content-Length': data.length } : {}) } }, (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          let json = null;
          try { json = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { /* not JSON */ }
          if (res.statusCode >= 200 && res.statusCode < 300) resolve(json);
          else reject(Object.assign(new Error(json?.error?.message || `HTTP ${res.statusCode}`), { status: res.statusCode }));
        });
      });
      req.on('timeout', () => req.destroy(new Error('timeout')));
      req.on('error', reject);
      req.end(data || undefined);
    });
  }
  return { poll: () => request('GET', '/api/agent/poll'), report: (body) => request('POST', '/api/agent/results', body) };
}

/** Runs one scan locally (in-memory database) and returns the result rows */
export async function scanLocally(kind, subnets, scanSettings) {
  const db = openDatabase(':memory:');
  try {
    const settings = createSettings(db);
    for (const [k, v] of Object.entries(scanSettings || {})) if (v !== undefined) settings.set(`scan.${k}`, v);
    const inventory = createInventory(db);
    const scanner = createScanner({ db, settings, inventory });
    const targets = subnets.map((cidr) => ({ cidr, locationId: null }));
    const startedAt = new Date().toISOString();
    const id = kind === 'light' ? scanner.startLight(targets, 'agent') : scanner.startNetwork(targets, 'agent');
    for (;;) {
      await new Promise((r) => setTimeout(r, 1000));
      const p = scanner.progress(id);
      if (!p || p.finished) break;
    }
    await new Promise((r) => setTimeout(r, 200));
    const results = db.prepare('SELECT ip, mac, hostname, vendor, detected_type, confidence, facts FROM scan_results WHERE scan_id=?').all(id)
      .map((r) => ({ ...r, facts: JSON.parse(r.facts || '{}') }));
    return { kind, startedAt, results };
  } finally {
    db.close();
  }
}

async function main() {
  const cfg = agentConfig();
  useEphemeralKey();
  const stateFile = path.join(config.dataDir, 'agent-state.json');
  let state = {};
  try { state = JSON.parse(fs.readFileSync(stateFile, 'utf8')); } catch { /* first start */ }
  // the keys the central server announced (kept over a restart: a certificate change may come while the agent is off)
  cfg.trust = cleanTrust(state.trust) || [];
  const client = createClient(cfg);
  const save = () => { try { fs.mkdirSync(config.dataDir, { recursive: true }); fs.writeFileSync(stateFile, JSON.stringify(state), { mode: 0o600 }); } catch (e) { log.warn(`State file: ${e.message}`); } };
  log.info(`WhatsOnMyNet scan agent ${config.version} - server ${cfg.server}${cfg.ca ? ' (certificate pinned)' : ''}`);

  let busy = false;
  const run = async (kind, info, jobId = null) => {
    if (!info.subnets.length) { log.warn('No subnets at the location of this agent - add them in the central server under Locations.'); return; }
    log.info(`${kind === 'light' ? 'Light scan' : 'Scan'} of ${info.subnets.join(', ')} ...`);
    const out = await scanLocally(kind, info.subnets, info.scan);
    const r = await client.report({ ...out, jobId });
    log.info(`Sent ${out.results.length} device(s) - accepted ${r.accepted}${r.rejected ? `, refused ${r.rejected}` : ''}`);
  };
  const tick = async () => {
    if (busy) return;
    busy = true;
    try {
      const info = await client.poll();
      fs.writeFileSync(ALIVE, new Date().toISOString());
      const trust = cleanTrust(info.trust);
      if (trust && JSON.stringify(trust) !== JSON.stringify(cfg.trust)) { cfg.trust = trust; state.trust = trust; save(); }
      for (const j of info.jobs || []) await run(j.kind, info, j.id);
      const nightlyDay = info.nightly?.enabled ? dueDay(new Date(), info.nightly.time, state.lastNightly) : null;
      if (nightlyDay) {
        // the day of the scheduled run (a run after midnight belongs to the evening before)
        state.lastNightly = nightlyDay;
        save();
        await run('light', info);
      }
    } catch (e) {
      log.warn(`Server ${cfg.server}: ${e.message}${e.status === 401 ? ' - is the token right and the agent switched on?' : ''}`);
    } finally { busy = false; }
  };
  await tick();
  const timer = setInterval(tick, cfg.interval * 1000);
  const stop = (sig) => { log.info(`${sig} received, agent stops`); clearInterval(timer); process.exit(0); };
  process.on('SIGTERM', () => stop('SIGTERM'));
  process.on('SIGINT', () => stop('SIGINT'));
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  main().catch((e) => { log.error(e.message); process.exit(1); });
}
