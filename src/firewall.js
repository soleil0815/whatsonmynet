// Firewalls: OPNsense (its own REST API, key and secret of a user of its own) and pfSense (the REST API package
// "pfSense-pkg-RESTAPI" v2, a local user with only the GET privileges of the status endpoints). Read with GET only:
// the gateways (the internet lines: online, latency, loss), the VPN tunnels (IPsec, WireGuard, OpenVPN) and the
// version, the port forwards - on OPNsense also whether updates are waiting (as the firewall's own last check found them; no check is
// started from here).
//   { kind, name, version, latest, updates: { state, count, reboot, text } | null,
//     gateways: [{ name, address, state, delay, loss, text }],
//     tunnels: [{ id, type, name, up, remote, since, text }], missing: [privileges the user lacks] }
// state of a gateway: online | down | loss | delay | off (switched off by hand) | pending (no measurement yet)
import { tlsRequest } from './proxmox.js';

export const FW_KINDS = ['opnsense', 'pfsense'];
const clip = (s, n = 120) => String(s ?? '').replace(/[\x00-\x1f\x7f]/g, ' ').trim().slice(0, n);
const num = (v) => { const x = Number(String(v ?? '').replace(/[^\d.+-]/g, '')); return v === null || v === undefined || v === '' || v === '~' || !Number.isFinite(x) ? null : x; };
const parse = (s) => { try { return JSON.parse(s); } catch { return null; } };
const rows = (j) => (Array.isArray(j?.rows) ? j.rows : Array.isArray(j?.data) ? j.data : Array.isArray(j) ? j : []);
// a WireGuard peer counts as connected while its last handshake is at most 5 minutes old (it renews every 2)
export const WG_FRESH_S = 300;
const LIMIT = 200;

/** The state of a gateway in the words of either firewall → one word */
export function gatewayState(status, substatus = '') {
  const s = String(status || '').toLowerCase(); const sub = String(substatus || '').toLowerCase();
  if (s === 'force_down') return 'off';
  if (s === 'down') return 'down';
  if (s === 'delay+loss' || s === 'loss' || /loss/.test(sub)) return 'loss';
  if (s === 'delay' || /delay/.test(sub)) return 'delay';
  if (s === 'none' || s === 'online') return 'online';
  return 'pending';
}
const gatewayText = (g) => [g.state === 'down' ? 'offline' : g.state, g.delay !== null ? `${g.delay} ms` : '', g.loss !== null ? `${g.loss} % loss` : ''].filter(Boolean).join(' · ');

/** A request that only reads; 403 = the user lacks this privilege (noted, the rest is read) */
function reader(host, auth, missing) {
  return async (path, privilege, { optional = false } = {}) => {
    const r = await tlsRequest(host, 'GET', path, { headers: { ...auth, Accept: 'application/json' }, maxBytes: 4 * 1024 * 1024 });
    if (r.status === 401) throw new Error('sign-in refused - API key, user or password wrong');
    if (r.status === 403) { missing.push(privilege); return null; }
    if (r.status === 404 && optional) return null;
    if (r.status !== 200) throw Object.assign(new Error(`${path.split('?')[0]}: HTTP ${r.status}`), { status: r.status });
    const j = parse(r.text);
    if (j === null) throw new Error(`${path.split('?')[0]}: answer is not JSON - is this the address of the web interface?`);
    return j;
  };
}

/** The port forwards may fail without taking the rest along; null = not known, what was read before stays */
const forwardsVia = async (get, path, privilege) => { try { return await get(path, privilege, { optional: true }); } catch { return null; } };
const PROTO = (p) => (!p || p === 'any' ? 'any' : clip(p, 20).toUpperCase());
const notAny = (s, not) => { const x = clip(s, 200); return !x || x === 'any' ? '' : `${not ? '!' : ''}${x}`; };

