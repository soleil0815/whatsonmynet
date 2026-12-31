// Firewalls: OPNsense (own REST API) and pfSense (REST API package v2) against stand-ins that answer like the real
// ones (shapes taken from their sources): gateways, IPsec, WireGuard, OpenVPN, firmware updates; only GET is sent, a
// missing privilege leaves the rest readable, the preshared key of a WireGuard peer is never kept; sensors and the
// automatic watching.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import https from 'node:https';
import { execFileSync } from 'node:child_process';
import { memoryDb, tmp } from './helpers.js';
import { createSettings } from '../src/settings.js';
import { createProxmox, proxmoxMetrics, HOST_KINDS } from '../src/proxmox.js';
import { proxmoxCheck } from '../src/monitor/sensors.js';
import { hostPicks, pick } from '../src/monitor/autowatch.js';
import { gatewayState, shapeOpnsense, FW_KINDS } from '../src/firewall.js';
import { checkText } from '../public/js/checktext.js';

const now = () => Math.floor(Date.now() / 1000);
const OPN = (o = {}) => ({
  '/api/routes/gateway/status': { items: [
    { name: 'WAN_DHCP', address: '203.0.113.1', status: 'none', status_translated: 'Online', loss: '0.0 %', delay: '12.3 ms', stddev: '0.4 ms', monitor: '203.0.113.1' },
    { name: 'WAN_LTE', address: '198.51.100.1', status: 'down', status_translated: 'Offline', loss: '100.0 %', delay: '0.0 ms', stddev: '0.0 ms', monitor: '198.51.100.1' },
    { name: 'WAN_BACKUP', address: '~', status: 'force_down', status_translated: 'Offline (forced)', loss: '~', delay: '~', stddev: '~', monitor: '~' },
  ], status: 'ok' },
  '/api/core/firmware/status': o.firmware || { status: 'update', status_msg: 'There are 2 updates available, total download size is 31.2 MiB. This update requires a reboot.', status_reboot: '1',
    all_packages: { opnsense: { name: 'opnsense', old: '26.1.4', new: '26.1.5', reason: 'upgrade' }, 'openssl': { name: 'openssl', old: '3.0.15', new: '3.0.16', reason: 'upgrade' } },
    product: { product_name: 'OPNsense', product_version: '26.1.4', product_latest: '26.1.5', product_check: { upgrade_packages: [] } } },
  '/api/ipsec/sessions/searchPhase1': { total: 2, rowCount: 2, current: 1, rows: [
    { name: 'con1', ikeid: '1', phase1desc: 'Filiale Nord', connected: true, 'remote-addrs': ['192.0.2.10'], 'install-time': 3600 },
    { name: 'con2', ikeid: '2', phase1desc: 'Filiale Süd', connected: false, 'remote-addrs': ['192.0.2.20'], 'install-time': null },
  ] },
  '/api/wireguard/service/show': { rows: [
    { if: 'wg0', type: 'interface', 'public-key': 'SERVERKEY=', status: 'up', ifname: 'WG Server' },
    { if: 'wg0', type: 'peer', name: 'Rechenzentrum', 'public-key': 'PEERKEYAAAA=', endpoint: '192.0.2.30:51820', 'latest-handshake': now() - 70, 'latest-handshake-age': 70, 'peer-status': 'online', ifname: 'WG Server' },
    { if: 'wg0', type: 'peer', name: 'Laptop Max', 'public-key': 'PEERKEYBBBB=', endpoint: '(none)', 'latest-handshake': 0, 'latest-handshake-age': null, 'peer-status': 'offline', ifname: 'WG Server' },
  ] },
  '/api/openvpn/service/searchSessions': { rows: [
    { id: '1_198.51.100.7:51000', type: 'server', description: 'Einwahl', is_client: true, status: 'ok', common_name: 'max' },
    { id: '1_198.51.100.8:51001', type: 'server', description: 'Einwahl', is_client: true, status: 'ok', common_name: 'erika' },
    { id: '3', type: 'server', description: 'Altes Netz', service_id: 'openvpn/3' },
    { id: '2', type: 'client', description: 'Zentrale', status: 'connected', real_address: '192.0.2.40:1194', timestamp: now() - 600 },
  ] },
});

