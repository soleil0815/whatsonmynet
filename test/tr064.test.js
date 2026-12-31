// A user of the FRITZ!Box for more values (TR-064): digest sign-in over TLS with the certificate of the box pinned, DSL
// quality, FRITZ!OS update, devices signed in - against a box rebuilt here.
import test from 'node:test';
import assert from 'node:assert/strict';
import https from 'node:https';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { unzip } from '../src/lib/zip.js';
import { startApp, tmp } from './helpers.js';
import { boxCertificate, readBox, digestHeader, digestChallenge, parseHosts, usableHostName } from '../src/tr064.js';
import { sensorCheck, metricsFor } from '../src/monitor/sensors.js';
import { explain } from '../src/monitor/explain.js';
import { checkText } from '../public/js/checktext.js';

function selfSigned(name) {
  const key = path.join(tmp, `${name}.key`); const crt = path.join(tmp, `${name}.crt`);
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', key, '-out', crt, '-days', '30', '-subj', `/CN=${name}`], { stdio: 'ignore' });
  return { key: fs.readFileSync(key), cert: fs.readFileSync(crt) };
}
const certA = selfSigned('fritz-a'); const certB = selfSigned('fritz-b');
const box = { user: 'whatsonmynet', password: 'Sehr-Geheim-äß-1', rights: true, dsl: true, update: false, refused: 0, seen: [], nonce: 'n1', hostPath: '/devicehostlist.lua?sid=abc123' };
const HOSTS = `<?xml version="1.0"?><List>
<Item><Index>1</Index><IPAddress>10.0.10.21</IPAddress><MACAddress>02:11:22:33:44:21</MACAddress><Active>1</Active><HostName>PC-0021</HostName><InterfaceType>Ethernet</InterfaceType><X_AVM-DE_FriendlyName>B&amp;B &lt;Empfang&gt;</X_AVM-DE_FriendlyName><X_AVM-DE_Guest>0</X_AVM-DE_Guest></Item>
<Item><Index>2</Index><IPAddress>10.0.10.22</IPAddress><MACAddress>02:11:22:33:44:22</MACAddress><Active>0</Active><HostName>PC-10-0-10-22</HostName><InterfaceType>802.11</InterfaceType><X_AVM-DE_Guest>1</X_AVM-DE_Guest></Item>
<Item><Index>3</Index><IPAddress></IPAddress><MACAddress></MACAddress><Active>0</Active><HostName>nichts</HostName></Item></List>`;
function handler(req, res) {
  let body = '';
  req.on('data', (c) => { body += c; });
  req.on('end', () => {
    const a = req.headers.authorization || '';
    box.seen.push([req.url, a]);
    if (req.url === '/tr64desc.xml') { res.end('<root><service><serviceType>urn:dslforum-org:service:Hosts:1</serviceType><controlURL>/upnp/control/hosts</controlURL></service></root>'); return; }
    const f = (k) => new RegExp(`${k}="?([^",]+)`).exec(a)?.[1];
    // (the calculation itself is checked against the example of RFC 7616 below)
    const challenge = `Digest realm="HTTPS Access",nonce="${box.nonce}",algorithm=MD5,qop="auth"`;
    const want = digestHeader(digestChallenge(challenge), { user: box.user, password: box.password, method: req.method, uri: req.url, nc: parseInt(f('nc') || '0', 16), cnonce: f('cnonce') });
    if (a !== want) {
      if (a && f('nonce') === box.nonce) box.refused++;
      res.writeHead(401, { 'WWW-Authenticate': challenge }).end();
      return;
    }
    if (req.url === box.hostPath) { res.end(HOSTS); return; }
    const action = /#([\w-]+)"/.exec(req.headers.soapaction || '')?.[1];
    const type = /:service:(\w+):/.exec(req.headers.soapaction || '')?.[1];
    const fault = (code) => res.writeHead(500).end(`<s:Envelope><s:Body><s:Fault><detail><UPnPError><errorCode>${code}</errorCode></UPnPError></detail></s:Fault></s:Body></s:Envelope>`);
    if (type === 'Hosts' && !box.rights) { fault(606); return; }
    if (type === 'WANDSLInterfaceConfig' && !box.dsl) { fault(401); return; }
    const out = { DeviceInfo: '<NewModelName>FRITZ!Box 7590 AX</NewModelName><NewSerialNumber>02AABBCCDDEE</NewSerialNumber><NewSoftwareVersion>259.08.02</NewSoftwareVersion>',
      UserInterface: `<NewUpgradeAvailable>${box.update ? 1 : 0}</NewUpgradeAvailable><NewX_AVM-DE_Version>${box.update ? '259.08.20' : ''}</NewX_AVM-DE_Version>`,
      WANDSLInterfaceConfig: '<NewEnable>1</NewEnable><NewStatus>Up</NewStatus><NewUpstreamCurrRate>40000</NewUpstreamCurrRate><NewDownstreamCurrRate>250000</NewDownstreamCurrRate><NewUpstreamMaxRate>46700</NewUpstreamMaxRate><NewDownstreamMaxRate>298400</NewDownstreamMaxRate><NewUpstreamNoiseMargin>80</NewUpstreamNoiseMargin><NewDownstreamNoiseMargin>65</NewDownstreamNoiseMargin><NewUpstreamAttenuation>0</NewUpstreamAttenuation><NewDownstreamAttenuation>140</NewDownstreamAttenuation>',
      Hosts: `<NewX_AVM-DE_HostListPath>${box.hostPath}</NewX_AVM-DE_HostListPath>` }[type];
    if (!out || !body.includes(`<u:${action} `)) { fault(401); return; }
    res.end(`<s:Envelope><s:Body><u:${action}Response>${out}</u:${action}Response></s:Body></s:Envelope>`);
  });
}
const listen = async (cert) => { const s = https.createServer(cert, handler); await new Promise((r) => s.listen(0, '127.0.0.1', r)); return s; };
const A = await listen(certA); const B = await listen(certB);
let port = A.address().port;
const app = await startApp();
const { call, db, ctx } = app;
ctx.internetLine.setReaderForTests(async () => ({ status: 'connected', uptime: 9000, ip: '203.0.113.7', ip6: '', access: 'DSL', down: 250, up: 40, rateIn: 1, rateOut: 1, bytesIn: 1, bytesOut: 1, model: '', os: '' }));
ctx.internetLine.setBoxForTests({ certificate: () => boxCertificate('127.0.0.1', port), read: (o) => readBox({ ...o, ip: '127.0.0.1', port }) });
test.after(() => { A.close(); B.close(); return app.close(); });
assert.equal((await call('POST', '/api/setup', { username: 'testadmin', password: 'Sicher-Passwort-1', code: 'setup-123' })).status, 200);
const id = (await call('POST', '/api/devices', { name: 'fritz.box', ip: '10.0.10.1', type: 'router', vendor: 'AVM' })).data.id;
const pc = (await call('POST', '/api/devices', { name: 'Empfang', ip: '10.0.10.21', mac: '02:11:22:33:44:21', type: 'computer' })).data.id;
const url = `/api/devices/${id}/line-access`;
const access = { user: 'whatsonmynet', password: box.password };
const stored = () => db.prepare('SELECT * FROM line_access WHERE device_id=?').get(id);
const check = (metric, o = {}) => sensorCheck(db, { device_id: id, status: 'up', options: JSON.stringify({ metric, key: '', label: 'L', ...o }) });
const age = (ms) => db.prepare('UPDATE line_access SET at=?').run(new Date(Date.now() - ms).toISOString());

