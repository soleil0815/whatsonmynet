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

/** The own web interface of the box as an entry of the list. descr: a word for the page and the message, not a text */
export const REMOTE = '@remote';
export const remoteAccess = (ip, r) => ({ proto: 'HTTPS', port: r.port, remote: '', client: ip, inner: r.port, open: r.on, descr: REMOTE });

/**
 * What one reading makes of the known ones. old: Map key → { open, since, open_last, told, was, … } as stored; list:
 * [{ key, place, target, open }]; quiet = the first reading, or no messages wanted. → [{ …f, since, open_last, told, was }]
 */
function judge(old, list, at, quiet) {
  return list.map((f) => {
    const o = old.get(f.key);
    const recent = !!o?.open_last && Date.parse(at) - Date.parse(o.open_last) < KNOWN_MS;
    const fresh = f.open && !recent;
    // the same port led somewhere else until now
    const before = fresh ? [...old.values()].find((r) => r.open && r.key !== f.key && r.place === f.place && r.target !== f.target) : null;
    return { ...f, since: o && !fresh ? o.since : at, open_last: f.open ? at : o?.open_last ?? null,
      // (alwaysTell: said even at the first reading - someone may have forgotten to switch it off)
      told: fresh ? (quiet && !f.alwaysTell ? 1 : 0) : o?.told ?? 1, was: fresh ? before?.target ?? '' : o?.was ?? '' };
  });
}
const longAgo = (at) => new Date(Date.parse(at) - KNOWN_MS).toISOString();
const placed = (f) => ({ ...f, place: [f.proto, f.port, f.remote].join('|'), target: `${f.client}:${f.inner}` });

