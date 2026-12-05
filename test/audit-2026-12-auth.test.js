// Code audit 2026-12, accounts and rights: the admin routes for the password and the two-factor sign-in of other
// accounts are not a way around the re-check on one's own account, and a user limited to locations does not see the
// device names of connections (hypervisors) of other locations.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp } from './helpers.js';
import { totpAt } from '../src/auth/totp.js';

const app = await startApp();
const { call, db } = app;
test.after(() => app.close());
const at = () => new Date().toISOString();
const ADMIN_PW = 'Sicher-Passwort-1';
let adminId;

test('setup', async () => {
  assert.equal((await call('POST', '/api/setup', { username: 'admin1', password: ADMIN_PW, code: 'setup-123' })).status, 200);
  adminId = db.prepare("SELECT id FROM users WHERE username='admin1'").get().id;
});

test('an admin session alone cannot set its own password or switch off its own 2FA through the admin routes', async () => {
  // two-factor sign-in on for the admin
  const s = await call('POST', '/api/me/2fa/setup');
  const code = totpAt(s.data.secret, Math.floor(Date.now() / 30000));
  assert.equal((await call('POST', '/api/me/2fa/enable', { password: ADMIN_PW, code })).status, 200);
  const pw = await call('POST', `/api/users/${adminId}/password`, { password: 'Uebernommen-Passwort-9' });
  assert.equal(pw.status, 400);
  assert.match(JSON.stringify(pw.data), /ownAccount|Mein Konto|My account/);
  assert.equal((await call('DELETE', `/api/users/${adminId}/2fa`)).status, 400);
  const u = db.prepare('SELECT totp_enabled FROM users WHERE id=?').get(adminId);
  assert.equal(u.totp_enabled, 1, '2FA stays on');
  assert.equal((await call('POST', '/api/login', { username: 'admin1', password: 'Uebernommen-Passwort-9' }, { who: 'x' })).status, 401, 'the password did not change');
});

test('the admin routes still work for other accounts', async () => {
  const c = await call('POST', '/api/users', { username: 'leser', password: 'Sicher-Passwort-3', role: 'viewer' });
  assert.equal(c.status, 201);
  assert.equal((await call('POST', `/api/users/${c.data.id}/password`, { password: 'Sicher-Passwort-4' })).status, 200);
});

test('GET /api/proxmox: no device names of other locations for a user limited to locations', async () => {
  const lA = Number(db.prepare("INSERT INTO locations(name,created_at) VALUES('Filiale A',?)").run(at()).lastInsertRowid);
  const lB = Number(db.prepare("INSERT INTO locations(name,created_at) VALUES('Zentrale',?)").run(at()).lastInsertRowid);
  const dev = Number(db.prepare("INSERT INTO devices(name,type,ip,location_id,created_at,updated_at) VALUES('HV-ZENTRALE','server','10.0.10.20',?,?,?)").run(lB, at(), at()).lastInsertRowid);
  db.prepare("INSERT INTO proxmox_hosts(name,kind,url,token_id,created_at,device_id) VALUES('HV-01','hyperv','',' ',?,?)").run(at(), dev);
  assert.equal((await call('POST', '/api/users', { username: 'filiale', password: 'Sicher-Passwort-5', role: 'editor', locations: [lA] })).status, 201);
  assert.equal((await call('POST', '/api/login', { username: 'filiale', password: 'Sicher-Passwort-5' }, { who: 'f' })).status, 200);
  const r = await call('GET', '/api/proxmox', undefined, { who: 'f' });
  assert.equal(r.status, 200);
  assert.ok(!JSON.stringify(r.data).includes('HV-ZENTRALE'), JSON.stringify(r.data));
  // an editor without a limit still sees which device it belongs to
  assert.equal((await call('POST', '/api/users', { username: 'alle', password: 'Sicher-Passwort-6', role: 'editor' })).status, 201);
  assert.equal((await call('POST', '/api/login', { username: 'alle', password: 'Sicher-Passwort-6' }, { who: 'e' })).status, 200);
  assert.ok(JSON.stringify((await call('GET', '/api/proxmox', undefined, { who: 'e' })).data).includes('HV-ZENTRALE'));
});