test('digest: the example of RFC 7616, with MD5 and SHA-256', () => {
  const base = { user: 'Mufasa', password: 'Circle of Life', method: 'GET', uri: '/dir/index.html', nc: 1, cnonce: 'f2/wE4q74E6zIJEtWaHKaf5wv/H5QzzpXusqGemxURZJ' };
  const c = (algorithm) => digestChallenge(`Digest realm="http-auth@example.org", qop="auth, auth-int", algorithm=${algorithm}, nonce="7ypf/xlj9XXwfDPEoM4URrv/xwf94BcCAzFZH4GiTo0v", opaque="FQhe/qaU925kfnzjCev0ciny7QMkPqMAFRtzCUYo5tdS"`);
  assert.match(digestHeader(c('MD5'), base), /response="8ca523f5e9506fed4657c9700eebdbec"/);
  assert.match(digestHeader(c('SHA-256'), base), /response="753927fa0e85d155564e2e272a28d1802ca10daf4496794697cf8db5856cb6c1"/);
  assert.equal(digestChallenge('Basic realm="x"'), null);
});

test('names: made-up ones and addresses are none; entries without address are left out', () => {
  assert.deepEqual(['PC-0021', 'nas.firma.local', 'PC-10-0-10-22', '10.0.10.5', 'Küche', ''].map(usableHostName), [true, true, false, false, false, false]);
  const l = parseHosts(HOSTS);
  assert.deepEqual(l.map((x) => [x.ip, x.name, x.active, x.link, x.guest]), [['10.0.10.21', 'B&B <Empfang>', true, 'lan', false], ['10.0.10.22', 'PC-10-0-10-22', false, 'wlan', true]]);
});

