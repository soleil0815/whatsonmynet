// The internet line of a FRITZ!Box, read over UPnP (IGD) - read-only and without a password: connected or not and since
// when, public address, speed of the line, traffic. Only for devices where someone switched it on (a row in the table
// internet_line = switched on). The box has to have "Transmit status information over UPnP" on.
//
//   GET  http://<box>:49000/igddesc.xml                     what the box is and where its services are
//   POST …/WANIPConn1    GetStatusInfo, GetExternalIPAddress, X_AVM_DE_GetExternalIPv6Address
//   POST …/WANCommonIFC1 GetCommonLinkProperties, GetAddonInfos
//   GET  http://<box>:49000/tr64desc.xml                    version of FRITZ!OS (optional, now and then)
//
// Everything the box answers is data from outside: limited in size, picked by name, checked, never followed elsewhere
// (only the path of an address in its description is used, always on the box itself).
import http from 'node:http';
import net from 'node:net';
import crypto from 'node:crypto';
import { HttpError, line } from './lib/http.js';
import { log } from './lib/log.js';
import { encrypt, decrypt } from './lib/crypto.js';
import { xmlText, servicePaths } from './lib/upnpxml.js';
import { fillDevice } from './devicefill.js';
import { learnMacs } from './boxhosts.js';
import { takeForwards, forwardsOf, tellForwards, setForwardsNotify, dropForwards } from './portforwards.js';
import { newEntries, asMessage } from './boxlog.js';
import { boxCertificate, readBox, usableHostName } from './tr064.js';

export const LINE_PORT = 49000;
const EVERY_MS = 60 * 1000;
const TIMEOUT_MS = 5000;
const MAX_BYTES = 256 * 1024;
// with an access of its own (tr064.js): every 15 minutes; after a refused sign-in only every 6 hours - the box counts
// failed ones, blocks for a while and writes them into its log
const ACCESS_EVERY_MS = 15 * 60 * 1000;
const ACCESS_REFUSED_MS = 6 * 3600 * 1000;
const OS_EVERY_MS = 6 * 3600 * 1000;
const parse = (s) => { try { return JSON.parse(s) || {}; } catch { return {}; } };

const WANIP = 'urn:schemas-upnp-org:service:WANIPConnection:1';
const WANCOMMON = 'urn:schemas-upnp-org:service:WANCommonInterfaceConfig:1';
const DEFAULT_PATH = { [WANIP]: '/igdupnp/control/WANIPConn1', [WANCOMMON]: '/igdupnp/control/WANCommonIFC1' };

function request(ip, port, path, { method = 'GET', headers = {}, body = '' } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: ip, port, path, method, headers: { ...headers, ...(body ? { 'Content-Length': Buffer.byteLength(body) } : {}), Connection: 'close' }, agent: false }, (res) => {
      const parts = []; let size = 0;
      res.on('data', (c) => { size += c.length; if (size > MAX_BYTES) { req.destroy(new Error('answer too large')); return; } parts.push(c); });
      res.on('end', () => (res.statusCode === 200 ? resolve(Buffer.concat(parts).toString('utf8')) : reject(new Error(`status ${res.statusCode}`))));
      res.on('error', reject);
    });
    // for the whole request, not only for silence
    const timer = setTimeout(() => req.destroy(new Error('timeout')), TIMEOUT_MS);
    req.on('close', () => clearTimeout(timer));
    req.on('error', reject);
    req.end(body);
  });
}

const number = (s) => (/^\d{1,20}$/.test(s) ? Number(s) : null);

export const controlPaths = (desc) => servicePaths(desc, DEFAULT_PATH);

const publicIp = (s) => (net.isIP(s) && s !== '0.0.0.0' && s !== '::' ? s : '');

