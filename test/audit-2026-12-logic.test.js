// Code audit 2026-12, logic: merging two entries of a device only merges that device's monitors (never deletes the
// monitor of another device that watches the same address), takes its connections along, and a deleted device's id
// inside what a connection read does not hand that hardware to the next device that gets the id.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp } from './helpers.js';

const app = await startApp();
const { call, db, ctx } = app;
test.after(() => app.close());
const at = () => new Date().toISOString();
const device = (name, ip, mac, extra = {}) => Number(db.prepare('INSERT INTO devices(name,type,ip,mac,hostname,location_id,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)')
  .run(name, extra.type || 'computer', ip, mac, extra.hostname || '', extra.location_id ?? null, at(), at()).lastInsertRowid);
const tcp = (name, target, deviceId) => Number(db.prepare("INSERT INTO monitors(name,type,target,port,device_id,created_at,updated_at) VALUES(?,'tcp',?,3389,?,?,?)")
  .run(name, target, deviceId, at(), at()).lastInsertRowid);

test('setup', async () => {
  assert.equal((await call('POST', '/api/setup', { username: 'admin1', password: 'Sicher-Passwort-1', code: 'setup-123' })).status, 200);
});

test('merging two entries does not delete the monitor of an unrelated device that watches the same address', async () => {
  const a = device('PC-0001', '10.0.10.6', 'aa:bb:cc:00:00:05');
  const b = device('PC-0002', null, 'aa:bb:cc:00:00:06');
  // PC-0001 got the old address of PC-0002 (its monitor followed), PC-0002's monitor still watches it
  const mA = tcp('PC-0001 RDP', '10.0.10.6', a);
  const mB = tcp('PC-0002 RDP', '10.0.10.6', b);
  const nas = device('NAS', '10.0.10.30', 'aa:bb:cc:00:00:30', { hostname: 'nas01.firma.local' });
  const nas2 = device('NAS (2)', '10.0.10.31', 'aa:bb:cc:00:00:31', { hostname: 'nas01.firma.local' });
  const r = await call('POST', `/api/devices/${nas}/merge`, { from: nas2 });
  assert.equal(r.status, 200);
  assert.equal(r.data.monitorsMerged, 0);
  const left = db.prepare('SELECT id FROM monitors WHERE id IN (?,?)').all(mA, mB).map((x) => x.id).sort();
  assert.deepEqual(left, [mA, mB].sort(), 'both monitors stay');
});

test('merging still merges the duplicate monitors of the merged device', async () => {
  const keep = device('SRV-0001', '10.0.10.40', 'aa:bb:cc:00:00:40');
  const drop = device('SRV-0001 (2)', '10.0.10.41', 'aa:bb:cc:00:00:41');
  tcp('SRV RDP', '10.0.10.40', keep);
  tcp('SRV RDP 2', '10.0.10.40', drop);
  const r = await call('POST', `/api/devices/${keep}/merge`, { from: drop });
  assert.equal(r.data.monitorsMerged, 1);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM monitors WHERE device_id=?').get(keep).n, 1);
});

test('merging takes the connections of the merged entry along (also one chosen by hand)', async () => {
  const keep = device('pve01', '10.0.10.11', 'aa:bb:cc:00:00:11', { type: 'hypervisor' });
  const drop = device('pve01-2', '10.0.10.12', 'aa:bb:cc:00:00:12', { type: 'hypervisor' });
  const h = Number(db.prepare("INSERT INTO proxmox_hosts(name,kind,url,token_id,secret,created_at,data) VALUES('pve','pve','https://10.0.10.12:8006','a@pve!b','x',?,'{}')").run(at()).lastInsertRowid);
  ctx.proxmox.setDevice(h, drop);
  assert.equal((await call('POST', `/api/devices/${keep}/merge`, { from: drop })).status, 200);
  assert.equal(db.prepare('SELECT device_id FROM proxmox_hosts WHERE id=?').get(h).device_id, keep);
});

