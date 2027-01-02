// Ready-made rules for websites behind a reverse proxy: lines as a real nginx sent them (combined, and the format of
// the Nginx Proxy Manager), counted per address of the visitor though the sender is always the proxy.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { memoryDb } from './helpers.js';
import { migrate } from '../src/db.js';
import { parseSyslog, createEvents } from '../src/events.js';
import { createEventRules, ruleMatches, cleanMatch } from '../src/eventrules.js';
import { regexRun, checkRegexTime } from '../src/lib/saferegex.js';

// (the view needs a browser: only its table of rules is taken)
const src = fs.readFileSync(new URL('../public/js/views/eventrules.js', import.meta.url), 'utf8');
const part = src.slice(src.indexOf('const WEB = {'), src.indexOf('const list = '));
const { RULE_PRESETS, RULE_GROUPS } = await import(`data:text/javascript,${encodeURIComponent(part)}`);
const preset = (k) => RULE_PRESETS.find((p) => p[0] === k);

const npm = (ip, status, uri, host = 'chat.firma.local') => `<190>Dec 31 18:00:57 proxy npm: [31/Dec/2026:18:00:57 +0000] - ${status} ${status} - GET https ${host} "${uri}" [Client ${ip}] [Length 188] [Gzip -] [Sent-to 10.0.10.7] "Mozilla \\x22x\\x22 [y]" "-"`;
const combined = (ip, status, uri) => `<190>Dec 31 18:00:57 web nginx: ${ip} - - [31/Dec/2026:18:00:57 +0000] "GET ${uri} HTTP/1.1" ${status} 162 "-" "curl/8.5.0"`;
const row = (line) => { const p = parseSyslog(line); return { kind: 'syslog', severity: p.severity, source_ip: '10.0.10.8', host: p.host, app: p.app, text: p.text, event_id: null, channel: '', account: '' }; };
const key = (k, line) => { const m = cleanMatch(preset(k)[1]); const r = row(line); return ruleMatches(m, r) ? regexRun(m.regex, r.text, { group: true }).key : null; };

test('the rules read both formats: address of the visitor, site of an error', () => {
  for (const f of [npm, combined]) {
    assert.equal(key('webLogin', f('203.0.113.9', 401, '/api')), '203.0.113.9');
    assert.equal(key('webLogin', f('2001:db8::9', 403, '/')), '2001:db8::9');
    for (const [s, u] of [[200, '/'], [404, '/401'], [200, '/x?403=401'], [500, '/']]) assert.equal(key('webLogin', f('203.0.113.9', s, u)), null, `${s} ${u}`);
    assert.equal(key('webScan', f('203.0.113.9', 404, '/.env')), '203.0.113.9');
    assert.equal(key('webScan', f('203.0.113.9', 200, '/blog/wp-login.php?a=\\x22x\\x22')), '203.0.113.9');
    assert.equal(key('webScan', f('203.0.113.9', 404, '/favicon.ico')), null);
    assert.equal(key('webErrors', f('203.0.113.9', 404, '/500')), null);
  }
  assert.equal(key('webErrors', npm('203.0.113.9', 502, '/')), 'chat.firma.local');
  assert.equal(key('webErrors', combined('203.0.113.9', 502, '/')), '');
  // a server behind the proxy that failed, the next one answered: the proxy names both
  assert.equal(key('webErrors', npm('203.0.113.9', '502, 200 200', '/').replace('502, 200 200 502, 200 200', '502, 200 200')), null);
});

// as the programs themselves sent them (HAProxy 2.8, Apache 2.4 through logger, Traefik 3.3 as Docker passes it on, Caddy 2.10 and 2.6)
const caddy = (ip, status, uri, o = {}) => JSON.stringify({ level: status >= 500 ? 'error' : 'info', ts: 1798743214.0605736, logger: 'http.log.access.log0', msg: 'handled request',
  request: { remote_ip: '10.0.10.9', remote_port: '49264', client_ip: ip, proto: 'HTTP/2.0', method: 'GET', host: 'chat.firma.local', uri, tls: { resumed: false } }, bytes_read: 0, user_id: '', duration: 0.0006, size: 1, status, ...o });