/** One reading of the line; throws when the box does not answer UPnP */
export async function readLine(ip, { port = LINE_PORT, withOs = true } = {}) {
  const desc = await request(ip, port, '/igddesc.xml');
  const paths = controlPaths(desc);
  const soap = async (type, action) => request(ip, port, paths[type], { method: 'POST',
    headers: { 'Content-Type': 'text/xml; charset="utf-8"', SOAPAction: `"${type}#${action}"` },
    body: `<?xml version="1.0" encoding="utf-8"?><s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" s:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/"><s:Body><u:${action} xmlns:u="${type}"/></s:Body></s:Envelope>` });
  const maybe = (p) => p.catch(() => '');
  // the state must be there; the rest may be missing (older box, other kind of line)
  const state = await soap(WANIP, 'GetStatusInfo');
  const raw = xmlText(state, 'NewConnectionStatus');
  if (!raw) throw new Error('no connection state');
  const link = await maybe(soap(WANCOMMON, 'GetCommonLinkProperties'));
  const add = await maybe(soap(WANCOMMON, 'GetAddonInfos'));
  const v4 = await maybe(soap(WANIP, 'GetExternalIPAddress'));
  const v6 = await maybe(soap(WANIP, 'X_AVM_DE_GetExternalIPv6Address'));
  const status = /^connected$/i.test(raw) ? 'connected' : /^(connecting|authenticating|pendingdisconnect)$/i.test(raw) ? 'connecting' : 'disconnected';
  const mbit = (v) => { const n = number(v); return n ? Math.round(n / 1e5) / 10 : null; };
  const out = { status, uptime: status === 'connected' ? number(xmlText(state, 'NewUptime')) : null,
    ip: status === 'connected' ? publicIp(xmlText(v4, 'NewExternalIPAddress')) : '', ip6: status === 'connected' ? publicIp(xmlText(v6, 'NewExternalIPv6Address')) : '',
    access: xmlText(link, 'NewWANAccessType').slice(0, 30), physical: xmlText(link, 'NewPhysicalLinkStatus').toLowerCase().slice(0, 20),
    down: mbit(xmlText(link, 'NewLayer1DownstreamMaxBitRate')), up: mbit(xmlText(link, 'NewLayer1UpstreamMaxBitRate')),
    // bytes per second right now, and counters (64 bit from FRITZ!OS 6.80 on) for the average between two readings
    rateIn: number(xmlText(add, 'NewByteReceiveRate')), rateOut: number(xmlText(add, 'NewByteSendRate')),
    bytesIn: number(xmlText(add, 'NewX_AVM_DE_TotalBytesReceived64')), bytesOut: number(xmlText(add, 'NewX_AVM_DE_TotalBytesSent64')),
    model: xmlText(desc, 'modelName').slice(0, 100) };
  if (withOs) {
    // "154.08.02" = FRITZ!OS 8.02
    const m = /<Display>\s*\d+\.(\d+)\.(\d+)/i.exec(await maybe(request(ip, port, '/tr64desc.xml')));
    if (m) out.os = `FRITZ!OS ${Number(m[1])}.${m[2]}`;
  }
  return out;
}

/** Traffic in bit/s: the average since the reading before (counters), else what the box says for this moment */
export function lineRates(prev, prevAt, next, at) {
  const s = (Date.parse(at) - Date.parse(prevAt || 0)) / 1000;
  for (const [bytes, rate, bps, max] of [['bytesIn', 'rateIn', 'inBps', 'down'], ['bytesOut', 'rateOut', 'outBps', 'up']]) {
    const a = prev?.[bytes]; const b = next[bytes];
    // (a counter that went back = the box was restarted; a long gap = no average of it)
    const avg = Number.isFinite(a) && Number.isFinite(b) && b >= a && s >= 10 && s <= 900 ? ((b - a) * 8) / s : null;
    const v = avg ?? (Number.isFinite(next[rate]) ? next[rate] * 8 : null);
    next[bps] = v === null ? null : Math.round(v);
    next[bps.replace('Bps', 'Pct')] = v === null || !next[max] ? null : Math.min(100, Math.round((v / (next[max] * 1e6)) * 1000) / 10);
  }
  return next;
}

/** The stored line of a device: { at, ok, error, data } - null when it is not watched */
export function lineOf(db, deviceId) {
  const r = db.prepare('SELECT at, ok, error, data FROM internet_line WHERE device_id=?').get(deviceId);
  return r ? { at: r.at, ok: !!r.ok, error: r.error, data: parse(r.data) } : null;
}

/** The access (TR-064) of a box and what it read last, without the password - null when there is none */
export function accessOf(db, deviceId) {
  const r = db.prepare('SELECT user, cert_id, at, ok, error, data, hosts, log_on FROM line_access WHERE device_id=?').get(deviceId);
  if (!r) return null;
  let hosts = []; try { hosts = JSON.parse(r.hosts) || []; } catch { /* none */ }
  return { user: r.user, cert: r.cert_id, at: r.at, ok: !!r.ok, error: r.error, data: parse(r.data), hosts, forwards: forwardsOf(db, deviceId), log: !!r.log_on };
}
/** Values that need the access */
export const ACCESS_METRICS = ['lineMarginDown', 'lineMarginUp', 'lineAttDown', 'lineAttUp', 'lineUpdate'];

