// The event log of a FRITZ!Box in the messages, and its own access from the internet - against a box rebuilt here.
import test from 'node:test';
import assert from 'node:assert/strict';
import https from 'node:https';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { startApp, tmp } from './helpers.js';
import { parseBoxLog, severityOf, newEntries } from '../src/boxlog.js';
import { ruleMatches, cleanMatch } from '../src/eventrules.js';
import { boxCertificate, readBox, digestHeader, digestChallenge } from '../src/tr064.js';

const ev = (id, time, msg, group = 'sys', date = '31.12.26') => `<Event><id>${id}</id><group>${group}</group><date>${date}</date><time>${time}</time><msg>${msg}</msg></Event>`;
const xml = (...l) => `<?xml version="1.0"?><DeviceLog>${l.join('')}</DeviceLog>`;
const own = (time, ip = '10.0.10.20') => ev(506, time, `Anmeldung einer App des Benutzers "womn" von IP-Adresse ${ip}.`);
const bad = (time) => ev(503, time, 'Anmeldung des Benutzers "admin" an der FRITZ!Box-Benutzeroberfläche von IP-Adresse 203.0.113.9 gescheitert (falsches Kennwort).');

test('the list: entities, control characters, nothing that is none', () => {
  assert.deepEqual(parseBoxLog(xml(ev(23, '10:00:00', 'A &amp; B\n&lt;x&gt;', 'net'))), [{ id: 23, group: 'net', when: '31.12.26 10:00:00', text: 'A & B <x>' }]);
  assert.deepEqual(parseBoxLog('<DeviceLog/>'), []);
  assert.equal(parseBoxLog('<html>Anmeldung</html>'), null);
});

test('refused sign-ins are warnings, at the WiFi notices, the rest information', () => {
  const s = (text, group = 'sys') => severityOf({ text, group });
  assert.equal(s('Anmeldung des Benutzers x an der FRITZ!Box-Benutzeroberfläche von IP-Adresse 203.0.113.9 gescheitert (falsches Kennwort).'), 4);
  assert.equal(s('Login of user x to the user interface from IP address 203.0.113.9 failed (incorrect password).'), 4);
  assert.equal(s('WLAN-Anmeldung ist gescheitert (5 GHz): Ungültiger WLAN-Schlüssel.', 'wlan'), 5);
  assert.equal(s('Internetverbindung wurde erfolgreich hergestellt.', 'net'), 6);
});

test('the ready-made rule: sign-ins at the box, not at the WiFi or of a phone number', () => {
  const src = fs.readFileSync(new URL('../public/js/views/eventrules.js', import.meta.url), 'utf8');
  const m = cleanMatch(Function(`return ${/\['fritzLogin', (\{.*\})\],/.exec(src)[1]}`)());
  const hit = (text, group = 'sys') => ruleMatches(m, { kind: 'syslog', severity: severityOf({ text, group }), source_ip: '10.0.10.1', host: 'fritz.box', app: 'FRITZ!Box', text, event_id: null, channel: '', account: '' });
  assert.equal(hit('Anmeldung des Benutzers x an der FRITZ!Box-Benutzeroberfläche von IP-Adresse 203.0.113.9 gescheitert (falsches Kennwort).'), true);
  assert.equal(hit('Login of user x to the user interface from IP address 203.0.113.9 failed (incorrect password).'), true);
  assert.equal(hit('WLAN-Anmeldung ist gescheitert (5 GHz): Ungültiger WLAN-Schlüssel.', 'wlan'), false);
  assert.equal(hit('Anmeldung der Internetrufnummer 0351000 war nicht erfolgreich. Ursache: Gegenstelle antwortet nicht.', 'fon'), false);
  assert.equal(hit('Anmeldung des Benutzers x von IP-Adresse 10.0.10.21.'), false);
});

test('new = not there before; own sign-ins only from their usual address', () => {
  const P = (...l) => parseBoxLog(xml(...l));
  let r = newEntries(P(own('10:00:00'), ev(23, '09:00:00', 'alt', 'net')), null, 'womn');
  assert.deepEqual(r.news, [], 'the first reading learns');
  assert.equal(r.state.self, '10.0.10.20');
  r = newEntries(P(own('10:15:00'), bad('10:12:00'), ev(24, '10:11:00', 'neu', 'net'), own('10:00:00'), ev(23, '09:00:00', 'alt', 'net')), r.state, 'womn');
  assert.deepEqual(r.news.map((e) => e.when.slice(9)), ['10:11:00', '10:12:00'], 'oldest first');
  // the same user from elsewhere; then the clock goes back, then the box was restarted (list begins anew)
  r = newEntries(P(own('10:30:00'), own('10:20:00', '10.0.10.99')), r.state, 'womn');
  assert.deepEqual(r.news.map((e) => /99/.test(e.text)), [true, false], 'the usual address is said once more after that');
  r = newEntries(P(ev(1, '02:10:00', 'Neustart')), r.state, 'womn');
  assert.equal(r.news.length, 1);
  assert.equal(newEntries(P(ev(1, '02:10:00', 'Neustart')), r.state, 'womn').news.length, 0);
});