/** The rules of OPNsense (Destination NAT, from 26.1 on). "no redirect" is an exception, not a way in */
export function shapeOpnsenseForwards(j) {
  if (!j || !Array.isArray(j.rows)) return null;
  const on = (v) => v === '1' || v === 1 || v === true;
  return j.rows.filter((r) => !on(r.nordr) && r.target).slice(0, 1000).map((r) => ({
    iface: clip(r['%interface'] || r.interface || '*', 80), proto: PROTO(r.protocol), port: notAny(r['destination.port'], false), source: notAny(r['source.network'], on(r['source.not'])),
    client: clip(r.target, 120), inner: clip(r['local-port'], 60), descr: clip(r.descr, 100), open: !on(r.disabled) }));
}
/** The rules of pfSense (Firewall → NAT → Port Forward) */
export function shapePfsenseForwards(j) {
  if (!j || !Array.isArray(j.data)) return null;
  return j.data.filter((r) => r.nordr !== true && r.target).slice(0, 1000).map((r) => {
    const src = String(r.source ?? '');
    return { iface: clip(r.interface || '*', 80), proto: PROTO(r.protocol), port: clip(r.destination_port, 60).replace(':', '-'), source: notAny(src.replace(/^!/, ''), src.startsWith('!')),
      client: clip(r.target, 120), inner: clip(r.local_port, 60), descr: clip(r.descr, 100), open: r.disabled !== true };
  });
}

// ---------------------------------------------------------------------------------------------- OPNsense
export function shapeOpnsense({ firmware, gateways, ipsec, wireguard, openvpn, missing = [] }) {
  const product = firmware?.product || {};
  let updates = null;
  if (firmware) {
    const st = String(firmware.status || '');
    // never checked: the firewall has not looked for updates yet (its own check, by hand or by cron job)
    const unknown = st === 'none' && (product.product_check === null || product.product_check === undefined) && !firmware.all_packages;
    const count = st === 'update' ? Object.keys(firmware.all_packages || {}).length : st === 'upgrade' ? Object.keys(firmware.all_sets || {}).length : 0;
    updates = { state: unknown ? 'unknown' : ['none', 'update', 'upgrade', 'error'].includes(st) ? st : 'unknown', count, reboot: String(firmware.status_reboot || '') === '1', text: clip(firmware.status_msg, 300) };
  }
  const tunnels = [];
  for (const p of rows(ipsec).slice(0, LIMIT)) {
    tunnels.push({ id: `ipsec:${clip(p.ikeid ?? p.name, 64)}`, type: 'ipsec', name: clip(p.phase1desc || p.name, 120), up: p.connected === true,
      remote: clip(Array.isArray(p['remote-addrs']) ? p['remote-addrs'].join(', ') : p['remote-addrs'] || p['remote-host'] || '', 120),
      since: num(p['install-time']), text: p.connected === true ? 'connected' : 'not connected' });
  }
  for (const w of rows(wireguard).filter((x) => x.type === 'peer').slice(0, LIMIT)) {
    const age = num(w['latest-handshake-age']);
    const up = age !== null && age <= WG_FRESH_S;
    tunnels.push({ id: `wg:${clip(w.if, 20)}:${clip(w['public-key'], 64)}`, type: 'wireguard', name: clip(w.name || `${w.ifname || w.if} ${String(w['public-key'] || '').slice(0, 8)}…`, 120), up,
      remote: clip(w.endpoint && w.endpoint !== '(none)' ? w.endpoint : '', 120), since: null,
      text: age === null ? 'no handshake yet' : `last handshake ${age < 120 ? `${age} s` : `${Math.round(age / 60)} min`} ago` });
  }
  // OpenVPN: a client instance is up while "connected"; a server instance while it runs - its connected users counted
  const ovpn = rows(openvpn);
  const users = {};
  for (const s of ovpn.filter((x) => x.is_client)) { const sid = String(s.id).split('_')[0]; users[sid] = (users[sid] || 0) + 1; }
  const servers = new Map();
  for (const s of ovpn.slice(0, LIMIT * 4)) {
    const sid = String(s.id ?? '').split('_')[0];
    if (s.type === 'server') {
      const prev = servers.get(sid);
      const running = s.is_client || ['ok', 'connected'].includes(String(s.status || '').toLowerCase());
      servers.set(sid, { name: clip(s.description || `server ${sid}`, 120), up: (prev?.up || false) || running });
    } else if (s.type === 'client') {
      const st = String(s.status || '').toLowerCase();
      tunnels.push({ id: `ovpn:client:${clip(sid, 40)}`, type: 'openvpn', name: clip(s.description || `client ${sid}`, 120), up: st === 'connected',
        remote: clip(s.real_address || '', 120), since: num(s.timestamp), text: st || 'not running' });
    }
  }
  for (const [sid, sv] of [...servers].slice(0, LIMIT)) {
    tunnels.push({ id: `ovpn:server:${clip(sid, 40)}`, type: 'openvpn', name: sv.name, up: sv.up, remote: '', since: null,
      text: sv.up ? `running · ${users[sid] || 0} connected` : 'not running', users: users[sid] || 0 });
  }
  return {
    kind: 'opnsense', name: clip(product.product_name || 'OPNsense', 60), version: clip(product.product_version, 40), latest: clip(product.product_latest, 40), updates,
    gateways: rows(gateways?.items ? { rows: gateways.items } : gateways).slice(0, LIMIT).map((g) => {
      const x = { name: clip(g.name, 80), address: clip(g.address === '~' ? '' : g.address, 80), state: gatewayState(g.status), delay: num(g.delay), loss: num(g.loss) };
      return { ...x, text: gatewayText(x) };
    }),
    tunnels, missing: [...new Set(missing)],
  };
}

