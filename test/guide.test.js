// Finding one's way (0.61): the "Add" menu, the tiles of the inventory and the short guide after a change of the layout.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { startApp } from './helpers.js';
import { GUIDE } from '../public/js/guideversion.js';
import { HOST_KINDS } from '../src/proxmox.js';

test('guide: seen once per account (also on a standby), only a version number is stored', async () => {
  const s = await startApp();
  try {
    const { call, db } = s;
    await call('POST', '/api/setup', { code: 'setup-123', username: 'testadmin', password: 'Admin-Passwort-1', email: 'a@firma.local' });
    // a new account never saw the old layout: it starts with the guide of this version as seen (audit 2026-12)
    assert.equal((await call('GET', '/api/me')).data.guide, GUIDE, 'new account: nothing to show');
    db.prepare("UPDATE users SET guide=''").run();
    assert.equal((await call('GET', '/api/me')).data.guide, '', 'not seen yet');
    assert.equal((await call('PATCH', '/api/me', { guide: '0.60' })).data.guide, '0.60');
    assert.equal(db.prepare('SELECT guide FROM users').pluck().get(), '0.60');
    // nothing but a version number
    assert.equal((await call('PATCH', '/api/me', { guide: '<script>' })).data.guide, '');
    assert.equal((await call('PATCH', '/api/me', { guide: '0.60.1' })).data.guide, '0.60.1');
  } finally { await s.close(); }
});

test('inventory tiles: numbers for those who see connections, nothing for viewers', async () => {
  const s = await startApp();
  try {
    const { call, db } = s;
    await call('POST', '/api/setup', { code: 'setup-123', username: 'testadmin', password: 'Admin-Passwort-1', email: 'a@firma.local' });
    const ts = new Date().toISOString();
    db.prepare("INSERT INTO devices(name,type,ip,created_at,updated_at) VALUES('pve01','hypervisor','10.0.10.11',?,?)").run(ts, ts);
    db.prepare("INSERT INTO proxmox_hosts(name,kind,url,token_id,secret,created_at,last_at,last_ok) VALUES('unifi','unifi','https://10.0.10.5','u','geheim',?,?,0)").run(ts, ts);
    const o = (await call('GET', '/api/inventory/overview')).data;
    assert.equal(o.devices, 1);
    assert.equal(o.devicesBad, 0);
    // "with problems" as the chip of the list counts it: a monitor down, not seen in the newest scan - not in a
    // maintenance window (reported: the tile showed no problem while the list had one)
    const old = '2026-01-01T00:00:00.000Z';
    const dev = (name, ip, seen) => db.prepare('INSERT INTO devices(name,type,ip,created_at,updated_at,last_seen) VALUES(?,?,?,?,?,?)').run(name, 'server', ip, old, old, seen).lastInsertRowid;
    const down = dev('srv-down', '10.0.10.40', ts);
    dev('srv-gone', '10.0.10.41', old);
    dev('srv-fine', '10.0.10.42', ts);
    db.prepare("INSERT INTO scans(kind,status,targets,started_at,finished_at) VALUES('network','done',?,?,?)").run(JSON.stringify([{ cidr: '10.0.10.0/24' }]), '2026-06-01T00:00:00.000Z', '2026-06-01T00:05:00.000Z');
    db.prepare("INSERT INTO monitors(name,type,target,device_id,status,created_at,updated_at) VALUES('ping','ping','10.0.10.40',?,'down',?,?)").run(down, ts, ts);
    const list = (await call('GET', '/api/devices')).data;
    const chip = list.filter((d) => !d.maint && (d.monitor === 'down' || d.presence === 'missing')).length;
    const o2 = (await call('GET', '/api/inventory/overview')).data;
    assert.equal(o2.devicesBad, 2);
    assert.equal(o2.devicesBad, chip, 'the tile and the chip "With problems" count the same');
    assert.deepEqual(o.connections, [{ kind: 'unifi', last_at: ts, last_ok: false }], 'kind and state only - no address, no secret');
    await call('POST', '/api/users', { username: 'erika', password: 'Viewer-Passwort-1', role: 'viewer', email: 'erika@firma.local' });
    await call('POST', '/api/login', { username: 'erika', password: 'Viewer-Passwort-1' }, { who: 'v' });
    assert.equal((await call('GET', '/api/inventory/overview', undefined, { who: 'v' })).status, 403);
  } finally { await s.close(); }
});

test('the groups of connections in the page are the kinds the server knows - none missing, none extra', async () => {
  const src = fs.readFileSync(new URL('../public/js/guide.js', import.meta.url), 'utf8');
  const block = src.slice(src.indexOf('export const CONN_GROUPS'), src.indexOf('};', src.indexOf('export const CONN_GROUPS')));
  const kinds = [...block.matchAll(/'([a-z0-9]+)'/g)].map((m) => m[1]);
  assert.deepEqual([...kinds].sort(), [...new Set(HOST_KINDS)].sort());
  // the tiles count the problems of a connection with the same rule as the chip "Problems" of its list
  const guide = fs.readFileSync(new URL('../public/js/guide.js', import.meta.url), 'utf8');
  assert.match(guide, /problem = connProblem/);
  const set = fs.readFileSync(new URL('../public/js/views/settings.js', import.meta.url), 'utf8');
  assert.match(set, /export const connProblem = \(x\) => \['bad', 'warn'\]\.includes\(hostSummary\(x\)\.state\);/);
  assert.match(set, /const problems = rows\.filter\(\(r\) => \['bad', 'warn'\]\.includes\(r\.s\.state\)\)\.length;/);
  // settings.js takes its lists from there (one list: a new kind cannot be forgotten in one of them)
  const settings = fs.readFileSync(new URL('../public/js/views/settings.js', import.meta.url), 'utf8');
  for (const g of ['virt', 'net', 'hw', 'cloud']) assert.match(settings, new RegExp(`= CONN_GROUPS\\.${g};`));
});

test('add menu: each choice leads to a page that opens its dialog', () => {
  const guide = fs.readFileSync(new URL('../public/js/guide.js', import.meta.url), 'utf8');
  const hrefs = [...guide.matchAll(/'(\/[a-z/]+(?:\?add=[a-z]+)?)'\)/g)].map((m) => m[1]);
  for (const want of ['/scan', '/inventory?add=device', '/monitoring?add=monitor', '/monitoring?add=sensor', '/inventory/connections?add=virt',
    '/inventory/connections?add=net', '/inventory/connections?add=hw', '/inventory/connections?add=cloud', '/settings/hostscripts', '/events']) assert.ok(hrefs.includes(want), want);
  const read = (f) => fs.readFileSync(new URL(`../public/js/views/${f}`, import.meta.url), 'utf8');
  assert.match(read('inventory.js'), /adding === 'device' && edit\) addDevice/);
  assert.match(read('monitoring.js'), /adding === 'monitor' \|\| adding === 'sensor'/);
  assert.match(read('settings.js'), /const addGroup = takeAdd\(\);/);
});
