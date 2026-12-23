// Settings → Privacy: the record of processing activities - the facts follow the settings, the typed part is kept,
// only administrators see it and it never gets into the diagnostic package.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp } from './helpers.js';
import { unzip } from '../src/lib/zip.js';

const app = await startApp();
const { call, db } = app;
const settings = app.ctx.settings;
test.after(() => app.close());
assert.equal((await call('POST', '/api/setup', { username: 'testadmin', password: 'Sicher-Passwort-1', code: 'setup-123' })).status, 200);
const get = async () => (await call('GET', '/api/privacy')).data;

test('the facts follow the settings', async () => {
  let f = (await get()).facts;
  assert.equal(f.events.on, false);
  assert.equal(f.users.local, 1);
  settings.set('events.syslog', true); settings.set('events.keepDays', 12); settings.set('backup.keep', 5); settings.set('scan.keepScans', 7);
  settings.set('events.winAllow', '4625,4740'); settings.set('events.winDeny', '');
  f = (await get()).facts;
  assert.deepEqual([f.events.on, f.events.keepDays, f.keep.backups, f.keep.scans], [true, 12, 5, 7]);
  assert.deepEqual([f.events.failedLogons, f.events.logons], [true, false]);
  settings.set('events.winAllow', ''); settings.set('events.winDeny', '4624');
  assert.equal((await get()).facts.events.logons, false);
  settings.set('events.winDeny', '');
  assert.equal((await get()).facts.events.logons, true);
  const add = db.prepare("INSERT INTO channels(name,type,config,enabled,created_at) VALUES(?,?,'',?,?)");
  const at = new Date().toISOString();
  add.run('a', 'telegram', 1, at); add.run('b', 'email', 1, at); add.run('c', 'slack', 0, at);
  assert.deepEqual((await get()).facts.channels, [{ type: 'email', n: 1, outside: false }, { type: 'telegram', n: 1, outside: true }]);
});

test('what was typed is kept, cleaned and limited; unknown fields are left out', async () => {
  const r = await call('PUT', '/api/privacy', { controller: 'Muster GmbH\r\nMusterstraße 1', council: 'agreed', councilDate: '2026-12-01', reviewed: 'gestern', notes: 'x'.repeat(5000), other: 'no', dpo: { a: 1 } });
  assert.equal(r.status, 200);
  const { record } = await get();
  assert.equal(record.controller, 'Muster GmbH\nMusterstraße 1');
  assert.deepEqual([record.council, record.councilDate, record.reviewed, record.dpo, record.notes.length], ['agreed', '2026-12-01', '', '', 2000]);
  assert.equal('other' in record, false);
  await call('PUT', '/api/privacy', { council: 'whatever' });
  assert.equal((await get()).record.council, 'agreed', 'an unknown choice changes nothing');
  assert.ok(db.prepare("SELECT 1 FROM audit WHERE action='settings.privacy'").get());
});

test('only administrators; never in the diagnostic package', async () => {
  app.ctx.users.create({ username: 'leser', password: 'Sicher-Passwort-2', role: 'viewer' });
  for (const anon of [1, 0]) {
    const res = await call('GET', `/api/diagnostics/package?days=1&anon=${anon}`, undefined, { raw: true });
    const text = Object.values(unzip(Buffer.from(await res.arrayBuffer()))).map((b) => b.toString('utf8')).join('\n');
    assert.ok(text.includes('scan.keepScans'), 'the settings are in the package');
    assert.equal(/Musterstra|privacy\.record/.test(text), false);
  }
  assert.equal((await call('GET', '/api/privacy', undefined, { who: 'nobody' })).status, 401);
  const who = { who: 'viewer' };
  assert.equal((await call('POST', '/api/login', { username: 'leser', password: 'Sicher-Passwort-2' }, who)).status, 200);
  assert.equal((await call('GET', '/api/privacy', undefined, who)).status, 403);
  assert.equal((await call('PUT', '/api/privacy', { controller: 'x' }, who)).status, 403);
  assert.equal((await get()).record.controller, 'Muster GmbH\nMusterstraße 1');
});

test('every text of the sheet exists in German and English', async () => {
  const fs = await import('node:fs');
  const read = (f) => fs.readFileSync(new URL(`../public/js/${f}`, import.meta.url), 'utf8');
  const i18n = read('i18n.js');
  const keys = new Set([...read('views/privacy.js').matchAll(/'(priv\.[A-Za-z0-9.]+)'/g)].map((m) => m[1]));
  assert.ok(keys.size > 50);
  for (const k of keys) assert.equal(i18n.split(`'${k}':`).length - 1, 2, k);
});