export async function readOpnsense(host) {
  const missing = [];
  const get = reader(host, { Authorization: `Basic ${Buffer.from(`${host.token_id}:${host.secretPlain}`).toString('base64')}` }, missing);
  // the gateways first: it tells whether this is an OPNsense at all
  const gateways = await get('/api/routes/gateway/status', 'System: Gateways').catch((e) => {
    throw e.status === 404 ? new Error('no OPNsense API at this address - is it the address of the web interface of an OPNsense?') : e;
  });
  // (camelCase names of the actions: understood by every version of OPNsense; newer ones also take snake_case)
  // GET without a body: the status as the firewall's own last check left it - a POST would start a new check
  const firmware = await get('/api/core/firmware/status', 'System: Firmware');
  const ipsec = await get('/api/ipsec/sessions/searchPhase1', 'Status: IPsec', { optional: true });
  const wireguard = await get('/api/wireguard/service/show', 'VPN: WireGuard: Status', { optional: true });
  const openvpn = await get('/api/openvpn/service/searchSessions', 'Status: OpenVPN', { optional: true });
  // (from OPNsense 26.1 on; older ones do not know the address)
  const forwards = shapeOpnsenseForwards(await forwardsVia(get, '/api/firewall/d_nat/searchRule?current=1&rowCount=-1', 'Firewall: NAT: Destination NAT'));
  return { ...shapeOpnsense({ firmware, gateways, ipsec, wireguard, openvpn, missing }), forwards };
}

// ---------------------------------------------------------------------------------------------- pfSense
export function shapePfsense({ version, gateways, ipsec, wireguard, ovpnServers, ovpnClients, missing = [] }) {
  const v = version?.data || {};
  const tunnels = [];
  // IPsec: only established SAs are listed - a tunnel that is down is missing (its sensor says "not found")
  for (const sa of rows(ipsec).slice(0, LIMIT)) {
    const up = String(sa.state || '').toUpperCase() === 'ESTABLISHED';
    tunnels.push({ id: `ipsec:${clip(sa.con_id, 64)}`, type: 'ipsec', name: clip(`${sa.con_id}${sa.remote_host ? ` (${sa.remote_host})` : ''}`, 120), up,
      remote: clip(sa.remote_host, 120), since: null, text: up ? 'connected' : clip(String(sa.state || 'not connected').toLowerCase(), 40) });
  }
  const now = Math.floor(Date.now() / 1000);
  for (const p of rows(wireguard).slice(0, LIMIT)) {
    const hs = num(p.latest_handshake);
    const age = hs ? Math.max(0, now - hs) : null;
    const up = age !== null && age <= WG_FRESH_S;
    // (only these fields: the answer also carries the preshared key of the peer - it is never kept)
    tunnels.push({ id: `wg:${clip(p.tunnel_device, 20)}:${clip(p.public_key, 64)}`, type: 'wireguard', name: clip(p.descr || `${p.tunnel_device} ${String(p.public_key || '').slice(0, 8)}…`, 120), up,
      remote: clip(p.endpoint && p.endpoint !== '(none)' ? p.endpoint : '', 120), since: null,
      text: age === null ? 'no handshake yet' : `last handshake ${age < 120 ? `${age} s` : `${Math.round(age / 60)} min`} ago` });
  }
  for (const s of rows(ovpnServers).slice(0, LIMIT)) {
    const n = Array.isArray(s.conns) ? s.conns.length : 0;
    tunnels.push({ id: `ovpn:server:${clip(s.vpnid ?? s.name, 40)}`, type: 'openvpn', name: clip(s.name, 120), up: true, remote: '', since: null, text: `running · ${n} connected`, users: n });
  }
  for (const c of rows(ovpnClients).slice(0, LIMIT)) {
    const up = String(c.state || '').toUpperCase() === 'CONNECTED' || String(c.status || '').toLowerCase() === 'up';
    tunnels.push({ id: `ovpn:client:${clip(c.vpnid ?? c.name, 40)}`, type: 'openvpn', name: clip(c.name, 120), up, remote: clip(c.remote_host, 120), since: null,
      text: up ? 'connected' : clip(String(c.state || c.status || 'not connected').toLowerCase(), 40) });
  }
  return {
    kind: 'pfsense', name: 'pfSense', version: clip(v.version, 40), latest: '', updates: null,
    gateways: rows(gateways).slice(0, LIMIT).map((g) => {
      const x = { name: clip(g.name, 80), address: clip(g.monitorip || g.srcip || '', 80), state: gatewayState(g.status, g.substatus), delay: num(g.delay), loss: num(g.loss) };
      return { ...x, text: gatewayText(x) };
    }),
    tunnels, missing: [...new Set(missing)],
  };
}

