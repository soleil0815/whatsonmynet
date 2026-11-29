// Everything from the device (0.60): a connection (hypervisor, controller, management chip …) belongs to the device it
// reads. The update links the existing ones by their address and loses nothing; a choice made by hand stays; the values
// read through a connection are watched for that device; the old pages lead to the new place.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { memoryDb, startApp } from './helpers.js';
import { migrate } from '../src/db.js';
import { createProxmox } from '../src/proxmox.js';

const ts = new Date().toISOString();
const addDevice = (db, name, type, ip, hostname = '') => db.prepare('INSERT INTO devices(name,type,ip,hostname,created_at,updated_at) VALUES(?,?,?,?,?,?)').run(name, type, ip, hostname, ts, ts).lastInsertRowid;

test('update from schema 48: connections keep everything and are linked to their device by address', () => {
  const db = memoryDb();
  // back to the state before the update (no device on connections)
  db.exec('DROP INDEX proxmox_hosts_device; ALTER TABLE proxmox_hosts DROP COLUMN device_manual; ALTER TABLE proxmox_hosts DROP COLUMN device_id;');
  db.pragma('user_version = 48');
  const pve = addDevice(db, 'pve01', 'hypervisor', '10.0.10.11', 'pve01.firma.local');
  const veeam = addDevice(db, 'veeam01', 'server', '10.0.10.30', 'veeam01');
  const srv = addDevice(db, 'srv-db01', 'server', '10.0.10.40', 'srv-db01');
  addDevice(db, 'twin', 'server', '10.0.10.90', 'twin.firma.local');
  addDevice(db, 'twin2', 'server', '10.0.10.91', 'twin.firma.local');
  const ins = db.prepare("INSERT INTO proxmox_hosts(name,kind,url,token_id,secret,created_at,data) VALUES(?,?,?,?,'geheim',?,?)");
  ins.run('pve by ip', 'pve', 'https://10.0.10.11:8006', 'whatsonmynet@pve!womn', ts, '{"nodes":[{"name":"pve01"}]}');
  ins.run('veeam by short name', 'veeam', 'https://VEEAM01.firma.local:9419', 'FIRMA\\womn', ts, '{}');
  ins.run('idrac', 'redfish', 'https://10.0.10.240', 'whatsonmynet', ts, JSON.stringify({ deviceId: srv }));
  ins.run('Microsoft 365', 'm365', '', 'x', ts, '{}');
  ins.run('two candidates', 'unifi', 'https://twin.firma.local', 'whatsonmynet', ts, '{}');
  ins.run('nothing fits', 'pve', 'https://10.0.10.99:8006', 'whatsonmynet@pve!womn', ts, '{}');
  migrate(db, { quiet: true });
  assert.ok(db.pragma('user_version', { simple: true }) >= 49);
  assert.ok(db.prepare("SELECT 1 FROM pragma_table_info('proxmox_hosts') WHERE name='device_id'").get());
  // nothing lost: every connection with its secret and data
  assert.equal(db.prepare("SELECT COUNT(*) FROM proxmox_hosts WHERE secret='geheim'").pluck().get(), 6);
  const px = createProxmox({ db });
  assert.equal(px.linkAll(), 3);
  const of = (name) => db.prepare('SELECT device_id FROM proxmox_hosts WHERE name=?').pluck().get(name);
  assert.equal(of('pve by ip'), pve);
  assert.equal(of('veeam by short name'), veeam, 'host name in any case, long or short');
  assert.equal(of('idrac'), srv, 'the server behind the management chip, not the chip address');
  assert.equal(of('Microsoft 365'), null, 'a service has no device');
  assert.equal(of('two candidates'), null, 'two devices fit: none is guessed');
  assert.equal(of('nothing fits'), null);
  // a second start changes nothing
  assert.equal(px.linkAll(), 0);
});

test('chosen by hand stays chosen - also "no device"; a deleted device leaves the connection without one', () => {
  const db = memoryDb();
  const pve = addDevice(db, 'pve01', 'hypervisor', '10.0.10.11');
  const other = addDevice(db, 'pve02', 'hypervisor', '10.0.10.12');
  db.prepare("INSERT INTO proxmox_hosts(name,kind,url,token_id,created_at) VALUES('pve','pve','https://10.0.10.11:8006','a@pve!b',?)").run(ts);
  const px = createProxmox({ db });
  px.linkAll();
  assert.equal(px.get(1).device_id, pve);
  px.setDevice(1, null);
  assert.equal(px.linkAll(), 0);
  assert.equal(px.get(1).device_id, null, '"no device" is a choice too');
  px.setDevice(1, other);
  px.autoLink(1);
  assert.equal(px.get(1).device_id, other);
  assert.equal(px.get(1).device_name, 'pve02');
  assert.throws(() => px.setDevice(1, 9999), /notFound/);
  db.prepare('DELETE FROM devices WHERE id=?').run(other);
  assert.equal(px.get(1).device_id, null);
});