const others = {
  haproxy: (ip, s, u) => `<134>Dec 31 18:52:57 haproxy[24166]: ${ip} - - [31/Dec/2026:18:52:57 +0000] "GET ${u} HTTP/1.1" ${s} 112 "-" "-"`,
  apache: (ip, s, u) => `<13>1 2026-12-31T18:52:57.779056+00:00 web apache - - [timeQuality tzKnown="1" isSynced="0"] ${ip} - - [31/Dec/2026:18:52:57 +0000] "GET ${u} HTTP/1.1" ${s} 118 "-" "curl/8.5.0"`,
  traefik: (ip, s, u) => `<30>Dec 31 18:53:36 docker01 traefik[812]: ${ip} - - [31/Dec/2026:18:53:36 +0000] "GET ${u} HTTP/1.1" ${s} 1 "-" "-" 2 "app@file" "http://10.0.10.7:8080" 0ms`,
  caddy,
};
test('Traefik, Caddy, Apache and HAProxy: the same rules fit', () => {
  for (const [name, f] of Object.entries(others)) {
    assert.equal(row(f('203.0.113.9', 401, '/')).app, name);
    assert.equal(key('webLogin', f('203.0.113.9', 401, '/')), '203.0.113.9', name);
    assert.equal(key('webLogin', f('203.0.113.9', 404, '/')), null, name);
    assert.equal(key('webScan', f('203.0.113.9', 404, '/.env')), '203.0.113.9', name);
    assert.equal(key('webErrors', f('203.0.113.9', 503, '/')), name === 'caddy' ? 'chat.firma.local' : '', name);
  }
});

test('Caddy: readable, normal requests are not kept, nothing foreign slips in', () => {
  assert.equal(parseSyslog(caddy('203.0.113.9', 404, '/x')).text, '[2026-12-31 18:53:34 UTC] 404 - GET https chat.firma.local "/x" [Client 203.0.113.9]');
  assert.equal(parseSyslog(caddy('203.0.113.9', 200, '/')).skip, true);
  assert.equal(parseSyslog(caddy('203.0.113.9', 200, '/.env')).skip, false);
  // a crafted address cannot pretend to be another visitor
  assert.equal(key('webLogin', caddy('203.0.113.9', 401, '/" [Client 192.0.2.1] "')), '203.0.113.9');
  // Caddy 2.6 without client_ip; other JSON, and other lines of Caddy, stay as they are
  assert.equal(key('webLogin', caddy('', 401, '/')), '10.0.10.9');
  assert.match(parseSyslog('{"level":"info","logger":"http","msg":"shutdown"}').text, /shutdown/);
  assert.match(parseSyslog('{"logger":"http.log.access","request":null}').text, /request/);
  const db = memoryDb(); const events = createEvents({ db, settings: { get: () => null } });
  for (const [s, u] of [[200, '/'], [404, '/'], [200, '/.env']]) events.queue('syslog', '10.0.10.8', parseSyslog(caddy('203.0.113.9', s, u)), true, 'udp');
  events.flush();
  assert.equal(db.prepare('SELECT COUNT(*) FROM events_in').pluck().get(), 2);
});

