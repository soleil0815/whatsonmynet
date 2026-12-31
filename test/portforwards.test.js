// Port forwards of a FRITZ!Box: read one by one, known ones stay quiet, new and changed ones are reported once.
import test from 'node:test';
import assert from 'node:assert/strict';
import https from 'node:https';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { startApp, tmp } from './helpers.js';
import { boxCertificate, readBox, digestHeader, digestChallenge } from '../src/tr064.js';
import { cleanForward } from '../src/portforwards.js';

const key = path.join(tmp, 'fw.key'); const crt = path.join(tmp, 'fw.crt');
execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', key, '-out', crt, '-days', '30', '-subj', '/CN=fritz'], { stdio: 'ignore' });
const fw = (port, client, o = {}) => ({ proto: 'TCP', port, client, inner: port, enabled: 1, descr: `Port ${port}`, remote: '0.0.0.0', ...o });
const box = { ppp: [fw(443, '10.0.10.5'), fw(8080, '10.0.10.6', { enabled: 0 })], ip: null, holeAt: -1, rights: true, actions: [] };
const challenge = 'Digest realm="HTTPS Access",nonce="n1",algorithm=MD5,qop="auth"';
const server = https.createServer({ key: fs.readFileSync(key), cert: fs.readFileSync(crt) }, (req, res) => {
  let body = '';
  req.on('data', (c) => { body += c; });
  req.on('end', () => {
    if (req.url === '/tr64desc.xml') { res.end('<root/>'); return; }
    const a = req.headers.authorization || ''; const f = (k) => new RegExp(`${k}="?([^",]+)`).exec(a)?.[1];
    if (a !== digestHeader(digestChallenge(challenge), { user: 'womn', password: 'geheim', method: req.method, uri: req.url, nc: parseInt(f('nc') || '0', 16), cnonce: f('cnonce') })) { res.writeHead(401, { 'WWW-Authenticate': challenge }).end(); return; }
    const [, type, action] = /:service:([\w-]+):1#([\w-]+)"/.exec(req.headers.soapaction);
    box.actions.push(action);
    const fault = (code) => res.writeHead(500).end(`<errorCode>${code}</errorCode>`);
    if (type === 'DeviceInfo') { res.end('<NewModelName>FRITZ!Box 7530 AX</NewModelName>'); return; }
    const list = { WANPPPConnection: box.ppp, WANIPConnection: box.ip }[type];
    if (!list) { fault(401); return; }
    if (!box.rights) { fault(606); return; }
    if (action === 'GetPortMappingNumberOfEntries') { res.end(`<NewPortMappingNumberOfEntries>${list.length}</NewPortMappingNumberOfEntries>`); return; }
    const i = Number(/<NewPortMappingIndex>(\d+)<\/NewPortMappingIndex>/.exec(body)?.[1]);
    const e = list[i];
    if (!e || i === box.holeAt) { fault(713); return; }
    res.end(`<NewRemoteHost>${e.remote}</NewRemoteHost><NewExternalPort>${e.port}</NewExternalPort><NewProtocol>${e.proto}</NewProtocol><NewInternalPort>${e.inner}</NewInternalPort><NewInternalClient>${e.client}</NewInternalClient><NewEnabled>${e.enabled}</NewEnabled><NewPortMappingDescription>${e.descr}</NewPortMappingDescription><NewLeaseDuration>0</NewLeaseDuration>`);
  });
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const { port } = server.address();
const got = []; let hookOk = true;
const hook = http.createServer((q, s) => { let b = ''; q.on('data', (c) => { b += c; }); q.on('end', () => { if (hookOk) got.push(JSON.parse(b).text); s.writeHead(hookOk ? 200 : 500).end('ok'); }); });
await new Promise((r) => hook.listen(0, '127.0.0.1', r));

const app = await startApp();
const { call, ctx, db } = app;
test.after(() => { server.close(); hook.close(); return app.close(); });
ctx.internetLine.setReaderForTests(async () => ({ status: 'connected', uptime: 9000, ip: '203.0.113.7', ip6: '', down: 250, up: 40, model: '', os: '' }));
ctx.internetLine.setBoxForTests({ certificate: () => boxCertificate('127.0.0.1', port), read: (o) => readBox({ ...o, ip: '127.0.0.1', port }) });
assert.equal((await call('POST', '/api/setup', { username: 'testadmin', password: 'Sicher-Passwort-1', code: 'setup-123' })).status, 200);
const id = (await call('POST', '/api/devices', { name: 'fritz.box', ip: '10.0.10.1', type: 'router', vendor: 'AVM' })).data.id;
const nas = (await call('POST', '/api/devices', { name: 'NAS-Büro', ip: '10.0.10.5', type: 'nas' })).data.id;
await call('POST', '/api/channels', { name: 'Hook', type: 'rocketchat', is_default: true, config: { url: `http://127.0.0.1:${hook.address().port}/x` } });
await call('PUT', `/api/devices/${id}/internet-line`, { on: true });
const saved = await call('PUT', `/api/devices/${id}/line-access`, { user: 'womn', password: 'geheim' });
const read = async () => { got.length = 0; await ctx.internetLine.pollAccess(id, { force: true }); return [...got]; };
const shown = async () => (await call('GET', `/api/devices/${id}`)).data.lineAccess.forwards;

test('entries are checked: ports, address, control characters', () => {
  const ok = { remote: '', port: '443', proto: 'tcp', inner: '8443', client: '10.0.10.5', enabled: '1', descr: 'a\nb' };
  assert.deepEqual(cleanForward(ok), { proto: 'TCP', port: 443, remote: '', client: '10.0.10.5', inner: 8443, open: true, descr: 'a b' });
  for (const bad of [{ port: '70000' }, { port: '' }, { client: 'pc' }, { inner: '-1' }]) assert.equal(cleanForward({ ...ok, ...bad }), null);
});

test('first reading: shown with the device of the inventory, all known, no message - and only reading actions', async () => {
  assert.equal(saved.status, 200, JSON.stringify(saved.data));
  const f = await shown();
  assert.deepEqual(f.list.map((x) => [x.port, x.open, x.device?.id ?? null]), [[443, true, nas], [8080, false, null]]);
  assert.equal(f.notify, true);
  assert.deepEqual(await read(), []);
  assert.ok(box.actions.every((x) => /^(X_AVM-DE_)?Get/.test(x)), box.actions.join());
});

test('a new one, one switched on and one that leads elsewhere: one message, once', async () => {
  box.ppp = [fw(443, '10.0.10.66'), fw(8080, '10.0.10.6'), fw(3389, '10.0.10.5', { inner: 13389, descr: 'RDP &lt;b&gt;' })];
  const m = await read();
  assert.equal(m.length, 1);
  assert.match(m[0], /3 neue Portfreigaben/);
  assert.match(m[0], /TCP 3389 → NAS-Büro \(10\.0\.10\.5:13389\) - RDP <b>/);
  assert.match(m[0], /TCP 443 → 10\.0\.10\.66.*führte vorher zu 10\.0\.10\.5:443/);
  assert.deepEqual(await read(), []);
});

test('gone and back within 30 days is no news, after that it is', async () => {
  const all = box.ppp;
  box.ppp = all.slice(1); assert.deepEqual(await read(), []);
  assert.equal((await shown()).list.length, 2);
  box.ppp = all; assert.deepEqual(await read(), []);
  box.ppp = all.slice(1); await read();
  db.prepare('UPDATE port_forwards SET open_last=? WHERE port=443').run(new Date(Date.now() - 31 * 86400000).toISOString());
  await read();
  assert.equal(db.prepare('SELECT COUNT(*) FROM port_forwards WHERE port=443').pluck().get(), 0, 'cleaned up');
  box.ppp = all; assert.equal((await read()).length, 1);
});

test('a list with a hole or without rights changes nothing', async () => {
  const before = await shown();
  box.holeAt = 1; box.ppp = [...box.ppp, fw(22, '10.0.10.9')];
  assert.deepEqual(await read(), []);
  box.holeAt = -1; box.rights = false;
  assert.deepEqual(await read(), []);
  const d = (await call('GET', `/api/devices/${id}`)).data.lineAccess;
  assert.deepEqual(d.forwards, before);
  assert.deepEqual([d.ok, d.data.missing], [true, ['Forwards']]);
  box.rights = true;
});

test('nobody reached: said with the next reading', async () => {
  hookOk = false; assert.deepEqual(await read(), []);
  hookOk = true; const m = await read();
  assert.equal(m.length, 1); assert.match(m[0], /TCP 22/);
});

test('cable: the other service; the same entry in both counts once', async () => {
  box.ip = box.ppp; assert.deepEqual(await read(), []);
  box.ppp = null; assert.deepEqual(await read(), []);
  assert.equal((await shown()).list.length, 4);
});

test('switched off: nothing said, not later either; only administrators; access removed = all gone', async () => {
  const u = `/api/devices/${id}/line-access/forwards`;
  assert.equal((await call('PUT', u, { notify: false }, { who: 'nobody' })).status, 401);
  assert.equal((await call('PUT', u, { notify: false })).status, 200);
  box.ip = [...box.ip, fw(5000, '10.0.10.5')]; assert.deepEqual(await read(), []);
  await call('PUT', u, { notify: true }); assert.deepEqual(await read(), []);
  assert.equal((await call('DELETE', `/api/devices/${id}/line-access`)).status, 200);
  assert.equal(db.prepare('SELECT COUNT(*) FROM port_forwards').pluck().get(), 0);
  assert.equal((await call('PUT', u, { notify: true })).status, 404);
});