/** What a sensor can watch on the line */
export function lineMetrics(db, deviceId) {
  const x = lineOf(db, deviceId)?.data;
  if (!x?.status) return [];
  const num = (metric, value, unit, op, threshold) => ({ metric, key: '', name: '', value, unit, kind: 'number', op, threshold });
  return [
    { metric: 'lineState', key: '', name: '', value: x.status, unit: '', kind: 'state' },
    // slower than today (80 %): a bad line, another profile of the provider
    x.down ? num('lineSyncDown', x.down, 'Mbit/s', 'lt', Math.round(x.down * 0.8)) : null,
    x.up ? num('lineSyncUp', x.up, 'Mbit/s', 'lt', Math.round(x.up * 0.8)) : null,
    Number.isFinite(x.inPct) ? num('lineLoadDown', x.inPct, '%', 'ge', 90) : null,
    Number.isFinite(x.outPct) ? num('lineLoadUp', x.outPct, '%', 'ge', 90) : null,
    // for a fixed address: the one of today is the expected one (the key)
    ...accessMetrics(accessOf(db, deviceId)?.data, num),
    x.ip ? { metric: 'lineIp', key: x.ip, name: x.ip, value: x.ip, unit: '', kind: 'state' } : null,
  ].filter(Boolean);
}

function accessMetrics(a, num) {
  const d = a?.dsl;
  // the reserve above the noise: well under the one of today; VDSL runs with about 6 dB
  const reserve = (v) => Math.max(1, Math.min(4, Math.floor(v - 2)));
  return [
    d?.marginDown ? num('lineMarginDown', d.marginDown, 'dB', 'lt', reserve(d.marginDown)) : null,
    d?.marginUp ? num('lineMarginUp', d.marginUp, 'dB', 'lt', reserve(d.marginUp)) : null,
    d?.attDown ? num('lineAttDown', d.attDown, 'dB', 'ge', Math.ceil(d.attDown + 3)) : null,
    d?.attUp ? num('lineAttUp', d.attUp, 'dB', 'ge', Math.ceil(d.attUp + 3)) : null,
    typeof a?.update === 'boolean' ? { metric: 'lineUpdate', key: '', name: '', value: a.update ? 'available' : 'none', unit: '', kind: 'state' } : null,
  ];
}

