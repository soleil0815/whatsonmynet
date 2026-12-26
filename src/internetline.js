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
import { HttpError } from './lib/http.js';
import { log } from './lib/log.js';
import { fillDevice } from './devicefill.js';

export const LINE_PORT = 49000;
const EVERY_MS = 60 * 1000;
const TIMEOUT_MS = 5000;
const MAX_BYTES = 256 * 1024;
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

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
/** The text of the first element of this name (upper and lower case alike: the box writes some names either way) */
export function xmlText(xml, name) {
  const m = new RegExp(`<${name}(?:\\s[^>]{0,200})?>([^<]{0,500})</${name}>`, 'i').exec(xml);
  return m ? m[1].replace(/&(amp|lt|gt|quot|apos);/g, (_, e) => ENT[e]).trim() : '';
}
const number = (s) => (/^\d{1,20}$/.test(s) ? Number(s) : null);

/** Where the box has its services: { service type: path } - from its description, else where they have always been */
export function controlPaths(desc) {
  const out = { ...DEFAULT_PATH };
  for (const m of desc.matchAll(/<service>([\s\S]{0,2000}?)<\/service>/gi)) {
    const type = xmlText(m[1], 'serviceType');
    if (!(type in DEFAULT_PATH)) continue;
    const url = xmlText(m[1], 'controlURL');
    if (/^\/[A-Za-z0-9_./-]{1,200}$/.test(url) && !url.startsWith('//')) out[type] = url;
  }
  return out;
}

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
    x.ip ? { metric: 'lineIp', key: x.ip, name: x.ip, value: x.ip, unit: '', kind: 'state' } : null,
  ].filter(Boolean);
}

export function createInternetLine({ db }) {
  let reader = readLine;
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

  async function pollAll() {
    if (polling) return 0;
    polling = true;
    try {
      const ids = db.prepare('SELECT device_id FROM internet_line ORDER BY device_id').pluck().all();
      for (let i = 0; i < ids.length; i += 10) {
        await Promise.all(ids.slice(i, i + 10).map((id) => poll(id).catch((e) => log.warn(`Internet line of device ${id}: ${e.message}`))));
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
    disable: (id) => db.prepare('DELETE FROM internet_line WHERE device_id=?').run(id).changes > 0,
    setReaderForTests(fn) { reader = fn; },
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
