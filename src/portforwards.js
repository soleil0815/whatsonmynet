// The port forwards of a FRITZ!Box: ways from the internet into the network. The box lists them for its user (tr064.js) -
// also those a device opened by itself. A new one is reported once, whoever made it; the ones that are there at the
// first reading count as known.
//
// - What was open in the last 30 days is no news when it comes back (a console opens its port anew every evening).
// - Switched off in the box = listed, but not open. Switched on for the first time = news.
// - Nobody reached (mail server down): said again with the next reading.
import net from 'node:net';
import { log } from './lib/log.js';

const KNOWN_MS = 30 * 24 * 3600 * 1000;
const parse = (s) => { try { return JSON.parse(s) || []; } catch { return []; } };
const keyOf = (f) => [f.proto, f.port, f.remote, f.client, f.inner].join('|');
const byAddress = (a, b) => a.port - b.port || a.proto.localeCompare(b.proto) || a.client.localeCompare(b.client);

/** One entry as the box gives it (texts) → checked; null = nothing usable */
export function cleanForward({ remote, port, proto, inner, client, enabled, descr }) {
  const num = (s) => (/^\d{1,5}$/.test(s) && Number(s) <= 65535 ? Number(s) : null);
  const p = num(port); const i = num(inner);
  if (p === null || i === null || !net.isIP(client)) return null;
  return { proto: /^(tcp|udp)$/i.test(proto) ? proto.toUpperCase() : 'IP', port: p, remote: net.isIP(remote) && remote !== '0.0.0.0' ? remote : '',
    client, inner: i, open: enabled === '1', descr: String(descr || '').replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, 100) };
}

/** What one reading gives into the table */
export function takeForwards(db, deviceId, list, at) {
  const a = db.prepare('SELECT forwards_at, forwards_notify FROM line_access WHERE device_id=?').get(deviceId);
  if (!a) return;
  const quiet = !a.forwards_at || !a.forwards_notify;
  db.transaction(() => {
    const old = new Map(db.prepare('SELECT * FROM port_forwards WHERE device_id=?').all(deviceId).map((r) => [r.key, r]));
    db.prepare('UPDATE port_forwards SET listed=0, open=0 WHERE device_id=?').run(deviceId);
    const put = db.prepare(`INSERT INTO port_forwards(device_id, key, proto, port, remote, client, inner, descr, listed, open, since, open_last, told, was) VALUES(?,?,?,?,?,?,?,?,1,?,?,?,?,?)
      ON CONFLICT(device_id, key) DO UPDATE SET descr=excluded.descr, listed=1, open=excluded.open, since=excluded.since, open_last=excluded.open_last, told=excluded.told, was=excluded.was`);
    for (const f of list) {
      const key = keyOf(f); const o = old.get(key);
      const recent = !!o?.open_last && Date.parse(at) - Date.parse(o.open_last) < KNOWN_MS;
      const fresh = f.open && !recent;
      // the same port led somewhere else until now
      const before = fresh ? [...old.values()].find((r) => r.open && r.key !== key && r.proto === f.proto && r.port === f.port && r.remote === f.remote) : null;
      put.run(deviceId, key, f.proto, f.port, f.remote, f.client, f.inner, f.descr, f.open ? 1 : 0, o && !fresh ? o.since : at, f.open ? at : o?.open_last ?? null,
        fresh ? (quiet ? 1 : 0) : o?.told ?? 1, fresh ? (before ? `${before.client}:${before.inner}` : '') : o?.was ?? '');
    }
    db.prepare('DELETE FROM port_forwards WHERE device_id=? AND listed=0 AND (open_last IS NULL OR open_last < ?)').run(deviceId, new Date(Date.parse(at) - KNOWN_MS).toISOString());
    db.prepare('UPDATE line_access SET forwards_at=? WHERE device_id=?').run(at, deviceId);
  })();
}

/** The forwards the box lists now: { at, notify, list } - at null: the box gave none so far */
export function forwardsOf(db, deviceId) {
  const a = db.prepare('SELECT forwards_at, forwards_notify FROM line_access WHERE device_id=?').get(deviceId);
  if (!a) return null;
  const list = db.prepare('SELECT proto, port, remote, client, inner, descr, open, since FROM port_forwards WHERE device_id=? AND listed=1').all(deviceId).sort(byAddress);
  return { at: a.forwards_at, notify: !!a.forwards_notify, list: list.map((f) => ({ ...f, open: !!f.open })) };
}

export function setForwardsNotify(db, deviceId, on) {
  // (switched off: what is still waiting to be said is dropped, not said later)
  if (!on) db.prepare('UPDATE port_forwards SET told=1 WHERE device_id=?').run(deviceId);
  return db.prepare('UPDATE line_access SET forwards_notify=? WHERE device_id=?').run(on ? 1 : 0, deviceId).changes > 0;
}

export const dropForwards = (db, deviceId) => db.prepare('DELETE FROM port_forwards WHERE device_id=?').run(deviceId);

/** Says what is new and not said yet - one message for all of a box */
export async function tellForwards(db, channels, deviceId) {
  const news = db.prepare('SELECT * FROM port_forwards WHERE device_id=? AND told=0 AND open=1').all(deviceId).sort(byAddress);
  const box = db.prepare('SELECT d.name, a.hosts FROM devices d JOIN line_access a ON a.device_id=d.id WHERE d.id=?').get(deviceId);
  if (!news.length || !box) return 0;
  const hosts = parse(box.hosts);
  const nameOf = (ip) => { const own = db.prepare('SELECT name FROM devices WHERE ip=? LIMIT 2').pluck().all(ip); return (own.length === 1 && own[0]) || hosts.find((h) => h.ip === ip)?.name || ''; };
  const reached = await channels.notifyIds([], { kind: 'portForward', box: box.name, at: new Date().toISOString(),
    forwards: news.map((f) => ({ proto: f.proto, port: f.port, client: f.client, inner: f.inner, name: nameOf(f.client), descr: f.descr, was: f.was })) });
  log.warn(`FRITZ!Box ${box.name}: ${news.length} new port forward(s): ${news.slice(0, 5).map((f) => `${f.proto} ${f.port} -> ${f.client}:${f.inner}`).join(', ')}${reached.length ? '' : ' - nobody reached'}`);
  if (reached.length) for (const f of news) db.prepare('UPDATE port_forwards SET told=1 WHERE device_id=? AND key=?').run(deviceId, f.key);
  return news.length;
}