function fake(dir, kind, { deny = [], firmware = null } = {}) {
  execFileSync('openssl', ['req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:prime256v1', '-nodes', '-days', '1', '-subj', '/CN=fw01',
    '-keyout', path.join(dir, 'k.pem'), '-out', path.join(dir, 'c.pem')], { stdio: 'ignore' });
  const seen = [];
  const json = (res, code, o) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
  const srv = https.createServer({ key: fs.readFileSync(path.join(dir, 'k.pem')), cert: fs.readFileSync(path.join(dir, 'c.pem')) }, (req, res) => {
    const p = req.url.split('?')[0];
    seen.push({ m: req.method, p });
    const user = kind === 'opnsense' ? 'KEY1:SECRET1' : 'womn:pw';
    if (req.headers.authorization !== `Basic ${Buffer.from(user).toString('base64')}`) return json(res, 401, { status: 401, message: 'Authentication Failed' });
    if (deny.includes(p)) return json(res, 403, { status: 403, message: 'Forbidden' });
    if (kind === 'opnsense') { const R = OPN({ firmware }); return R[p] ? json(res, 200, R[p]) : json(res, 404, { errorMessage: 'Endpoint not found' }); }
    // pfSense REST API v2: { code, status, data }
    const D = {
      '/api/v2/system/version': { version: '2.8.1-RELEASE', base: '2.8.1', patch: '0', buildtime: 'Fri Aug 1 2026' },
      '/api/v2/status/gateways': [
        { name: 'WAN_DHCP', srcip: '203.0.113.5', monitorip: '203.0.113.1', delay: 11.2, stddev: 0.3, loss: 0, status: 'online', substatus: 'none' },
        { name: 'WAN2_PPPOE', srcip: '198.51.100.5', monitorip: '198.51.100.1', delay: 220.5, stddev: 9, loss: 4, status: 'online', substatus: 'highdelay' },
      ],
      '/api/v2/status/ipsec/sas': [{ con_id: 'con1', state: 'ESTABLISHED', remote_host: '192.0.2.10', child_sas: [{}] }],
      '/api/v2/status/wireguard/peers': [{ tunnel_device: 'tun_wg0', public_key: 'PEERKEYCCCC=', preshared_key: 'GEHEIMER-PSK', endpoint: '192.0.2.50:51820', latest_handshake: now() - 30, descr: 'Außenstelle' }],
      '/api/v2/status/openvpn/servers': [{ name: 'Einwahl', vpnid: 1, conns: [{ common_name: 'max' }] }],
      '/api/v2/status/openvpn/clients': [{ name: 'Zentrale', vpnid: 2, status: 'down', state: 'RECONNECTING', remote_host: '192.0.2.40' }],
    };
    return D[p] ? json(res, 200, { code: 200, status: 'ok', response_id: 'SUCCESS', message: '', data: D[p] }) : json(res, 404, { code: 404, status: 'not found', message: 'Endpoint not found' });
  });
  return { srv, seen, ca: fs.readFileSync(path.join(dir, 'c.pem'), 'utf8') };
}
async function withFake(kind, opts, fn) {
  const dir = fs.mkdtempSync(path.join(tmp, 'fw-'));
  const f = fake(dir, kind, opts);
  await new Promise((r) => f.srv.listen(0, '127.0.0.1', r));
  try { await fn({ ...f, url: `https://127.0.0.1:${f.srv.address().port}` }); } finally { f.srv.close(); }
}