const key = path.join(tmp, 'bl.key'); const crt = path.join(tmp, 'bl.crt');
execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', key, '-out', crt, '-days', '30', '-subj', '/CN=fritz'], { stdio: 'ignore' });
const box = { log: xml(own('10:00:00'), bad('09:00:00')), remote: 1, port: 45443, asked: [] };
const challenge = 'Digest realm="HTTPS Access",nonce="n1",algorithm=MD5,qop="auth"';
const server = https.createServer({ key: fs.readFileSync(key), cert: fs.readFileSync(crt) }, (req, res) => {
  req.resume(); req.on('end', () => {
    if (req.url === '/tr64desc.xml') { res.end('<root/>'); return; }
    const a = req.headers.authorization || ''; const f = (k) => new RegExp(`${k}="?([^",]+)`).exec(a)?.[1];
    if (a !== digestHeader(digestChallenge(challenge), { user: 'womn', password: 'geheim', method: req.method, uri: req.url, nc: parseInt(f('nc') || '0', 16), cnonce: f('cnonce') })) { res.writeHead(401, { 'WWW-Authenticate': challenge }).end(); return; }
    if (req.url.startsWith('/devicelog.lua')) { res.end(box.log); return; }
    const [, type, action] = /:service:([\w-]+):1#([\w-]+)"/.exec(req.headers.soapaction); box.asked.push(action);
    const out = { GetInfo: { DeviceInfo: '<NewModelName>FRITZ!Box 7530 AX</NewModelName>', 'X_AVM-DE_RemoteAccess': `<NewEnabled>${box.remote}</NewEnabled><NewPort>${box.port}</NewPort>` }[type],
      'X_AVM-DE_GetDeviceLogPath': '<NewDeviceLogPath>/devicelog.lua?sid=abc</NewDeviceLogPath>', GetPortMappingNumberOfEntries: type === 'WANPPPConnection' ? '<NewPortMappingNumberOfEntries>0</NewPortMappingNumberOfEntries>' : '' }[action];
    if (out) res.end(out); else res.writeHead(500).end('<errorCode>401</errorCode>');
  });
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const { port } = server.address();

test('through the app: messages, rule filter, remote access said at once, switched off', async () => {
  const app = await startApp(); const { call, ctx, db } = app;
  try {
    ctx.internetLine.setReaderForTests(async () => ({ status: 'connected', uptime: 9, ip: '203.0.113.7', ip6: '', down: 250, up: 40, model: '', os: '' }));
    ctx.internetLine.setBoxForTests({ certificate: () => boxCertificate('127.0.0.1', port), read: (o) => readBox({ ...o, ip: '127.0.0.1', port }) });
    await call('POST', '/api/setup', { username: 'testadmin', password: 'Sicher-Passwort-1', code: 'setup-123' });
    const sent = []; const real = ctx.channels.notifyIds; ctx.channels.notifyIds = async (ids, e) => { sent.push(e); return ['M']; };
    const id = (await call('POST', '/api/devices', { name: 'fritz.box', ip: '10.0.10.1', type: 'router', vendor: 'AVM' })).data.id;
    await call('PUT', `/api/devices/${id}/internet-line`, { on: true });
    const saved = await call('PUT', `/api/devices/${id}/line-access`, { user: 'womn', password: 'geheim' });
    assert.equal(saved.status, 200, JSON.stringify(saved.data));
    assert.equal(saved.data.access.log, true, 'on by default');
    assert.deepEqual(saved.data.access.data.remote, { on: true, port: 45443 });
    await new Promise((r) => setTimeout(r, 30));
    assert.deepEqual(sent.map((e) => [e.kind, e.forwards[0].proto, e.forwards[0].port, e.forwards[0].descr]), [['portForward', 'HTTPS', 45443, '@remote']], 'already on at the first reading: said');
    const { eventText } = await import('../src/monitor/notify.js');
    assert.match(eventText(sent[0], 'de'), /HTTPS 45443 → Oberfläche der FRITZ!Box selbst/);
    const messages = () => { ctx.events.flush(); return db.prepare("SELECT source_ip, host, app, severity, text, device_id FROM events_in WHERE app='FRITZ!Box' ORDER BY id").all(); };
    assert.equal(messages().length, 0);
    box.log = xml(own('10:15:00'), bad('10:14:00'), own('10:00:00'), bad('09:00:00'));
    await ctx.internetLine.pollAccess(id, { force: true });
    const m = messages();
    assert.equal(m.length, 1);
    assert.deepEqual([m[0].source_ip, m[0].host, m[0].severity, m[0].device_id], ['10.0.10.1', 'fritz.box', 4, id]);
    assert.match(m[0].text, /^\[31\.12\.26 10:14:00\] Anmeldung des Benutzers "admin"/);
    assert.equal(sent.length, 1, 'the access from outside is known now');
    assert.equal(db.prepare('SELECT transport FROM event_senders').pluck().get(), 'box');
    // switched off: not even asked for
    await call('PUT', `/api/devices/${id}/line-access`, { user: 'womn', log: false });
    box.asked.length = 0; box.log = xml(bad('11:00:00'));
    await ctx.internetLine.pollAccess(id, { force: true });
    assert.equal(messages().length, 1); assert.equal(box.asked.includes('X_AVM-DE_GetDeviceLogPath'), false);
    ctx.channels.notifyIds = real;
  } finally { server.close(); await app.close(); }
});