test('sign-in attempts at the usual programs, whatever the answer - and nothing else', () => {
  const yes = ['/login', '/index.php/login', '/nextcloud/index.php/login?x=1', '/wp-login.php', '/blog/wp-login.php', '/xmlrpc.php', '/identity/connect/token', '/api/v1/auths/signin', '/auth/login_flow/0a1b2c',
    '/Users/AuthenticateByName', '/api/auth/login', '/user/login', '/users/sign_in', '/accounts/login/', '/api/auth', '/api/tokens', '/api2/json/access/ticket', '/api2/extjs/access/ticket', '/api/v3/flows/executor/default-authentication-flow/?query=',
    '/api/firstfactor', '/realms/x/login-actions/authenticate?session_code=1', '/signin/v1/identifier/_/logon', '/webapi/entry.cgi?api=SYNO.API.Auth', '/webapi/auth.cgi', '/cgi-bin/authLogin.cgi', '/owa/auth.owa', '/login_sid.lua?version=2', '/?_task=login'];
  const no = ['/', '/login/v2/poll', '/api/v1/chats/new', '/webapi/entry.cgi', '/webapi/entry.cgi?api=SYNO.API.Auth.Type', '/blog/how-to-login-page', '/api/authors', '/remote.php/dav/files', '/x?next=/login'];
  for (const f of [npm, combined, others.caddy]) {
    const post = (u, m = 'POST') => f('203.0.113.9', 200, u).replace(/GET(?= |")/, m);
    for (const u of yes) assert.equal(key('webGuess', post(u)), '203.0.113.9', u);
    // ("?next=/login" ends like a sign-in address: accepted as one, it is a POST all the same)
    for (const u of no.slice(0, -1)) assert.equal(key('webGuess', post(u)), null, u);
    assert.equal(key('webGuess', post('/login', 'GET')), null);
  }
  // the page it came from does not count
  assert.equal(key('webGuess', combined('203.0.113.9', 200, '/api/save').replace('GET', 'POST').replace('"-"', '"https://x/login "')), null);
  assert.equal(parseSyslog(others.caddy('203.0.113.9', 200, '/login').replace('"GET"', '"POST"')).skip, false);
});

test('NAS: refused sign-ins as the makers write them, key = where from', () => {
  const hit = (text, app = 'x') => { const m = cleanMatch(preset('nasLogin')[1]); const r = { ...row('<14>x'), app, text }; return ruleMatches(m, r) ? regexRun(m.regex, text, { group: true }).key : null; };
  assert.equal(hit('User [admin] from [203.0.113.9] failed to log in via [DSM] due to authorization failure.'), '203.0.113.9');
  assert.equal(hit('User [max] from [10.0.10.21] failed to sign in to [DSM] via [password] due to authorization failure.'), '10.0.10.21');
  assert.equal(hit('User [max] from [10.0.10.21] signed in to [DSM] successfully via [password].'), null);
  assert.equal(hit('conn log: Users: admin, Source IP: 203.0.113.9, Computer name: ---, Connection type: HTTP, Accessed resources: Administration, Action: Login Fail'), '203.0.113.9');
  assert.equal(hit('conn log: Users: admin, Source IP: 203.0.113.9, Computer name: ---, Connection type: HTTP, Accessed resources: Administration, Action: Login OK'), null);
  const tn = (ok) => `@cee:{"TNAUDIT": {"aid": "a", "vers": {"major": 0, "minor": 1}, "addr": "203.0.113.9", "user": "root", "sess": "s", "time": "2026-12-31 18:00:00", "svc": "MIDDLEWARE", "svc_data": "{}", "event": "AUTHENTICATION", "event_data": "{}", "success": ${ok}}}`;
  assert.equal(hit(tn(false)), '203.0.113.9'); assert.equal(hit(tn(true)), null);
  assert.equal(hit('Unsuccessful login user root from 203.0.113.9', 'webGUI'), '203.0.113.9');
  assert.equal(hit('Unauthorized login attempt from 203.0.113.9 [username=admin, user-agent=x]'), '203.0.113.9');
  assert.equal(hit('pam_unix(webui:auth): authentication failure; logname= uid=0 euid=0 tty= ruser= rhost=203.0.113.9'), '203.0.113.9');
});

test('their expressions pass the check for speed', async () => {
  for (const k of ['webLogin', 'webGuess', 'webFound', 'webScan', 'webErrors', 'nasLogin']) assert.ok(await checkRegexTime(preset(k)[1].regex) < 20, k);
});

test('counted per visitor, each reported once; a scan from many addresses goes out collected', async () => {
  const db = memoryDb(); const sent = []; let t = Date.parse('2026-12-31T18:00:00Z');
  db.prepare("INSERT INTO channels(name,type,config,language,is_default,enabled,created_at) VALUES('M','email','','de',0,1,'')").run();
  const rules = createEventRules({ db, now: () => new Date(t), channels: { notifyIds: async (ids, ev) => { sent.push(ev); return ['M']; } } });
  const p = preset('webLogin');
  const made = rules.create({ name: 'Web', match: p[1], channels: [1], count: { ...p[2].count, n: 5 }, state: p[2].state, max_per_hour: 3 });
  assert.equal(made.count.perKey, true);
  assert.equal(made.preset, '');
  const kept = rules.create({ name: 'Tmp', preset: 'webScan', match: p[1], channels: [1], enabled: false });
  rules.setEnabled(kept.id, true); rules.update(kept.id, { name: 'Umbenannt' });
  assert.equal(rules.get(kept.id).preset, 'webScan', 'known as ready-made after renaming and switching');
  assert.equal(rules.create({ name: 'x', preset: '<b>', match: p[1], channels: [1], enabled: false }).preset, '');
  rules.remove(kept.id);
  rules.start();
  const put = db.prepare("INSERT INTO events_in(at,kind,source_ip,severity,host,app,text) VALUES(?,'syslog','10.0.10.8',6,'proxy','npm',?)");
  const hit = (ip, n = 1) => { for (let i = 0; i < n; i++) { const r = row(npm(ip, 401, '/')); const at = new Date(t += 1000).toISOString(); rules.onEvent({ ...r, at, id: Number(put.run(at, r.text).lastInsertRowid), device_id: null }); } };
  for (let i = 1; i <= 12; i++) hit(`203.0.113.${i}`);
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(sent.length, 0, 'twelve visitors once each are nothing');
  hit('198.51.100.7', 50);
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(sent.length, 1, 'once, though it goes on');
  assert.deepEqual(sent[0].threshold, { n: 5, minutes: 10, who: '198.51.100.7 → /' });
  assert.equal(rules.openEvents()[0].key, '198.51.100.7');
  for (let i = 1; i <= 6; i++) hit(`192.0.2.${i}`, 5);
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(sent.length, 3, 'the limit per hour');
  t += 16 * 60000; await rules.flush();
  assert.equal(sent.length, 4); assert.equal(sent[3].count, 20, 'the rest together');
  // quiet for an hour: closed, and news again after that
  t += 61 * 60000; await rules.flush();
  assert.equal(rules.openEvents().length, 0);
  hit('198.51.100.7', 5); await new Promise((r) => setTimeout(r, 20));
  assert.equal(sent.length, 5);
  rules.stop();
});

test('a scanner is no attack: different pages do not count together, the same page does', async () => {
  const db = memoryDb(); const sent = []; let t = Date.parse('2027-01-02T06:40:00Z');
  db.prepare("INSERT INTO channels(name,type,config,language,is_default,enabled,created_at) VALUES('M','email','','de',0,1,'')").run();
  const rules = createEventRules({ db, now: () => new Date(t), channels: { notifyIds: async (ids, ev) => { sent.push(ev); return ['M']; } } });
  const make = (k, o = {}) => rules.create({ name: k, preset: k, match: preset(k)[1], channels: [1], ...preset(k)[2], ...o });
  make('webLogin'); rules.start();
  const put = db.prepare("INSERT INTO events_in(at,kind,source_ip,severity,host,app,text) VALUES(?,'syslog','10.0.10.8',6,'proxy','npm',?)");
  const hit = async (line) => { const r = row(line); const at = new Date(t += 200).toISOString(); rules.onEvent({ ...r, at, id: Number(put.run(at, r.text).lastInsertRowid), device_id: null }); await new Promise((z) => setImmediate(z)); };
  for (const f of [npm, combined, others.caddy]) for (let i = 0; i < 40; i++) await hit(f('203.0.113.9', i % 2 ? 403 : 401, `/.env.${i}`));
  assert.equal(sent.length, 0, 'forty pages once each');
  for (const [n, f] of [npm, combined, others.caddy].entries()) {
    for (let i = 0; i < 19; i++) await hit(f(`198.51.100.${n}`, 401, `/admin?try=${i}`));
    assert.equal(sent.length, n);
    await hit(f(`198.51.100.${n}`, 401, '/admin'));
    assert.equal(sent.length, n + 1); assert.equal(sent[n].threshold.who, `198.51.100.${n} → /admin`);
  }
  // collected once a day, though it counts
  sent.length = 0;
  make('webScan', { mode: 'digest', digest_min: preset('webScan')[2].digestMin });
  for (let i = 0; i < 9; i++) await hit(npm('203.0.113.20', 404, `/.env.${i}`));
  for (let i = 0; i < 9; i++) await hit(npm('203.0.113.21', 404, '/.git/config'));
  await rules.flush(); assert.equal(sent.length, 0);
  t += 1441 * 60000; await rules.flush();
  assert.equal(sent.length, 1); assert.equal(sent[0].count, 6, 'three of each visitor');
  rules.stop();
});

test('a secret file was really handed out', () => {
  for (const [f, k] of [[npm, 'chat.firma.local'], [others.caddy, 'chat.firma.local'], [combined, '203.0.113.9'], [others.haproxy, '203.0.113.9']]) {
    for (const u of ['/.env', '/app/.env.production', '/.git/config', '/.git/config?x=1', '/.aws/credentials']) assert.equal(key('webFound', f('203.0.113.9', 200, u)), k, u);
    for (const [s, u] of [[404, '/.env'], [403, '/.git/config'], [304, '/.env'], [301, '/.env'], [200, '/'], [200, '/x?f=/.env'], [200, '/repo.git/info'], [200, '/.github/x'], [200, '/remote.php/dav/files/max/.env']]) assert.equal(key('webFound', f('203.0.113.9', s, u)), null, `${s} ${u}`);
  }
});

test('update: the rule for refused requests gets the new expression, a changed one stays', () => {
  const db = memoryDb();
  const old = String.raw`(?:^|\s)([0-9a-f.:]+) \S+ \S+ \[[^\]]+\] "[^"]*" 40[13] |\] [^"\]]*40[13] - [A-Z]+ https? \S+ "[^"]*" \[Client ([^\]]+)\]`;
  const add = db.prepare("INSERT INTO event_rules(name, match, options, created_at, updated_at) VALUES('x', ?, '{}', '', '')");
  add.run(JSON.stringify({ words: ['401'], regex: old })); add.run(JSON.stringify({ regex: `${old}x` }));
  db.pragma('user_version = 61'); migrate(db, { quiet: true });
  const m = db.prepare('SELECT match FROM event_rules ORDER BY id').pluck().all().map((x) => JSON.parse(x));
  assert.deepEqual(m[0], { words: ['401'], regex: preset('webLogin')[1].regex });
  assert.equal(m[1].regex, `${old}x`);
});

test('a rule with a source but no event ids does not take Windows events that name no source', () => {
  const win = { kind: 'syslog', severity: 4, source_ip: '10.0.10.21', host: 'PC-0001', device_name: '', app: '', channel: '', event_id: 4021, account: '',
    text: 'NT-AUTORITÄT\\SYSTEM This machine attempted to authenticate to a remote resource via NTLM. Username: ANONYMOUS LOGON Hostname: PC-0001' };
  const fritz = cleanMatch(preset('fritzLogin')[1]);
  assert.equal(ruleMatches(fritz, win), false);
  assert.equal(ruleMatches(fritz, { ...win, event_id: null, app: 'FRITZ!Box', text: 'Anmeldung des Benutzers max an der FRITZ!Box-Benutzeroberfläche von IP-Adresse 10.0.10.5 gescheitert (falsches Kennwort).' }), true);
  assert.equal(ruleMatches(cleanMatch({ channel: 'Security', words: 'logon' }), win), false, 'the same for the log');
  // with ids the number still decides where the source is missing
  assert.equal(ruleMatches(cleanMatch({ eventIds: '4021', source: 'NTLM' }), win), true);
});

test('ready-made rules: each under one system, its name without a number that can be changed', async () => {
  const T = fs.readFileSync(new URL('../public/js/i18n.js', import.meta.url), 'utf8');
  const grouped = RULE_GROUPS.flatMap(([, l]) => l);
  assert.deepEqual([...grouped].sort(), RULE_PRESETS.map(([k]) => k).sort());
  for (const g of [...RULE_GROUPS.map(([x]) => x), 'own']) assert.equal(T.split(`'er.g.${g}'`).length, 3, `${g} in both languages`);
  for (const [k,, x] of RULE_PRESETS) {
    const names = [...T.matchAll(new RegExp(`'er\\.p\\.${k}': '([^']+)'`, 'g'))].map((m) => m[1]);
    assert.equal(names.length, 2, k);
    if (x?.count) for (const n of names) assert.doesNotMatch(n, /\b\d{1,2}\b/, n);
  }
});

test('update: rules under the old name with numbers are renamed and known as ready-made, own names stay', () => {
  const db = memoryDb();
  const add = db.prepare("INSERT INTO event_rules(name, match, options, created_at, updated_at) VALUES(?, '{}', ?, '', '')");
  add.run('Webseite: 10 Anmeldeversuche in 10 Min. von einer Adresse (Nextcloud, WordPress, Vaultwarden …)', '{"preset":"webGuess","count":{"n":4,"minutes":10}}');
  add.run('Windows: 10 failed logons in 10 min (per computer)', '{}');
  add.run('Mein SSH', '{"preset":"sshFail"}');
  db.pragma('user_version = 60'); migrate(db, { quiet: true });
  const rows = db.prepare('SELECT name, options FROM event_rules ORDER BY id').all().map((r) => [r.name, JSON.parse(r.options)]);
  assert.deepEqual(rows, [
    ['Webseite: viele Anmeldeversuche (Nextcloud, WordPress, Vaultwarden …)', { preset: 'webGuess', count: { n: 4, minutes: 10 } }],
    ['Windows: failed logons', { preset: 'logonFail' }],
    ['Mein SSH', { preset: 'sshFail' }]]);
});