test('OPNsense: lines, tunnels, updates - and only GET is ever sent', () => withFake('opnsense', {}, async ({ url, ca, seen }) => {
  const db = memoryDb();
  const px = createProxmox({ db, settings: createSettings(db) });
  assert.ok(FW_KINDS.every((k) => HOST_KINDS.includes(k)), 'the firewalls are kinds of connections');
  assert.match((await px.poll(px.create({ name: 'x', kind: 'opnsense', url, token_id: 'KEY1', secret: 'falsch', ca }).id)).last_error, /sign-in refused/);
  const h = await px.poll(px.create({ name: 'fw01', kind: 'opnsense', url, token_id: 'KEY1', secret: 'SECRET1', ca }).id);
  assert.equal(h.last_ok, true, h.last_error);
  const d = h.data;
  assert.deepEqual([d.version, d.latest, d.updates], ['26.1.4', '26.1.5', { state: 'update', count: 2, reboot: true, text: 'There are 2 updates available, total download size is 31.2 MiB. This update requires a reboot.' }]);
  assert.deepEqual(d.gateways.map((g) => [g.name, g.state, g.delay, g.loss]), [['WAN_DHCP', 'online', 12.3, 0], ['WAN_LTE', 'down', 0, 100], ['WAN_BACKUP', 'off', null, null]]);
  assert.deepEqual(d.tunnels.map((x) => [x.type, x.name, x.up]), [
    ['ipsec', 'Filiale Nord', true], ['ipsec', 'Filiale Süd', false],
    ['wireguard', 'Rechenzentrum', true], ['wireguard', 'Laptop Max', false],
    ['openvpn', 'Zentrale', true], ['openvpn', 'Einwahl', true], ['openvpn', 'Altes Netz', false]]);
  assert.equal(d.tunnels.find((x) => x.name === 'Einwahl').text, 'running · 2 connected');
  assert.deepEqual(d.missing, []);
  assert.ok(seen.every((x) => x.m === 'GET'), `only GET: ${seen.filter((x) => x.m !== 'GET').map((x) => `${x.m} ${x.p}`)}`);
  // sensors
  const chk = (metric, key = '', op = 'eq', threshold = '') => proxmoxCheck(db, { options: JSON.stringify({ host: h.id, metric, key, op, threshold, label: metric }) });
  assert.deepEqual([chk('fwGateway', 'WAN_DHCP').ok, chk('fwGateway', 'WAN_LTE').ok, chk('fwGateway', 'WAN_BACKUP').ok], [true, false, true]);
  assert.equal(chk('fwGateway', 'WAN_LTE').message, 'fwGateway: offline · 0 ms · 100 % loss');
  assert.equal(chk('fwGateway', 'WAN_BACKUP').message, 'fwGateway: switched off by hand');
  assert.equal(chk('fwTunnel', 'ipsec:2').ok, false);
  assert.equal(checkText(chk('fwTunnel', 'ipsec:2').message), 'fwTunnel: nicht verbunden');
  const upd = chk('fwUpdates', '', 'gt', '0');
  assert.deepEqual([upd.ok, upd.message], [false, 'fwUpdates: 2 (26.1.4 → 26.1.5 · reboot needed) (> 0)']);
  assert.equal(chk('fwGatewayDelay', 'WAN_DHCP', 'ge', '150').ok, true);
  // a tunnel that is gone from the firewall: not found
  assert.match(chk('fwTunnel', 'ipsec:9').message, /not found/);
  // automatic watching: the lines, only the tunnels up now, the updates
  const picked = pick(proxmoxMetrics(d), hostPicks('opnsense'));
  assert.deepEqual(picked.map((x) => `${x.metric}|${x.key}`), ['fwGateway|WAN_DHCP', 'fwGateway|WAN_LTE', 'fwGateway|WAN_BACKUP',
    'fwTunnel|ipsec:1', 'fwTunnel|wg:wg0:PEERKEYAAAA=', 'fwTunnel|ovpn:client:2', 'fwTunnel|ovpn:server:1', 'fwUpdates|']);
  assert.ok(!JSON.stringify(px.list()).includes('SECRET1'), 'the secret is never listed');
}));

test('OPNsense: a privilege left out leaves the rest readable; never checked for updates is said so', () => withFake('opnsense', {
  deny: ['/api/core/firmware/status', '/api/ipsec/sessions/searchPhase1'],
}, async ({ url, ca }) => {
  const db = memoryDb();
  const px = createProxmox({ db, settings: createSettings(db) });
  const h = await px.poll(px.create({ name: 'fw01', kind: 'opnsense', url, token_id: 'KEY1', secret: 'SECRET1', ca }).id);
  assert.equal(h.last_ok, true, h.last_error);
  assert.deepEqual(h.data.missing, ['System: Firmware', 'Status: IPsec']);
  assert.equal(h.data.updates, null);
  assert.equal(h.data.tunnels.filter((x) => x.type === 'ipsec').length, 0);
  assert.equal(h.data.gateways.length, 3);
  // firmware status before the first check of the firewall (product_check null): no "up to date"
  const never = shapeOpnsense({ firmware: { status: 'none', status_msg: 'Firmware status requires to check for update first to provide more information.', product: { product_version: '26.1.4', product_check: null } } });
  assert.equal(never.updates.state, 'unknown');
  const m = proxmoxMetrics({ ...never, kind: 'opnsense' }).find((x) => x.metric === 'fwUpdates');
  assert.equal(m.value, null);
  assert.match(m.why, /has not checked for updates yet/);
  const current = shapeOpnsense({ firmware: { status: 'none', status_msg: 'There are no updates available on the selected mirror.', all_packages: {}, product: { product_version: '26.1.5', product_check: {} } } });
  assert.deepEqual(current.updates, { state: 'none', count: 0, reboot: false, text: 'There are no updates available on the selected mirror.' });
}));

