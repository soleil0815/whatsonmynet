// More values of a FRITZ!Box with a user of its own (TR-064): quality of the DSL line, version of FRITZ!OS and whether
// an update is there, the devices that are signed in to it, the port forwards, its own access from the
// internet, its event log. Read-only: only actions that begin with Get are ever asked.
//
// Always over TLS (port 49443). The box has a certificate it made itself: the one shown when the access is saved is
// kept, and from then on nothing is sent to any other. The sign-in is HTTP digest - the password itself is never sent.
import https from 'node:https';
import crypto from 'node:crypto';
import net from 'node:net';
import { normalizeMac } from './lib/net.js';
import { fetchTlsChain, toPem } from './auth/dccert.js';
import { xmlText, servicePaths } from './lib/upnpxml.js';
import { cleanForward, remoteAccess } from './portforwards.js';
import { parseBoxLog } from './boxlog.js';

export const TR064_PORT = 49443;
const TIMEOUT_MS = 8000;
const MAX_BYTES = 4 * 1024 * 1024;
const MAX_HOSTS = 1000;
const MAX_FORWARDS = 300;
const FORWARDS_MS = 30_000;
const svc = (name) => `urn:dslforum-org:service:${name}:1`;
const DEFAULT_PATHS = { [svc('DeviceInfo')]: '/upnp/control/deviceinfo', [svc('Hosts')]: '/upnp/control/hosts',
  [svc('WANDSLInterfaceConfig')]: '/upnp/control/wandslifconfig1', [svc('UserInterface')]: '/upnp/control/userif',
  [svc('WANPPPConnection')]: '/upnp/control/wanpppconn1', [svc('WANIPConnection')]: '/upnp/control/wanipconnection1',
  [svc('X_AVM-DE_RemoteAccess')]: '/upnp/control/x_remote' };

/** Error with a reason the page has words for: auth, rights, cert, tls, tr064 */
const reason = (code, message = code) => Object.assign(new Error(message), { reason: code });

/** The certificate the box shows now (PEM) */
export async function boxCertificate(ip, port = TR064_PORT) {
  let chain;
  try { chain = await fetchTlsChain({ host: ip, port }); } catch (e) { throw reason('tls', e.message); }
  if (!chain.certs?.[0]) throw reason('tls', 'no certificate');
  return toPem([chain.certs[0]]);
}

/** Fields of a WWW-Authenticate: Digest header: { realm, nonce, qop, algorithm, opaque } - or null */
export function digestChallenge(header) {
  if (!/^\s*digest\s/i.test(String(header || ''))) return null;
  const out = {};
  for (const m of String(header).slice(0, 2000).matchAll(/([a-z]+)=(?:"([^"]*)"|([^\s,"]+))/gi)) out[m[1].toLowerCase()] = m[2] ?? m[3];
  return out.nonce && out.realm !== undefined ? out : null;
}

