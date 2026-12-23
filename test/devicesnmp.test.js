// SNMP access data of a single device: three NAS with the same user name and different passwords are each read with
// their own; the own access comes first, those of the settings follow; stored encrypted, never sent to the browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import snmp from 'net-snmp';
import { startApp } from './helpers.js';
import { openSnmp, getValues } from '../src/scan/snmpwalk.js';
import { snmpCredentials, orderFor, rememberAccess, forgetAccess } from '../src/snmpcreds.js';
import { createDeviceSnmp } from '../src/devicesnmp.js';
import { runCheck } from '../src/monitor/checks.js';

const app = await startApp();
const { call, db } = app;
const settings = app.ctx.settings;
const access = createDeviceSnmp({ db, settings });
const PORT = 17200 + Math.floor(Math.random() * 1000);
const agents = [];
test.after(() => { agents.forEach((a) => a.close()); app.close(); });
function device(address, descr, { key, community }) {
  const a = snmp.createAgent({ port: PORT, address, accessControlModelType: snmp.AccessControlModelType.None }, () => {});
  if (key) a.getAuthorizer().addUser({ name: 'nas', level: snmp.SecurityLevel.authPriv, authProtocol: snmp.AuthProtocols.sha, authKey: key, privProtocol: snmp.PrivProtocols.aes, privKey: key });
  if (community) a.getAuthorizer().addCommunity(community);
  a.getMib().registerProvider({ name: 'sysDescr', type: snmp.MibProviderType.Scalar, oid: '1.3.6.1.2.1.1.1', scalarType: snmp.ObjectType.OctetString, maxAccess: snmp.MaxAccess['read-only'] });
  a.getMib().setScalarValue('sysDescr', descr);
  agents.push(a);
}
const add = async (name, ip, type = 'nas') => (await call('POST', '/api/devices', { name, ip, type })).data.id;
const v3 = (key) => ({ mode: 'v3', v3: { user: 'nas', level: 'authPriv', authProtocol: 'sha', authKey: key, privProtocol: 'aes', privKey: key } });
const read = async (ip, creds) => {
  const s = await openSnmp(ip, creds, { port: PORT, timeout: 500 });
  if (!s) return null;
  const v = String((await getValues(s, ['1.3.6.1.2.1.1.1.0']))['1.3.6.1.2.1.1.1.0']);
  s.close();
  return `${v} (${s.access})`;
};

assert.equal((await call('POST', '/api/setup', { username: 'testadmin', password: 'Sicher-Passwort-1', code: 'setup-123' })).status, 200);

test('three NAS, the same user, three passwords - and one with a community of its own', async () => {
  device('127.0.0.2', 'NAS 1', { key: 'Geheim-Nas-1' }); device('127.0.0.3', 'NAS 2', { key: 'Geheim-Nas-2' }); device('127.0.0.4', 'NAS 3', { community: 'nur-nas-3' });
  const ids = [await add('nas-01', '127.0.0.2'), await add('nas-02', '127.0.0.3'), await add('nas-03', '127.0.0.4')];
  assert.equal(await read('127.0.0.2', access.forDevice(ids[0])), null, 'without its own access: nothing');
  assert.deepEqual((await call('PUT', `/api/devices/${ids[0]}/snmp-access`, v3('Geheim-Nas-1'))).data,
    { mode: 'v3', v3: { user: 'nas', level: 'authPriv', authProtocol: 'sha', privProtocol: 'aes', context: '' } });
  assert.equal((await call('PUT', `/api/devices/${ids[1]}/snmp-access`, v3('Geheim-Nas-2'))).status, 200);
  assert.deepEqual((await call('PUT', `/api/devices/${ids[2]}/snmp-access`, { mode: 'community', community: ' nur-nas-3 ' })).data, { mode: 'community' });
  assert.equal(await read('127.0.0.2', access.forDevice(ids[0])), 'NAS 1 (v3 · nas · authPriv)');
  assert.equal(await read('127.0.0.3', access.forDevice(ids[1])), 'NAS 2 (v3 · nas · authPriv)');
  assert.equal(await read('127.0.0.4', access.forDevice(ids[2])), 'NAS 3 (v2c)');
  // the scan and monitors ask by address; a monitor of type SNMP gets it too
  assert.equal(await read('127.0.0.3', access.forIp('127.0.0.3')), 'NAS 2 (v3 · nas · authPriv)');
  const asked = [];
  await runCheck({ type: 'snmp', target: '127.0.0.4', port: PORT, timeout_s: 1, device_id: ids[2], options: JSON.stringify({ oid: '1.3.6.1.2.1.1.1.0' }) },
    { communities: (ip, m) => { const c = access.forMonitor(ip, m.device_id); asked.push(c[0]); return c; } });
  assert.deepEqual(asked, ['nur-nas-3']);
});