test('OPNsense: something that is no OPNsense', () => withFake('pfsense', {}, async ({ url, ca }) => {
  const db = memoryDb();
  const px = createProxmox({ db, settings: createSettings(db) });
  const h = await px.poll(px.create({ name: 'x', kind: 'opnsense', url, token_id: 'womn', secret: 'pw', ca }).id);
  assert.equal(h.last_error, 'no OPNsense API at this address - is it the address of the web interface of an OPNsense?');
}));

test('pfSense: REST API v2 - lines with their substate, tunnels; the preshared key is not kept', () => withFake('pfsense', {}, async ({ url, ca, seen }) => {
  const db = memoryDb();
  const px = createProxmox({ db, settings: createSettings(db) });
  const h = await px.poll(px.create({ name: 'fw02', kind: 'pfsense', url, token_id: 'womn', secret: 'pw', ca }).id);
  assert.equal(h.last_ok, true, h.last_error);
  const d = h.data;
  assert.deepEqual([d.version, d.updates], ['2.8.1-RELEASE', null]);
  assert.deepEqual(d.gateways.map((g) => [g.name, g.state, g.delay, g.loss, g.address]), [['WAN_DHCP', 'online', 11.2, 0, '203.0.113.1'], ['WAN2_PPPOE', 'delay', 220.5, 4, '198.51.100.1']]);
  // (the handshake 30 s before the answer - a second may pass until it is read: 30 or 31)
  assert.match(d.tunnels[1].text, /^last handshake 3[01] s ago$/);
  assert.deepEqual(d.tunnels.map((x) => [x.type, x.name, x.up, x.type === 'wireguard' ? '' : x.text]), [
    ['ipsec', 'con1 (192.0.2.10)', true, 'connected'], ['wireguard', 'Außenstelle', true, ''],
    ['openvpn', 'Einwahl', true, 'running · 1 connected'], ['openvpn', 'Zentrale', false, 'reconnecting']]);
  const stored = db.prepare('SELECT data FROM proxmox_hosts WHERE id=?').pluck().get(h.id);
  assert.ok(!stored.includes('GEHEIMER-PSK'), 'the preshared key of the peer never stored');
  assert.ok(seen.every((x) => x.m === 'GET'));
  const chk = (metric, key) => proxmoxCheck(db, { options: JSON.stringify({ host: h.id, metric, key, label: metric }) });
  assert.equal(chk('fwGateway', 'WAN2_PPPOE').ok, false);
  assert.equal(checkText(chk('fwGateway', 'WAN2_PPPOE').message), 'fwGateway: hohe Latenz · 220,5 ms · 4 % Verlust');
  assert.equal(proxmoxMetrics(d).some((x) => x.metric === 'fwUpdates'), false, 'pfSense: no update information');
  // a wrong password
  const db2 = memoryDb();
  const px2 = createProxmox({ db: db2, settings: createSettings(db2) });
  const none = await px2.poll(px2.create({ name: 'x', kind: 'pfsense', url: url.replace(/\/$/, ''), token_id: 'KEY1', secret: 'SECRET1', ca }).id);
  assert.match(none.last_error, /sign-in refused/);
}));

test('the state of a gateway in the words of both firewalls', () => {
  assert.deepEqual(['none', 'online', 'down', 'force_down', 'loss', 'delay', 'delay+loss', '', 'weird'].map((s) => gatewayState(s)),
    ['online', 'online', 'down', 'off', 'loss', 'delay', 'loss', 'pending', 'pending']);
  assert.deepEqual([gatewayState('online', 'highloss'), gatewayState('online', 'highdelay'), gatewayState('online', 'none')], ['loss', 'delay', 'online']);
});