test('a deleted device\'s id in what a management chip or controller read is cleared', async () => {
  const srv = device('SRV-0002', '10.0.10.50', 'aa:bb:cc:00:00:50', { type: 'server' });
  const sw = device('SW-01', '10.0.10.51', 'aa:bb:cc:00:00:51', { type: 'switch' });
  const bmc = Number(db.prepare("INSERT INTO proxmox_hosts(name,kind,url,token_id,secret,created_at,data) VALUES('bmc-srv2','redfish','https://10.0.10.52','u','x',?,?)")
    .run(at(), JSON.stringify({ deviceId: srv, serial: 'SN-0002', model: 'Testserver' })).lastInsertRowid);
  const ctl = Number(db.prepare("INSERT INTO proxmox_hosts(name,kind,url,token_id,secret,created_at,data) VALUES('unifi','unifi','https://10.0.10.53','u','x',?,?)")
    .run(at(), JSON.stringify({ kind: 'unifi', netdevices: [{ mac: 'aa:bb:cc:00:00:51', deviceId: sw }] })).lastInsertRowid);
  assert.ok(ctx.proxmox.hardwareOf(srv), 'shown before');
  assert.equal((await call('DELETE', `/api/devices/${srv}`)).status, 200);
  assert.equal((await call('DELETE', `/api/devices/${sw}`)).status, 200);
  // the next device created gets the id again (SQLite without AUTOINCREMENT)
  const next = device('PC-0099', '10.0.10.99', 'aa:bb:cc:00:00:99');
  assert.equal(ctx.proxmox.hardwareOf(next), null, 'no hardware of the deleted server on the new device');
  assert.equal(ctx.proxmox.hardwareOf(srv), null);
  assert.equal(JSON.parse(db.prepare('SELECT data FROM proxmox_hosts WHERE id=?').get(bmc).data).deviceId, null);
  assert.equal(JSON.parse(db.prepare('SELECT data FROM proxmox_hosts WHERE id=?').get(ctl).data).netdevices[0].deviceId, null);
});

test('a device deleted by mistake can be adopted again from the newest scan', async () => {
  const started = new Date().toISOString();
  const scan = Number(db.prepare("INSERT INTO scans(kind,status,targets,started_at,user) VALUES('network','running',?,?,'x')").run(JSON.stringify([{ cidr: '10.0.20.0/24', locationId: null }]), started).lastInsertRowid);
  const rid = Number(db.prepare("INSERT INTO scan_results(scan_id,ip,mac,hostname,vendor,detected_type,confidence,facts,status) VALUES(?,'10.0.20.20','aa:bb:cc:00:20:20','PRN-0001','','printer',0.8,?,'pending')")
    .run(scan, JSON.stringify({ ports: [80, 9100], classification: { type: 'printer' } })).lastInsertRowid);
  ctx.inventory.applyResult(rid);
  db.prepare("UPDATE scans SET status='done', finished_at=? WHERE id=?").run(new Date().toISOString(), scan);
  ctx.inventory.finishScan(scan);
  const first = await call('POST', `/api/scans/${scan}/adopt`, { ids: [rid] });
  assert.equal(first.data.created.length, 1);
  assert.equal((await call('DELETE', `/api/devices/${first.data.created[0]}`)).status, 200);
  const again = await call('POST', `/api/scans/${scan}/adopt`, { ids: [rid] });
  assert.equal(again.data.created.length, 1, `adopted again: ${JSON.stringify(again.data)}`);
});

test('deleting several devices at once reopens their results in the newest scan as well', async () => {
  const scan = Number(db.prepare("INSERT INTO scans(kind,status,targets,started_at,user) VALUES('network','running',?,?,'x')").run(JSON.stringify([{ cidr: '10.0.30.0/24', locationId: null }]), new Date().toISOString()).lastInsertRowid);
  const rid = Number(db.prepare("INSERT INTO scan_results(scan_id,ip,mac,hostname,vendor,detected_type,confidence,facts,status) VALUES(?,'10.0.30.20','aa:bb:cc:00:30:20','PRN-0002','','printer',0.8,?,'pending')")
    .run(scan, JSON.stringify({ ports: [9100], classification: { type: 'printer' } })).lastInsertRowid);
  ctx.inventory.applyResult(rid);
  db.prepare("UPDATE scans SET status='done', finished_at=? WHERE id=?").run(new Date().toISOString(), scan);
  ctx.inventory.finishScan(scan);
  const id = (await call('POST', `/api/scans/${scan}/adopt`, { ids: [rid] })).data.created[0];
  assert.equal(ctx.inventory.bulkRemove([id]), 1);
  assert.equal((await call('POST', `/api/scans/${scan}/adopt`, { ids: [rid] })).data.created.length, 1);
});
