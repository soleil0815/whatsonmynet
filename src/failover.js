// Failover: a second WhatsOnMyNet stands by and takes over when the first one (the master) is gone.
//
// Master: "Make this the master" creates a pairing code (a secret + the fingerprint of its certificate). Only a hash
//   of the secret is stored. The standby asks with the secret every minute; every few minutes it fetches a copy of
//   the whole database. The master stays as it is - it does not know or wait for the standby.
// Standby: address of the master + pairing code. It listens: no checks, no scans, no alarms, the interface shows the
//   data of the master (read only). When the master has not answered for the set time (10 minutes by default), it
//   takes over: monitoring, scans and alarms run here. As soon as the master answers again it is quiet again and
//   takes the data of the master once more. Before that it hands back what it measured meanwhile: checks, hourly
//   values and alarms of the takeover go to the master (only those - settings only ever go from master to standby),
//   so the master's history has no gap just where it matters. A monitor the master checked itself meanwhile (it was
//   only cut off from the standby) keeps the master's own data. What happened is also kept here as a takeover record.
//   Only "Make this the master" turns a standby into the master for good; the old master is told on its next contact
//   and keeps quiet then.
//
// Everything about failover lives in data/failover.json (not in the database - that one is replaced on every sync).
// The connection to the master: HTTPS with the public key of its certificate pinned (from the pairing code) - checked
// before anything, the secret included, is sent.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import tls from 'node:tls';
import http from 'node:http';
import zlib from 'node:zlib';
import { pipeline } from 'node:stream/promises';
import Database from 'better-sqlite3';
import { HttpError, line } from './lib/http.js';
import { encrypt, decrypt, randomToken, currentKey, prepareKey, decryptWith, keyFromEnvironment } from './lib/crypto.js';
import { log } from './lib/log.js';
import { config } from './config.js';
import { MIGRATIONS } from './db.js';
import { fetchTlsChain, toPem } from './auth/dccert.js';
import net from 'node:net';
import { trustIds } from './trust.js';
import { keyInfo, splitPem } from './tls.js';

const splitPemCert = (pem) => splitPem(pem)[0] || '';

const sha256 = (s) => crypto.createHash('sha256').update(s).digest();
const b64u = (buf) => Buffer.from(buf).toString('base64url');
const nowIso = () => new Date().toISOString();
const CODE_RE = /^WOMN1-([A-Za-z0-9_-]{43})-([A-Za-z0-9_-]{43})$/;
// The standby: a question every minute; the data every 5 minutes (and right after pairing / handing back)
const HELLO_MS = 60 * 1000;
const SYNC_MS = 5 * 60 * 1000;
export const DELAY_MIN = { min: 3, max: 240, default: 10 };
// Master and standby on different program versions: a reminder once it stays so for half an hour (updating both one
// after the other is not worth a message), again every 7 days - every day while the standby cannot take the data
const GAP_GRACE_MS = 30 * 60 * 1000;
const GAP_REPEAT_MS = 7 * 24 * 3600 * 1000;
const GAP_REPEAT_SCHEMA_MS = 24 * 3600 * 1000;
/** -1, 0, 1 for versions like 0.39.0 (anything else: null - only "different" is known then) */
export function compareVersions(a, b) {
  const p = (v) => { const m = /^v?(\d+)\.(\d+)\.(\d+)/.exec(String(v || '').trim()); return m ? m.slice(1).map(Number) : null; };
  const x = p(a); const y = p(b);
  if (!x || !y) return null;
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1;
  return 0;
}
const MAX_SNAPSHOT = 4 * 1024 * 1024 * 1024;
// Handing back: one request at most this large (the API takes 1 MB), rows of one kind at most this many per takeover
const PART_BYTES = 700 * 1024;
const MAX_ROWS = 500000;
const hourOf = (iso) => `${String(iso).slice(0, 13)}:00`;
// Tables that stay with each installation: who is signed in here, its own log, its versions and diagnostic placeholders
export const LOCAL_TABLES = new Set(['sessions', 'server_log', 'version_history', 'diag_alias']);
// While standby, the interface may only read - apart from signing in/out and the failover itself
// What a standby lets through: signing in and out, its own failover controls (unpair, promote, takeover time, check -
// and the answer to a promoted partner), the look of one's own account (theme, language - the route allows no more) and
// its own HTTPS certificate: every server has one for its own name, kept in its data folder and never copied from the
// master (reported: on the second server the certificate could not be set)
// what machine scripts, Hyper-V/libvirt scripts and scan agents send - taken by a standby while it has taken over
const REPORTS = [/^\/api\/hosts\/push$/, /^\/api\/proxmox\/\d{1,9}\/push$/, /^\/api\/agent\/results$/];
// an address for the scripts: https, host or [IPv6], optional port - nothing else (it ends up in their files)
const SERVER_ORIGIN = /^https:\/\/(\[[0-9a-f:]{2,45}\]|[a-z0-9.-]{1,253})(:\d{1,5})?$/i;
const WRITE_OK = [/^\/api\/(login|logout)$/, /^\/api\/failover\/(unpair|promote|delay|check|yield)$/, /^\/api\/me$/, /^\/api\/tls(\/self-signed)?$/];

/** SHA-256 of the public key of a certificate (as curl --pinnedpubkey does), base64url */
export function spkiPin(certOrPem) {
  const pub = typeof certOrPem === 'string' ? new crypto.X509Certificate(certOrPem).publicKey : certOrPem;
  return b64u(sha256(pub.export({ type: 'spki', format: 'der' })));
}