test('never in an answer, encrypted in the database, not in the package; editors see and set nothing', async () => {
  const id = db.prepare("SELECT id FROM devices WHERE name='nas-01'").pluck().get();
  const c = db.prepare("SELECT id FROM devices WHERE name='nas-03'").pluck().get();
  for (const p of [`/api/devices/${id}`, `/api/devices/${c}`, '/api/devices']) {
    const text = JSON.stringify((await call('GET', p)).data);
    assert.ok(!/Geheim-Nas|nur-nas-3/.test(text), p);
  }
  assert.equal((await call('GET', `/api/devices/${id}`)).data.snmpAccess.v3.user, 'nas');
  assert.ok(db.prepare('SELECT data FROM device_snmp').pluck().all().every((x) => x.startsWith('v1:')));
  assert.ok(!/Geheim-Nas|nur-nas-3/.test(JSON.stringify(db.prepare('SELECT * FROM audit').all())), 'audit');
  await call('POST', '/api/users', { username: 'max', password: 'Max-Kennwort-1234', role: 'editor', display_name: 'Max Mustermann' });
  await call('POST', '/api/login', { username: 'max', password: 'Max-Kennwort-1234' }, { who: 'max' });
  const d = await call('GET', `/api/devices/${id}`, undefined, { who: 'max' });
  assert.equal(d.status, 200);
  assert.ok(!('snmpAccess' in d.data));
  assert.equal((await call('PUT', `/api/devices/${id}/snmp-access`, { mode: 'list' }, { who: 'max' })).status, 403);
  assert.equal((await call('POST', `/api/devices/${id}/snmp-access/test`, { mode: 'list' }, { who: 'max' })).status, 403);
});

test('an empty password keeps the stored one - only for the same user; checked input', async () => {
  const id = db.prepare("SELECT id FROM devices WHERE name='nas-01'").pluck().get();
  const url = `/api/devices/${id}/snmp-access`;
  const keep = { ...v3('').v3, privProtocol: 'aes' };
  assert.equal((await call('PUT', url, { mode: 'v3', v3: keep })).status, 200);
  assert.equal(access.forDevice(id)[0].authKey, 'Geheim-Nas-1');
  assert.equal((await call('PUT', url, { mode: 'v3', v3: { ...keep, user: 'anders' } })).data.error.code, 'err.snmpV3AuthKey');
  assert.equal((await call('PUT', url, { mode: 'community', community: '' })).data.error.code, 'err.deviceCommunity');
  assert.equal((await call('PUT', url, { mode: 'community', community: 'x'.repeat(65) })).data.error.code, 'err.deviceCommunity');
  assert.equal((await call('PUT', url, { mode: 'v3' })).data.error.code, 'err.snmpV3User');
  assert.equal((await call('PUT', url, {})).status, 400);
  assert.equal((await call('PUT', '/api/devices/99999/snmp-access', { mode: 'list' })).status, 404);
  assert.equal(access.forDevice(id)[0].authKey, 'Geheim-Nas-1', 'nothing of it changed the stored one');
});

test('the own one always first, then those of the settings; remembering does not push it back', () => {
  forgetAccess();
  settings.set('scan.snmpCommunities', 'a\nb');
  const id = db.prepare("SELECT id FROM devices WHERE name='nas-03'").pluck().get();
  assert.deepEqual([...access.forDevice(id)], ['nur-nas-3', 'a', 'b']);
  rememberAccess('127.0.0.4', 'b');
  assert.deepEqual([...orderFor('127.0.0.4', access.forDevice(id))], ['nur-nas-3', 'b', 'a']);
  assert.deepEqual([...orderFor('127.0.0.4', snmpCredentials(settings))], ['b', 'a'], 'others as before');
  // an address of two devices (two locations): asked by address, neither gets the access of the other
  db.prepare("INSERT INTO devices(name, ip, type, created_at, updated_at) VALUES('zweites', '127.0.0.4', 'nas', 'x', 'x')").run();
  assert.deepEqual([...access.forIp('127.0.0.4')], ['a', 'b']);
  assert.equal(access.forDevice(id)[0], 'nur-nas-3');
  // a monitor of the device that asks another address does not take the access there
  assert.deepEqual([...access.forMonitor('10.0.10.9', id)], ['a', 'b']);
  settings.set('scan.snmpCommunities', '');
});

test('back to the settings, deleted with the device, kept when merging', async () => {
  const [a, b] = ['nas-01', 'nas-02'].map((n) => db.prepare('SELECT id FROM devices WHERE name=?').pluck().get(n));
  assert.deepEqual((await call('PUT', `/api/devices/${a}/snmp-access`, { mode: 'list' })).data, { mode: 'list' });
  assert.deepEqual([...access.forDevice(a)], ['public']);
  app.ctx.inventory.merge(a, b);
  assert.equal(access.forDevice(a)[0].authKey, 'Geheim-Nas-2');
  await call('DELETE', `/api/devices/${a}`);
  assert.equal(db.prepare('SELECT COUNT(*) FROM device_snmp WHERE device_id IN (?,?)').pluck().get(a, b), 0);
});