test('an access needs the line switched on, a user, a password - and one the box accepts', async () => {
  assert.equal((await call('PUT', url, access)).status, 404);
  assert.equal((await call('PUT', `/api/devices/${id}/internet-line`, { on: true })).status, 200);
  assert.equal((await call('PUT', url, { user: '', password: 'x' })).status, 400);
  assert.equal((await call('PUT', url, { user: 'whatsonmynet' })).status, 400);
  box.refused = 0;
  const r = await call('PUT', url, { user: 'whatsonmynet', password: 'falsch' });
  assert.equal(r.status, 400);
  assert.match(JSON.stringify(r.data), /lehnt die Anmeldung ab|refuses the sign-in/);
  assert.equal(box.refused, 1, 'one attempt only - the box counts them');
  assert.equal(stored(), undefined, 'nothing kept');
});

test('saved: values, sensors, names for the inventory - the password encrypted and never sent back', async () => {
  const r = await call('PUT', url, access);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.sensors, 2);
  const a = (await call('GET', `/api/devices/${id}`)).data.lineAccess;
  assert.deepEqual(a.data.dsl, { marginDown: 6.5, marginUp: 8, attDown: 14, attUp: null, maxDown: 298.4, maxUp: 46.7 });
  assert.deepEqual([a.user, a.ok, a.data.os, a.data.update], ['whatsonmynet', true, 'FRITZ!OS 8.02', false]);
  assert.deepEqual(a.hosts.map((x) => [x.known, x.device?.id ?? null]), [[true, pc], [false, null]]);
  assert.equal(JSON.stringify(r.data).includes('Geheim') || JSON.stringify(a).includes('Geheim') || JSON.stringify(stored()).includes('Geheim'), false);
  assert.equal(box.seen.some(([, h]) => h.includes('Geheim')), false, 'the password itself is not sent');
  const d = (await call('GET', `/api/devices/${pc}`)).data;
  assert.equal(d.hostname, 'PC-0021');
  assert.equal((await call('GET', `/api/devices/${id}`)).data.serial, '02AABBCCDDEE');
  const m = metricsFor(db, id).map((x) => [x.metric, x.value, x.op, x.threshold]);
  assert.deepEqual(m.find((x) => x[0] === 'lineMarginDown'), ['lineMarginDown', 6.5, 'lt', 4]);
  assert.equal(m.some((x) => x[0] === 'lineAttUp'), false, 'no value, no sensor');
});

test('a name typed by hand stays; cleared = filled again, as with the scan', async () => {
  for (const [typed, then] of [['empfang-pc', 'empfang-pc'], ['', 'PC-0021']]) {
    await call('PATCH', `/api/devices/${pc}`, { hostname: typed });
    await ctx.internetLine.pollAccess(id, { force: true });
    assert.equal((await call('GET', `/api/devices/${pc}`)).data.hostname, then);
  }
});

test('sensors: reserve too small, update there', async () => {
  assert.equal(check('lineMarginDown', { op: 'lt', threshold: 4 }).ok, true);
  assert.equal(check('lineMarginDown', { op: 'lt', threshold: 7 }).message, 'L: 6.5 dB (< 7)');
  assert.equal(checkText(check('lineUpdate').message), 'L: aktuell');
  box.update = true;
  await ctx.internetLine.pollAccess(id, { force: true });
  assert.equal(checkText(check('lineUpdate').message), 'L: Update verfügbar (8.20)');
  const m = db.prepare("SELECT * FROM monitors WHERE device_id=? AND json_extract(options,'$.metric')='lineUpdate'").get(id);
  assert.deepEqual([explain(db, ctx.settings, m).source.kind, explain(db, ctx.settings, m).source.everyMin], ['lineBox', 15]);
});

test('asked every 15 minutes; refused: not again for hours', async () => {
  const asked = async () => { box.seen.length = 0; await ctx.internetLine.pollAccess(id); return box.seen.length > 0; };
  assert.equal(await asked(), false);
  age(16 * 60000);
  assert.equal(await asked(), true);
  box.password = 'geändert'; age(16 * 60000);
  assert.equal(await asked(), true);
  assert.equal(stored().error, 'auth');
  assert.equal(checkText(check('lineUpdate').message), 'FRITZ!Box lehnt die Anmeldung ab');
  assert.ok(JSON.parse(stored().hosts).length, 'the last list stays');
  age(3600000);
  assert.equal(await asked(), false, 'an hour later: still not');
  box.password = access.password;
  assert.equal((await call('PUT', url, { user: 'whatsonmynet', password: '' })).status, 200, 'empty password: the stored one');
});