export async function readPfsense(host) {
  const missing = [];
  const get = reader(host, { Authorization: `Basic ${Buffer.from(`${host.token_id}:${host.secretPlain}`).toString('base64')}` }, missing);
  const version = await get('/api/v2/system/version', 'api-v2-system-version-get').catch((e) => {
    throw e.status === 404 ? new Error('no pfSense REST API at this address - is the package pfSense-pkg-RESTAPI (v2) installed?') : e;
  });
  const gateways = await get('/api/v2/status/gateways', 'api-v2-status-gateways-get');
  const ipsec = await get('/api/v2/status/ipsec/sas', 'api-v2-status-ipsec-sas-get', { optional: true });
  const wireguard = await get('/api/v2/status/wireguard/peers', 'api-v2-status-wireguard-peers-get', { optional: true });
  const ovpnServers = await get('/api/v2/status/openvpn/servers', 'api-v2-status-openvpn-servers-get', { optional: true });
  const ovpnClients = await get('/api/v2/status/openvpn/clients', 'api-v2-status-openvpn-clients-get', { optional: true });
  const forwards = shapePfsenseForwards(await forwardsVia(get, '/api/v2/firewall/nat/port_forwards', 'api-v2-firewall-nat-port-forwards-get'));
  return { ...shapePfsense({ version, gateways, ipsec, wireguard, ovpnServers, ovpnClients, missing }), forwards };
}

export const FW_READERS = { opnsense: readOpnsense, pfsense: readPfsense };

// ---------------------------------------------------------------------------------------------- what can be watched
/** Sensors of a firewall: each gateway, each tunnel, the updates (OPNsense) */
export function firewallMetrics(d) {
  const out = [];
  for (const g of d.gateways || []) {
    // switched off by hand is a decision, not a fault; "pending" only until the first measurement of the firewall
    out.push({ metric: 'fwGateway', key: g.name, name: g.name, value: g.state, kind: 'state', good: ['online', 'off', 'pending'].includes(g.state),
      text: g.state === 'off' ? 'switched off by hand' : g.state === 'pending' ? 'waiting for the first measurement' : g.text });
    if (g.delay !== null) out.push({ metric: 'fwGatewayDelay', key: g.name, name: g.name, value: g.delay, unit: 'ms', kind: 'number', op: 'ge', threshold: 150 });
    if (g.loss !== null) out.push({ metric: 'fwGatewayLoss', key: g.name, name: g.name, value: g.loss, unit: '%', kind: 'number', op: 'ge', threshold: 10 });
  }
  for (const x of d.tunnels || []) {
    out.push({ metric: 'fwTunnel', key: x.id, name: x.name, value: x.up ? 'up' : 'down', kind: 'state', good: x.up, text: x.text, type: x.type });
  }
  if (d.updates) {
    const u = d.updates;
    const known = u.state !== 'unknown' && u.state !== 'error';
    out.push({ metric: 'fwUpdates', key: '', name: '', value: known ? u.count : null, unit: '', kind: 'number', op: 'gt', threshold: 0,
      why: u.state === 'unknown' ? 'the firewall has not checked for updates yet - check once under System → Firmware or turn on its daily check' : u.state === 'error' ? `update check failed: ${u.text}` : '',
      sensor: known && u.count ? `${d.version}${d.latest && d.latest !== d.version ? ` → ${d.latest}` : ''}${u.reboot ? ' · reboot needed' : ''}` : '' });
  }
  return out;
}
