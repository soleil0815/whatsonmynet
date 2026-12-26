// The devices a FRITZ!Box lists, matched with the inventory. By MAC address first. A repeater (and other devices with
// several network interfaces) has several: the box knows one, the scan saw another one. So the address counts too:
//   same IP and a MAC address of the same device (see sameDeviceMac) → the same device; the MAC address is kept as a
//     further one of it (table device_macs), so it is found later at another address as well
//   same IP and a foreign MAC address → only a hint: the address may have been given to another device since the scan
import { normalizeMac } from './lib/net.js';

const parts = (mac) => { const h = (normalizeMac(mac) || '').replace(/:/g, ''); return h ? { first: parseInt(h.slice(0, 6), 16), last: parseInt(h.slice(6), 16) } : null; };
const LOCAL = 0x020000; // "locally administered" bit: devices make further addresses of theirs by setting it
// interfaces of one device are numbered one after the other
const NEAR = 16;

/** Do two MAC addresses look like two interfaces of one device? (Only meaningful together with the same IP address) */
export function sameDeviceMac(a, b) {
  const x = parts(a); const y = parts(b);
  if (!x || !y) return false;
  if (x.last === y.last && x.first !== y.first) return !!((x.first | y.first) & LOCAL);
  return (x.first & ~LOCAL) === (y.first & ~LOCAL) && Math.abs(x.last - y.last) <= NEAR;
}

/** For every listed device: { id, how: 'mac' | 'more' | 'ip' | 'ipOther' } or null */
export function matchHosts(db, boxId, hosts) {
  const byMac = db.prepare('SELECT id FROM devices WHERE mac=? ORDER BY id LIMIT 1').pluck();
  const byMore = db.prepare('SELECT device_id FROM device_macs WHERE mac=?').pluck();
  // the address only within the location of the box, and only when it belongs to one device there
  const byIp = db.prepare('SELECT id, mac FROM devices WHERE ip=? AND location_id IS (SELECT location_id FROM devices WHERE id=?) LIMIT 2');
  const listed = new Set(hosts.map((x) => x.mac).filter(Boolean));
  return hosts.map((x) => {
    const own = x.mac && byMac.get(x.mac);
    if (own) return { id: own, how: 'mac' };
    const more = x.mac && byMore.get(x.mac);
    if (more) return { id: more, how: 'more' };
    const same = x.ip ? byIp.all(x.ip, boxId) : [];
    if (same.length !== 1) return null;
    const [d] = same;
    if (!d.mac || !x.mac) return { id: d.id, how: 'ip' };
    if (sameDeviceMac(d.mac, x.mac)) return { id: d.id, how: 'more' };
    // (an entry of a device that is away keeps its old address; a device listed with its own MAC address is that one)
    return x.active && !listed.has(d.mac) ? { id: d.id, how: 'ipOther' } : null;
  });
}

/** Keeps the further MAC addresses found; returns the matches */
export function learnMacs(db, boxId, hosts) {
  const found = matchHosts(db, boxId, hosts);
  const put = db.prepare(`INSERT INTO device_macs(mac, device_id, seen_at) VALUES(?,?,?)
    ON CONFLICT(mac) DO UPDATE SET seen_at=excluded.seen_at`);
  const at = new Date().toISOString();
  db.transaction(() => { found.forEach((m, i) => { if (m?.how === 'more') put.run(hosts[i].mac, m.id, at); }); })();
  return found;
}

/** Further MAC addresses of a device - without one that is a device of its own by now */
export const moreMacs = (db, id) => db.prepare('SELECT mac FROM device_macs WHERE device_id=? AND mac NOT IN (SELECT mac FROM devices WHERE mac IS NOT NULL) ORDER BY mac').pluck().all(id);
