// SNMP access data of a single device (optional, on its page in the inventory): one community or one SNMPv3 user that
// belongs to this device only - for networks where every device has its own. Tried first for this device; if it does not
// answer, the accesses of Settings → Scan follow as for every other device.
// Kept in a table of its own (device_snmp), encrypted: the rows of "devices" go to the browser, exports and reports as
// they are - the access data must never be among them. Scan agents do not get them.
import { HttpError } from './lib/http.js';
import { encrypt, decrypt } from './lib/crypto.js';
import { log } from './lib/log.js';
import { parseV3, v3FromForm, v3Public, snmpCredentials, forgetAccess } from './snmpcreds.js';

const COMMUNITY_MAX = 64;

export function createDeviceSnmp({ db, settings }) {
  const getRow = db.prepare('SELECT data FROM device_snmp WHERE device_id=?');
  // by address (scan, monitors without a device): only when the address belongs to one device - with the same address at
  // two locations the access data of one would go to the other
  const byIp = db.prepare(`SELECT s.data FROM device_snmp s JOIN devices d ON d.id = s.device_id
    WHERE d.ip = ? AND (SELECT COUNT(*) FROM devices x WHERE x.ip = d.ip) = 1`);

  /** Stored text → the access as the SNMP functions take it (a community or a v3 user), or null */
  function open(row) {
    if (!row) return null;
    try {
      const o = JSON.parse(decrypt(row.data));
      if (typeof o?.community === 'string' && o.community) return o.community;
      return parseV3(o?.v3 ? [o.v3] : [])[0] || null;
    } catch (e) { log.warn(`SNMP access of a device cannot be read: ${e.message}`); return null; }
  }
  /** The own access first (marked, so that it stays first - snmpcreds.js orderFor), then those of the settings */
  function withOwn(own) {
    const list = snmpCredentials(settings);
    if (!own) return list;
    const all = [own, ...list.filter((c) => c !== own)];
    all.own = 1;
    return all;
  }

  /** What the form gives → the access; an empty community or key keeps the stored one */
  function fromForm(id, input) {
    const stored = open(getRow.get(id));
    if (input?.mode === 'community') {
      const typed = typeof input.community === 'string' ? input.community.trim() : '';
      const c = typed || (typeof stored === 'string' ? stored : '');
      if (!c || c.length > COMMUNITY_MAX || /[\x00-\x1f\x7f]/.test(c)) throw new HttpError(400, 'err.deviceCommunity', undefined, 'community');
      return c;
    }
    if (input?.mode === 'v3') {
      const [u] = v3FromForm([input.v3 && typeof input.v3 === 'object' ? input.v3 : {}], stored && typeof stored === 'object' ? [stored] : []);
      return parseV3([u])[0];
    }
    if (input?.mode === 'list') return null;
    throw new HttpError(400, 'err.badRequest');
  }

  return {
    /** The accesses to try for a device of the inventory */
    forDevice: (id) => withOwn(open(getRow.get(id))),
    /** ... for an address: that of its device, if there is exactly one */
    forIp: (ip) => withOwn(open(byIp.get(String(ip)))),
    /** ... for a monitor: that of its device when it asks the address of that device, else by the address */
    forMonitor(ip, deviceId) {
      const d = deviceId ? db.prepare('SELECT ip FROM devices WHERE id=?').get(deviceId) : null;
      return d && d.ip === ip ? withOwn(open(getRow.get(deviceId))) : withOwn(open(byIp.get(String(ip))));
    },
    /** For the browser (administrators): which kind, the user of v3 - never the community or a key */
    shape(id) {
      const own = open(getRow.get(id));
      if (!own) return { mode: 'list' };
      return typeof own === 'string' ? { mode: 'community' } : { mode: 'v3', v3: v3Public([own])[0] };
    },
    set(id, input) {
      const d = db.prepare('SELECT ip FROM devices WHERE id=?').get(id);
      if (!d) throw new HttpError(404, 'err.notFound');
      const own = fromForm(id, input);
      if (!own) db.prepare('DELETE FROM device_snmp WHERE device_id=?').run(id);
      else {
        const { v3: _mark, ...user } = typeof own === 'string' ? {} : own;
        db.prepare(`INSERT INTO device_snmp(device_id, data, updated_at) VALUES(?,?,?)
          ON CONFLICT(device_id) DO UPDATE SET data=excluded.data, updated_at=excluded.updated_at`)
          .run(id, encrypt(JSON.stringify(typeof own === 'string' ? { community: own } : { v3: user })), new Date().toISOString());
      }
      if (d.ip) forgetAccess(d.ip);
      return this.shape(id);
    },
    /** What "Test" asks with: the access of the form as typed (nothing stored), or those of the settings */
    toTest: (id, input) => { const own = fromForm(id, input); return own ? [own] : snmpCredentials(settings); },
  };
}
