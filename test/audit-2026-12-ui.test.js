// Code audit 2026-12, usability: an account limited to locations is not offered "no location" (the server refuses
// it - and now says at the field why), the scan page tells it what to do, new accounts do not get the "what has moved"
// guide, singular texts, English pages without German examples, help texts that match the roles, translated states.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { startApp } from './helpers.js';
import { checkText } from '../public/js/checktext.js';
import { GUIDE } from '../public/js/guideversion.js';

const root = path.join(import.meta.dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const { TEXTS } = await import('../public/js/i18n.js');

test('device forms: the location choices come from one helper that leaves out "none" for limited accounts', async () => {
  const common = read('public/js/views/common.js');
  assert.match(common, /export function locationChoices\(locations, limited, current = ''\)/);
  for (const f of ['public/js/views/inventory.js', 'public/js/views/device.js']) {
    const src = read(f);
    assert.ok(!src.includes("select('location_id', [['', t('none')]"), `${f}: no fixed "none" for every account`);
    assert.ok(src.includes('locationChoices(locations, !!state.user?.locations?.length'), f);
  }
});

const app = await startApp();
const { call, db } = app;
test.after(() => app.close());

test('a limited editor saving a device without a location gets the reason at the location field', async () => {
  assert.equal((await call('POST', '/api/setup', { username: 'admin1', password: 'Sicher-Passwort-1', code: 'setup-123' })).status, 200);
  const loc = Number(db.prepare("INSERT INTO locations(name,created_at) VALUES('Filiale',?)").run(new Date().toISOString()).lastInsertRowid);
  assert.equal((await call('POST', '/api/users', { username: 'filiale', password: 'Sicher-Passwort-2', role: 'editor', locations: [loc] })).status, 201);
  assert.equal((await call('POST', '/api/login', { username: 'filiale', password: 'Sicher-Passwort-2' }, { who: 'f' })).status, 200);
  const r = await call('POST', '/api/devices', { name: 'PC-0001', type: 'computer', location_id: null }, { who: 'f' });
  assert.equal(r.status, 403);
  assert.match(JSON.stringify(r.data), /location_id/);
  assert.equal((await call('POST', '/api/devices', { name: 'PC-0001', type: 'computer', location_id: loc }, { who: 'f' })).status, 201);
});

test('accounts created from now on do not get the "what has moved" guide; the first admin neither', async () => {
  for (const name of ['admin1', 'filiale']) assert.equal(db.prepare('SELECT guide FROM users WHERE username=?').get(name).guide, GUIDE, name);
  assert.match(read('public/js/guide.js'), /import \{ GUIDE \} from '\.\/guideversion\.js'/);
});

test('scan page: a limited account without subnets is told who adds them, and gets no start button that cannot work', () => {
  const src = read('public/js/views/scan.js');
  assert.match(src, /state\.user\.locations \? 'scan\.noSubnetsLimited'/);
  assert.match(src, /state\.user\.locations && !usable\.length \? null :/);
  for (const l of ['de', 'en']) assert.ok(TEXTS[l]['scan.noSubnetsLimited'], l);
});

test('texts: singular forms, the port count of the scan, roles help, connection groups, plugin examples, quotes', () => {
  const { de, en } = TEXTS;
  assert.equal(de['dash.monDownOne'], '1 Monitor gestört');
  assert.equal(en['dash.leadPendingOne'], 'No fault known - 1 check is still to come.');
  assert.match(read('public/js/views/dashboard.js'), /mon\.down\.length === 1 \? 'dash\.monDownOne'/);
  assert.match(de['scan.lead'], /26 typische Ports/);
  assert.match(en['scan.lead'], /26 typical ports/);
  assert.match(en['set.help.users'], /Read only .*Editor .*Editors and read-only accounts can be limited/);
  assert.match(de['set.help.users'], /Nur lesen .*Bearbeiter und Konten mit „Nur lesen“/);
  assert.ok(!/network controllers/.test(en['conn.none']));
  assert.ok(!/letzte Sicherung|Lizenzserver|Freier Speicher/.test(en['plg.exCheck'] + en['plg.exValue']), 'no German example on English pages');
  assert.ok(!read('public/js/views/plugins.js').includes('Lizenzserver'));
  assert.ok(!read('public/js/views/events.js').includes('`„${'), 'quotes come from the texts');
  assert.equal(en['ev.quoted'], '“{q}”');
  assert.match(read('public/js/views/settings.js'), /del\(`\/ignored\/\$\{x\.id\}`\); toast\(t\('ign\.restored'\)\)/);
  assert.ok(!read('public/js/views/snmpdev.js').includes("'aria-label': `${p.name}: ${p.status}`"), 'port state translated for screen readers');
});

test('the own password is not offered under "Reset password" in the user list (it needs the current one)', () => {
  assert.match(read('public/js/views/settings.js'), /u\.source === 'ldap' \|\| u\.id === state\.user\.id \? null : btn\(t\('users\.resetPassword'\)/);
});

test('tunnel states of pfSense read in German', () => {
  assert.equal(checkText('connecting', 'de'), 'verbindet');
  assert.equal(checkText('established', 'de'), 'verbunden');
});
