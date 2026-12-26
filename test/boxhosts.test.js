// Devices listed by a FRITZ!Box and the inventory: a repeater has several MAC addresses; the same IP address alone is a hint.
import test from 'node:test';
import assert from 'node:assert/strict';
import { memoryDb } from './helpers.js';
import { sameDeviceMac, matchHosts, learnMacs, moreMacs } from '../src/boxhosts.js';

const ts = new Date().toISOString();
function setup() {
  const db = memoryDb();
  for (const n of ['A', 'B']) db.prepare('INSERT INTO locations(name, created_at) VALUES(?,?)').run(n, ts);
  const [a, b] = db.prepare('SELECT id FROM locations ORDER BY id').pluck().all().slice(-2);
  const add = (name, ip, mac, loc = a) => db.prepare("INSERT INTO devices(name,type,ip,mac,location_id,created_at,updated_at) VALUES(?,'router',?,?,?,?,?)").run(name, ip, mac, loc, ts, ts).lastInsertRowid;
  return { db, a, b, add, box: add('box', '10.0.10.1', '02:00:00:00:00:01') };
}
const host = (ip, mac, active = true) => ({ ip, mac, active, host: '', name: '' });

test('two interfaces of one device - and two devices', () => {
  assert.ok(sameDeviceMac('b4:fc:7d:10:20:30', 'b4:fc:7d:10:20:33'), 'numbered one after the other');
  assert.ok(sameDeviceMac('b4:fc:7d:10:20:30', 'b6:fc:7d:10:20:31'), 'made by the device itself');
  assert.ok(sameDeviceMac('9c:c7:a6:10:20:30', 'de:39:6f:10:20:30'), 'same end, first half replaced');
  assert.equal(sameDeviceMac('b4:fc:7d:10:20:30', 'b4:fc:7d:55:20:30'), false, 'same maker only');
  assert.equal(sameDeviceMac('9c:c7:a6:10:20:30', '00:11:32:10:20:30'), false, 'two makers, same end by chance');
  assert.equal(sameDeviceMac('', 'b4:fc:7d:10:20:30'), false);
});

test('a repeater is found by its address, its second MAC address is kept - and found later at another address', () => {
  const { db, add, box } = setup();
  const rep = add('WLAN Raum 11', '10.0.10.11', 'b4:fc:7d:10:20:30');
  assert.deepEqual(learnMacs(db, box, [host('10.0.10.11', 'b6:fc:7d:10:20:31')]), [{ id: rep, how: 'more' }]);
  assert.deepEqual(moreMacs(db, rep), ['b6:fc:7d:10:20:31']);
  assert.deepEqual(matchHosts(db, box, [host('10.0.10.77', 'b6:fc:7d:10:20:31', false)]), [{ id: rep, how: 'more' }]);
  // taken into the inventory as a device of its own: that one counts
  const own = add('eigen', '10.0.10.78', 'b6:fc:7d:10:20:31');
  assert.deepEqual(matchHosts(db, box, [host('10.0.10.77', 'b6:fc:7d:10:20:31')]), [{ id: own, how: 'mac' }]);
  assert.deepEqual(moreMacs(db, rep), []);
  db.prepare('DELETE FROM devices WHERE id=?').run(rep);
  assert.equal(db.prepare('SELECT COUNT(*) FROM device_macs').pluck().get(), 0);
});

test('the same address with a foreign MAC address: a hint, nothing is kept', () => {
  const { db, add, box } = setup();
  const pc = add('PC-0021', '10.0.10.21', '00:11:32:00:00:21');
  assert.deepEqual(learnMacs(db, box, [host('10.0.10.21', '9c:c7:a6:77:88:99')]), [{ id: pc, how: 'ipOther' }]);
  assert.deepEqual(moreMacs(db, pc), []);
  assert.deepEqual(matchHosts(db, box, [host('10.0.10.21', '9c:c7:a6:77:88:99', false)]), [null], 'away: its old address says nothing');
  assert.deepEqual(matchHosts(db, box, [host('10.0.10.21', '9c:c7:a6:77:88:99'), host('10.0.10.50', '00:11:32:00:00:21')]), [null, { id: pc, how: 'mac' }], 'listed with its own MAC address elsewhere');
});

test('an address at another location does not count; without a MAC address in the inventory the address is enough', () => {
  const { db, add, b, box } = setup();
  add('fremd', '10.0.10.30', '00:11:32:00:00:30', b);
  assert.deepEqual(matchHosts(db, box, [host('10.0.10.30', '9c:c7:a6:00:00:30')]), [null]);
  const plain = add('ohne', '10.0.10.31', null);
  assert.deepEqual(matchHosts(db, box, [host('10.0.10.31', '9c:c7:a6:00:00:31')]), [{ id: plain, how: 'ip' }]);
});