/** What one reading gives into the table */
export function takeForwards(db, deviceId, list, at) {
  const a = db.prepare('SELECT forwards_at, forwards_notify FROM line_access WHERE device_id=?').get(deviceId);
  if (!a) return;
  db.transaction(() => {
    const old = new Map(db.prepare('SELECT * FROM port_forwards WHERE device_id=?').all(deviceId).map((r) => [r.key, placed(r)]));
    db.prepare('UPDATE port_forwards SET listed=0, open=0 WHERE device_id=?').run(deviceId);
    const put = db.prepare(`INSERT INTO port_forwards(device_id, key, proto, port, remote, client, inner, descr, listed, open, since, open_last, told, was) VALUES(?,?,?,?,?,?,?,?,1,?,?,?,?,?)
      ON CONFLICT(device_id, key) DO UPDATE SET descr=excluded.descr, listed=1, open=excluded.open, since=excluded.since, open_last=excluded.open_last, told=excluded.told, was=excluded.was`);
    for (const f of judge(old, list.map((x) => placed({ ...x, key: keyOf(x), alwaysTell: x.descr === REMOTE && !!a.forwards_notify })), at, !a.forwards_at || !a.forwards_notify)) {
      put.run(deviceId, f.key, f.proto, f.port, f.remote, f.client, f.inner, f.descr, f.open ? 1 : 0, f.since, f.open_last, f.told, f.was);
    }
    db.prepare('DELETE FROM port_forwards WHERE device_id=? AND listed=0 AND (open_last IS NULL OR open_last < ?)').run(deviceId, longAgo(at));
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

// ------------------------------------------------------------------------------------------------ OPNsense, pfSense
// The same for a firewall (a connection, firewall.js). Its rules know more than a box: an interface, port ranges and
// names (aliases), a source - so they are kept as text. A changed alias is not seen: its content is not in the rule.

/** What one reading of a firewall gives into the table: [{ iface, proto, port, source, client, inner, descr, open }] */
export function takeFirewallForwards(db, hostId, list, at) {
  const h = db.prepare('SELECT forwards_at, forwards_notify FROM proxmox_hosts WHERE id=?').get(hostId);
  if (!h) return;
  const shaped = new Map(list.map((f) => {
    const target = `${f.client}${f.inner ? `:${f.inner}` : ''}`; const place = [f.iface, f.proto, f.port].join('|');
    return [`${place}|${f.source}|${target}`, { ...f, key: `${place}|${f.source}|${target}`, place, target }];
  }));
  // the same rule twice, one of them switched off: open counts
  for (const f of list) if (f.open) { const k = [f.iface, f.proto, f.port, f.source, `${f.client}${f.inner ? `:${f.inner}` : ''}`].join('|'); shaped.get(k).open = true; }
  db.transaction(() => {
    const old = new Map(db.prepare('SELECT * FROM firewall_forwards WHERE host_id=?').all(hostId).map((r) => [r.key, r]));
    db.prepare('UPDATE firewall_forwards SET listed=0, open=0 WHERE host_id=?').run(hostId);
    const put = db.prepare(`INSERT INTO firewall_forwards(host_id, key, place, target, item, listed, open, since, open_last, told, was) VALUES(?,?,?,?,?,1,?,?,?,?,?)
      ON CONFLICT(host_id, key) DO UPDATE SET item=excluded.item, listed=1, open=excluded.open, since=excluded.since, open_last=excluded.open_last, told=excluded.told, was=excluded.was`);
    for (const f of judge(old, [...shaped.values()], at, !h.forwards_at || !h.forwards_notify)) {
      const { iface, proto, port, source, client, inner, descr } = f;
      put.run(hostId, f.key, f.place, f.target, JSON.stringify({ iface, proto, port, source, client, inner, descr }), f.open ? 1 : 0, f.since, f.open_last, f.told, f.was);
    }
    db.prepare('DELETE FROM firewall_forwards WHERE host_id=? AND listed=0 AND (open_last IS NULL OR open_last < ?)').run(hostId, longAgo(at));
    db.prepare('UPDATE proxmox_hosts SET forwards_at=? WHERE id=?').run(at, hostId);
  })();
}

const itemOf = (r) => { try { return JSON.parse(r.item) || {}; } catch { return {}; } };
const byPlace = (a, b) => String(a.iface).localeCompare(String(b.iface)) || String(a.port).localeCompare(String(b.port), undefined, { numeric: true });
/** The device of the inventory with this address - null when there is none, or more than one */
const deviceAt = (db, ip) => { const own = net.isIP(ip) ? db.prepare('SELECT id, name FROM devices WHERE ip=? LIMIT 2').all(ip) : []; return own.length === 1 ? own[0] : null; };

/** The forwards of a firewall as read last: { at, notify, list } - null: none read so far */
export function firewallForwardsOf(db, h) {
  if (!h.forwards_at) return null;
  const list = db.prepare('SELECT item, open, since FROM firewall_forwards WHERE host_id=? AND listed=1').all(h.id).map((r) => ({ ...itemOf(r), open: !!r.open, since: r.since })).sort(byPlace);
  return { at: h.forwards_at, notify: !!h.forwards_notify, list: list.map((f) => ({ ...f, device: deviceAt(db, f.client) })) };
}

export function setFirewallNotify(db, hostId, on) {
  if (!on) db.prepare('UPDATE firewall_forwards SET told=1 WHERE host_id=?').run(hostId);
  return db.prepare('UPDATE proxmox_hosts SET forwards_notify=? WHERE id=?').run(on ? 1 : 0, hostId).changes > 0;
}

/** Says what is new on a firewall - one message for all */
export async function tellFirewallForwards(db, channels, hostId) {
  const rows = db.prepare('SELECT * FROM firewall_forwards WHERE host_id=? AND told=0 AND open=1').all(hostId);
  const name = db.prepare('SELECT name FROM proxmox_hosts WHERE id=?').pluck().get(hostId);
  if (!rows.length || !name) return 0;
  const news = rows.map((r) => ({ ...itemOf(r), was: r.was })).sort(byPlace);
  const reached = await channels.notifyIds([], { kind: 'portForward', firewall: true, box: name, at: new Date().toISOString(), forwards: news.map((f) => ({ ...f, name: deviceAt(db, f.client)?.name || '' })) });
  log.warn(`Firewall ${name}: ${news.length} new port forward(s): ${news.slice(0, 5).map((f) => `${f.iface} ${f.proto} ${f.port || 'any'} -> ${f.client}`).join(', ')}${reached.length ? '' : ' - nobody reached'}`);
  if (reached.length) for (const r of rows) db.prepare('UPDATE firewall_forwards SET told=1 WHERE host_id=? AND key=?').run(hostId, r.key);
  return news.length;
}