test('port forwards: known at the first reading, a new or changed one is reported once', async () => {
  const opnRow = (o) => ({ uuid: 'u', disabled: '0', nordr: '0', interface: 'wan', '%interface': 'WAN', protocol: 'tcp', 'source.network': 'any', 'source.not': '0', 'destination.port': '443', target: '10.0.10.5', 'local-port': '443', descr: 'Web', ...o });
  const pfRow = (o) => ({ interface: 'wan', protocol: 'tcp', source: 'any', destination: 'wan:ip', destination_port: '443', target: '10.0.10.5', local_port: '443', disabled: false, nordr: false, descr: 'Web', ...o });
  for (const [kind, path_, row, wrap, off, src] of [
    ['opnsense', '/api/firewall/d_nat/searchRule', opnRow, (l) => ({ rows: l }), { disabled: '1' }, { 'source.network': '192.0.2.0/24' }],
    ['pfsense', '/api/v2/firewall/nat/port_forwards', pfRow, (l) => ({ code: 200, data: l }), { disabled: true }, { source: '192.0.2.0/24' }]]) {
    const portKey = kind === 'opnsense' ? 'destination.port' : 'destination_port'; const inner = kind === 'opnsense' ? 'local-port' : 'local_port';
    let list = [row({}), row({ [portKey]: '8000-8010', [inner]: '8000', ...off }), row({ [portKey]: '53', nordr: kind === 'opnsense' ? '1' : true })]; let answer = 200;
    const dir = fs.mkdtempSync(path.join(tmp, 'fwd-'));
    const f = fake(dir, kind); const [old] = f.srv.listeners('request'); f.srv.removeAllListeners('request');
    f.srv.on('request', (req, res) => {
      if (req.url.split('?')[0] !== path_) { old(req, res); return; }
      assert.equal(req.method, 'GET');
      res.writeHead(answer, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(answer === 200 ? wrap(list) : { message: 'x' }));
    });
    await new Promise((r) => f.srv.listen(0, '127.0.0.1', r));
    const db = memoryDb(); const sent = []; let reach = ['Mail'];
    db.prepare("INSERT INTO devices(name, ip, type, created_at, updated_at) VALUES('NAS','10.0.10.5','nas','','')").run();
    const px = createProxmox({ db, channels: { notifyIds: async (ids, ev) => { sent.push(ev); return reach; } } });
    const [user, secret] = kind === 'opnsense' ? ['KEY1', 'SECRET1'] : ['womn', 'pw'];
    const { id } = px.create({ name: 'fw', kind, url: `https://127.0.0.1:${f.srv.address().port}`, token_id: user, secret, ca: f.ca });
    let h = await px.poll(id);
    assert.equal(h.last_ok, true, h.last_error);
    assert.deepEqual(h.forwards.list.map((x) => [x.proto, x.port, x.open, x.device?.name]), [['TCP', '443', true, 'NAS'], ['TCP', '8000-8010', false, 'NAS']], 'an exception (no redirect) is none');
    assert.equal(h.data.forwards, undefined);
    assert.equal(sent.length, 0);
    // another target, one switched on, one open to one network only
    list = [row({ target: '10.0.10.66' }), row({ [portKey]: '8000-8010', [inner]: '8000' }), row({ [portKey]: '3389', target: 'rdp_host', ...src })];
    reach = []; await px.poll(id); reach = ['Mail']; await px.poll(id); await px.poll(id);
    assert.equal(sent.length, 2, 'nobody reached: once more');
    assert.deepEqual(sent[1].forwards.map((x) => [x.port, x.client, x.source, x.was]), [['443', '10.0.10.66', '', '10.0.10.5:443'], ['3389', 'rdp_host', '192.0.2.0/24', ''], ['8000-8010', '10.0.10.5', '', '']]);
    // no privilege, not there (older version), an error: what was read stays, the rest is read
    for (const code of [403, 404, 500]) {
      answer = code; h = await px.poll(id);
      assert.deepEqual([h.last_ok, h.forwards.list.length, h.data.missing.length], [true, 3, code === 403 ? 1 : 0], String(code));
    }
    answer = 200;
    assert.equal(px.setForwardsNotify(id, false), true);
    list = [...list, row({ [portKey]: '22' })]; await px.poll(id); px.setForwardsNotify(id, true); await px.poll(id);
    assert.equal(sent.length, 2);
    px.update(id, { name: 'fw', url: 'https://127.0.0.2', token_id: user, secret, ca: f.ca });
    assert.equal(db.prepare('SELECT COUNT(*) FROM firewall_forwards').pluck().get(), 0, 'another firewall starts anew');
    f.srv.close();
  }
});