test('device page and monitoring list: connections of the device, its values by device, and who may see what', async () => {
  const s = await startApp();
  try {
    const { call, db, ctx } = s;
    await call('POST', '/api/setup', { code: 'setup-123', username: 'testadmin', password: 'Admin-Passwort-1', email: 'a@firma.local' });
    const pve = addDevice(db, 'pve01', 'hypervisor', '10.0.10.11');
    const ap = addDevice(db, 'AP-Flur-OG', 'accesspoint', '10.0.10.61');
    db.prepare("INSERT INTO proxmox_hosts(name,kind,url,token_id,secret,created_at,data) VALUES('pve','pve','https://10.0.10.11:8006','a@pve!b','x',?,'{\"nodes\":[]}')").run(ts);
    db.prepare("INSERT INTO proxmox_hosts(name,kind,url,token_id,secret,created_at,data) VALUES('unifi','unifi','https://unifi.firma.local','u','x',?,?)").run(ts, JSON.stringify({ netdevices: [{ name: 'AP-Flur-OG', deviceId: ap }] }));
    ctx.proxmox.linkAll();
    // a value read through the hypervisor (no device of its own) - it belongs to pve01 now
    const sid = db.prepare(`INSERT INTO monitors(name,type,target,options,created_at,updated_at) VALUES('pve01 CPU','proxmox','cpu',?,?,?)`).run(JSON.stringify({ host: 1, metric: 'nodeCpu', key: 'pve01' }), ts, ts).lastInsertRowid;
    const d = (await call('GET', `/api/devices/${pve}`)).data;
    assert.deepEqual(d.links.own.map((x) => x.name), ['pve']);
    assert.ok(d.monitors.some((m) => m.id === sid), 'the values of its connection are listed for the device');
    const a = (await call('GET', `/api/devices/${ap}`)).data;
    assert.deepEqual(a.links.managedBy.map((x) => x.name), ['unifi']);
    const mons = (await call('GET', '/api/monitors')).data;
    const m = mons.find((x) => x.id === sid);
    assert.equal(m.owner_id, pve); assert.equal(m.owner_name, 'pve01'); assert.equal(m.device_id, null, 'its own setting is unchanged');
    // an editor: name and state of the connection, not its data; may not choose the device
    await call('POST', '/api/users', { username: 'max', password: 'Editor-Passwort-1', role: 'editor', email: 'max@firma.local' });
    await call('POST', '/api/login', { username: 'max', password: 'Editor-Passwort-1' }, { who: 'ed' });
    const de = (await call('GET', `/api/devices/${pve}`, undefined, { who: 'ed' })).data;
    assert.deepEqual(Object.keys(de.links.own[0]).sort(), ['device_id', 'id', 'kind', 'last_at', 'last_error', 'last_ok', 'name']);
    assert.equal((await call('PUT', '/api/proxmox/1/device', { device_id: null }, { who: 'ed' })).status, 403);
    // the admin chooses: kept, written to the log
    const r = await call('PUT', '/api/proxmox/1/device', { device_id: null });
    assert.equal(r.status, 200); assert.equal(r.data.device_id, null); assert.equal(r.data.device_manual, true);
    assert.equal(db.prepare("SELECT COUNT(*) FROM audit WHERE action='proxmox.device'").pluck().get(), 1);
    // connected from the page of a device: belongs to it from the start
    assert.equal((await call('POST', '/api/proxmox/1/device', { device_id: pve })).status, 404);
    // the search takes a connection to its device
    await call('PUT', '/api/proxmox/1/device', { device_id: pve });
    const found = (await call('GET', '/api/search?q=pve')).data.hosts.find((x) => x.name === 'pve');
    assert.equal(found.device_id, pve); assert.equal(found.device_name, 'pve01');
  } finally { await s.close(); }
});

test('menu and old addresses: the pages that moved are gone from the menu and lead to the new place', () => {
  const app = fs.readFileSync(new URL('../public/js/app.js', import.meta.url), 'utf8');
  const side = app.slice(app.indexOf('function sidebar'), app.indexOf('function setMenu'));
  for (const gone of ['/monitoring/sensors', '/virtualization', '/controllers', '/hardware', '/cloud']) {
    assert.ok(!side.includes(`'${gone}'`), `${gone} still in the menu`);
    assert.ok(app.includes(gone.slice(1).split('/').pop()), `${gone} has no forward`);
  }
  // the forwards themselves
  const moved = app.slice(app.indexOf('const MOVED'), app.indexOf('const ROUTES'));
  const rules = [...moved.matchAll(/\[(\/.+\/), '([^']+)', '([^']*)'\]/g)].map((m) => [new RegExp(m[1].slice(1, -1)), m[2], m[3]]);
  const to = (p) => { const r = rules.find(([re]) => re.test(p)); return r ? `${r[1]}${r[2] ? `?${r[2]}` : ''}` : null; };
  assert.equal(to('/monitoring/sensors'), '/monitoring?what=values');
  for (const p of ['/virtualization', '/proxmox', '/controllers', '/hardware', '/cloud']) assert.equal(to(p), '/inventory/connections');
  assert.equal(to('/monitoring'), null);
});

// After 0.60 the monitoring list always started "by device" - a "by group" chosen before was gone (reported); and the
// table was wider than the window, the certificate column cut off (reported with a screenshot at 1333 px)
test('monitoring list: an earlier choice of view stays; the table has the classes that let it fit the window', () => {
  const js = fs.readFileSync(new URL('../public/js/views/monitoring.js', import.meta.url), 'utf8');
  assert.match(js, /store\.get\('mon\.view2', null\) \|\| store\.get\('mon\.view', null\)/);
  assert.match(js, /all\.some\(\(m\) => m\.group_name\) \? 'group' : 'device'/);
  const css = fs.readFileSync(new URL('../public/css/app.css', import.meta.url), 'utf8');
  // the certificate column has a class of its own: "hide-md" is taken (hidden below 1500 px in the scan list)
  assert.equal((js.match(/hide-cert/g) || []).length, 3);
  assert.ok(!/hide-md/.test(js));
  assert.match(css, /@media \(max-width: 1000px\) \{ \.hide-cert \{ display: none; \} \}/);
  assert.match(css, /td\.mon-name \.name, td\.mon-name \.sub span, \.grp-name \.name \{ overflow-wrap: anywhere; \}/);
});