/** "10.0.10.5", "womn1.firma.local:8743", "https://10.0.10.5:8743/" → "https://10.0.10.5:8743" */
export function normalizeAddress(raw, defaultPort = config.httpsPort) {
  let s = String(raw ?? '').trim().replace(/\/+$/, '');
  if (!s) throw new HttpError(400, 'err.foAddress', '', 'address');
  if (!/^https?:\/\//i.test(s)) s = `https://${s}`;
  let u;
  try { u = new URL(s); } catch { throw new HttpError(400, 'err.foAddress', '', 'address'); }
  if (u.protocol !== 'https:' || u.pathname !== '/' || u.search || u.username || u.password || !u.hostname) throw new HttpError(400, 'err.foAddress', '', 'address');
  return `https://${u.hostname.includes(':') && !u.hostname.startsWith('[') ? `[${u.hostname}]` : u.hostname}:${u.port || defaultPort}`;
}

/** "WOMN1-<secret>-<pin>" → { secret, pin } */
export function parseCode(raw) {
  const m = CODE_RE.exec(String(raw ?? '').replace(/\s+/g, ''));
  if (!m) throw new HttpError(400, 'err.foCode', '', 'code');
  return { secret: m[1], pin: m[2] };
}

// TLS errors that mean "the certificate is not the stored one any more" (renewed) - fetched again and checked against the pin
const CHAIN_ERRORS = new Set(['DEPTH_ZERO_SELF_SIGNED_CERT', 'SELF_SIGNED_CERT_IN_CHAIN', 'UNABLE_TO_VERIFY_LEAF_SIGNATURE', 'UNABLE_TO_GET_ISSUER_CERT',
  'UNABLE_TO_GET_ISSUER_CERT_LOCALLY', 'CERT_SIGNATURE_FAILURE', 'CERT_UNTRUSTED']);

/**
 * The certificate of the other installation, fetched (openssl s_client) and accepted only when its public key is the
 * one in the pairing code. It is then the only trusted certificate for the connection.
 */
export async function fetchPinnedPem({ address, pin, trust = [] }) {
  const u = new URL(`${address}/`);
  const host = u.hostname.replace(/^\[|\]$/g, '');
  let chain;
  try { chain = await fetchTlsChain({ host, port: Number(u.port || 443) }); } catch (e) { throw Object.assign(new Error(e.message), { code: e.code || 'ECONNREFUSED' }); }
  const leaf = chain.certs[0];
  // the key from the pairing code, or one the master announced before switching to a new certificate (hello: trust)
  if (!leaf || ![pin, ...trust].includes(spkiPin(leaf.publicKey))) throw Object.assign(new Error('the certificate of the other server does not match the pairing code'), { code: 'EPIN' });
  return toPem([leaf]);
}

/**
 * One HTTPS request to the other installation. The normal TLS check applies, with the certificate of the other side
 * (checked against the pin in the pairing code) as the only trusted one; on top the public key must be the pinned
 * one - checked before anything, the secret included, is sent. The name in the certificate does not matter (the
 * master may be reached by IP). A renewed certificate with the same key is fetched again by itself (peer.onPem keeps it).
 * With `toFile` the answer body is written there (size-limited) instead of being returned.
 */
export async function pinnedRequest(peer, method, p, opts = {}) {
  let pem = peer.pem || null;
  if (!pem) { pem = await fetchPinnedPem(peer); peer.pem = pem; peer.onPem?.(pem); }
  try {
    return await requestOnce(peer, pem, method, p, opts);
  } catch (e) {
    if (!CHAIN_ERRORS.has(e.code) && e.code !== 'CERT_HAS_EXPIRED') throw e;
    const fresh = await fetchPinnedPem(peer);
    if (fresh === pem) throw e;
    peer.pem = fresh; peer.onPem?.(fresh);
    // a new certificate with a key the master announced: that key is the one from now on
    const now = spkiPin(fresh);
    if (now !== peer.pin) { peer.pin = now; peer.onPin?.(now); }
    return requestOnce(peer, fresh, method, p, opts);
  }
}

function requestOnce({ address, pin, secret, trust = [], headers: extra = {} }, pem, method, p, { body = null, toFile = null, timeoutMs = 20000, maxBytes = 2 * 1024 * 1024 } = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(p, `${address}/`);
    const host = u.hostname.replace(/^\[|\]$/g, '');
    let done = false;
    const fail = (e) => { if (!done) { done = true; clearTimeout(deadline); reject(e); } };
    const deadline = setTimeout(() => { socket.destroy(); fail(Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' })); }, toFile ? 30 * 60 * 1000 : timeoutMs * 3);
    const socket = tls.connect({ host, port: Number(u.port || 443), servername: isIpLiteral(host) ? undefined : host, minVersion: 'TLSv1.2',
      // the pinned certificate is the only trust anchor (also the server's own, not only a CA) ...
      ca: [pem], allowPartialTrustChain: true,
      // ... and its public key must be the one from the pairing code (instead of the name)
      checkServerIdentity: (_name, cert) => {
        let ok = false;
        // the whole public key (SubjectPublicKeyInfo) from the certificate itself - `pubkey` is only the bare key for EC
        try { ok = !!cert?.raw && spkiPin(new crypto.X509Certificate(cert.raw).publicKey) === pin; } catch { ok = false; }
        return ok ? undefined : Object.assign(new Error('the certificate of the other server does not match the pairing code'), { code: 'EPIN' });
      } });
    socket.setTimeout(timeoutMs, () => { socket.destroy(); fail(Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' })); });
    socket.once('error', (e) => fail(e));
    socket.once('secureConnect', () => {
      const data = body === null ? null : Buffer.from(JSON.stringify(body));
      // HTTP over the TLS connection checked above (the http client only writes to the socket it is given)
      const req = http.request({ host: u.hostname, port: u.port, path: `${u.pathname}${u.search}`, method, createConnection: () => socket, headers: {
        Host: u.host,
        Authorization: `Bearer ${secret}`, Accept: toFile ? 'application/octet-stream' : 'application/json', 'X-WOMN-Request': '1',
        // the keys this side trusts (short ids) - the master shows whether its standby knows a prepared certificate
        'X-WOMN-Trust': [...new Set([pin, ...trust])].slice(0, 4).map((k) => Buffer.from(k, 'base64url').toString('hex').slice(0, 16)).join(','),
        ...extra,
        'User-Agent': `WhatsOnMyNet-Failover/${config.version}`, ...(data ? { 'Content-Type': 'application/json', 'Content-Length': data.length } : {}) } }, (res) => {
        if (toFile && res.statusCode === 200) {
          let size = 0;
          res.on('data', (d) => { size += d.length; if (size > MAX_SNAPSHOT) res.destroy(new Error('copy too large')); });
          pipeline(res, fs.createWriteStream(toFile, { mode: 0o600 }))
            .then(() => { if (!done) { done = true; clearTimeout(deadline); resolve({ status: 200, headers: res.headers }); } }).catch(fail);
          return;
        }
        const chunks = []; let size = 0;
        res.on('data', (d) => { size += d.length; if (size <= maxBytes) chunks.push(d); else res.destroy(new Error('answer too large')); });
        res.on('end', () => {
          if (done) return;
          done = true; clearTimeout(deadline);
          let json = null;
          try { json = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { /* not JSON */ }
          resolve({ status: res.statusCode, headers: res.headers, json });
        });
        res.on('error', fail);
      });
      req.on('error', fail);
      req.end(data || undefined);
    });
  });
}
const isIpLiteral = (h) => /^[\d.]+$/.test(h) || h.includes(':');

/** Failover errors in words (for the page and the log) */
export function whyText(e) {
  if (!e) return '';
  return { EPIN: 'certificate does not match the pairing code', ECONNREFUSED: 'connection refused', ETIMEDOUT: 'no answer', EHOSTUNREACH: 'host unreachable',
    ENETUNREACH: 'network unreachable', ENOTFOUND: 'name not found (DNS)', ECONNRESET: 'connection reset' }[e.code] || e.message;
}

/**
 * @param engines what runs only on the active installation: [{ start(), stop() }]
 * @param notify (ev) => Promise - alarm to the default channels (takeover / handing back)
 * @param certPem () => PEM of the own HTTPS certificate (for the pin in the pairing code)
 */
export function createFailover({ db, settings, dataDir, engines = [], notify = async () => {}, certPem = () => '', trustedKeys = () => [], snapshot, discard, audit = () => {}, onSynced = () => {}, events = null }) {
  const file = path.join(dataDir, 'failover.json');
  let st = load();
  let timer = null;
  let running = false;      // engines started?
  let busy = false;
  let lastSyncTry = 0;
  let lastError = '';

  function load() {
    try { const s = JSON.parse(fs.readFileSync(file, 'utf8')); return s && typeof s === 'object' ? s : { role: 'alone' }; } catch { return { role: 'alone' }; }
  }
  function save() {
    const tmp = `${file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(st, null, 1), { mode: 0o600 });
    fs.renameSync(tmp, file);
  }

  // ---------------------------------------------------------------------------------------------- engines
  function setRunning(on) {
    if (on === running) return;
    running = on;
    for (const e of engines) { try { (on ? e.start : e.stop).call(e); } catch (err) { log.warn(`Failover: ${on ? 'start' : 'stop'}: ${err.message}`); } }
  }
  /** Does this installation check and alarm? (alone, master, or a standby that has taken over) */
  const active = () => st.role === 'alone' || st.role === 'master' || (st.role === 'standby' && st.standby?.state === 'active');

  // ---------------------------------------------------------------------------------------------- master side
  function masterAuth(req) {
    const m = /^Bearer\s+([A-Za-z0-9_-]{43})$/.exec(String(req.get('authorization') || ''));
    const want = st.role === 'master' && st.master?.tokenHash ? Buffer.from(st.master.tokenHash, 'base64url') : null;
    // compared in constant time; without a master role a hash of nothing that never fits
    const got = sha256(m ? m[1] : crypto.randomBytes(16));
    if (!m || !want || want.length !== got.length || !crypto.timingSafeEqual(want, got)) throw new HttpError(401, 'err.unauthorized');
    const ip = String(req.ip || '').replace(/^::ffff:/, '').slice(0, 64);
    st.master.peer = { ip, version: line(req.get('x-womn-version') || req.get('user-agent')?.split('/')[1], 40), at: nowIso(),
      trust: trustIds(req.get('x-womn-trust')),
      // where the machine scripts and scan agents reach the standby when this master is down, and its certificate
      // (its key is named to them) - from the standby itself (its WOMN_BASE_URL, else the address seen here + its port)
      ...standbyContact(req, ip) };
    try { save(); } catch { /* the next contact writes it */ }
  }

  /** Standby side: how the scripts reach this server (told to the master with every question) */
  function ownContact() {
    const leaf = splitPemCert(certPem());
    return { 'X-WOMN-Address': config.baseUrl ? new URL(config.baseUrl).origin : '', 'X-WOMN-Port': String(config.httpsPort),
      ...(leaf ? { 'X-WOMN-Cert': Buffer.from(leaf).toString('base64') } : {}) };
  }

  /** Master side: the address and certificate the standby named (checked) */
  function standbyContact(req, ip) {
    let address = '';
    const named = String(req.get('x-womn-address') || '');
    if (SERVER_ORIGIN.test(named)) address = named.toLowerCase();
    else {
      const port = Number(req.get('x-womn-port'));
      const host = net.isIPv6(ip) ? `[${ip}]` : ip;
      if (ip && Number.isInteger(port) && port > 0 && port < 65536) address = `https://${host}:${port}`;
    }
    let cert = '';
    try {
      const pem = Buffer.from(String(req.get('x-womn-cert') || ''), 'base64').toString('utf8');
      if (pem.length < 16000 && new crypto.X509Certificate(pem)) cert = pem;
    } catch { cert = ''; }
    return { address: SERVER_ORIGIN.test(address) ? address : '', cert };
  }

  /**
   * The other server of the pair, for the machine scripts and scan agents: address and keys, so they send there when
   * this one cannot be reached. Master: its standby (once it has been in touch). Standby that has taken over: the
   * master. Nothing otherwise.
   */
  function peers() {
    try {
      if (st.role === 'master' && st.master?.peer?.address && st.master.peer.cert) {
        return [{ address: st.master.peer.address, keys: [keyInfo(new crypto.X509Certificate(st.master.peer.cert).publicKey)] }];
      }
      if (st.role === 'standby' && st.standby?.state === 'active' && st.standby.pem) {
        return [{ address: normalizeAddress(st.standby.address), keys: [keyInfo(new crypto.X509Certificate(st.standby.pem).publicKey)] }];
      }
    } catch { /* a broken certificate: no fallback rather than a wrong one */ }
    return [];
  }

  function makeCode() {
    const pem = certPem();
    if (!pem) throw new HttpError(500, 'err.internal');
    const secret = randomToken(32);
    st.master = { ...(st.master || {}), tokenHash: b64u(sha256(secret)), createdAt: nowIso(), peer: null };
    return `WOMN1-${secret}-${spkiPin(pem)}`;
  }

  // ---------------------------------------------------------------------------------------------- standby side
  // the certificate of the master as fetched last (a renewed one with the same key is taken over by itself)
  const peer = () => ({ address: st.standby.address, pin: st.standby.pin, pem: st.standby.pem || null, secret: decrypt(st.standby.token),
    trust: st.standby.trust || [], headers: ownContact(), onPem: (pem) => { st.standby.pem = pem; },
    onPin: (pin) => { st.standby.pin = pin; log.info('Failover: the master uses a new certificate it announced before - trusted from now on'); } });

  /** Takes over a copy of the master: checks it, then replaces every table but the local ones in one transaction */
  function importSnapshot(snapFile, key) {
    const check = new Database(snapFile, { readonly: true, fileMustExist: true });
    try {
      const v = check.pragma('user_version', { simple: true });
      const mine = db.pragma('user_version', { simple: true });
      if (v !== mine) throw Object.assign(new Error(`database version differs (master ${v}, here ${mine}) - bring both to the same program version`), { code: 'ESCHEMA' });
      if (v > MIGRATIONS.length) throw new Error('database of the master is newer');
      const kc = check.prepare("SELECT value FROM settings WHERE key='_keycheck'").get();
      // (as with a restore: every database a server has opened carries this check value)
      let opens = !kc;
      try { opens = opens || decryptWith(key, JSON.parse(kc.value)) === 'whatsonmynet'; } catch { opens = false; }
      if (!opens) throw new Error('the key of the master does not open its database');
      if (check.pragma('quick_check', { simple: true }) !== 'ok') throw new Error('copy of the master is damaged');
      if (!check.prepare("SELECT 1 FROM users WHERE role='admin' AND active=1").get()) throw new Error('copy of the master has no administrator');
    } finally { check.close(); }

    // the master's key belongs to the data (stored passwords are encrypted with it): ready before, in use right after
    const newKey = prepareKey(key);
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all().map((r) => r.name).filter((n) => !LOCAL_TABLES.has(n));
    db.prepare('ATTACH DATABASE ? AS snap').run(snapFile);
    let copied = false;
    try {
      const theirs = new Set(db.prepare("SELECT name FROM snap.sqlite_master WHERE type='table'").all().map((r) => r.name));
      for (const t of tables) if (!theirs.has(t)) throw new Error(`table ${t} missing in the copy of the master`);
      db.pragma('foreign_keys = OFF');
      try {
        db.transaction(() => {
          // who is signed in here, by name: a session must never pass to another person with the same user id. After
          // the first copy (the accounts here are the master's then) also by the sign-in data of the account: a new
          // password or a 2FA reset on the master (which ended the sessions there) ends them here too
          const sameCopy = !!st.standby?.lastSync;
          const credOf = (u) => JSON.stringify([u.password_hash, u.totp_enabled, u.totp_secret]);
          const signedIn = db.prepare('SELECT s.id sid, u.* FROM sessions s JOIN users u ON u.id=s.user_id').all()
            .map((x) => ({ id: x.sid, username: x.username, cred: credOf(x) }));
          for (const t of tables) {
            const cols = db.prepare(`PRAGMA main.table_info("${t}")`).all().map((c) => `"${c.name}"`).join(',');
            db.prepare(`DELETE FROM main."${t}"`).run();
            db.prepare(`INSERT INTO main."${t}" (${cols}) SELECT ${cols} FROM snap."${t}"`).run();
          }
          if (theirs.has('sqlite_sequence')) {
            db.prepare('DELETE FROM main.sqlite_sequence').run();
            db.prepare('INSERT INTO main.sqlite_sequence SELECT * FROM snap.sqlite_sequence').run();
          }
          // sessions of users that do not exist (or may not sign in) on the master are ended here as well
          db.prepare('DELETE FROM sessions WHERE user_id NOT IN (SELECT id FROM users WHERE active=1)').run();
          const nameOf = db.prepare('SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.id=?');
          const end = db.prepare('DELETE FROM sessions WHERE id=?');
          for (const x of signedIn) {
            const now = nameOf.get(x.id);
            if (now?.username !== x.username || (sameCopy && credOf(now) !== x.cred)) end.run(x.id);
          }
        })();
        copied = true;
      } finally { db.pragma('foreign_keys = ON'); }
    } finally {
      db.prepare('DETACH DATABASE snap').run();
      if (newKey) (copied ? newKey.commit : newKey.discard)();
    }
    settings.clearCache?.();
    // what runs on every installation (the receivers of syslog and traps) follows the master's settings at once -
    // not only after a restart; so a standby that becomes master goes on exactly as the master did
    try { onSynced(); } catch (e) { log.warn(`Failover: after the copy: ${e.message}`); }
  }

  async function sync(key) {
    const tmp = path.join(dataDir, `failover-copy-${process.pid}.sqlite`);
    const gz = `${tmp}.gz`;
    try {
      const r = await pinnedRequest(peer(), 'GET', '/api/failover/snapshot', { toFile: gz });
      if (r.status !== 200) throw new Error(`HTTP ${r.status}`);
      await pipeline(fs.createReadStream(gz), zlib.createGunzip(), fs.createWriteStream(tmp, { mode: 0o600 }));
      importSnapshot(tmp, key);
      st.standby.lastSync = nowIso();
      st.standby.syncError = '';
      return true;
    } finally {
      for (const f of [gz, tmp, `${tmp}-journal`, `${tmp}-wal`, `${tmp}-shm`]) fs.rmSync(f, { force: true });
    }
  }

  /** One round of the standby: ask the master; take its data; take over or hand back */
  async function standbyTick() {
    const s = st.standby;
    let hello = null; let err = null;
    try {
      const r = await pinnedRequest(peer(), 'GET', '/api/failover/hello');
      if (r.status === 401) err = Object.assign(new Error('the master no longer knows this standby (pairing removed or new code)'), { code: 'EUNPAIRED' });
      else if (r.status !== 200 || !r.json?.ok) err = new Error(r.json?.error?.message || `HTTP ${r.status}`);
      else if (r.json.role === 'yielded') err = Object.assign(new Error('the master was replaced by another one'), { code: 'EUNPAIRED' });
      else hello = r.json;
    } catch (e) { err = e; }

    if (err?.code === 'EUNPAIRED') {
      // not a failure of the master: it said no. Quiet, until someone decides here.
      if (s.state === 'active') endTakeover('unpaired');
      s.state = 'detached';
      s.lastError = err.message;
      setRunning(false);
      save();
      return;
    }
    if (hello) {
      s.lastContact = nowIso();
      s.lastError = '';
      s.masterVersion = line(hello.version, 40);
      // the keys of the master's certificate (in use + prepared): kept, so a new certificate needs no new pairing
      if (Array.isArray(hello.trust)) s.trust = hello.trust.filter((k) => /^[A-Za-z0-9_-]{43}$/.test(k)).slice(0, 3);
      if (s.state === 'active') {
        endTakeover('back');
        notify({ kind: 'failover', what: 'back', master: s.address }).catch(() => {});
        log.info(`Failover: master ${s.address} answers again - this server is standby again`);
      }
      if (s.state !== 'listening') { s.state = 'listening'; setRunning(false); }
      // what was measured during a takeover goes to the master (from the file - the data here are replaced next)
      await handBack();
      const mine = db.pragma('user_version', { simple: true });
      versionGap(s, hello.schema !== mine);
      if (hello.schema !== mine) {
        // different program versions: the data cannot be taken; taking over still works with the last copy
        s.syncError = `program versions differ (master ${s.masterVersion}, here ${config.version}) - update both`;
        save();
        return;
      }
      const due = !s.lastSync || Date.now() - Date.parse(s.lastSync) >= SYNC_MS || s.needSync;
      // after a failed attempt not again within the minute (a copy is large)
      if (due && (!s.syncError || Date.now() - lastSyncTry > 50 * 1000)) {
        lastSyncTry = Date.now();
        try {
          // the key only when the data are taken (stored passwords of the master are encrypted with it)
          const k = await pinnedRequest(peer(), 'GET', '/api/failover/hello?key=1');
          if (k.status !== 200 || !k.json?.key) throw new Error(`HTTP ${k.status}`);
          await sync(Buffer.from(String(k.json.key), 'base64'));
          s.needSync = false;
        } catch (e) {
          s.syncError = whyText(e);
          log.warn(`Failover: taking the data of the master failed: ${s.syncError}`);
        }
      }
      await pullMessages(s);
      save();
      return;
    }
    // no answer
    s.lastError = whyText(err);
    const since = Date.parse(s.lastContact || s.pairedAt);
    if (s.state === 'listening' && Date.now() - since >= (s.delayMin || DELAY_MIN.default) * 60 * 1000) {
      s.state = 'active';
      s.activeSince = nowIso();
      st.takeovers = [{ id: crypto.randomBytes(8).toString('hex'), from: s.activeSince, to: null, why: s.lastError, lastData: s.lastSync || null, base: baseline(s.activeSince) },
        ...(st.takeovers || [])].slice(0, 20);
      setRunning(true);
      log.warn(`Failover: master ${s.address} has not answered for ${Math.round((Date.now() - since) / 60000)} min (${s.lastError}) - this server takes over`);
      audit('failover.takeover', s.address);
      notify({ kind: 'failover', what: 'takeover', master: s.address, min: Math.round((Date.now() - since) / 60000) }).catch(() => {});
    }
    save();
  }

  /**
   * Both should always run the same version: a standby on another one may not take the data (database versions) or
   * behaves differently when it has to take over. Told to the default channels from here - the standby is the one
   * that hears from the master every minute - and told again when both are the same once more.
   */
  function versionGap(s, schema) {
    const master = s.masterVersion || ''; const here = config.version;
    if (master === here && !schema) {
      if (s.gap?.notifiedAt) {
        notify({ kind: 'failover', what: 'versionsOk', master: s.address, version: here }).catch(() => {});
        log.info(`Failover: master and standby run the same version again (${here})`);
      }
      delete s.gap;
      return;
    }
    // another pair (one of them was updated meanwhile): counted from now
    const g = s.gap && s.gap.master === master && s.gap.here === here ? s.gap : { since: nowIso(), master, here };
    g.schema = schema;
    const now = Date.now();
    const repeat = schema ? GAP_REPEAT_SCHEMA_MS : GAP_REPEAT_MS;
    if (now - Date.parse(g.since) >= GAP_GRACE_MS && (!g.notifiedAt || now - Date.parse(g.notifiedAt) >= repeat || (schema && !g.notifiedSchema))) {
      const cmp = compareVersions(master, here);
      notify({ kind: 'failover', what: 'versions', master: s.address, masterVersion: master, here, schema, older: cmp === -1 ? 'master' : cmp === 1 ? 'standby' : '', lastSync: s.lastSync || null }).catch(() => {});
      g.notifiedAt = nowIso(); g.notifiedSchema = schema;
      log.warn(`Failover: master ${master}, standby ${here}${schema ? ' - the data of the master cannot be taken' : ''} - update both to the same version`);
    }
    s.gap = g;
  }

  /** End of a takeover: what happened here meanwhile is kept with it (the data are replaced by the master's next) */
  function endTakeover(why) {
    const t = (st.takeovers || [])[0];
    if (!t || t.to) return;
    t.to = nowIso();
    t.end = why;
    try {
      t.events = db.prepare(`SELECT e.at, e.kind, e.message, e.notified, m.name FROM monitor_events e JOIN monitors m ON m.id=e.monitor_id
        WHERE e.at >= ? AND e.kind IN ('down','up','escalate','unreachable') ORDER BY e.at LIMIT 200`).all(t.from)
        .map((e) => ({ at: e.at, kind: e.kind, name: e.name, message: String(e.message || '').slice(0, 300), notified: String(e.notified || '').slice(0, 200) }));
    } catch (e) { log.warn(`Failover: takeover record: ${e.message}`); }
    try { savePack(collectPack(t)); } catch (e) { t.handback = { state: 'failed', error: e.message }; log.warn(`Failover: data of the takeover: ${e.message}`); }
    st.standby.state = 'listening';
    st.standby.needSync = true;
    audit('failover.handback', st.standby.address);
  }

  // ---------------------------------------------------------------------------------------------- messages
  // The messages (syslog, traps, Windows events) live in a file of their own and are far more than the rest: the
  // standby takes the new ones every minute, in pages, from where it stopped (the master's message number). So it
  // knows what the master knows - and goes on with it when it has to take over.
  // Gently: pages of 2000, at most 8 s of work per minute, a breath between pages (receivers and the page stay quick).
  // Catching up a large stock after pairing takes a while then - the page shows how much is still to come.
  const PULL_PAGE = 2000; const PULL_PAGES = 50; const PULL_BUDGET_MS = 8000;
  async function pullMessages(s) {
    if (!events) return;
    const c = s.messages || (s.messages = { after: 0, copied: 0, at: null, error: '' });
    const t0 = Date.now();
    try {
      for (let i = 0; i < PULL_PAGES && Date.now() - t0 < PULL_BUDGET_MS; i++) {
        if (i) await new Promise((r) => setImmediate(r));
        const r = await pinnedRequest(peer(), 'GET', `/api/failover/messages?after=${c.after}&limit=${PULL_PAGE}`, { timeoutMs: 60000 });
        if (r.status === 404) { c.error = 'the master runs an older version'; return; }
        if (r.status !== 200 || !Array.isArray(r.json?.rows)) throw new Error(`HTTP ${r.status}`);
        const { rows, maxId } = r.json;
        // the master's messages file was started anew (restored, deleted): from the beginning, twins are not taken twice
        if (maxId < c.after) { c.after = 0; continue; }
        if (!rows.length) break;
        c.copied += events.importCopies(rows);
        c.after = Number(rows.at(-1)[0]) || c.after;
        c.behind = Math.max(0, maxId - c.after);
        if (rows.length < PULL_PAGE) break;
      }
      c.at = nowIso(); c.error = '';
    } catch (e) {
      c.error = whyText(e);
      log.warn(`Failover: taking the messages of the master failed: ${c.error}`);
    }
  }

  // ---------------------------------------------------------------------------------------------- handing back
  const packFile = path.join(dataDir, 'failover-handback.json');
  const loadPacks = () => { try { const x = JSON.parse(fs.readFileSync(packFile, 'utf8')); return Array.isArray(x) ? x : []; } catch { return []; } };
  function writePacks(list) {
    if (!list.length) { fs.rmSync(packFile, { force: true }); return; }
    const tmp = `${packFile}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(list), { mode: 0o600 });
    fs.renameSync(tmp, packFile);
  }
  function savePack(p) {
    const t = (st.takeovers || []).find((x) => x.id === p.id);
    if (t) t.handback = { state: 'pending', checks: p.checks.length, events: p.events.length, hours: p.hourly.length, messages: p.messages?.length || 0 };
    writePacks([...loadPacks().filter((x) => x.id !== p.id), p]);
  }

  /** The hourly values at the start of a takeover: that hour holds the master's checks too - only the rest goes back */
  function baseline(at) {
    const hour = hourOf(at);
    const rows = {};
    try {
      for (const r of db.prepare('SELECT monitor_id, ok, total, ms_sum, v_n, v_sum FROM monitor_hourly WHERE hour = ?').all(hour)) rows[r.monitor_id] = [r.ok, r.total, r.ms_sum, r.v_n, r.v_sum];
    } catch (e) { log.warn(`Failover: values at takeover: ${e.message}`); }
    return { hour, rows };
  }

  /** What this server measured during a takeover: checks, hourly values (less the start), alarms - with the monitors' names */
  function collectPack(t) {
    const checks = db.prepare('SELECT monitor_id, at, ok, ms, message FROM checks WHERE at >= ? AND at < ? ORDER BY at LIMIT ?').raw().all(t.from, t.to, MAX_ROWS);
    const evRows = db.prepare('SELECT monitor_id, at, kind, message, notified FROM monitor_events WHERE at >= ? AND at < ? ORDER BY at LIMIT ?').raw().all(t.from, t.to, MAX_ROWS);
    const base = t.base || { hour: hourOf(t.from), rows: {} };
    const hourly = [];
    for (const r of db.prepare('SELECT monitor_id, hour, ok, total, ms_sum, v_n, v_sum, v_min, v_max FROM monitor_hourly WHERE hour >= ? AND hour <= ? LIMIT ?').raw().all(base.hour, hourOf(t.to), MAX_ROWS)) {
      const b = r[1] === base.hour ? base.rows[r[0]] : null;
      const row = b ? [r[0], r[1], r[2] - b[0], r[3] - b[1], r[4] - b[2], r[5] - b[3], r[6] - b[4], r[7], r[8]] : r;
      if (row[3] > 0 || row[5] > 0) hourly.push(row);
    }
    const ids = [...new Set([...checks, ...evRows, ...hourly].map((r) => r[0]))];
    const monitors = {};
    const one = db.prepare('SELECT name, type FROM monitors WHERE id=?');
    for (const id of ids) { const m = one.get(id); if (m) monitors[id] = m; }
    // messages that came here meanwhile - from the last copy of the master's on (the minutes before the takeover too)
    const since = st.standby?.messages?.at && st.standby.messages.at < t.from ? st.standby.messages.at : t.from;
    const messages = events ? events.exportSince(0, MAX_ROWS, since).rows.filter((r) => r[1] < t.to).map((r) => r.slice(1)) : [];
    return { id: t.id, master: st.standby?.address || '', from: t.from, to: t.to, monitors, checks, events: evRows, hourly, messages };
  }

  /**
   * Takeovers from before this version: only their record is left (the data were replaced by the master's). Its alarms
   * go back by the monitors' names - so the master knows on which day what happened.
   */
  function legacyPacks() {
    for (const t of st.takeovers || []) {
      if (!t.to || t.handback) continue;
      if (!t.id) t.id = crypto.randomBytes(8).toString('hex');
      if (!t.events?.length) { t.handback = { state: 'nothing' }; continue; }
      savePack({ id: t.id, master: st.standby?.address || '', from: t.from, to: t.to, byName: true, monitors: {}, checks: [], hourly: [],
        events: t.events.map((e) => [e.name, e.at, e.kind, e.message || '', e.notified || '']) });
    }
  }

  /** No master to hand back to any more (promoted, unpaired): the data stay here, where they were measured */
  function dropPacks(why) {
    for (const p of loadPacks()) { const t = (st.takeovers || []).find((x) => x.id === p.id); if (t) t.handback = { state: why }; }
    writePacks([]);
  }

  /** Split a pack into requests below the size limit (each part on its own: the master takes each part once) */
  function partsOf(p) {
    const parts = [];
    const empty = () => ({ checks: [], events: [], hourly: [], messages: [] });
    let cur = empty(); let size = 0;
    for (const kind of ['events', 'hourly', 'checks', 'messages']) {
      for (const row of p[kind] || []) {
        const n = JSON.stringify(row).length + 1;
        if (size + n > PART_BYTES && size > 0) { parts.push(cur); cur = empty(); size = 0; }
        cur[kind].push(row); size += n;
      }
    }
    parts.push(cur);
    return parts;
  }

  async function handBack() {
    legacyPacks();
    const packs = loadPacks();
    if (!packs.length) return;
    const keep = [];
    for (const p of packs) {
      const t = (st.takeovers || []).find((x) => x.id === p.id);
      // another master than the one of this takeover (paired anew meanwhile): it does not belong there
      if (p.master && p.master !== st.standby?.address) { if (t) t.handback = { state: 'otherMaster' }; continue; }
      const parts = partsOf(p);
      const sum = { checks: 0, events: 0, hours: 0, messages: 0, skipped: [] };
      let ok = true;
      for (let i = 0; i < parts.length && ok; i++) {
        try {
          const r = await pinnedRequest(peer(), 'POST', '/api/failover/handback', { timeoutMs: 60000, body: {
            pack: p.id, part: i, of: parts.length, from: p.from, to: p.to, byName: !!p.byName, monitors: p.monitors, ...parts[i] } });
          if (r.status === 404) throw Object.assign(new Error('the master runs an older version - update it'), { code: 'EOLD' });
          if (r.status !== 200 || !r.json?.ok) throw new Error(r.json?.error?.message || `HTTP ${r.status}`);
          sum.checks += r.json.checks || 0; sum.events += r.json.events || 0; sum.hours += r.json.hours || 0; sum.messages += r.json.messages || 0;
          for (const n of r.json.skipped || []) if (!sum.skipped.includes(n)) sum.skipped.push(n);
        } catch (e) {
          ok = false;
          if (t) t.handback = { ...(t.handback || {}), state: 'pending', error: whyText(e) };
          log.warn(`Failover: handing back the data of the takeover from ${p.from}: ${whyText(e)}`);
        }
      }
      if (ok) {
        if (t) t.handback = { state: 'done', at: nowIso(), ...sum, skipped: sum.skipped.slice(0, 20) };
        log.info(`Failover: data of the takeover from ${p.from} handed back (${sum.checks} checks, ${sum.events} alarms)`);
      } else keep.push(p);
    }
    writePacks(keep);
  }

  /** Promoted master: tells the old one on its next contact, so it keeps quiet */
  async function formerTick() {
    try {
      const r = await pinnedRequest({ address: st.former.address, pin: st.former.pin, pem: st.former.pem || null, secret: decrypt(st.former.token), onPem: (pem) => { st.former.pem = pem; } }, 'POST', '/api/failover/yield', { body: {} });
      if (r.status === 200 || r.status === 401) {
        log.info(`Failover: the former master ${st.former.address} ${r.status === 200 ? 'knows now that it was replaced' : 'no longer has the pairing'}`);
        delete st.former;
        save();
      }
    } catch { /* still away - next time */ }
  }

  async function tick() {
    if (busy) return;
    busy = true;
    try {
      if (st.role === 'standby' && st.standby) await standbyTick();
      if (st.former) await formerTick();
    } catch (e) { lastError = e.message; log.warn(`Failover: ${e.message}`); } finally { busy = false; }
  }

  function startTimer() { if (!timer) { timer = setInterval(() => { tick(); }, HELLO_MS); timer.unref(); } }

  // ---------------------------------------------------------------------------------------------- public
  return {
    active,
    /**
     * A standby - listening, detached, or monitoring while the master is away - and a replaced former master only read:
     * changes here would be overwritten by the master's data anyway. Unpair or promote first.
     */
    readOnly: () => st.role === 'standby' || st.role === 'yielded',
    /** Is this the server in charge (alone, master, or a standby that has taken over)? */
    inCharge: () => active(),
    peers,
    /** At start: engines when this installation is active, the standby rounds when paired */
    boot() {
      setRunning(active());
      startTimer();
      if (st.role === 'standby' || st.former) setTimeout(() => { tick(); }, 3000).unref();
    },
    stop() { clearInterval(timer); timer = null; setRunning(false); },
    tick,
    /** Tests only: the state as it is stored */
    _state: () => st,
    /** Write block for the API while standby */
    middleware() {
      return (req, _res, next) => {
        const locked = st.role === 'standby' || st.role === 'yielded';
        const url = req.originalUrl.split('?')[0];
        // pairing anew: a replaced former master (as the standby of the new one), a standby whose master ended the pairing
        const mayPair = st.role === 'yielded' || (st.role === 'standby' && st.standby?.state === 'detached');
        if (!locked || ['GET', 'HEAD', 'OPTIONS'].includes(req.method) || WRITE_OK.some((re) => re.test(url)) || (mayPair && url === '/api/failover/pair')) return next();
        // taken over: the reports of machine scripts, Hyper-V/libvirt scripts and scan agents come here now
        if (active() && REPORTS.some((re) => re.test(url))) return next();
        next(new HttpError(409, st.role === 'yielded' ? 'err.foYielded' : 'err.foStandby'));
      };
    },

    /** What every user sees at the top: null when this installation works normally */
    banner() {
      const s = st.standby;
      if (st.role === 'yielded') return { mode: 'yielded', since: st.yielded?.at || null };
      if (st.role !== 'standby' || !s) return { mode: null };
      return { mode: s.state === 'active' ? 'active' : s.state === 'detached' ? 'detached' : 'standby', since: s.state === 'active' ? s.activeSince : null, lastSync: s.lastSync || null, syncError: s.syncError || '',
        versions: s.gap ? { master: s.gap.master, here: s.gap.here, schema: !!s.gap.schema } : null };
    },

    status() {
      const s = st.standby;
      return {
        role: st.role,
        version: config.version,
        envKey: keyFromEnvironment(),
        // (the certificate of the standby stays here - its address is shown)
        master: st.role === 'master' ? { createdAt: st.master?.createdAt || null, peer: st.master?.peer ? (({ cert: _c, ...x }) => x)(st.master.peer) : null } : null,
        standby: st.role === 'standby' && s ? { address: s.address, delayMin: s.delayMin, state: s.state, pairedAt: s.pairedAt, lastContact: s.lastContact || null,
          lastSync: s.lastSync || null, syncError: s.syncError || '', lastError: s.lastError || '',
          messages: s.messages ? { copied: s.messages.copied || 0, at: s.messages.at || null, behind: s.messages.behind || 0, error: s.messages.error || '' } : null, activeSince: s.state === 'active' ? s.activeSince : null, masterVersion: s.masterVersion || '',
          versions: s.gap ? { master: s.gap.master, here: s.gap.here, schema: !!s.gap.schema, since: s.gap.since, notifiedAt: s.gap.notifiedAt || null } : null } : null,
        former: st.former ? { address: st.former.address } : null,
        yielded: st.role === 'yielded' ? st.yielded || {} : null,
        takeovers: (st.takeovers || []).map(({ base: _b, ...x }) => x),
        received: (st.received || []).filter((x) => x.parts?.length === x.of).map(({ parts: _p, ...x }) => x),
      };
    },

    /** This installation becomes the master: a new pairing code (shown once). A standby with the old code is let go. */
    makeMaster() {
      if (st.role === 'standby') throw new HttpError(409, 'err.foIsStandby');
      const code = makeCode();
      st.role = 'master';
      delete st.yielded;
      save();
      setRunning(true);
      return { code };
    },

    /** Standby: pair with the master (address + code). Takes its data at once - only then it is standby. */
    async pair({ address, code, delayMin }) {
      if (st.role === 'master' && st.master?.peer) throw new HttpError(409, 'err.foIsMaster');
      const addr = normalizeAddress(address);
      const { secret, pin } = parseCode(code);
      const delay = Math.min(DELAY_MIN.max, Math.max(DELAY_MIN.min, Number(delayMin) || DELAY_MIN.default));
      const p = { address: addr, pin, secret };
      let hello;
      try { hello = await pinnedRequest(p, 'GET', '/api/failover/hello?key=1'); } catch (e) { throw new HttpError(502, 'err.foConnect', whyText(e)); }
      if (hello.status === 401) throw new HttpError(400, 'err.foCodeWrong', '', 'code');
      if (hello.status !== 200 || !hello.json?.ok) throw new HttpError(502, 'err.foConnect', `HTTP ${hello.status}`);
      const key = Buffer.from(String(hello.json.key || ''), 'base64');
      if (key.length !== 32) throw new HttpError(502, 'err.foConnect', 'no key');
      if (keyFromEnvironment() && Buffer.compare(key, currentKey()) !== 0) throw new HttpError(400, 'err.foEnvKey');
      if (hello.json.schema !== db.pragma('user_version', { simple: true })) throw new HttpError(400, 'err.foVersion', `${hello.json.version} / ${config.version}`);
      const before = st;
      setRunning(false);
      st = { ...st, role: 'standby', standby: { address: addr, pin, pem: p.pem || null, token: '', delayMin: delay, state: 'listening', pairedAt: nowIso(), lastContact: nowIso() } };
      delete st.master;
      try {
        // sync() uses peer(): the secret goes into the file only encrypted - with the key in use after the sync
        st.standby.token = encrypt(secret);
        await sync(key);
        st.standby.token = encrypt(secret);
      } catch (e) {
        st = before;
        setRunning(active());
        throw new HttpError(502, 'err.foSync', whyText(e));
      }
      save();
      startTimer();
      log.info(`Failover: standby of ${addr} - takes over after ${delay} min without an answer`);
      return this.status();
    },

    /** Standby: time until it takes over */
    setDelay(min) {
      if (st.role !== 'standby') throw new HttpError(409, 'err.badRequest');
      st.standby.delayMin = Math.min(DELAY_MIN.max, Math.max(DELAY_MIN.min, Math.round(Number(min)) || DELAY_MIN.default));
      save();
      return this.status();
    },

    /** Standby → master for good. The old master is told on its next contact (and keeps quiet). */
    promote() {
      if (st.role !== 'standby') throw new HttpError(409, 'err.badRequest');
      const s = st.standby;
      if (s.state === 'active') endTakeover('promoted');
      dropPacks('promoted');
      st.former = { address: s.address, pin: s.pin, pem: s.pem || null, token: s.token };
      delete st.standby;
      st.role = 'master';
      st.master = null;
      const { code } = this.makeMaster();
      startTimer();
      setTimeout(() => { tick(); }, 1000).unref();
      log.warn(`Failover: this server is the master now (replaces ${st.former.address})`);
      return { code };
    },

    /** Ends the pairing on this side: master → alone (its standby is let go), standby/replaced → alone and active */
    unpair() {
      const was = st.role;
      if (st.role === 'standby' && st.standby?.state === 'active') endTakeover('alone');
      if (st.role === 'standby') dropPacks('unpaired');
      st = { role: 'alone', takeovers: st.takeovers || [], ...(st.former ? { former: st.former } : {}) };
      save();
      setRunning(true);
      return { was };
    },

    // ---- endpoints of the master (called by the standby with its secret)
    hello(req) {
      masterAuth(req);
      return { ok: true, role: st.role, version: config.version, schema: db.pragma('user_version', { simple: true }), at: nowIso(),
        trust: trustedKeys().map((k) => k.spki),
        ...(req.query.key === '1' ? { key: currentKey().toString('base64') } : {}) };
    },
    async sendSnapshot(req, res) {
      masterAuth(req);
      const f = await snapshot();
      try {
        // who is signed in here stays here: the sessions (their ids sign in) leave the copy, overwritten on disk
        const c = new Database(f);
        try {
          c.pragma('secure_delete = ON');
          const have = new Set(c.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map((x) => x.name));
          for (const tbl of LOCAL_TABLES) if (have.has(tbl)) c.prepare(`DELETE FROM "${tbl}"`).run();
        } finally { c.close(); }
        res.setHeader('Content-Type', 'application/octet-stream');
        res.setHeader('X-WOMN-Schema', String(db.pragma('user_version', { simple: true })));
        // the standby gave up meanwhile (restarted for an update, or its connection broke): nothing went wrong here, it
        // simply asks again on its next round - not an error with a stack trace in the log (three of them in a week)
        if (res.destroyed) { log.info('Failover: the standby broke off taking the data (it asks again)'); return; }
        try {
          await pipeline(fs.createReadStream(f), zlib.createGzip({ level: 6 }), res);
        } catch (e) {
          if (!res.destroyed && e.code !== 'ERR_STREAM_PREMATURE_CLOSE' && e.code !== 'ERR_STREAM_UNABLE_TO_PIPE') throw e;
          log.info('Failover: the standby broke off taking the data (it asks again)');
        }
      } finally { discard(f); }
    },
    /**
     * The standby hands back what it measured while it had taken over. Per monitor (same id, name and type here, or
     * by name for records from before): checks and alarms that are not here yet, hourly values added up. A monitor
     * this server checked itself meanwhile (only the standby was cut off) keeps its own data. Each part is taken once.
     */
    receiveHandback(req) {
      masterAuth(req);
      const b = req.body || {};
      const pack = String(b.pack || '');
      const part = Number(b.part); const of = Number(b.of);
      const from = String(b.from || ''); const to = String(b.to || '');
      if (!/^[0-9a-f]{16}$/.test(pack) || !Number.isInteger(part) || !Number.isInteger(of) || part < 0 || of < 1 || part >= of || of > 10000
        || Number.isNaN(Date.parse(from)) || Number.isNaN(Date.parse(to)) || from >= to) throw new HttpError(400, 'err.badRequest');
      st.received = st.received || [];
      let rec = st.received.find((x) => x.pack === pack);
      if (rec?.parts?.includes(part)) return { ok: true, again: true, checks: 0, events: 0, hours: 0, skipped: [] };
      const arr = (x, max) => (Array.isArray(x) ? x.slice(0, max) : []);
      const str = (v, n) => String(v ?? '').slice(0, n);
      const iso = (v) => { const x = str(v, 40); return Number.isNaN(Date.parse(x)) ? null : x; };
      // which monitor here a row belongs to - or none
      const byId = db.prepare('SELECT id, name, type FROM monitors WHERE id=?');
      const byName = db.prepare('SELECT id FROM monitors WHERE name=? COLLATE NOCASE');
      const own = db.prepare('SELECT 1 FROM checks WHERE monitor_id=? AND at > ? AND at < ? LIMIT 1');
      const map = new Map(); const skipped = new Set();
      const target = (key) => {
        if (map.has(key)) return map.get(key);
        let id = null; let name = String(key);
        if (b.byName) {
          const hits = byName.all(str(key, 200));
          if (hits.length === 1) id = hits[0].id;
        } else {
          const m = byId.get(Number(key)); const theirs = b.monitors?.[key];
          name = theirs?.name ? str(theirs.name, 200) : `#${key}`;
          if (m && theirs && m.name === theirs.name && m.type === theirs.type) id = m.id;
        }
        // checked here meanwhile: this server was not away for it - its own data stay
        if (id !== null && own.get(id, new Date(Date.parse(from) + 60000).toISOString(), new Date(Date.parse(to) - 60000).toISOString())) id = null;
        if (id === null) skipped.add(name);
        map.set(key, id);
        return id;
      };
      const n = { checks: 0, events: 0, hours: 0, messages: 0 };
      // messages of the devices that reached the standby meanwhile (time window checked; twins are not taken twice)
      if (events && Array.isArray(b.messages)) {
        const lo = new Date(Date.parse(from) - 24 * 3600 * 1000).toISOString();
        n.messages = events.importCopies(b.messages.slice(0, MAX_ROWS).filter((r) => Array.isArray(r) && String(r[0]) >= lo && String(r[0]) <= to).map((r) => [0, ...r]));
      }
      db.transaction(() => {
        const hasCheck = db.prepare('SELECT 1 FROM checks WHERE monitor_id=? AND at=?');
        const addCheck = db.prepare('INSERT INTO checks(monitor_id,at,ok,ms,message) VALUES(?,?,?,?,?)');
        for (const r of arr(b.checks, MAX_ROWS)) {
          const id = target(r?.[0]); const at = iso(r?.[1]);
          if (id === null || !at || at < from || at >= to || hasCheck.get(id, at)) continue;
          addCheck.run(id, at, r[2] ? 1 : 0, Number.isFinite(r[3]) ? Math.round(r[3]) : null, str(r[4], 500));
          n.checks++;
        }
        const hasEvent = db.prepare('SELECT 1 FROM monitor_events WHERE monitor_id=? AND at=? AND kind=?');
        const addEvent = db.prepare('INSERT INTO monitor_events(monitor_id,at,kind,message,notified) VALUES(?,?,?,?,?)');
        for (const r of arr(b.events, MAX_ROWS)) {
          const id = target(r?.[0]); const at = iso(r?.[1]); const kind = str(r?.[2], 20);
          if (id === null || !at || at < from || at > to || !/^[a-zA-Z]+$/.test(kind) || hasEvent.get(id, at, kind)) continue;
          addEvent.run(id, at, kind, str(r[3], 500), str(r[4], 200));
          n.events++;
        }
        const addHour = db.prepare(`INSERT INTO monitor_hourly(monitor_id,hour,ok,total,ms_sum,v_n,v_sum,v_min,v_max) VALUES(?,?,?,?,?,?,?,?,?)
          ON CONFLICT(monitor_id,hour) DO UPDATE SET ok=ok+excluded.ok, total=total+excluded.total, ms_sum=ms_sum+excluded.ms_sum, v_n=v_n+excluded.v_n,
            v_sum=v_sum+excluded.v_sum, v_min=CASE WHEN v_min IS NULL OR excluded.v_min < v_min THEN excluded.v_min ELSE v_min END,
            v_max=CASE WHEN v_max IS NULL OR excluded.v_max > v_max THEN excluded.v_max ELSE v_max END`);
        const num = (v) => (Number.isFinite(v) ? v : 0);
        const nul = (v) => (Number.isFinite(v) ? v : null);
        for (const r of arr(b.hourly, MAX_ROWS)) {
          const id = target(r?.[0]); const hour = str(r?.[1], 16);
          if (id === null || !/^\d{4}-\d{2}-\d{2}T\d{2}:00$/.test(hour) || hour < hourOf(from) || hour > hourOf(to)) continue;
          const ok = Math.max(0, Math.round(num(r[2]))); const total = Math.max(0, Math.round(num(r[3])));
          if (ok > total || total > 100000) continue;
          addHour.run(id, hour, ok, total, Math.max(0, num(r[4])), Math.max(0, Math.round(num(r[5]))), num(r[6]), nul(r[7]), nul(r[8]));
          n.hours++;
        }
      })();
      if (!rec) { rec = { pack, from, to, at: nowIso(), parts: [], of, checks: 0, events: 0, hours: 0, messages: 0, skipped: [] }; st.received = [rec, ...st.received].slice(0, 20); }
      rec.parts.push(part); rec.at = nowIso();
      rec.checks += n.checks; rec.events += n.events; rec.hours += n.hours; rec.messages = (rec.messages || 0) + n.messages;
      for (const x of skipped) if (!rec.skipped.includes(x) && rec.skipped.length < 20) rec.skipped.push(x);
      save();
      if (rec.parts.length === of) {
        log.info(`Failover: the standby handed back its data from ${from} to ${to} (${rec.checks} checks, ${rec.events} alarms)`);
        audit('failover.received', `${from} - ${to}`);
      }
      return { ok: true, ...n, skipped: [...skipped] };
    },
    /** The standby takes the messages after its last one (pages of at most 10000) */
    messagesFor(req) {
      masterAuth(req);
      if (!events) return { rows: [], maxId: 0 };
      return events.exportSince(Number(req.query?.after) || 0, Number(req.query?.limit) || 5000);
    },
    /** The standby was made master: this one keeps quiet from now on */
    yieldTo(req) {
      masterAuth(req);
      st.role = 'yielded';
      st.yielded = { at: nowIso(), ip: String(req.ip || '').slice(0, 64) };
      save();
      setRunning(false);
      log.warn(`Failover: ${st.yielded.ip} is the master now - this server keeps quiet (Settings → Failover)`);
      audit('failover.yielded', st.yielded.ip);
      return { ok: true };
    },
  };
}