export function createInternetLine({ db, channels = null, message = null }) {
  let reader = readLine;
  let box = { certificate: boxCertificate, read: readBox };
  let timer = null;
  let polling = false;
  const row = (id) => db.prepare('SELECT * FROM internet_line WHERE device_id=?').get(id);
  // (only an existing row: switched off while the box was being asked stays off)
  const store = db.prepare('UPDATE internet_line SET at=?, ok=?, error=?, data=CASE WHEN ? THEN ? ELSE data END WHERE device_id=?');

  /** One reading of a watched line into the table */
  async function poll(id) {
    const d = db.prepare('SELECT id, name, ip FROM devices WHERE id=?').get(id);
    const old = row(id);
    if (!d || !old) return null;
    const before = parse(old.data);
    const osDue = !before.osAt || Date.now() - Date.parse(before.osAt) > OS_EVERY_MS;
    let data = null; let error = '';
    if (!d.ip) error = 'noIp';
    else try { data = await reader(d.ip, { withOs: osDue }); } catch (e) { error = 'upnp'; log.debug?.(`Internet line ${d.name}: ${e.message}`); }
    const at = new Date().toISOString();
    if (data) {
      lineRates(old.ok ? before : null, old.at, data, at);
      data.osAt = osDue ? at : before.osAt;
      data.os ||= before.os;
    }
    store.run(at, data ? 1 : 0, error, data ? 1 : 0, JSON.stringify(data || {}), id);
    if (data && osDue) fillDevice(db, id, { model: data.model, os: data.os }, 'UPnP');
    return lineOf(db, id);
  }

  /** What one reading with the access gives into the tables and the inventory */
  function takeBox(id, data, at) {
    const { hosts, serial, forwards, log: entries, ...rest } = data;
    db.prepare("UPDATE line_access SET at=?, ok=1, error='', data=?, hosts=CASE WHEN ? THEN ? ELSE hosts END WHERE device_id=?")
      .run(at, JSON.stringify(rest), hosts ? 1 : 0, JSON.stringify(hosts || []), id);
    fillDevice(db, id, { model: data.model, os: data.os, serial }, 'FRITZ!Box');
    if (forwards) takeForwards(db, id, forwards, at);
    if (entries) takeLog(id, entries);
    if (!hosts) return;
    // names for devices of the inventory that have none yet; one that is there stays. Not for a mere hint by address
    const nameless = db.prepare("SELECT 1 FROM devices WHERE id=? AND hostname='' AND id<>?");
    learnMacs(db, id, hosts).forEach((m, i) => {
      if (['mac', 'more'].includes(m?.how) && usableHostName(hosts[i].host) && nameless.get(m.id, id)) fillDevice(db, m.id, { hostname: hosts[i].host }, 'FRITZ!Box');
    });
  }

  /** New entries of the event log of the box → messages */
  function takeLog(id, entries) {
    const a = db.prepare('SELECT a.user, a.log_on, a.log_state, d.ip, d.name FROM line_access a JOIN devices d ON d.id=a.device_id WHERE a.device_id=?').get(id);
    if (!a?.log_on) return;
    const { state, news } = newEntries(entries, a.log_state ? parse(a.log_state) : null, a.user);
    db.prepare('UPDATE line_access SET log_state=? WHERE device_id=?').run(JSON.stringify(state), id);
    if (message && a.ip) for (const e of news) message(a.ip, asMessage(e, a.name));
  }
  const wantsLog = (id) => !!db.prepare('SELECT log_on FROM line_access WHERE device_id=?').pluck().get(id);

  const accessBusy = new Set();
  /** One reading with the access of the box, if it has one and it is due */
  async function pollAccess(id, { force = false } = {}) {
    const a = db.prepare('SELECT a.*, d.ip, d.name FROM line_access a JOIN devices d ON d.id=a.device_id WHERE a.device_id=?').get(id);
    if (!a || !a.ip || accessBusy.has(id)) return;
    const every = !a.ok && ['auth', 'cert'].includes(a.error) ? ACCESS_REFUSED_MS : ACCESS_EVERY_MS;
    // (a little less than the interval: the round of a minute is never on the dot)
    if (!force && a.at && Date.now() - Date.parse(a.at) < every - 5000) return;
    accessBusy.add(id);
    try {
      let data = null; let error = '';
      try { data = await box.read({ ip: a.ip, user: a.user, password: decrypt(a.secret), cert: a.cert, withLog: !!a.log_on }); } catch (e) { error = e.reason || 'tr064'; log.debug?.(`FRITZ!Box ${a.name}: ${e.message}`); }
      const at = new Date().toISOString();
      // the access was changed or removed meanwhile: this answer belongs to the old one
      const now = db.prepare('SELECT user, secret FROM line_access WHERE device_id=?').get(id);
      if (!now || now.user !== a.user || now.secret !== a.secret) return;
      if (data) {
        takeBox(id, data, at);
        if (channels) await tellForwards(db, channels, id);
      } else {
        db.prepare('UPDATE line_access SET at=?, ok=0, error=? WHERE device_id=?').run(at, error, id);
        if (a.ok) log.warn(`FRITZ!Box ${a.name}: no values with its user (${error})`);
      }
    } finally { accessBusy.delete(id); }
  }

  async function pollAll() {
    if (polling) return 0;
    polling = true;
    try {
      const ids = db.prepare('SELECT device_id FROM internet_line ORDER BY device_id').pluck().all();
      for (let i = 0; i < ids.length; i += 10) {
        await Promise.all(ids.slice(i, i + 10).map((id) => poll(id).then(() => pollAccess(id)).catch((e) => log.warn(`Internet line of device ${id}: ${e.message}`))));
      }
      return ids.length;
    } finally { polling = false; }
  }

  return {
    poll,
    pollAll,
    of: (id) => lineOf(db, id),
    /** Switches it on - only when the box answers (else the reason, and nothing is kept) */
    async enable(id) {
      const d = db.prepare('SELECT id, name, ip FROM devices WHERE id=?').get(id);
      if (!d) throw new HttpError(404, 'err.notFound');
      if (!d.ip) throw new HttpError(400, 'err.noIp');
      try { await reader(d.ip, { withOs: false }); } catch (e) { log.info(`Internet line ${d.name}: no answer over UPnP (${e.message})`); throw new HttpError(502, 'err.lineUpnp'); }
      db.prepare("INSERT OR IGNORE INTO internet_line(device_id, at, ok, error, data) VALUES(?, NULL, 0, '', '{}')").run(id);
      return poll(id);
    },
    disable(id) {
      dropForwards(db, id);
      db.prepare('DELETE FROM line_access WHERE device_id=?').run(id);
      return db.prepare('DELETE FROM internet_line WHERE device_id=?').run(id).changes > 0;
    },
    pollAccess,
    access: (id) => accessOf(db, id),
    /** Keeps an access - only one the box accepts. An empty password keeps the stored one, for the same user and box */
    async setAccess(id, input) {
      const d = db.prepare('SELECT id, name, ip FROM devices WHERE id=?').get(id);
      if (!d || !row(id)) throw new HttpError(404, 'err.notFound');
      if (!d.ip) throw new HttpError(400, 'err.noIp');
      const user = line(input?.user, 64).trim();
      if (!user) throw new HttpError(400, 'err.lineUser', undefined, 'user');
      const typed = typeof input?.password === 'string' ? input.password.slice(0, 256) : '';
      const old = db.prepare('SELECT user, secret, cert FROM line_access WHERE device_id=?').get(id);
      let cert;
      try { cert = await box.certificate(d.ip); } catch (e) { log.info(`FRITZ!Box ${d.name}: ${e.message}`); throw new HttpError(502, 'err.line.tls'); }
      // the stored password goes only to the box it was entered for
      if (!typed && (!old || old.user !== user || old.cert !== cert)) throw new HttpError(400, 'err.linePassword', undefined, 'password');
      const password = typed || decrypt(old.secret);
      const withLog = typeof input?.log === 'boolean' ? input.log : old ? wantsLog(id) : true;
      let data;
      try { data = await box.read({ ip: d.ip, user, password, cert, withLog }); } catch (e) {
        log.info(`FRITZ!Box ${d.name}: access refused (${e.message})`);
        const why = ['auth', 'rights', 'cert', 'tls'].includes(e.reason) ? e.reason : 'tr064';
        throw new HttpError(why === 'auth' || why === 'rights' ? 400 : 502, `err.line.${why}`, undefined, why === 'auth' ? 'password' : undefined);
      }
      // (switched off while the box was being asked)
      if (!row(id)) throw new HttpError(404, 'err.notFound');
      const certId = new crypto.X509Certificate(cert).fingerprint256;
      db.prepare(`INSERT INTO line_access(device_id, user, secret, cert, cert_id) VALUES(?,?,?,?,?)
        ON CONFLICT(device_id) DO UPDATE SET user=excluded.user, secret=excluded.secret, cert=excluded.cert, cert_id=excluded.cert_id`).run(id, user, encrypt(password), cert, certId);
      // switched off, or another box: what was read before no longer counts
      if (!withLog || (old && old.cert !== cert)) db.prepare('UPDATE line_access SET log_state=NULL WHERE device_id=?').run(id);
      db.prepare('UPDATE line_access SET log_on=? WHERE device_id=?').run(withLog ? 1 : 0, id);
      takeBox(id, data, new Date().toISOString());
      // (does not hold up the answer: a mail server may take its time)
      if (channels) tellForwards(db, channels, id).catch((e) => log.warn(`FRITZ!Box ${d.name}: ${e.message}`));
      return accessOf(db, id);
    },
    setForwardsNotify: (id, on) => setForwardsNotify(db, id, on),
    removeAccess: (id) => dropForwards(db, id) && db.prepare('DELETE FROM line_access WHERE device_id=?').run(id).changes > 0,
    setReaderForTests(fn) { reader = fn; },
    setBoxForTests(b) { box = { ...box, ...b }; },
    start() {
      if (timer) return;
      const run = () => pollAll().catch((e) => log.warn(`Internet line: ${e.message}`));
      timer = setInterval(run, EVERY_MS);
      timer.unref();
      setTimeout(run, 10 * 1000).unref();
    },
    stop() { clearInterval(timer); timer = null; },
  };
}