test('another certificate: nothing is sent, the stored password is not used for it', async () => {
  port = B.address().port; box.seen.length = 0;
  await ctx.internetLine.pollAccess(id, { force: true });
  assert.equal(stored().error, 'cert');
  assert.equal(box.seen.length, 0, 'not one request reached the other box');
  assert.equal((await call('PUT', url, { user: 'whatsonmynet', password: '' })).status, 400);
  assert.equal(box.seen.length, 0);
  assert.equal((await call('PUT', url, access)).status, 200, 'typed again: the new certificate is kept');
  port = A.address().port;
  assert.equal((await call('PUT', url, access)).status, 200);
});

test('no DSL (cable, fibre) and missing rights: the rest still comes; a list path elsewhere is not followed', async () => {
  box.dsl = false; box.rights = false;
  await ctx.internetLine.pollAccess(id, { force: true });
  let a = ctx.internetLine.access(id);
  assert.deepEqual([a.ok, a.data.dsl, a.data.missing], [true, null, ['Hosts']]);
  Object.assign(box, { dsl: true, rights: true, hostPath: '//10.0.10.9/x' });
  await ctx.internetLine.pollAccess(id, { force: true });
  a = ctx.internetLine.access(id);
  assert.equal(a.ok, true);
  assert.equal(a.hosts.length, 2, 'the list before stays');
  box.hostPath = '/devicehostlist.lua?sid=abc123';
});

test('rights and the diagnostic package', async () => {
  ctx.users.create({ username: 'bea', password: 'Sicher-Passwort-2', role: 'editor' });
  const who = { who: 'editor' };
  assert.equal((await call('POST', '/api/login', { username: 'bea', password: 'Sicher-Passwort-2' }, who)).status, 200);
  assert.equal((await call('PUT', url, access, who)).status, 403);
  assert.equal((await call('DELETE', url, undefined, who)).status, 403);
  const seen = (await call('GET', `/api/devices/${id}`, undefined, who)).data.lineAccess;
  assert.deepEqual([seen.user, seen.cert, seen.hosts.length], [undefined, undefined, 2]);
  const res = await call('GET', '/api/diagnostics/package?days=1&anon=1', undefined, { raw: true });
  const text = Object.values(unzip(Buffer.from(await res.arrayBuffer()))).map((b) => b.toString('utf8')).join('\n');
  assert.ok(text.includes('with_user'));
  assert.equal(/whatsonmynet"|Geheim|B&B|02:11:22:33:44:22/.test(text), false);
});

test('removed: access, values and their sensors go, the line stays; switching the line off removes an access too', async () => {
  const n = () => db.prepare("SELECT json_extract(options,'$.metric') m FROM monitors WHERE device_id=? ORDER BY 1").pluck().all(id);
  assert.deepEqual(n(), ['lineMarginDown', 'lineState', 'lineSyncDown', 'lineUpdate']);
  assert.equal((await call('DELETE', url)).status, 200);
  assert.deepEqual(n(), ['lineState', 'lineSyncDown']);
  assert.equal((await call('PUT', url, access)).status, 200);
  assert.equal((await call('PUT', `/api/devices/${id}/internet-line`, { on: false })).status, 200);
  assert.deepEqual([n(), stored()], [[], undefined]);
});

test('every text of the panel exists in German and English', () => {
  const read = (f) => fs.readFileSync(new URL(`../public/js/${f}`, import.meta.url), 'utf8');
  const i18n = read('i18n.js');
  const keys = [...new Set([...read('views/internetline.js').matchAll(/'(line\.[A-Za-z0-9.]+)'/g)].map((m) => m[1]))];
  assert.ok(keys.length > 40);
  for (const k of [...keys, 'line.acc.step1', 'line.acc.step2', 'line.acc.step3', 'line.svc.Hosts', 'line.svc.WANDSLInterfaceConfig', 'line.svc.UserInterface', 'line.svc.Forwards', 'line.dev.lan', 'line.dev.wlan', 'line.dev.powerline']) assert.equal(i18n.split(`'${k}':`).length - 1, 2, k);
});
