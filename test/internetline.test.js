// The internet line of a FRITZ!Box over UPnP: read from a box rebuilt here, switched on and off per device, sensors.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { unzip } from '../src/lib/zip.js';
import { startApp } from './helpers.js';
import { readLine, lineRates, controlPaths, lineMetrics } from '../src/internetline.js';
import { sensorCheck } from '../src/monitor/sensors.js';
import { explain } from '../src/monitor/explain.js';
import { checkText } from '../public/js/checktext.js';

const app = await startApp();
const { call, db, ctx } = app;
const box = { status: 'Connected', ip: '203.0.113.7', down: 250000000, up: 40000000, bytesIn: 1e9, upnp: true, seen: [] };
const SVC = (type, url) => `<service><serviceType>${type}</serviceType><serviceId>x</serviceId><controlURL>${url}</controlURL></service>`;
const server = http.createServer((req, res) => {
  let body = '';
  req.on('data', (c) => { body += c; });
  req.on('end', () => {
    box.seen.push(`${req.method} ${req.url}`);
    if (!box.upnp) { res.writeHead(404).end(); return; }
    if (req.url === '/igddesc.xml') {
      res.end(`<?xml version="1.0"?><root><device><modelName>FRITZ!Box 7590 AX</modelName><serviceList>${SVC('urn:schemas-upnp-org:service:WANIPConnection:1', '/igdupnp/control/WANIPConn1')}${SVC('urn:schemas-upnp-org:service:WANCommonInterfaceConfig:1', '/igdupnp/control/WANCommonIFC1')}</serviceList></device></root>`);
      return;
    }
    if (req.url === '/tr64desc.xml') { res.end('<root><systemVersion><Major>259</Major><Display>259.08.02</Display></systemVersion></root>'); return; }
    const action = /#(\w+)"/.exec(req.headers.soapaction || '')?.[1];
    const out = {
      GetStatusInfo: `<NewConnectionStatus>${box.status}</NewConnectionStatus><NewLastConnectionError>ERROR_NONE</NewLastConnectionError><NewUptime>90000</NewUptime>`,
      GetExternalIPAddress: `<NewExternalIPAddress>${box.ip}</NewExternalIPAddress>`,
      X_AVM_DE_GetExternalIPv6Address: '<NewExternalIPv6Address>2001:db8::7</NewExternalIPv6Address>',
      GetCommonLinkProperties: `<NewWANAccessType>DSL</NewWANAccessType><NewLayer1UpstreamMaxBitRate>${box.up}</NewLayer1UpstreamMaxBitRate><NewLayer1DownstreamMaxBitRate>${box.down}</NewLayer1DownstreamMaxBitRate><NewPhysicalLinkStatus>Up</NewPhysicalLinkStatus>`,
      GetAddonInfos: `<NewByteSendRate>125000</NewByteSendRate><NewByteReceiveRate>1250000</NewByteReceiveRate><NewX_AVM_DE_TotalBytesSent64>5</NewX_AVM_DE_TotalBytesSent64><NEWX_AVM_DE_TotalBytesReceived64>${box.bytesIn}</NEWX_AVM_DE_TotalBytesReceived64>`,
    }[action];
    if (!out || !body.includes(`<u:${action} `)) { res.writeHead(500).end(); return; }
    res.end(`<?xml version="1.0"?><s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Body><u:${action}Response>${out}</u:${action}Response></s:Body></s:Envelope>`);
  });
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
ctx.internetLine.setReaderForTests((ip, o) => readLine('127.0.0.1', { ...o, port }));
test.after(() => { server.close(); return app.close(); });
assert.equal((await call('POST', '/api/setup', { username: 'testadmin', password: 'Sicher-Passwort-1', code: 'setup-123' })).status, 200);
const id = (await call('POST', '/api/devices', { name: 'fritz.box', ip: '10.0.10.1', type: 'router', vendor: 'AVM' })).data.id;
const url = `/api/devices/${id}/internet-line`;
const sensors = () => db.prepare("SELECT * FROM monitors WHERE type='sensor' AND device_id=?").all(id);
const check = (metric, o = {}, status = 'up') => sensorCheck(db, { device_id: id, status, options: JSON.stringify({ metric, key: '', label: 'L', ...o }) });

test('reading the box: state, speed, address, version of FRITZ!OS', async () => {
  const x = await readLine('127.0.0.1', { port });
  assert.deepEqual([x.status, x.uptime, x.ip, x.ip6, x.down, x.up, x.access, x.bytesIn, x.model, x.os],
    ['connected', 90000, '203.0.113.7', '2001:db8::7', 250, 40, 'DSL', 1e9, 'FRITZ!Box 7590 AX', 'FRITZ!OS 8.02']);
});

test('an address in the description never leads elsewhere', () => {
  const T = 'urn:schemas-upnp-org:service:WANIPConnection:1';
  for (const bad of ['http://10.0.10.9/x', '//10.0.10.9/x', '/a b', 'x']) assert.equal(controlPaths(SVC(T, bad))[T], '/igdupnp/control/WANIPConn1', bad);
  assert.equal(controlPaths(SVC(T, '/upnp/control/wan'))[T], '/upnp/control/wan');
});

test('traffic: average between two readings, the momentary value after a restart of the box', () => {
  const t0 = '2026-12-26T10:00:00Z'; const t1 = '2026-12-26T10:01:00Z';
  const a = lineRates({ bytesIn: 1000, bytesOut: 9000 }, t0, { bytesIn: 1000 + 7.5e6, bytesOut: 5, rateOut: 1000, down: 10, up: 1 }, t1);
  assert.deepEqual([a.inBps, a.inPct, a.outBps, a.outPct], [1e6, 10, 8000, 0.8]);
  const b = lineRates(null, null, { down: null }, t1);
  assert.deepEqual([b.inBps, b.inPct], [null, null]);
});

test('off by default: nothing is asked; a box without UPnP is not switched on', async () => {
  box.seen.length = 0;
  assert.equal(await ctx.internetLine.pollAll(), 0);
  assert.equal(box.seen.length, 0);
  assert.equal((await call('GET', `/api/devices/${id}`)).data.internetLine, null);
  box.upnp = false;
  const r = await call('PUT', url, { on: true });
  box.upnp = true;
  assert.equal(r.status, 502);
  assert.match(JSON.stringify(r.data), /UPnP/);
  assert.equal((await call('GET', `/api/devices/${id}`)).data.internetLine, null);
});

test('switched on: values, the first two sensors, version in the inventory', async () => {
  const r = await call('PUT', url, { on: true });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.line.data.status, 'connected');
  assert.equal(r.data.sensors, 2);
  assert.deepEqual(sensors().map((m) => [JSON.parse(m.options).metric, m.interval_s, m.fail_threshold]).sort(), [['lineState', 60, 3], ['lineSyncDown', 300, 3]]);
  const d = (await call('GET', `/api/devices/${id}`)).data;
  assert.deepEqual([d.os, d.model, d.hasSensors], ['FRITZ!OS 8.02', 'FRITZ!Box 7590 AX', true]);
  assert.deepEqual(lineMetrics(db, id).map((x) => x.metric), ['lineState', 'lineSyncDown', 'lineSyncUp', 'lineLoadDown', 'lineLoadUp', 'lineIp']);
  assert.ok(ctx.sensorChoices.deviceIds().has(id));
  assert.equal((await call('PUT', url, { on: true })).data.sensors, 0, 'a second time: no double sensors');
});

test('sensors: line down, slower, other address - one alarm for a line that is down', async () => {
  assert.deepEqual([check('lineState').ok, check('lineState').data.state], [true, 'connected']);
  assert.equal(check('lineSyncDown', { op: 'lt', threshold: 200 }).ok, true);
  assert.equal(check('lineIp', { key: '203.0.113.7' }).ok, true);
  box.down = 100000000; box.ip = '203.0.113.99';
  await ctx.internetLine.poll(id);
  assert.equal(check('lineSyncDown', { op: 'lt', threshold: 200 }).ok, false);
  const other = check('lineIp', { key: '203.0.113.7' });
  assert.equal(other.ok, false);
  assert.equal(checkText(other.message), 'L: jetzt 203.0.113.99 (erwartet 203.0.113.7)');
  box.status = 'Disconnected';
  await ctx.internetLine.poll(id);
  assert.equal(checkText(check('lineState').message), 'L: getrennt');
  assert.equal(check('lineState').ok, false);
  assert.equal(check('lineSyncDown', { op: 'lt', threshold: 200 }).ok, true);
  assert.equal(db.prepare('SELECT data FROM internet_line').pluck().get().includes('203.0.113'), false, 'no address of a line that is down');
  box.upnp = false;
  await ctx.internetLine.poll(id);
  assert.equal(checkText(check('lineState').message), 'Router antwortet nicht über UPnP');
  assert.equal((await call('GET', `/api/devices/${id}`)).data.internetLine.data.status, 'disconnected', 'the last state stays');
  Object.assign(box, { upnp: true, status: 'Connected', down: 250000000 });
  await ctx.internetLine.poll(id);
  assert.equal(check('lineState').ok, true);
  db.prepare("UPDATE internet_line SET at='2026-01-01T00:00:00Z'").run();
  assert.equal(check('lineState').ok, true, 'silence counts from the start of the monitoring');
  await ctx.internetLine.poll(id);
  const e = explain(db, ctx.settings, sensors()[0]);
  assert.deepEqual([e.source.kind, e.source.everyMin, e.source.ok], ['line', 1, true]);
});

test('the diagnostic package holds the line, but not the public address', async () => {
  const res = await call('GET', '/api/diagnostics/package?days=1&anon=1', undefined, { raw: true });
  const text = Object.values(unzip(Buffer.from(await res.arrayBuffer()))).map((b) => b.toString('utf8')).join('\n');
  assert.ok(text.includes('internet_line'));
  assert.equal(/203\.0\.113\.|2001:db8/.test(text), false);
});

test('rights: readers may not switch, editors not for a public address; off removes the sensors', async () => {
  for (const [username, role] of [['leser', 'viewer'], ['bea', 'editor']]) {
    ctx.users.create({ username, password: 'Sicher-Passwort-2', role });
    assert.equal((await call('POST', '/api/login', { username, password: 'Sicher-Passwort-2' }, { who: role })).status, 200);
  }
  assert.equal((await call('PUT', url, { on: false }, { who: 'viewer' })).status, 403);
  assert.equal((await call('POST', `${url}/poll`, {}, { who: 'viewer' })).status, 403);
  assert.equal((await call('POST', `${url}/poll`, {}, { who: 'editor' })).status, 200);
  const pub = (await call('POST', '/api/devices', { name: 'x', ip: '198.51.100.4', type: 'router' })).data.id;
  assert.equal((await call('PUT', `/api/devices/${pub}/internet-line`, { on: true }, { who: 'editor' })).status, 403);
  assert.equal((await call('PUT', url, { on: false }, { who: 'editor' })).status, 200);
  assert.equal(sensors().length, 0);
  assert.equal(ctx.internetLine.of(id), null);
  assert.equal((await call('POST', `${url}/poll`, {})).status, 404);
});