/** The Authorization header for one request (RFC 7616; MD5 as the box asks for it, or SHA-256) */
export function digestHeader(c, { user, password, method, uri, nc, cnonce }) {
  const alg = String(c.algorithm || 'MD5').toUpperCase();
  const fn = { MD5: 'md5', 'SHA-256': 'sha256' }[alg];
  if (!fn) throw reason('tr064', `sign-in method ${alg} not supported`);
  const H = (s) => crypto.createHash(fn).update(s, 'utf8').digest('hex');
  const q = (s) => String(s).replace(/[\\"]/g, '\\$&');
  const ha1 = H(`${user}:${c.realm}:${password}`); const ha2 = H(`${method}:${uri}`);
  const qop = String(c.qop || '').split(',').map((s) => s.trim()).includes('auth');
  const count = nc.toString(16).padStart(8, '0');
  const response = qop ? H(`${ha1}:${c.nonce}:${count}:${cnonce}:auth:${ha2}`) : H(`${ha1}:${c.nonce}:${ha2}`);
  return `Digest username="${q(user)}", realm="${q(c.realm)}", nonce="${q(c.nonce)}", uri="${q(uri)}", response="${response}"${qop ? `, qop=auth, nc=${count}, cnonce="${cnonce}"` : ''}`
    + `${c.algorithm ? `, algorithm=${alg}` : ''}${c.opaque !== undefined ? `, opaque="${q(c.opaque)}"` : ''}`;
}

function session({ ip, port, user, password, cert }) {
  const pinned = new crypto.X509Certificate(cert).fingerprint256;
  // its own certificate is the only one trusted; the name in it does not matter, the certificate itself does
  const agent = new https.Agent({ keepAlive: true, maxSockets: 1, ca: [cert], allowPartialTrustChain: true, minVersion: 'TLSv1.2',
    checkServerIdentity: (_name, c) => (c?.fingerprint256 === pinned ? undefined : reason('cert', 'certificate changed')) });
  let challenge = null; let nc = 0;
  const once = (method, path, headers, body) => new Promise((resolve, reject) => {
    const req = https.request({ host: ip, port, path, method, agent, headers: { ...headers, ...(body ? { 'Content-Length': Buffer.byteLength(body) } : {}) } }, (res) => {
      const parts = []; let size = 0;
      res.on('data', (c) => { size += c.length; if (size > MAX_BYTES) { req.destroy(new Error('answer too large')); return; } parts.push(c); });
      res.on('end', () => resolve({ status: res.statusCode, auth: res.headers['www-authenticate'], text: Buffer.concat(parts).toString('utf8') }));
      res.on('error', reject);
    });
    const timer = setTimeout(() => req.destroy(new Error('timeout')), TIMEOUT_MS);
    req.on('close', () => clearTimeout(timer));
    req.on('error', (e) => reject(e.reason ? e : /SELF_SIGNED|UNABLE_TO|CERT_/.test(e.code || '') ? reason('cert', 'certificate changed') : reason('tls', e.message)));
    req.end(body);
  });
  async function call(method, path, headers = {}, body = '') {
    const auth = () => (challenge ? { Authorization: digestHeader(challenge, { user, password, method, uri: path, nc: ++nc, cnonce: crypto.randomBytes(8).toString('hex') }) } : {});
    let r = await once(method, path, { ...headers, ...auth() }, body);
    // the first 401 brings the challenge; a used-up one ("stale") is replaced once - a second no means: wrong user or password
    if (r.status === 401) {
      const c = digestChallenge(r.auth);
      if (!c) throw reason('auth', 'sign-in refused');
      challenge = c; nc = 0;
      r = await once(method, path, { ...headers, ...auth() }, body);
      if (r.status === 401) throw reason('auth', 'sign-in refused');
    }
    return r;
  }
  return {
    get: (path) => call('GET', path),
    async action(paths, type, name, args = {}) {
      if (!/^(X_AVM-DE_)?Get[A-Za-z]+$/.test(name)) throw new Error(`only reading: ${name}`);
      const given = Object.entries(args).map(([k, v]) => `<${k}>${Number(v)}</${k}>`).join('');
      const r = await call('POST', paths[type], { 'Content-Type': 'text/xml; charset="utf-8"', SOAPAction: `"${type}#${name}"` },
        `<?xml version="1.0" encoding="utf-8"?><s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" s:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/"><s:Body><u:${name} xmlns:u="${type}">${given}</u:${name}></s:Body></s:Envelope>`);
      if (r.status === 200) return r.text;
      if (xmlText(r.text, 'errorCode') === '606' || r.status === 403) throw reason('rights', `${name}: not authorized`);
      throw reason('tr064', `${name}: status ${r.status}`);
    },
    close: () => agent.destroy(),
  };
}

const int = (s) => (/^-?\d{1,10}$/.test(s) ? Number(s) : null);
/** Tenths of a dB → dB; 0 and less = the box knows no value */
const dB = (s) => { const n = int(s); return n > 0 ? n / 10 : null; };
const mbit = (s) => { const n = int(s); return n > 0 ? Math.round(n / 100) / 10 : null; };

/** The list of devices the box keeps: [{ mac, ip, name, host, active, link, guest }] - without entries that are nothing */
export function parseHosts(xml) {
  const out = [];
  for (const m of xml.matchAll(/<Item>([\s\S]{0,6000}?)<\/Item>/gi)) {
    if (out.length >= MAX_HOSTS) break;
    const f = (k) => xmlText(m[1], k);
    const mac = normalizeMac(f('MACAddress')) || null;
    const ip = net.isIP(f('IPAddress')) ? f('IPAddress') : '';
    if (!mac && !ip) continue;
    const host = f('HostName').slice(0, 100);
    const type = f('InterfaceType');
    out.push({ mac, ip, host, name: f('X_AVM-DE_FriendlyName').slice(0, 100) || host, active: f('Active') === '1',
      link: /802\.?11/.test(type) ? 'wlan' : /ethernet/i.test(type) ? 'lan' : /homeplug/i.test(type) ? 'powerline' : '', guest: f('X_AVM-DE_Guest') === '1' });
  }
  return out;
}

/** A name the network can use - not the one the box makes up for a device without a name (PC-10-0-10-21) */
export const usableHostName = (s) => /^[A-Za-z0-9][A-Za-z0-9_.-]{0,62}$/.test(s || '') && !/^PC-\d{1,3}(-\d{1,3}){3}$/i.test(s) && !net.isIP(s);

/** "154.08.02" → "8.02" (the first number is the model) */
const osVersion = (s) => { const v = /^\d+\.(\d+)\.(\d+)/.exec(s); return v ? `${Number(v[1])}.${v[2]}` : ''; };

/**
 * The port forwards, one by one as the interface has it - complete or null: a list with holes would make known ones look
 * new next time. PPP is the usual way in (DSL), IP the one of cable and of a box behind another router.
 */
async function readForwards(s, paths, missing) {
  const out = new Map(); let answered = false; let refused = false;
  const until = Date.now() + FORWARDS_MS;
  for (const type of ['WANPPPConnection', 'WANIPConnection'].map(svc)) {
    let n;
    try { n = int(xmlText(await s.action(paths, type, 'GetPortMappingNumberOfEntries'), 'NewPortMappingNumberOfEntries')); } catch (e) {
      if (e.reason === 'rights') { refused = true; continue; }
      if (e.reason === 'tr064') continue;
      return null;
    }
    if (n === null) continue;
    answered = true;
    for (let i = 0; i < Math.min(n, MAX_FORWARDS); i++) {
      if (Date.now() > until) return null;
      let x;
      try { x = await s.action(paths, type, 'GetGenericPortMappingEntry', { NewPortMappingIndex: i }); } catch { return null; }
      const f = (k) => xmlText(x, `New${k}`);
      const e = cleanForward({ remote: f('RemoteHost'), port: f('ExternalPort'), proto: f('Protocol'), inner: f('InternalPort'), client: f('InternalClient'), enabled: f('Enabled'), descr: f('PortMappingDescription') });
      if (e) out.set([e.proto, e.port, e.remote, e.client, e.inner].join('|'), e);
    }
  }
  if (!answered && refused) missing.push('Forwards');
  return answered ? [...out.values()] : null;
}

/** One reading with the access: { model, serial, os, update, updateVersion, dsl, hosts, forwards, remote, log, missing } */
export async function readBox({ ip, port = TR064_PORT, user, password, cert, withLog = false }) {
  const s = session({ ip, port, user, password, cert });
  try {
    const desc = await s.get('/tr64desc.xml');
    if (desc.status !== 200) throw reason('tr064', `status ${desc.status}`);
    const paths = servicePaths(desc.text, DEFAULT_PATHS);
    // this one needs the sign-in: a wrong password ends here, after a single attempt
    const info = await s.action(paths, svc('DeviceInfo'), 'GetInfo');
    const missing = [];
    // the rest may be missing (cable, fibre: no DSL) or refused (rights of the user)
    const maybe = async (type, name) => {
      try { return await s.action(paths, svc(type), name); } catch (e) {
        if (['cert', 'tls', 'auth'].includes(e.reason)) throw e;
        if (e.reason === 'rights') missing.push(type);
        return '';
      }
    };
    const ui = await maybe('UserInterface', 'GetInfo');
    const dsl = await maybe('WANDSLInterfaceConfig', 'GetInfo');
    const list = await maybe('Hosts', 'X_AVM-DE_GetHostListPath');
    const path = xmlText(list, 'NewX_AVM-DE_HostListPath');
    let hosts = null;
    // (a path on the box itself, nothing else)
    if (/^\/[\w./?=&%~-]{1,300}$/.test(path) && !path.startsWith('//')) {
      const r = await s.get(path);
      if (r.status === 200) hosts = parseHosts(r.text);
    }
    // the web interface of the box itself, opened to the internet (Internet → Permit Access → FRITZ!Box Services)
    const ra = await maybe('X_AVM-DE_RemoteAccess', 'GetInfo');
    const on = xmlText(ra, 'NewEnabled');
    const remote = on === '' ? null : { on: on === '1', port: int(xmlText(ra, 'NewPort')) || 443 };
    let log = null;
    if (withLog) {
      const at = xmlText(await maybe('DeviceInfo', 'X_AVM-DE_GetDeviceLogPath'), 'NewDeviceLogPath');
      if (/^\/[\w./?=&%~-]{1,300}$/.test(at) && !at.startsWith('//')) {
        const r = await s.get(at);
        if (r.status === 200) log = parseBoxLog(r.text);
      }
    }
    const forwards = await readForwards(s, paths, missing);
    // listed with the forwards: it is a way in as well
    if (forwards && remote) forwards.push(remoteAccess(ip, remote));
    const os = osVersion(xmlText(info, 'NewSoftwareVersion'));
    const up = xmlText(ui, 'NewUpgradeAvailable');
    const isUp = /^up$/i.test(xmlText(dsl, 'NewStatus'));
    return { model: xmlText(info, 'NewModelName').slice(0, 100), serial: xmlText(info, 'NewSerialNumber').slice(0, 60), os: os ? `FRITZ!OS ${os}` : '',
      update: up === '' ? null : up === '1', updateVersion: osVersion(xmlText(ui, 'NewX_AVM-DE_Version')),
      dsl: isUp ? { marginDown: dB(xmlText(dsl, 'NewDownstreamNoiseMargin')), marginUp: dB(xmlText(dsl, 'NewUpstreamNoiseMargin')),
        attDown: dB(xmlText(dsl, 'NewDownstreamAttenuation')), attUp: dB(xmlText(dsl, 'NewUpstreamAttenuation')),
        maxDown: mbit(xmlText(dsl, 'NewDownstreamMaxRate')), maxUp: mbit(xmlText(dsl, 'NewUpstreamMaxRate')) } : null,
      hosts, forwards, remote, log, missing };
  } finally { s.close(); }
}
