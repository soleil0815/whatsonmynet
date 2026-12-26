// Monitoring: list of monitors with heartbeat bar, detail with response time chart and events,
// form to add or edit a monitor, maintenance windows.
import { pickClick, pickedSet } from '../pick.js';
import { h, mount, modal, toast, confirmDialog, fmtDate, fmtAgo } from '../dom.js';
import { get, post, put, del } from '../api.js';
import { t, getLang } from '../i18n.js';
import { icon } from '../icons.js';
import { state, navigate, fail } from '../app.js';
import { pageHead, field, input, select, btn, formData, notFoundPage } from './common.js';
import { openHostScript } from './hostscripts.js';
import { checkText } from '../checktext.js';
import { historyChart, duration } from './monchart.js';
import { renderStatusPages } from './statuspages.js';
import { groupSlots } from '../groupslots.js';
import { takeAdd } from '../guide.js';
import { maintBadge, untilText } from '../maint.js';


export function statusPill(status) {
  return h('span', { class: `pill pill-${status}` }, h('i'), t(`mon.status.${status}`));
}

export function monitorDot(status) {
  return h('span', { class: `dot mon-${status}`, title: t(`mon.status.${status}`), role: 'img', 'aria-label': t(`mon.status.${status}`) });
}

// Monitors that measure a value (not a response time): device sensors, SNMP values and Proxmox values
const PX_STATE = ['nodeOnline', 'guestRunning', 'rfHealth', 'rfPower', 'rfFan', 'rfPsu', 'rfDrive', 'rfVolume', 'cloudCheck', 'dbState', 'jobResult', 'm365Service', 'm365Sku', 'pool', 'replication', 'fwGateway', 'fwTunnel'];
const PX_UNIT = { rfTemp: ' °C', rfDriveLife: ' %', rfWatts: ' W', nodeCpu: ' %', nodeMem: ' %', nodeTemp: ' °C', storage: ' %', datastore: ' %', backupAge: ' h', groupAge: ' h',
  cloudCpu: ' %', dbCpu: ' %', dbStorage: ' %', repoUsed: ' %', jobAge: ' h', poolUsed: ' %', poolScrub: ' d', fwGatewayDelay: ' ms', fwGatewayLoss: ' %' };
// (a message monitor has no response time either: its chart shows when it alarmed)
export const isValueType = (m) => m.type === 'sensor' || m.type === 'snmp' || m.type === 'event' || (m.type === 'proxmox' && !PX_STATE.includes(m.options?.metric));
const unitOf = (m) => (m.type === 'proxmox' ? PX_UNIT[m.options?.metric] || '' : m.options?.unit ? ` ${m.options.unit}` : '');
/** Last measured value with its unit, '–' while there is none */
const valueText = (m) => (m.last_ms === null || m.last_ms === undefined ? '–' : `${m.last_ms}${unitOf(m)}`);
const OPS = ['lt', 'le', 'gt', 'ge', 'eq', 'ne', 'contains', 'notcontains'];
const loc = () => (getLang() === 'en' ? 'en-GB' : 'de-DE');
const num = (v) => (typeof v === 'number' ? v.toLocaleString(loc(), { maximumFractionDigits: 1 }) : String(v));
/** "21 %", "5 Std.", "41 °C" */
function withUnit(v, unit) {
  if (unit === 'h') return t('val.hours', { n: num(v) }).replace(' ', '\u00a0');
  return `${num(v)}${unit ? `\u00a0${unit}` : ''}`;
}
/** Running time of a node: "3 Tage", "5 Std." */
function fmtUptime(sec) {
  const hrs = Math.floor((Number(sec) || 0) / 3600);
  return hrs >= 48 ? t('val.days', { n: Math.floor(hrs / 24) }) : t('val.hours', { n: hrs });
}

/**
 * How a measured value stands against its alarm limit: ok, warn (close to the limit) or bad (limit reached).
 * Close = within 10 points for percentages, otherwise within 10 % of the limit.
 */
export function valueTone(d) {
  const v = Number(d?.v); const thr = Number(d?.threshold);
  if (!d || d.threshold === '' || d.threshold === null || d.threshold === undefined || !Number.isFinite(v) || !Number.isFinite(thr)) return 'ok';
  const near = d.unit === '%' ? 10 : Math.abs(thr) * 0.1;
  switch (d.op) {
    case 'ge': return v >= thr ? 'bad' : thr > near && v >= thr - near ? 'warn' : 'ok';
    case 'gt': return v > thr ? 'bad' : thr > near && v > thr - near ? 'warn' : 'ok';
    case 'le': return v <= thr ? 'bad' : v <= thr + near ? 'warn' : 'ok';
    case 'lt': return v < thr ? 'bad' : v < thr + near ? 'warn' : 'ok';
    case 'eq': return v === thr ? 'bad' : 'ok';
    case 'ne': return v !== thr ? 'bad' : 'ok';
    default: return 'ok';
  }
}

/**
 * What a monitor shows "now", readable without opening it:
 * { main, sub, tone, bar } - bar is a percentage for a small usage bar.
 */
export function nowParts(m) {
  const d = m.data || {};
  const parts = [];
  if (m.type === 'smb' && d.total) {
    return { main: t('smb.free', { size: fmtBytes(d.free) }), sub: t('smb.of', { total: fmtBytes(d.total), pct: pct(d.pct) }), tone: d.low ? 'bad' : 'ok', bar: 100 - d.pct };
  }
  if (d.state) {
    const up = ['online', 'running', 'mains', 'ok', 'on', 'none', 'connected'].includes(d.state);
    if (d.uptime) parts.push(t('val.since', { time: fmtUptime(d.uptime) }));
    // UPS: battery charge and how long it lasts
    if (d.charge !== null && d.charge !== undefined) parts.push(t('ups.chargeShort', { n: d.charge }));
    if (d.runtime !== null && d.runtime !== undefined) parts.push(t('ups.leftShort', { time: duration(d.runtime * 1000) })); // "25 Min.", not "0 Std."
    if (d.node && m.options?.metric === 'guestRunning') parts.push(t('val.onNode', { node: d.node }));
    if (up && d.cpu !== null && d.cpu !== undefined) parts.push(`CPU ${d.cpu} %`);
    if (up && d.mem !== null && d.mem !== undefined) parts.push(`RAM ${d.mem} %`);
    return { main: t(`val.state.${d.state}`) === `val.state.${d.state}` ? d.state : t(`val.state.${d.state}`), sub: parts.join(' · '), tone: up ? 'ok' : 'bad' };
  }
  if (d.v !== undefined && d.v !== null && d.v !== '') {
    const tone = valueTone(d);
    if (d.total) parts.push(t('val.usedOf', { used: fmtBytes(d.used).replace(' ', '\u00a0'), total: fmtBytes(d.total).replace(' ', '\u00a0') }));
    if (d.op && d.threshold !== '' && d.threshold !== undefined) parts.push(t(`val.limit.${d.op}`, { v: withUnit(Number.isFinite(Number(d.threshold)) ? Number(d.threshold) : d.threshold, d.unit) }));
    const main = `${withUnit(d.v, d.unit)}${d.free ? ` ${t('val.free')}` : ''}`;
    return { main, sub: parts.join(' · '), tone, bar: d.unit === '%' && typeof d.v === 'number' ? d.v : null };
  }
  if (m.type === 'sensor' && m.status === 'up' && m.last_message) return { main: checkText(m.last_message, getLang()).replace(/^[^:]*:\s*/, ''), sub: '', tone: 'ok' };
  if (m.type === 'event') return { main: m.status === 'down' ? t('ev.now.alarm') : t('ev.now.quiet'), sub: m.status === 'down' && m.data?.count ? t(m.data.count === 1 ? 'ev.now.count1' : 'ev.now.count', { n: m.data.count }) : '', tone: m.status === 'down' ? 'bad' : 'ok' };
  // a group: "2 of 6 down" / "6 of 6 up"
  if (m.type === 'group' && m.last_message) return { main: checkText(m.last_message, getLang()).replace(/:.*$/, ''), sub: '', tone: m.status === 'down' ? 'bad' : 'ok' };
  if (isValueType(m)) return { main: valueText(m), sub: '', tone: m.status === 'down' ? 'bad' : 'ok' };
  if (m.status === 'up' && m.last_ms !== null && m.last_ms !== undefined) return { main: `${m.last_ms} ms`, sub: '', tone: 'ok', plain: true };
  return { main: '–', sub: '', tone: 'muted', plain: true };
}

/** Paused because the device got a new IP and the stored password belongs to the old one: { from, to } or null */
function ipMoved(m) {
  const x = m && !m.enabled && m.data && m.data.ipMoved;
  return x && x.from && x.to ? { from: x.from, to: x.to } : null;
}

function nowCell(m) {
  const n = nowParts(m);
  return h('div', { class: `now${n.plain ? ' plain' : ''}` },
    h('div', { class: 'now-main' }, h('b', { class: `tone-${n.tone}` }, n.main),
      n.bar !== null && n.bar !== undefined ? h('span', { class: `now-bar now-${n.tone}`, 'aria-hidden': 'true' }, h('i', { style: { width: `${Math.max(2, Math.min(100, n.bar))}%` } })) : null),
    n.sub ? h('div', { class: 'now-sub' }, n.sub.split(' · ').map((x, i) => [i ? ' · ' : null, h('span', {}, x)])) : null);
}

/** Readable name of a sensor value, e.g. "Toner: Black Toner (free %)" */
export function pxLabel(x) {
  return t(`px.m.${x.metric}`, { name: x.name || '' });
}

// The values in groups - a machine with script delivers dozens (every temperature, disk, certificate …)
const METRIC_GROUP = {
  hostOnline: 'machine', hostCpu: 'machine', hostMem: 'machine', hostDisk: 'drives', servicesFailed: 'services', service: 'services',
  hostTempMax: 'temps', hostTemp: 'temps', temp: 'temps', diskTemp: 'temps', rfTemp: 'temps',
  hostPdHealth: 'disks', hostPdTemp: 'disks', hostPdWear: 'disks', hostPool: 'disks', hostPoolUsed: 'drives', hostPoolScrub: 'disks', hostPoolDown: 'disks', disk: 'disks', raid: 'disks', volume: 'disks', health: 'machine',
  hostUpdates: 'care', hostUpdatesSec: 'care', hostReboot: 'care', hostAv: 'care', hostFirewall: 'care', hostEvCritical: 'care', hostEvErrors: 'care', hostCert: 'care',
  upsPower: 'ups', upsCharge: 'ups', upsRuntime: 'ups', upsLoad: 'ups', supply: 'printer', pages: 'printer', printerErrors: 'printer', port: 'ports', portErrors: 'ports', portLoad: 'ports', portSpeed: 'ports', portErrorsNew: 'ports', localCheck: 'checks', localValue: 'checks',
  // hypervisor and controller values
  nodeOnline: 'machine', nodeCpu: 'machine', nodeMem: 'machine', nodeTemp: 'temps', storage: 'drives', datastore: 'drives',
  guestRunning: 'guests', backupAge: 'backup', backupFailed: 'backup', groupAge: 'backup', tasksFailed: 'backup',
  rfHealth: 'hardware', rfPower: 'hardware', rfFan: 'hardware', rfPsu: 'hardware', rfDrive: 'hardware', rfVolume: 'hardware', rfDriveLife: 'hardware', rfWatts: 'hardware',
  netOnline: 'network', netClients: 'network', lineState: 'network', lineSyncDown: 'network', lineSyncUp: 'network', lineLoadDown: 'network', lineLoadUp: 'network', lineIp: 'network', lineMarginDown: 'network', lineMarginUp: 'network', lineAttDown: 'network', lineAttUp: 'network', lineUpdate: 'care', netCpu: 'network', netMem: 'network', clientsTotal: 'network', netUpdates: 'network',
  fwGateway: 'network', fwGatewayDelay: 'network', fwGatewayLoss: 'network', fwTunnel: 'network', fwUpdates: 'care',
  cloudCheck: 'guests', cloudCpu: 'guests', dbState: 'databases', dbCpu: 'databases', dbStorage: 'databases', lbUnhealthy: 'network',
  cloudAlarms: 'cloud', cloudResources: 'cloud', costMonth: 'cloud',
  jobResult: 'backup', jobAge: 'backup', jobsFailed: 'backup', repoUsed: 'drives', pool: 'disks', poolUsed: 'drives', poolScrub: 'disks', poolDown: 'disks', nasAlerts: 'care', nasAlertsCrit: 'care', replication: 'backup', m365Service: 'cloud', m365Issues: 'cloud', m365Sku: 'cloud', m365Free: 'cloud',
};
const GROUP_ORDER = ['checks', 'cloud', 'machine', 'temps', 'drives', 'disks', 'services', 'care', 'guests', 'databases', 'backup', 'hardware', 'network', 'ups', 'printer', 'ports', 'other'];
const groupRank = (x) => { const i = GROUP_ORDER.indexOf(METRIC_GROUP[x.metric] || 'other'); return i < 0 ? GROUP_ORDER.length : i; };
// within a group: by kind of value, the hottest of all first, temperatures and the like by name
const byKind = (a, b) => groupRank(a) - groupRank(b) || (a.metric === 'hostTempMax' ? -1 : b.metric === 'hostTempMax' ? 1 : 0)
  || (METRIC_GROUP[a.metric] === 'temps' && a.metric === b.metric ? String(a.name).localeCompare(String(b.name), undefined, { numeric: true }) : 0);

/** Name of a value in the sensor list: a device value ("Temperatur: CPU Core 0") or a hypervisor value ("CPU pve2") */
export function choiceLabel(x) {
  if (x.current) return x.label;
  return x.src === 'host' ? pxLabel(x) : sensorLabel(x);
}

/**
 * The <option>s of the sensor list (value = index in the list). Few values: plain. Many: in groups -
 * under Virtualization one group per node (Proxmox and script values of that node together), then VMs, storage …
 */
function choiceOptions(list) {
  const opt = (x) => h('option', { value: String(list.indexOf(x)) }, choiceLabel(x));
  const nodes = [...new Set(list.map((x) => x.group).filter((g) => g && g.startsWith('node:')))];
  if (list.length <= 12 && !nodes.length) return list.map(opt);
  const groups = new Map([['current', []], ...nodes.map((g) => [g, []]), ...GROUP_ORDER.map((g) => [g, []])]);
  for (const x of list) groups.get(x.current ? 'current' : x.group && groups.has(x.group) ? x.group : METRIC_GROUP[x.metric] || 'other').push(x);
  const label = (g) => (g === 'current' ? t('sens.g.current') : g.startsWith('node:') ? t('sens.g.node', { name: g.slice(5) }) : t(`sens.g.${g}`));
  return [...groups].filter(([, l]) => l.length).map(([g, l]) => h('optgroup', { label: label(g) }, [...l].sort(byKind).map(opt)));
}

export function sensorLabel(x) {
  const base = t(`sens.m.${x.metric}`, { name: x.name || '' });
  return x.receptacle ? `${base} (${t('sens.free')})` : base;
}

const noUnit = (s) => String(s || '').replace(/\s\((%|h|°C)\)$/, '');
export function targetText(m) {
  if (m.type === 'proxmox') return noUnit(m.target);
  if (m.type === 'event') return m.target === '*' ? t('ev.f.anySender') : m.target;
  if (m.type === 'group') return `${m.options?.group || m.target} · ${t(m.options?.mode === 'all' ? 'mon.f.grpAll' : 'mon.f.grpAny')}`;
  if (m.type === 'dns') return `${m.target} (${m.options?.rtype || 'A'})${m.options?.server ? ` @ ${m.options.server}` : ''}`;
  if (m.type === 'mssql' && m.options?.instance) return `${m.target}\\${m.options.instance}${m.port ? `:${m.port}` : ''}`;
  if (m.type === 'sip') return `sip:${m.target}:${m.port}${m.options?.transport && m.options.transport !== 'udp' ? ` (${m.options.transport.toUpperCase()})` : ''}`;
  if (['mail', 'ldap', 'ntp', 'mssql', 'dicom'].includes(m.type)) return `${m.target}:${m.port}`;
  if (m.type === 'docker') return m.docker_host ? `${m.target} @ ${m.docker_host.name}` : m.target;
  if (m.type === 'sensor') return m.device_name ? `${m.device_name} · ${noUnit(m.target)}` : noUnit(m.target);
  if (m.type === 'snmp') return `${m.target}:${m.port} · ${m.options?.oid || ''}`;
  if (m.type === 'smb') return `\\\\${m.target}${m.port && m.port !== 445 ? `:${m.port}` : ''}\\${m.options?.share || ''}${m.options?.path ? `\\${m.options.path}` : ''}`;
  return ['tcp', 'mysql', 'postgres', 'redis'].includes(m.type) ? `${m.target}:${m.port}` : m.target;
}

function beatsBar(beats, slots = 40, valueMode = false) {
  const pad = Math.max(0, slots - beats.length);
  return h('span', { class: 'beats', 'aria-hidden': 'true' },
    Array.from({ length: pad }, () => h('i', { class: 'none' })),
    beats.slice(-slots).map((b) => h('i', { class: b.ok ? 'ok' : 'bad', title: `${fmtDate(b.at, getLang())} · ${valueMode || !b.ok ? checkText(b.message, getLang()) : `${b.ms ?? '–'} ms`}` })));
}

/** One bar for a group: a piece is red when a member failed in it, green when checks were fine, empty without (groupslots.js) */
export function groupBeats(members, slots = 40) {
  const lang = getLang();
  return h('span', { class: 'beats', 'aria-hidden': 'true' }, groupSlots(members, slots).map((x) => {
    const at = fmtDate(x.at, lang);
    if (x.bad.length) return h('i', { class: 'bad', title: `${at} · ${t('mon.grpSlotBad', { n: x.bad.length })}: ${x.bad.slice(0, 3).join(', ')}${x.bad.length > 3 ? ' …' : ''}` });
    return h('i', { class: x.ok ? 'ok' : 'none', title: x.ok ? `${at} · ${t('mon.grpSlotOk')}` : null });
  }));
}

/** Size in bytes, readable: 31,8 GB */
export function fmtBytes(n) {
  const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
  let v = Number(n) || 0; let i = 0;
  while (v >= 1000 && i < units.length - 1) { v /= 1000; i++; }
  return `${v.toLocaleString(getLang() === 'en' ? 'en-GB' : 'de-DE', { maximumFractionDigits: v >= 100 || i === 0 ? 0 : 1 })} ${units[i]}`;
}

/** "\\\\fs01\\Abteilung\\Projekte" or "//fs01/Abteilung" → { host, share, path }; null if not a UNC path */
export function parseUnc(s) {
  const m = /^(?:\\\\|\/\/|smb:\/\/)([^\\/]+)[\\/]+([^\\/]+)(?:[\\/]+(.*))?$/i.exec(String(s || '').trim());
  if (!m) return null;
  return { host: m[1], share: m[2], path: (m[3] || '').replace(/[\\/]+/g, '\\').replace(/\\$/, '') };
}

/**
 * Host, port and scheme of whatever was typed: https://nas.local:5001/, a UNC path (two backslashes, server, share), 10.0.0.5:22, [fe80::1]:80, nas.local
 */
export function splitAddress(raw) {
  const s = String(raw || '').trim();
  const unc = parseUnc(s);
  if (unc) return { host: unc.host, port: null, scheme: 'smb' };
  const m = /^([a-z][a-z0-9+.-]*):\/\//i.exec(s);
  if (m) {
    try { const u = new URL(s); return { host: u.hostname.replace(/^\[|\]$/g, ''), port: u.port ? Number(u.port) : null, scheme: m[1].toLowerCase() }; } catch { /* fall through */ }
  }
  const v6 = /^\[([^\]]+)\](?::(\d{1,5}))?$/.exec(s);
  if (v6) return { host: v6[1], port: v6[2] ? Number(v6[2]) : null, scheme: '' };
  const hp = /^([^\s/:]+):(\d{1,5})$/.exec(s);
  if (hp) return { host: hp[1], port: Number(hp[2]), scheme: '' };
  return { host: s.replace(/\/.*$/, ''), port: null, scheme: '' };
}

/** "2 checks, 1 value" - what is watched of a device (only what there is) */
function devMembers(part) {
  const r = part.filter((m) => !isSensor(m)).length; const v = part.length - r;
  return [r ? t(r === 1 ? 'mon.devReach1' : 'mon.devReachN', { n: r }) : '', v ? t(v === 1 ? 'mon.devValue1' : 'mon.devValueN', { n: v }) : ''].filter(Boolean).join(', ');
}

const pct = (v) => (v === null || v === undefined ? '–' : `${v.toLocaleString(getLang() === 'en' ? 'en-GB' : 'de-DE', { maximumFractionDigits: 2 })} %`);

export async function renderMonitoring(main, id, sub) {
  if (id) return renderDetail(main, Number(id));
  if (sub === 'maintenance') return renderMaintenance(main);
  if (sub === 'status') return renderStatusPages(main, tabBar);
  const edit = state.user.canEdit;
  // Everything watched in one list: reachable (ping, port, website, service …) and values (sensors of devices,
  // hypervisors, controllers) - by device. Before 0.60 two pages, "Monitoring" and "Sensors".
  const params = new URLSearchParams(location.search);
  let what = ['values', 'reach'].includes(params.get('what')) ? params.get('what') : '';
  const mine = () => true;
  const base = '/monitoring';
  const tabs = tabBar('monitors');
  const body = h('section', { class: 'panel' });
  let timer = null;
  let alive = true;
  // Filter by state and search; the list is grouped so that what is down comes first
  let filter = params.get('status') || '';
  let all = [];
  let byId = new Map();
  const q = h('input', { type: 'search', placeholder: t('mon.search'), 'aria-label': t('mon.search'), oninput: () => draw() });
  const chips = h('div', { class: 'inv-chips', role: 'group', 'aria-label': t('mon.col.name') });
  const ORDER = ['down', 'unreachable', 'pending', 'maintenance', 'up', 'paused'];
  // By state (what is down first) or by group (like Uptime Kuma); folded groups are remembered in the browser
  const store = { get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* not kept */ } } };
  // What someone chose stays (also a choice from before 0.60 - "by group" was gone after the update otherwise). Nothing
  // chosen: by group as soon as a monitor has a group of its own (as in Uptime Kuma), else by device.
  let view = store.get('mon.view2', null) || store.get('mon.view', null);
  const folded = new Set(store.get('mon.folded', []));
  const viewSel = h('select', { 'aria-label': t('mon.view'), style: { width: 'auto' }, onchange: (e) => { view = e.currentTarget.value; store.set('mon.view2', view); draw(); } },
    h('option', { value: 'device' }, t('mon.viewDevice')), h('option', { value: 'state' }, t('mon.viewState')), h('option', { value: 'group' }, t('mon.viewGroup')));
  viewSel.value = view;
  // Several at once (editors): tick rows, then change interval/alarm settings, pause, resume or delete them together
  const selected = pickedSet('pick.monitors');
  let shown = [];
  const cols = 5 + (edit ? 1 : 0);

  const boxFor = (m) => (edit ? h('input', { type: 'checkbox', checked: selected.has(m.id), 'data-id': String(m.id), 'aria-label': `${t('inv.select')}: ${m.name}`,
    onchange: (e) => { if (e.target.checked) selected.add(m.id); else selected.delete(m.id); e.target.closest('tr').classList.toggle('sel', e.target.checked); renderBulk(); } }) : null);
  function row(m, child = false) {
    const box = boxFor(m);
    // once something is picked, a click in the row picks it too - opened is only by the name
    return h('tr', { class: `click${selected.has(m.id) ? ' sel' : ''}${child ? ' grp-child' : ''}`, onclick: (e) => { if (pickClick(e, box, selected.size > 0)) return; if (!e.target.closest('a,button,input,label')) navigate(`/monitoring/${m.id}`); } },
      edit ? h('td', { class: 'min pick-cell' }, box) : null,
      h('td', { class: 'mon-name' }, h('div', { style: { display: 'flex', gap: '10px', alignItems: 'center' } }, monitorDot(m.status),
        h('div', { style: { minWidth: 0 } }, h('a', { href: `/monitoring/${m.id}`, 'data-link': true, class: 'name' }, m.name),
          h('div', { class: 'sub' }, ipMoved(m) ? h('span', { class: 'tone-bad' }, t('mon.ipMoved', ipMoved(m)))
            : m.maint ? maintBadge(m.maint, { long: true })
            : m.status === 'down' && m.last_message ? h('span', { class: 'tone-bad' }, checkText(m.last_message, getLang()))
            : m.status === 'unreachable' ? h('span', {}, t('mon.behind', { name: byId.get(m.parent_id)?.name || '?' }))
              : h('span', { class: 'mono' }, `${t(`mon.type.${m.type}`)} · ${targetText(m)}`))))),
      h('td', { class: 'hide-sm hide-bars' }, beatsBar(m.beats, 40, isValueType(m))),
      h('td', {}, pct(m.uptime24)),
      h('td', { class: 'hide-sm' }, nowCell(m)),
      h('td', { class: 'hide-sm hide-cert' }, isSensor(m) ? '' : certBadge(m)));
  }

  /**
   * The row of a group: caret, state, name, one bar for all members (a slot is red when one of them failed in it),
   * the mean uptime of the members, "2 of 6 down". With a group monitor its own checks, uptime and link.
   */
  function groupRow(g, part, gm, open, key, href = null, empty = 'mon.noGroup') {
    const bad = part.filter((m) => m.status === 'down' || m.status === 'unreachable').length;
    const checked = part.filter((m) => ['up', 'down', 'unreachable'].includes(m.status)).length;
    const toggle = h('button', { type: 'button', class: 'grp-toggle', 'aria-expanded': String(open), 'aria-label': `${open ? t('mon.grpFold') : t('mon.grpOpen')}: ${g || t('mon.noGroup')}`, onclick: () => {
      if (open) folded.add(key); else folded.delete(key);
      store.set('mon.folded', [...folded].slice(-200)); draw();
    } }, h('span', { class: 'grp-caret', 'aria-hidden': 'true', html: icon(open ? 'chevron-down' : 'chevron-right') }));
    const state = gm ? gm.status : bad ? 'down' : checked ? 'up' : 'pending';
    const inMaint = part.filter((m) => m.status === 'maintenance').length;
    const count = [bad ? t('mon.grpBad', { n: bad, total: part.length }) : checked ? t('mon.grpOk', { n: checked, total: part.length }) : t('mon.grpCount', { n: part.length }),
      inMaint ? t('mon.grpMaint', { n: inMaint }) : ''].filter(Boolean).join(' · ');
    const ups = part.map((m) => m.uptime24).filter((v) => v !== null && v !== undefined);
    const mean = ups.length ? Math.round((ups.reduce((a, b) => a + b, 0) / ups.length) * 100) / 100 : null;
    const name = gm ? h('a', { href: `/monitoring/${gm.id}`, 'data-link': true, class: 'name' }, g) : href ? h('a', { href, 'data-link': true, class: 'name' }, g) : h('span', { class: 'name' }, g || t(empty));
    const gbox = gm ? boxFor(gm) : null;
    return h('tr', { class: `grp-row${gm ? ' click' : ''}${gm && selected.has(gm.id) ? ' sel' : ''}${bad ? ' grp-bad' : ''}`,
      onclick: gm ? (e) => { if (pickClick(e, gbox, selected.size > 0)) return; if (!e.target.closest('a,button,input,label')) navigate(`/monitoring/${gm.id}`); } : null },
      edit ? h('td', { class: 'min pick-cell' }, gbox) : null,
      h('td', {}, h('div', { class: 'grp-name' }, toggle, monitorDot(state),
        h('div', { style: { minWidth: 0 } }, name,
          h('div', { class: 'sub' }, gm ? h('span', {}, t(gm.options?.mode === 'all' ? 'mon.grpAlarmAll' : 'mon.grpAlarmAny'))
            // a device: how much of it is reachability and how much values
            : key.startsWith('dev:') ? h('span', {}, devMembers(part))
              : h('span', {}, t('mon.grpMembers', { n: part.length })))))),
      h('td', { class: 'hide-sm hide-bars' }, gm ? beatsBar(gm.beats, 40) : groupBeats(part, 40)),
      h('td', { title: gm ? null : t('mon.grpUptimeMean') }, pct(gm ? gm.uptime24 : mean)),
      h('td', { class: 'hide-sm' }, h('span', { class: bad ? 'tone-bad' : 'muted' }, count)),
      h('td', { class: 'hide-sm hide-cert' }));
  }

  // the address keeps what is shown (status and reachable/values), so that a link or a reload shows the same
  const remember = () => { const p = new URLSearchParams(); if (what) p.set('what', what); if (filter) p.set('status', filter); history.replaceState({}, '', `${base}${p.size ? `?${p}` : ''}`); };
  const ofWhat = (m) => !what || (what === 'values' ? isSensor(m) : !isSensor(m));
  function draw() {
    const counts = {};
    const pool = all.filter(ofWhat);
    for (const m of pool) counts[m.status] = (counts[m.status] || 0) + 1;
    const chip = (key, label, n, tone) => h('button', { type: 'button', class: `fchip${filter === key ? ' on' : ''}`, 'aria-pressed': String(filter === key),
      onclick: () => { filter = filter === key && key ? '' : key; remember(); draw(); } },
      tone ? h('span', { class: `dot dot-${tone}` }) : null, label, h('span', { class: 'chip-n' }, n));
    // reachable or values: a choice of its own beside the state
    const whatChip = (key, label, n) => h('button', { type: 'button', class: `fchip${what === key ? ' on' : ''}`, 'aria-pressed': String(what === key),
      onclick: () => { what = key; remember(); draw(); } }, label, h('span', { class: 'chip-n' }, n));
    const nValues = all.filter(isSensor).length;
    mount(chips, h('div', { class: 'inv-chips', role: 'group', 'aria-label': t('mon.what') },
      whatChip('', t('all'), all.length), whatChip('reach', t('mon.whatReach'), all.length - nValues), whatChip('values', t('mon.whatValues'), nValues)),
    h('span', { class: 'chip-sep', 'aria-hidden': 'true' }),
    counts.down ? chip('down', t('mon.status.down'), counts.down, 'bad') : null,
      counts.unreachable ? chip('unreachable', t('mon.status.unreachable'), counts.unreachable) : null,
      counts.up ? chip('up', t('mon.status.up'), counts.up, 'ok') : null, counts.paused ? chip('paused', t('mon.status.paused'), counts.paused) : null, viewSel);
    const term = q.value.trim().toLowerCase();
    const list = pool.filter((m) => (!filter || m.status === filter) && (!term || `${m.name} ${m.target} ${t(`mon.type.${m.type}`)} ${groupOf(m)} ${m.owner_name || ''}`.toLowerCase().includes(term)));
    // the selection follows what is shown: a filter that hides a row also takes it out of the selection
    shown = list;
    for (const id of [...selected]) if (!list.some((m) => m.id === id)) selected.delete(id);
    // the list is drawn anew every 15 s: a ticked box keeps the keyboard focus
    const focusId = document.activeElement?.closest?.('.panel') === body ? document.activeElement.dataset?.id : null;
    const rows = [];
    const rank = (m) => { const i = ORDER.indexOf(m.status); return i < 0 ? ORDER.indexOf('pending') : i; };
    if (view === 'device') {
      // one block per device - what is down first, then by name; what watches no device of the inventory (a website
      // outside, a group alarm) under "Without device" at the end
      const byDev = new Map();
      for (const m of list) { const k = m.owner_id || 0; if (!byDev.has(k)) byDev.set(k, []); byDev.get(k).push(m); }
      const badOf = (part) => part.filter((m) => m.status === 'down' || m.status === 'unreachable').length;
      const nameOf = (k) => (k ? byDev.get(k)[0].owner_name || `#${k}` : '');
      const order = [...byDev.keys()].sort((a, b) => (!a) - (!b) || (badOf(byDev.get(b)) > 0) - (badOf(byDev.get(a)) > 0) || nameOf(a).localeCompare(nameOf(b), undefined, { numeric: true, sensitivity: 'base' }));
      for (const k of order) {
        const part = byDev.get(k).sort((a, b) => rank(a) - rank(b) || (isSensor(a) - isSensor(b)) || a.name.localeCompare(b.name, undefined, { numeric: true }));
        const key = `dev:${k}`;
        const open = badOf(part) > 0 || !!term || !!filter || !folded.has(key);
        rows.push(groupRow(nameOf(k), part, null, open, key, k ? `/devices/${k}` : null, 'mon.noDevice'));
        if (open) for (const m of part) rows.push(row(m, true));
      }
    } else if (view === 'group') {
      // one block per group, like Uptime Kuma: the group is a row of its own (state, bar, uptime), its members indented
      // below it. A group monitor (alarm for the group) is that row - it is not listed a second time.
      const groups = new Map();
      const alarmOf = new Map();
      for (const m of list) {
        if (m.type === 'group' && m.options?.group && !alarmOf.has(m.options.group.toLowerCase())) { alarmOf.set(m.options.group.toLowerCase(), m); continue; }
        const g = groupOf(m); if (!groups.has(g)) groups.set(g, []); groups.get(g).push(m);
      }
      // a group monitor whose group has no member in this list (filtered, or the sensors tab) stays a normal row
      for (const [k, gm] of alarmOf) {
        if ([...groups.keys()].some((g) => g.toLowerCase() === k)) continue;
        const g = groupOf(gm); if (!groups.has(g)) groups.set(g, []); groups.get(g).push(gm); alarmOf.delete(k);
      }
      const badOf = (part) => part.filter((m) => m.status === 'down' || m.status === 'unreachable').length;
      const order = [...groups.keys()].sort((a, b) => (!a) - (!b) || (badOf(groups.get(b)) > 0) - (badOf(groups.get(a)) > 0) || a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));
      for (const g of order) {
        const part = groups.get(g).sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, undefined, { numeric: true }));
        const gm = g ? alarmOf.get(g.toLowerCase()) || null : null;
        const key = g || '\u0000';
        // a search or a filter opens what it found; a group with something down never stays folded
        const open = badOf(part) > 0 || !!term || !!filter || !folded.has(key);
        rows.push(groupRow(g, part, gm, open, key));
        if (open) for (const m of part) rows.push(row(m, true));
      }
    } else {
      for (const st of ORDER) {
        const part = list.filter((m) => (ORDER.includes(m.status) ? m.status : 'pending') === st);
        if (!part.length) continue;
        rows.push(h('tr', { class: 'group' }, h('td', { colspan: cols }, `${t(`mon.status.${st}`)} · ${part.length}`)));
        for (const m of part) rows.push(row(m));
      }
    }
    mount(body, bulk, h('div', { class: 'table-wrap' }, rows.length ? h('table', { class: 'data' },
      h('thead', {}, h('tr', {}, edit ? h('th', { class: 'min' }, allBox) : null, h('th', {}, t('mon.col.name')), h('th', { class: 'hide-sm hide-bars' }, t('mon.col.beats')),
        h('th', { class: 'th-wrap' }, t('mon.col.uptime').replace(/ (\S+\))$/, '\u00a0$1')), h('th', { class: 'hide-sm' }, t('mon.col.now')), h('th', { class: 'hide-sm hide-cert' }, t('mon.col.cert')))),
      h('tbody', {}, rows)) : h('div', { class: 'empty' }, t('mon.noMatch'))));
    renderBulk();
    if (focusId) body.querySelector(`input[data-id="${focusId}"]`)?.focus();
  }

  const allBox = h('input', { type: 'checkbox', 'aria-label': t('mon.bulkAll'), 'data-id': 'all', onchange: (e) => {
    for (const m of shown) { if (e.target.checked) selected.add(m.id); else selected.delete(m.id); }
    draw();
  } });
  const bulk = h('div', { class: 'bulk', hidden: true, role: 'region', 'aria-label': t('mon.bulkBar') });
  function renderBulk() {
    allBox.checked = shown.length > 0 && shown.every((m) => selected.has(m.id));
    allBox.indeterminate = !allBox.checked && shown.some((m) => selected.has(m.id));
    bulk.hidden = !selected.size;
    if (!selected.size) { mount(bulk); return; }
    const chosen = shown.filter((m) => selected.has(m.id));
    mount(bulk, h('span', { class: 'count grow', 'aria-live': 'polite' }, t('scan.selected', { n: selected.size }), h('span', { class: 'muted small pick-hint' }, t('inv.pickHint'))),
      btn(t('inv.clearSel'), { class: 'btn btn-ghost btn-sm', onclick: () => { selected.clear(); draw(); } }),
      chosen.some((m) => m.enabled) ? btn(t('mon.pause'), { class: 'btn btn-sm', onclick: (e) => bulkRun(e, 'pause') }) : null,
      chosen.some((m) => !m.enabled) ? btn(t('mon.resume'), { class: 'btn btn-sm', onclick: (e) => bulkRun(e, 'resume') }) : null,
      btn(t('inv.bulkDelete'), { class: 'btn btn-danger btn-sm', onclick: (e) => bulkRun(e, 'delete') }, 'trash'),
      btn(t('mon.bulkEdit'), { class: 'btn btn-primary btn-sm', onclick: () => bulkMonitorEdit(chosen, chosen.every(isSensor) ? 'sensors' : 'monitors', afterBulk) }, 'edit'));
  }
  function afterBulk() { selected.clear(); clearTimeout(timer); load(); }
  async function bulkRun(e, action) {
    // the button before waiting for the question: once the event is over, e.currentTarget is null
    const b = e.currentTarget;
    const n = selected.size;
    if (action === 'delete' && !await confirmDialog(t('inv.bulkDelete'), t('mon.bulkDeleteConfirm', { n }), t('delete'), t('cancel'), { danger: true })) return;
    b.disabled = true;
    try {
      const r = await post('/monitors/bulk', { ids: [...selected], action });
      toast(t(`mon.bulkDone.${action}`, { n: r.changed }));
      afterBulk();
    } catch (ex) { fail(ex); b.disabled = false; }
  }

  // a check (reachable) or a value (the form then starts with "value of a device")
  const addBtn = () => h('div', { class: 'actions' },
    btn(t('sens.add'), { class: 'btn', onclick: () => openMonitorForm(null, load, { type: 'sensor' }) }, 'gauge'),
    btn(t('mon.add'), { class: 'btn btn-primary', onclick: () => openMonitorForm(null, load, null) }, 'plus'));

  async function load() {
    let list;
    try { list = await get('/monitors'); } catch (e) { if (alive) fail(e); return; }
    if (!alive) return;
    all = list.filter(mine);
    byId = new Map(list.map((m) => [m.id, m]));
    if (!['device', 'group', 'state'].includes(view)) { view = all.some((m) => m.group_name) ? 'group' : 'device'; viewSel.value = view; }
    if (!all.length) {
      selected.clear();
      mount(body, h('div', { class: 'empty' }, h('h2', {}, t('mon.emptyTitle')), h('p', {}, t(!edit ? 'mon.emptyViewer' : 'mon.emptyText')),
        edit ? addBtn() : null));
    } else {
      draw();
    }
    timer = setTimeout(load, 15000);
    // from "Add → Watch a website or service / Value": the form, once (also over the empty page)
    const adding = takeAdd();
    if (edit && (adding === 'monitor' || adding === 'sensor')) openMonitorForm(null, load, adding === 'sensor' ? { type: 'sensor' } : null);
  }

  mount(main, h('div', { class: 'page' },
    pageHead(t('mon.title'), t('mon.lead'), edit ? addBtn() : null),
    tabs, h('div', { class: 'inv-filter' }, h('div', { class: 'search' }, h('span', { html: icon('search') }), q), chips), body));
  mount(body, h('div', { class: 'empty' }, t('loading')));
  await load();
  return () => { alive = false; clearTimeout(timer); };
}

function tabBar(active) {
  return h('div', { class: 'tabs page-tabs', role: 'tablist' },
    [['monitors', '/monitoring'], ['maintenance', '/monitoring/maintenance'], state.user.isAdmin ? ['status', '/monitoring/status'] : null].filter(Boolean).map(([k, href]) => h('a', { href, 'data-link': true, role: 'tab',
      class: active === k ? 'on' : '', 'aria-selected': String(active === k) }, t(`mon.tab.${k}`))));
}

function certBadge(m) {
  if (m.cert_days_left === null || m.cert_days_left === undefined) return '–';
  const d = m.cert_days_left;
  return h('span', { class: `badge${d < 0 ? ' badge-bad' : d <= 14 ? ' badge-new' : ''}`, title: fmtDate(m.cert_valid_to, getLang(), false) },
    d < 0 ? t('mon.certExpired') : t('mon.certDays', { n: d }));
}

async function renderDetail(main, id) {
  const edit = state.user.canEdit;
  let hours = 24;
  let timer = null;
  let alive = true;
  const head = h('div'); const body = h('div', { class: 'stack' });
  mount(main, h('div', { class: 'page' }, head, body));

  async function load() {
    let m; let windows = [];
    try { [m, windows] = await Promise.all([get(`/monitors/${id}?hours=${hours}`), get('/maintenance').catch(() => [])]); } catch (e) { if (alive && !notFoundPage(main, e, '/monitoring')) fail(e); return; }
    if (!alive) return;
    const reload = () => { clearTimeout(timer); load(); };
    mount(head, h('div', { class: 'device-head' },
      h('div', { class: `device-icon mon-icon mon-${m.status}`, html: icon('pulse') }),
      h('div', { style: { flex: 1, minWidth: 0 } },
        h('h1', {}, m.name, statusPill(m.status)),
        h('div', { class: 'meta' }, h('span', { class: 'mono' }, `${t(`mon.type.${m.type}`)} · ${targetText(m)}`),
          h('span', {}, t('mon.every', { n: m.interval_s })),
          m.device ? h('a', { href: `/devices/${m.device.id}`, 'data-link': true }, m.device.name) : null)),
      edit ? h('div', { class: 'actions' },
        btn(t('mon.checkNow'), { onclick: async (e) => { e.currentTarget.disabled = true; try { await post(`/monitors/${id}/check`); reload(); } catch (ex) { fail(ex); } } }, 'radar'),
        btn(m.enabled ? t('mon.pause') : t('mon.resume'), { onclick: async () => { try { await post(`/monitors/${id}/${m.enabled ? 'pause' : 'resume'}`); reload(); } catch (ex) { fail(ex); } } }),
        btn(t('edit'), { onclick: () => openMonitorForm(m, reload) }, 'edit'),
        btn(t('delete'), { class: 'btn btn-danger', onclick: async () => {
          if (!await confirmDialog(t('delete'), t('mon.deleteConfirm', { name: m.name }), t('delete'), t('cancel'), { danger: true })) return;
          try { await del(`/monitors/${id}`); toast(t('deleted')); navigate('/monitoring'); } catch (ex) { fail(ex); }
        } }, 'trash')) : null));

    const span = h('div', { class: 'seg' }, [[24, '24 h'], [72, t('mon.r.3d')], [168, t('mon.r.7d')], [720, t('mon.r.30d')], [2160, t('mon.r.90d')], [8784, t('mon.r.1y')]].map(([v, l]) => h('button', { type: 'button', class: v === hours ? 'on' : '',
      onclick: () => { hours = v; reload(); } }, l)));
    mount(body,
      ipMoved(m) ? h('div', { class: 'note bad' }, t('mon.ipMoved', ipMoved(m))) : null,
      m.status === 'down' ? h('div', { class: 'note bad' }, t('mon.downSince', { when: fmtAgo(m.status_since, t), message: checkText(m.last_message, getLang()) })) : null,
      m.status === 'unreachable' && m.parent ? h('div', { class: 'note' }, h('span', {}, t('mon.unreachableNote', { when: fmtAgo(m.status_since, t) }), ' ',
        h('a', { href: `/monitoring/${m.parent.id}`, 'data-link': true }, m.parent.name))) : null,
      m.maintenance ? h('div', { class: 'note maint' }, h('span', { class: 'ico', 'aria-hidden': 'true', html: icon('wrench') }),
        h('div', {}, h('strong', {}, m.maint ? t('maint.noteTitle', { name: m.maint.name, time: untilText(m.maint.until) }) : t('mon.status.maintenance')), h('div', {}, t('mon.inMaintenance')))) : null,
      h('div', { class: 'figures' },
        h('div', { class: 'figure' }, h('b', {}, pct(m.uptime.h24.pct)), h('span', {}, t('mon.uptime24'))),
        h('div', { class: 'figure' }, h('b', {}, pct(m.uptime.d7.pct)), h('span', {}, t('mon.uptime7'))),
        m.uptime.span ? h('div', { class: 'figure' }, h('b', {}, pct(m.uptime.span.pct)), h('span', {}, t('mon.uptimeSpan', { range: rangeName(hours) })))
          : h('div', { class: 'figure' }, h('b', {}, pct(m.uptime.d30.pct)), h('span', {}, t('mon.uptime30'))),
        isValueType(m) || m.data?.state ? (() => { const n = nowParts(m); return h('div', { class: `figure${n.tone === 'bad' ? ' bad' : n.tone === 'warn' ? ' alert' : ''}` }, h('b', {}, n.main), h('span', {}, n.sub || t('sens.current'))); })()
          : h('div', { class: 'figure' }, h('b', {}, m.uptime.h24.avgMs !== null ? `${m.uptime.h24.avgMs} ms` : '–'), h('span', {}, t('mon.avgMs'))),
        m.type === 'smb' && m.data && m.data.total ? h('div', { class: `figure${m.data.low ? ' alert' : ''}` }, h('b', {}, t('smb.free', { size: fmtBytes(m.data.free) })),
          h('span', {}, t('smb.of', { total: fmtBytes(m.data.total), pct: pct(m.data.pct) }))) : null,
        m.cert_valid_to ? h('div', { class: `figure${m.cert_days_left <= 14 ? ' alert' : ''}` }, h('b', {}, m.cert_days_left < 0 ? t('mon.certExpired') : m.cert_days_left),
          h('span', {}, t('mon.certLeft', { date: fmtDate(m.cert_valid_to, getLang(), false) }))) : null),
      h('section', { class: 'panel panel-pad' },
        h('div', { class: 'panel-head', style: { padding: 0, marginBottom: '10px' } }, h('h2', { class: 'section-title', style: { margin: 0 } }, m.type === 'event' ? t('ev.chart') : isValueType(m) ? t('sens.chart') : t('mon.chart')), span),
        historyChart(m, hours, { valueMode: isValueType(m) }),
        m.history ? h('p', { class: 'muted small', style: { margin: '6px 0 0' } }, t(isValueType(m) ? 'mon.histLegendValue' : 'mon.histLegend', { bucket: m.bucketHours >= 24 ? t('mon.histDay') : t('mon.hist6h') })) : null),
      howPanel(m),
      depPanel(m, edit, reload),
      quietPanel(m, windows, edit, reload),
      h('section', { class: 'panel panel-pad' },
        h('h2', { class: 'section-title' }, t('mon.events')),
        m.events.length ? h('ul', { class: 'timeline' }, m.events.map((e) => h('li', { class: `ev-${e.kind}` },
          h('span', { class: 'when' }, fmtDate(e.at, getLang()), e.notified ? ` · ${t('mon.notified', { to: e.notified })}` : ''),
          eventLine(e))))
          : h('p', { class: 'muted' }, t('mon.noEvents'))));
    timer = setTimeout(load, 30000);
  }
  await load();
  return () => { alive = false; clearTimeout(timer); };
}

const OP_SIGN = { lt: '<', le: '≤', gt: '>', ge: '≥', eq: '=', ne: '≠', contains: '∋', notcontains: '∌' };

/**
 * "How it is checked": what is asked, where the values come from and how fresh they are, when it alarms and what the
 * last answer was - word for word. So every message can be traced back to its source.
 */
export function howPanel(m) {
  const w = m.how;
  if (!w) return null;
  const rows = [];
  const row = (k, ...v) => rows.push(h('dt', {}, t(k)), h('dd', {}, ...v));
  const target = targetText(m);
  // what is asked
  const what = {
    ping: () => t('how.ping', { target }),
    tcp: () => t('how.tcp', { target }),
    http: () => [t('how.http', { target }), w.status ? t('how.httpStatus', { s: w.status }) : t('how.httpAny'), w.keyword ? t('how.httpKeyword', { k: w.keyword }) : '',
      t(w.verify ? 'how.tlsOn' : 'how.tlsOff')].filter(Boolean).join(' · '),
    snmp: () => t('how.snmp', { oid: w.oid, target }),
    smb: () => t('how.smb', { target }),
    docker: () => t('how.docker', { host: w.dockerHost || '–', target }),
    sensor: () => t('how.sensor', { label: w.label, src: t(`how.src.${w.source?.kind || 'none'}`) }),
    dns: () => [t('how.dns', { name: m.target, type: w.rtype || 'A', server: w.server || t('how.dnsSystem') }), w.expect ? t('how.dnsExpect', { text: w.expect }) : ''].filter(Boolean).join(' · '),
    mail: () => [t('how.mail', { proto: String(w.proto || 'smtp').toUpperCase(), target }), t(`how.tls.${w.tlsMode || 'none'}`), w.tlsMode && w.tlsMode !== 'none' ? t(w.verify ? 'how.tlsOn' : 'how.tlsOff') : ''].filter(Boolean).join(' · '),
    ldap: () => [t('how.ldap', { target }), t(`how.tls.${w.tlsMode || 'none'}`), w.tlsMode && w.tlsMode !== 'none' ? t(w.verify ? 'how.tlsOn' : 'how.tlsOff') : ''].filter(Boolean).join(' · '),
    ntp: () => t('how.ntp', { target }),
    mssql: () => t('how.mssql', { target }),
    sip: () => [t('how.sip', { target }), w.transport === 'tls' ? t(w.verify ? 'how.tlsOn' : 'how.tlsOff') : ''].filter(Boolean).join(' · '),
    dicom: () => t('how.dicom', { target, called: w.calledAe || 'ANY-SCP', calling: w.callingAe || 'WHATSONMYNET' }),
    event: () => t('how.event', { kind: w.eventSource === 'any' ? t('ev.f.anyKind') : w.eventSource === 'trap' ? 'SNMP-Trap' : 'Syslog', from: w.device || t('ev.f.anySender'),
      sev: w.maxSeverity >= 7 ? t('ev.f.every') : t('ev.f.upTo', { sev: t(`ev.sev.${['emerg', 'alert', 'crit', 'err', 'warning', 'notice', 'info', 'debug'][w.maxSeverity]}`) }) })
      + (w.match ? ` · ${t('how.eventMatch', { text: w.match })}` : ''),
    proxmox: () => t('how.proxmox', { label: w.label, host: w.source?.name || '–', kind: t(`virt.k.${w.source?.kind}`) === `virt.k.${w.source?.kind}` ? (w.source?.kind || '') : t(`virt.k.${w.source?.kind}`) }),
  }[m.type];
  row('how.what', what ? what() : t('how.db', { target }));
  if (w.source) {
    const age = w.source.at ? fmtAgo(w.source.at, t) : t('how.never');
    row('how.source', w.source.everyMin ? t('how.every', { n: w.source.everyMin }) : t('how.noSource'), ' · ', t('how.dataAt', { when: age }),
      w.source.at ? h('span', { class: 'muted small' }, ` · ${t('how.stale', { n: w.source.staleMin })}`) : null,
      w.source.error ? h('div', { class: 'small bad-text' }, checkText(w.source.error, getLang())) : null,
      w.source.kept?.length ? h('div', { class: 'small muted' }, t('how.kept', { list: w.source.kept.join(', ') })) : null);
  }
  // when it alarms
  let when;
  if (m.type === 'sensor' || m.type === 'proxmox') {
    if (w.state) when = t('how.alarmState');
    else {
      const unit = m.data?.unit || '';
      const margin = w.hysteresisFor?.[unit];
      when = [t('how.alarmLimit', { op: OP_SIGN[w.op] || w.op, limit: `${w.threshold}${unit ? ` ${unit}` : ''}` }),
        margin ? t('how.hysteresis', { limit: `${Number(w.threshold) + (w.op === 'ge' || w.op === 'gt' ? -margin : margin)}${unit ? ` ${unit}` : ''}` }) : ''].filter(Boolean).join(' · ');
    }
    when += ` · ${t('how.noData')}`;
  } else if (m.type === 'smb') {
    when = [t('how.alarmReach'), w.minFreePct ? t('how.smbPct', { n: w.minFreePct }) : '', w.minFreeGb ? t('how.smbGb', { n: w.minFreeGb }) : ''].filter(Boolean).join(' · ');
  } else if (m.type === 'event') {
    when = t('how.alarmEvent', { n: w.holdMin });
  } else if (m.type === 'ntp') {
    when = [t('how.alarmReach'), t('how.ntpWhen', { n: w.maxOffsetMs })].join(' · ');
  } else if (m.type === 'ldap') {
    when = [t('how.alarmReach'), t('how.ldapWhen')].join(' · ');
  } else if (m.type === 'sip') {
    when = [t('how.alarmReach'), t('how.sipWhen')].join(' · ');
  } else if (m.type === 'dicom') {
    when = [t('how.alarmReach'), t('how.dicomWhen')].join(' · ');
  } else if (m.type === 'dns') {
    when = t('how.dnsWhen');
  } else if (m.type === 'snmp' && w.op) {
    when = t('how.alarmLimit', { op: OP_SIGN[w.op] || w.op, limit: `${w.threshold}${w.unit ? ` ${w.unit}` : ''}` });
  } else when = t('how.alarmReach');
  row('how.when', when, h('div', { class: 'small muted' }, t('how.after', { n: w.fail_threshold, every: w.interval_s, timeout: w.timeout_s })));
  row('how.last', w.last_check ? h('span', {}, h('span', { class: 'mono small' }, checkText(w.last_message, getLang()) || '–'),
    h('span', { class: 'muted small' }, ` · ${fmtDate(w.last_check, getLang())}`)) : t('how.never'));
  return h('section', { class: 'panel panel-pad' },
    h('h2', { class: 'section-title' }, t('how.title')),
    h('dl', { class: 'kv how-kv' }, rows));
}

function eventLine(e) {
  if (e.kind === 'cert') return t('mon.ev.cert', { n: e.message });
  if (e.kind === 'unreachable') return t('mon.ev.unreachable', { name: e.message });
  if (e.kind === 'escalated') return t('mon.ev.escalated', { n: e.message });
  if (e.kind === 'ipMoved') return t('mon.ev.ipMoved', { detail: e.message });
  return `${t(`mon.ev.${e.kind}`)}${e.message && e.kind === 'down' ? ` - ${checkText(e.message, getLang())}` : ''}`;
}

const rangeName = (hours) => ({ 720: t('mon.r.30dLong'), 2160: t('mon.r.90dLong'), 8784: t('mon.r.1yLong') }[hours] || `${hours} h`);

/** Dependencies: what this monitor sits behind, what sits behind it, and the devices at its switch that could */
function depPanel(m, edit, reload) {
  const deps = m.dependents || [];
  const offer = edit && m.candidates > 0;
  if (!m.parent && !deps.length && !offer) return null;
  const link = (x) => h('a', { href: `/monitoring/${x.id}`, 'data-link': true, class: 'dep-link' }, monitorDot(x.status), x.name);
  return h('section', { class: 'panel panel-pad' },
    h('h2', { class: 'section-title' }, t('mon.dep.title')),
    h('dl', { class: 'kv' },
      m.parent ? [h('dt', {}, t('mon.f.parent')), h('dd', {}, link(m.parent))] : null,
      deps.length ? [h('dt', {}, t('mon.dep.behind', { n: deps.length })), h('dd', {}, h('div', { class: 'dep-list' }, deps.map(link)))] : null),
    deps.length ? h('p', { class: 'muted small', style: { margin: '8px 0 0' } }, t('mon.dep.explain')) : null,
    offer ? h('div', { class: 'note', style: { marginTop: '12px' } }, h('div', {},
      h('p', { style: { margin: '0 0 8px' } }, t('mon.dep.offer', { n: m.candidates })),
      btn(t('mon.dep.adopt'), { class: 'btn btn-sm', onclick: async (e) => {
        const b = e.currentTarget;
        b.disabled = true;
        try { const r = await post(`/monitors/${m.id}/children`); toast(t('mon.dep.adopted', { n: r.count })); reload(); } catch (ex) { fail(ex); b.disabled = false; }
      } }, 'switch'))) : null);
}

/** Form to add or edit a monitor. `preset` fills a new one (e.g. from a device). */
// Step 1 of "Add monitor": what should be watched? One tile per kind, with a sentence what it checks
/** The group a monitor is shown in: its own, else the location of its device ('' = none) */
export const groupOf = (m) => (m.group_name || m.location_name || '').trim();

const PICK = [['http', 'open'], ['ping', 'radar'], ['tcp', 'switch'], ['smb', 'nas'], ['sensor', 'gauge'], ['docker', 'server'], ['mysql', 'inventory'], ['snmp', 'router'], ['event', 'bell'],
  ['mail', 'mail'], ['dns', 'link'], ['ldap', 'users'], ['ntp', 'history'], ['sip', 'phone'], ['dicom', 'media'], ['group', 'dashboard']];
function pickKind(done, preset) {
  const tile = (type, ico, onclick) => h('button', { type: 'button', class: 'pick', onclick },
    h('span', { class: 'pick-ico', html: icon(ico) }), h('span', { class: 'pick-title' }, t(`mon.pick.${type}`)), h('span', { class: 'pick-text' }, t(`mon.pick.${type}.d`)));
  const dlg = modal(t('mon.add'), h('div', {},
    h('p', { class: 'muted', style: { marginTop: 0 } }, t('mon.pick.lead')),
    h('div', { class: 'pick-grid' },
      PICK.map(([type, ico]) => tile(type, ico, () => { dlg.close(); openMonitorForm(null, done, { ...(preset || {}), type }); })),
      // Windows/Linux machines: no monitor of its own - a script reports load, drives and services (admins create the key)
      state.user.isAdmin ? tile('script', 'computer', () => { dlg.close(); startHostScript(preset, done); }) : null)),
  { wide: true, actions: [btn(t('cancel'), { onclick: () => dlg.close() })] });
}

// Machines that a script may report for: everything that runs Windows or Linux
const SCRIPT_TYPES = ['server', 'computer', 'vm', 'hypervisor', 'unknown'];

/** "Machine by script": for one device the script with its own key; otherwise choose the device or take the shared script */
async function startHostScript(preset, done) {
  try {
    if (preset?.device_id) { openHostScript(await get(`/devices/${preset.device_id}`), done); return; }
    const all = await get('/devices');
    const list = all.filter((d) => SCRIPT_TYPES.includes(d.type)).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    const devSel = select('device_id', [['', t('hs.pickDevice')], ...list.map((d) => [String(d.id), `${d.name}${d.ip ? ` (${d.ip})` : ''}`])], '', { required: true });
    const form = h('form', { class: 'form' },
      h('p', { style: { margin: 0 } }, t('hs.pickLead')),
      list.length ? field(t('sens.device'), devSel) : h('p', { class: 'muted', style: { margin: 0 } }, t('hs.pickNone')),
      h('div', { class: 'note', style: { margin: 0 } }, h('div', {},
        h('strong', {}, t('hs.pickManyTitle')), h('p', { style: { margin: '4px 0 8px' } }, t('hs.pickMany')),
        btn(t('hs.addShared'), { class: 'btn btn-sm', onclick: () => { dlg.close(); navigate('/settings/hostscripts'); } }, 'computer'))));
    const dlg = modal(t('mon.pick.script'), form, { onSubmit: list.length ? async () => {
      const d = await get(`/devices/${devSel.value}`).catch((e) => { fail(e); return null; });
      if (d) { dlg.close(); openHostScript(d, done); }
    } : null, actions: [
      btn(t('cancel'), { onclick: () => dlg.close() }),
      list.length ? h('button', { class: 'btn btn-primary', type: 'submit' }, t('hs.next')) : null] });
  } catch (e) { fail(e); }
}

export async function openMonitorForm(m, done, preset = null) {
  if (!m && !preset?.type) { pickKind(done, preset); return; }
  // Device values and hypervisor values are one kind for the user: "Sensor"
  if (preset?.type === 'proxmox') preset = { ...preset, type: 'sensor' };
  let chans = [];
  try { chans = await get('/channels'); } catch { /* list stays empty */ }
  const v = m || { type: 'http', interval_s: 60, timeout_s: 10, fail_threshold: 3, resend_min: 0, http_status: '200-399', http_keyword: '',
    tls_verify: false, cert_check: true, cert_days: '30,14,7', channels: [], ...(preset || {}) };
  let dockerHosts = [];
  try { dockerHosts = await get('/docker/hosts'); } catch { /* none or no right */ }
  const TYPES = ['http', 'tcp', 'ping', 'smb', 'sensor', 'snmp', 'event', 'docker', 'mysql', 'postgres', 'redis', 'mssql', 'mail', 'dns', 'ldap', 'ntp', 'sip', 'dicom', 'group'];
  const PROTO = ['dns', 'mail', 'ldap', 'ntp', 'mssql', 'sip', 'dicom'];
  const PROTO_PORT = { dns: 53, ldap: { ldaps: 636, starttls: 389, none: 389 }, ntp: 123, mssql: 1433, sip: { udp: 5060, tcp: 5060, tls: 5061 }, dicom: 104, mail: { smtp: { none: 25, starttls: 587, implicit: 465 }, imap: { none: 143, starttls: 143, implicit: 993 }, pop3: { none: 110, starttls: 110, implicit: 995 } } };
  const DBT = ['mysql', 'postgres', 'redis'];
  const DEF_PORT = { mysql: 3306, postgres: 5432, redis: 6379 };
  // New monitors: admins also find "machine by script" here - it is no monitor type, it opens the script dialog
  const offerScript = !m && state.user.isAdmin;
  const typeSel = select('type', [...TYPES.map((x) => [x, t(`mon.type.${x}`)]), ...(offerScript ? [['script', t('mon.pick.script')]] : [])], v.type === 'proxmox' ? 'sensor' : v.type);
  // Paused after an IP change of the device: the new address is offered (the password has to be typed again for it)
  const moved = ipMoved(m) && m.data.ipMoved.target;
  const target = input('target', moved || v.target || '', { required: true, class: 'mono', placeholder: 'https://intranet.firma.local/', list: 'dl-containers' });
  const targetLabel = h('span', {}, t('mon.f.target'));
  const port = input('port', v.port || '', { type: 'number', min: 1, max: 65535, class: 'mono' });
  const portBox = h('div', {}, field(t('mon.f.port'), port));
  // Docker: host + container (names offered from the host)
  const containers = h('datalist', { id: 'dl-containers' });
  const hostSel = select('docker_host_id', [['', t('mon.f.chooseHost')], ...dockerHosts.map((x) => [String(x.id), x.name])], v.docker_host_id ? String(v.docker_host_id) : (dockerHosts.length === 1 ? String(dockerHosts[0].id) : ''));
  const containerHint = h('span', { class: 'hint' });
  async function loadContainers() {
    mount(containers);
    containerHint.textContent = '';
    if (!hostSel.value || typeSel.value !== 'docker') return;
    try {
      const r = await get(`/docker/hosts/${hostSel.value}/containers`);
      mount(containers, r.containers.map((c) => h('option', { value: c.name }, `${c.state} · ${c.image}`)));
      containerHint.textContent = t('mon.f.containersFound', { n: r.containers.length, version: r.version });
    } catch (e) { containerHint.textContent = e.message; }
  }
  hostSel.addEventListener('change', loadContainers);
  const targetWrap = h('div', {}, h('label', { class: 'field' }, targetLabel, target), containers,
    moved ? h('p', { class: 'note bad small' }, t('mon.ipMovedForm')) : null);
  const dockerBox = h('div', { class: 'form-grid full' },
    dockerHosts.length ? field(t('mon.f.dockerHost'), hostSel, containerHint)
      : h('p', { class: 'full muted small' }, state.user.isAdmin ? t('mon.f.noDockerAdmin') : t('mon.f.noDocker')));
  // Databases: login (password is never shown again)
  const o = v.options || {};
  const pw = input('password', '', { type: 'password', autocomplete: 'new-password', placeholder: v.has_password ? '••••••' : '' });
  const dbName = field(t('mon.f.database'), input('database', o.database || '', { maxlength: 120, class: 'mono' }), t('mon.f.databaseHint'));
  const dbBox = h('div', { class: 'form-grid full' },
    field(t('mon.f.dbUser'), input('db_user', o.user || '', { maxlength: 120, autocomplete: 'off', class: 'mono' }), t('mon.f.dbUserHint')),
    field(t('mon.f.dbPassword'), pw, v.has_password ? t('mon.f.dbPasswordSet') : null),
    dbName,
    field(t('mon.f.dbTls'), h('input', { type: 'checkbox', name: 'db_tls', checked: !!o.tls })),
    field(t('mon.f.dbVerify'), h('input', { type: 'checkbox', name: 'db_verify', checked: !!o.verify }), t('mon.f.dbVerifyHint')),
    h('p', { class: 'full muted small', style: { margin: 0 } }, t('mon.f.dbHint')));
  // Network drive (SMB): share, optional folder/file, read-only account, warning below free space
  const smbShare = input('smb_share', o.share || '', { maxlength: 80, class: 'mono', placeholder: t('smb.sharePh') });
  const smbPw = input('smb_password', '', { type: 'password', autocomplete: 'new-password', placeholder: v.type === 'smb' && v.has_password ? '••••••' : '' });
  const smbBox = h('div', { class: 'form-grid full' },
    field(t('smb.share'), smbShare, t('smb.shareHint')),
    field(t('smb.path'), input('smb_path', o.path || '', { maxlength: 400, class: 'mono', placeholder: t('smb.pathPh') }), t('smb.pathHint')),
    field(t('smb.user'), input('smb_user', o.user || '', { maxlength: 104, autocomplete: 'off', class: 'mono', placeholder: 'monitor' }), t('smb.userHint')),
    field(t('smb.domain'), input('smb_domain', o.domain || '', { maxlength: 63, class: 'mono', placeholder: 'FIRMA' }), t('smb.domainHint')),
    field(t('mon.f.dbPassword'), smbPw, v.type === 'smb' && v.has_password ? t('mon.f.dbPasswordSet') : null),
    h('div', {}),
    field(t('smb.minPct'), input('smb_min_pct', o.minFreePct || '', { type: 'number', min: 0, max: 99, step: '0.1', placeholder: '10' }), t('smb.minPctHint')),
    field(t('smb.minGb'), input('smb_min_gb', o.minFreeGb || '', { type: 'number', min: 0, step: '0.1', placeholder: '50' }), t('smb.minGbHint')),
    h('p', { class: 'full muted small', style: { margin: 0 } }, t('smb.hint')));
  // Protocol checks: what to ask the service
  const po = PROTO.includes(v.type) ? v.options || {} : {};
  const dnsType = select('dns_rtype', ['A', 'AAAA', 'CNAME', 'MX', 'TXT', 'NS', 'SRV', 'PTR', 'SOA'].map((x) => [x, x]), po.rtype || 'A');
  const mailProto = select('mail_proto', [['smtp', 'SMTP'], ['imap', 'IMAP'], ['pop3', 'POP3']], po.proto || 'smtp');
  const mailTls = select('mail_tls', [['starttls', 'STARTTLS'], ['implicit', t('pr.tlsImplicit')], ['none', t('pr.tlsNone')]], po.tls || 'starttls');
  const ldapTls = select('ldap_tls', [['ldaps', 'LDAPS'], ['starttls', 'StartTLS'], ['none', t('pr.tlsNone')]], po.tls || 'ldaps');
  const sipTransport = select('sip_transport', [['udp', 'UDP'], ['tcp', 'TCP'], ['tls', 'TLS']], po.transport || 'udp');
  const protoBoxes = {
    dns: h('div', { class: 'form-grid full' },
      field(t('pr.dnsServer'), input('dns_server', po.server || '', { class: 'mono', maxlength: 64, placeholder: '10.0.0.1' }), t('pr.dnsServerHint')),
      field(t('pr.dnsType'), dnsType),
      h('div', { class: 'full' }, field(t('pr.dnsExpect'), input('dns_expect', po.expect || '', { maxlength: 200, class: 'mono', placeholder: '10.0.0.5' }), t('pr.dnsExpectHint')))),
    mail: h('div', { class: 'form-grid full' }, field(t('pr.mailProto'), mailProto), field(t('pr.tls'), mailTls, t('pr.mailHint'))),
    ldap: h('div', { class: 'form-grid full' }, field(t('pr.tls'), ldapTls, t('pr.ldapHint'))),
    ntp: h('div', { class: 'form-grid full' }, field(t('pr.ntpMax'), input('ntp_max', po.maxOffsetMs || 1000, { type: 'number', min: 1, max: 600000 }), t('pr.ntpHint'))),
    mssql: h('div', { class: 'form-grid full' }, field(t('pr.sqlInstance'), input('sql_instance', po.instance || '', { maxlength: 16, class: 'mono', placeholder: 'SQLEXPRESS' }), t('pr.sqlHint'))),
    sip: h('div', { class: 'form-grid full' }, field(t('pr.sipTransport'), sipTransport, t('pr.sipHint'))),
    dicom: h('div', { class: 'form-grid full' },
      field(t('pr.aeCalled'), input('dicom_called', po.calledAe || 'ANY-SCP', { maxlength: 16, class: 'mono' }), t('pr.aeCalledHint')),
      field(t('pr.aeCalling'), input('dicom_calling', po.callingAe || 'WHATSONMYNET', { maxlength: 16, class: 'mono' }), t('pr.aeCallingHint')),
      h('p', { class: 'full muted small', style: { margin: 0 } }, t('pr.dicomHint'))),
  };
  const protoPort = () => {
    const ty = typeSel.value;
    const p = PROTO_PORT[ty];
    if (ty === 'mail') return p[mailProto.value][mailTls.value];
    if (ty === 'ldap') return p[ldapTls.value];
    if (ty === 'sip') return p[sipTransport.value];
    if (ty === 'mssql') return protoBoxes.mssql.querySelector('[name=sql_instance]').value.trim() ? t('pr.sqlBrowser') : p;
    return p;
  };
  for (const el of [mailProto, mailTls, ldapTls, sipTransport]) el.addEventListener('change', () => { port.placeholder = String(protoPort()); });
  // the certificate fields only for SIP over TLS (sync is set further down - it runs after the form is built)
  sipTransport.addEventListener('change', () => sync());
  protoBoxes.mssql.querySelector('[name=sql_instance]').addEventListener('input', () => { port.placeholder = String(protoPort()); });
  // Messages a device sends (trap/syslog): from which device (or any), which kind, how severe, which text
  const eo = v.type === 'event' ? v.options || {} : {};
  const evDev = h('select', { name: 'ev_device' }, h('option', { value: '' }, t('ev.f.anySender')),
    v.device_id ? h('option', { value: String(v.device_id) }, v.device_name || preset?.name || `#${v.device_id}`) : null);
  evDev.value = v.device_id ? String(v.device_id) : '';
  // the inventory only when this kind is chosen (not on every form)
  let evLoaded = false;
  async function loadEvDevices() {
    if (evLoaded) return;
    evLoaded = true;
    let list = [];
    try { list = await get('/devices'); } catch { return; }
    const keep = evDev.value;
    mount(evDev, h('option', { value: '' }, t('ev.f.anySender')),
      list.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })).map((d) => h('option', { value: String(d.id) }, `${d.name}${d.ip ? ` (${d.ip})` : ''}`)));
    evDev.value = keep;
  }
  const evSource = select('ev_source', [['any', t('ev.f.anyKind')], ['trap', 'SNMP-Trap'], ['syslog', 'Syslog']], eo.source || 'any');
  const evSev = select('ev_sev', [0, 1, 2, 3, 4, 5, 6, 7].map((n) => [String(n), n === 7 ? t('ev.f.every') : t('ev.f.upTo', { sev: t(`ev.sev.${['emerg', 'alert', 'crit', 'err', 'warning', 'notice', 'info', 'debug'][n]}`) })]),
    String(Number.isInteger(eo.maxSeverity) ? eo.maxSeverity : 4));
  const eventBox = h('div', { class: 'form-grid full' },
    field(t('ev.f.device'), evDev, t('ev.f.deviceHint')),
    field(t('ev.f.kind'), evSource),
    field(t('ev.f.severity'), evSev, t('ev.f.severityHint')),
    field(t('ev.f.match'), input('ev_match', eo.match || '', { maxlength: 200 }), t('ev.f.matchHint')),
    field(t('ev.f.hold'), input('ev_hold', eo.holdMin || 15, { type: 'number', min: 1, max: 1440 }), t('ev.f.holdHint')),
    h('p', { class: 'full muted small', style: { margin: 0 } }, t('ev.f.hint'), ' ', h('a', { href: '/events', 'data-link': true }, t('nav.events'))));
  // A pasted \\\\server\\share\\folder fills server, share and folder
  target.addEventListener('change', () => {
    if (typeSel.value !== 'smb') return;
    const u = parseUnc(target.value);
    if (!u) return;
    target.value = u.host;
    smbShare.value = u.share;
    smbBox.querySelector('[name=smb_path]').value = u.path;
  });
  // Sensor: a value a device already delivers (printer supplies, NAS volumes, switch ports …)
  const so = v.options || {};
  // A sensor is named after what it watches: a new one right away, an existing one as soon as another value is chosen -
  // unless the name is typed by hand in this dialog
  const nameIn = input('name', v.name || '', { required: true, maxlength: 120 });
  nameIn.addEventListener('input', () => { nameIn.dataset.touched = '1'; });
  let picked = false;
  const autoName = (text) => { if ((!m || picked) && text && !nameIn.dataset.touched) nameIn.value = text; };
  // Sensor: one list of values, the same whether opened from a device or from a host under Virtualization.
  // A Proxmox node shows the values of Proxmox and of the Linux script on it together; the source decides nothing.
  let sources = { devices: [], hosts: [] };
  try { sources = await get('/sensors/sources'); } catch { /* none or no right */ }
  const srcOf = (x) => (x.type === 'sensor' && x.device_id ? `device:${x.device_id}` : x.type === 'proxmox' && x.options?.host ? `host:${x.options.host}` : '');
  const startSrc = m ? srcOf(m) : preset?.device_id ? `device:${preset.device_id}` : preset?.options?.host ? `host:${preset.options.host}` : '';
  const srcSel = h('select', { name: 'src' }, h('option', { value: '' }, t('sens.chooseSource')),
    sources.devices.length ? h('optgroup', { label: t('sens.srcDevices') }, sources.devices.map((d) => h('option', { value: `device:${d.id}` }, `${d.name}${d.ip ? ` (${d.ip})` : ''}`))) : null,
    sources.hosts.length ? h('optgroup', { label: t('sens.srcHosts') }, sources.hosts.map((x) => h('option', { value: `host:${x.id}` }, x.name))) : null);
  // A device or host not in the list (no values yet, or deleted values): keep it choosable
  if (startSrc && ![...srcSel.options].some((o) => o.value === startSrc)) srcSel.append(h('option', { value: startSrc }, m?.device_name || so.label || preset?.name || startSrc));
  srcSel.value = startSrc;
  const deviceName = (id) => sources.devices.find((d) => d.id === id)?.name || '';
  let choices = [];
  const metricSel = h('select', { name: 'metric' });
  const opSel = select('op', OPS.map((x) => [x, t(`sens.op.${x}`)]), so.op || 'le');
  const thr = input('threshold', so.threshold ?? '', { maxlength: 60, class: 'mono' });
  const condBox = h('div', { class: 'form-grid full' }, field(t('sens.op'), opSel), field(t('sens.threshold'), thr));
  const metricHint = h('span', { class: 'hint' });
  const chosen = () => choices[Number(metricSel.value)] || null;
  const syncMetric = () => {
    const x = chosen();
    condBox.hidden = typeSel.value === 'sensor' && (!x || x.kind === 'state');
    if (!x || x.current) { metricHint.textContent = ''; return; }
    // State values in words ("on battery"), numbers with their unit
    const st = x.kind === 'state' && t(`val.state.${x.value}`) !== `val.state.${x.value}` ? t(`val.state.${x.value}`) : null;
    metricHint.textContent = x.value === null || x.value === undefined
      ? (x.src === 'host' && x.kind === 'number' && !/Age$/.test(x.metric) ? t('px.noValue') : t('sens.now', { value: '–' }))
      : t('sens.now', { value: st || `${x.value}${x.unit ? ` ${x.unit}` : ''}` });
    if (!m && x.kind === 'number' && !thr.dataset.touched) { opSel.value = x.op; thr.value = x.threshold; }
    if (typeSel.value !== 'sensor') return;
    const owner = x.src === 'device' ? deviceName(x.device) || (x.group || '').replace(/^node:/, '')
      : sources.hosts.length > 1 && !/^node/.test(x.metric) && x.metric !== 'storage' ? x.hostName : '';
    // "pve2: Temperatur: CPU Core 0" - no prefix when the value already names it ("CPU pve01", not "pve01: CPU pve01")
    const label = choiceLabel(x);
    autoName(owner && !label.toLowerCase().includes(owner.toLowerCase()) ? `${owner}: ${label}` : label);
  };
  thr.addEventListener('input', () => { thr.dataset.touched = '1'; });
  metricSel.addEventListener('change', () => { picked = true; syncMetric(); });
  // The value this sensor watches now - also when the list no longer offers it (e.g. the temperature of a node at the
  // hypervisor, which the script of the node now delivers itself)
  const isCurrent = (x) => !!m && srcOf(m) === srcSel.value && x.metric === so.metric && String(x.key ?? '') === String(so.key ?? '');
  async function loadMetrics() {
    mount(metricSel);
    choices = [];
    const [kind, id] = srcSel.value.split(':');
    if (!id) { syncMetric(); return; }
    try { choices = await get(`/sensors/choices?${kind}=${id}`); } catch { choices = []; }
    // Values another sensor already watches are not offered again (this sensor keeps its own)
    const offered = choices.length;
    choices = choices.filter((x) => !x.taken || (m && x.taken === m.id) || isCurrent(x));
    if (m && srcOf(m) === srcSel.value && !choices.some(isCurrent)) {
      choices.unshift({ src: m.type === 'sensor' ? 'device' : 'host', device: m.device_id, host: Number(so.host), hostName: '', metric: so.metric, key: so.key || '', name: '',
        kind: ['eq'].includes(so.op) && so.threshold === '' ? 'state' : 'number', current: true, label: so.label || so.metric, group: 'current' });
    }
    mount(metricSel, choices.length ? choiceOptions(choices) : h('option', { value: '' }, t(offered ? 'sens.allTaken' : 'sens.noValues')));
    const cur = choices.findIndex(isCurrent);
    if (cur >= 0) metricSel.value = String(cur);
    syncMetric();
  }
  srcSel.addEventListener('change', () => { picked = true; loadMetrics(); });
  const sensorBox = h('div', { class: 'form-grid full' },
    sources.devices.length || sources.hosts.length || startSrc ? field(t('sens.source'), srcSel, t('sens.sourceHint')) : h('p', { class: 'full muted small' }, t('sens.noSources')),
    h('div', {}, h('label', { class: 'field' }, t('sens.metric'), metricSel, metricHint)));
  // Free SNMP value
  const oid = input('oid', so.oid || '', { class: 'mono', placeholder: '1.3.6.1.2.1.33.1.2.4.0' });
  const snmpBox = h('div', { class: 'form-grid full' },
    h('div', { class: 'full' }, field('OID', oid, t('sens.oidHint'))));
  const httpOnly = [field(t('mon.f.status'), input('http_status', v.http_status, { class: 'mono' }), t('mon.f.statusHint')),
    field(t('mon.f.keyword'), input('http_keyword', v.http_keyword, { maxlength: 200 }), t('mon.f.keywordHint'))];
  const httpBox = h('div', { class: 'form-grid full' },
    ...httpOnly,
    h('div', { class: 'full' }, field(t('mon.f.tlsVerify'), h('input', { type: 'checkbox', name: 'tls_verify', checked: !!v.tls_verify }), t('mon.f.tlsVerifyHint'))),
    field(t('mon.f.certCheck'), h('input', { type: 'checkbox', name: 'cert_check', checked: v.cert_check !== false })),
    field(t('mon.f.certDays'), input('cert_days', v.cert_days, { class: 'mono' }), t('mon.f.certDaysHint')));
  const sync = () => {
    const ty = typeSel.value;
    const isDb = DBT.includes(ty);
    sensorBox.hidden = ty !== 'sensor';
    snmpBox.hidden = ty !== 'snmp';
    eventBox.hidden = ty !== 'event';
    if (ty === 'event') loadEvDevices();
    grpBox.hidden = ty !== 'group';
    grpSel.required = ty === 'group';
    targetWrap.hidden = ty === 'sensor' || ty === 'event' || ty === 'group';
    target.required = ty !== 'sensor' && ty !== 'event' && ty !== 'group';
    srcSel.required = ty === 'sensor';
    oid.required = ty === 'snmp';
    condBox.hidden = !(ty === 'snmp' || ty === 'sensor');
    if (ty === 'sensor') syncMetric();
    if (ty === 'sensor' && !choices.length && srcSel.value) loadMetrics();
    portBox.hidden = ty !== 'tcp' && ty !== 'snmp' && ty !== 'smb' && !isDb && !PROTO.includes(ty);
    for (const [k, box] of Object.entries(protoBoxes)) box.hidden = ty !== k;
    smbBox.hidden = ty !== 'smb';
    smbShare.required = ty === 'smb';
    // the certificate fields also serve mail, LDAP and SIP (TLS); status and keyword only web pages
    httpBox.hidden = !(['http', 'mail', 'ldap'].includes(ty) || (ty === 'sip' && sipTransport.value === 'tls'));
    for (const f of httpOnly) f.hidden = ty !== 'http';
    dockerBox.hidden = ty !== 'docker';
    dbBox.hidden = !isDb;
    dbName.hidden = ty === 'redis';
    port.required = ty === 'tcp';
    port.placeholder = isDb ? String(DEF_PORT[ty]) : ty === 'snmp' ? '161' : ty === 'smb' ? '445' : PROTO.includes(ty) ? String(protoPort()) : '';
    hostSel.required = ty === 'docker';
    targetLabel.textContent = ty === 'docker' ? t('mon.f.container') : ty === 'smb' ? t('smb.server') : ty === 'dns' ? t('pr.dnsName') : t('mon.f.target');
    target.placeholder = ty === 'http' ? 'https://intranet.firma.local/' : ty === 'docker' ? 'nextcloud' : ty === 'smb' ? t('smb.serverPh')
      : { dns: 'intranet.firma.local', mail: 'mail.firma.local', ldap: 'dc01.firma.local', ntp: 'ptbtime1.ptb.de', mssql: 'sql01.firma.local', sip: 'pbx.firma.local', dicom: 'pacs.firma.local' }[ty] || '192.168.1.10';
    if (ty === 'docker' && !containers.children.length) loadContainers();
  };
  // Switching the kind carries the address over in the form the new kind needs: https://10.0.0.5:8443/ for a web
  // check, 10.0.0.5 for ping/SMB/SNMP/databases, 10.0.0.5 + port 8443 for a TCP port. Back to web gives the old URL again.
  let prevType = typeSel.value;
  let lastUrl = prevType === 'http' ? target.value.trim() : '';
  const NO_HOST = ['sensor', 'event', 'group'];
  typeSel.addEventListener('change', () => {
    if (typeSel.value === 'script') {
      typeSel.value = prevType;
      const devId = v.device_id || (typeSel.value === 'sensor' && srcSel.value.startsWith('device:') ? Number(srcSel.value.slice(7)) : null);
      dlg.close();
      startHostScript(devId ? { device_id: devId } : null, done);
      return;
    }
    const from = prevType; const to = typeSel.value;
    prevType = to;
    const raw = target.value.trim();
    if (!raw || NO_HOST.includes(to)) { sync(); return; }
    if (from === 'docker' || to === 'docker') { if (from !== to) target.value = ''; sync(); return; }
    const a = splitAddress(raw);
    if (from === 'http') lastUrl = raw;
    if (to === 'http') {
      if (!/^https?:\/\//i.test(raw)) {
        const old = lastUrl && splitAddress(lastUrl);
        const p = from === 'tcp' ? Number(port.value) || a.port : a.port;
        target.value = old && old.host === a.host ? lastUrl
          : `${p === 80 ? 'http' : 'https'}://${a.host.includes(':') ? `[${a.host}]` : a.host}${p && p !== 80 && p !== 443 ? `:${p}` : ''}/`;
      }
    } else {
      target.value = a.host;
    }
    // The port belongs to the old kind (e.g. 161 for SNMP); only a TCP check takes the one from the address
    const fromUrl = lastUrl ? splitAddress(lastUrl) : null;
    const known = a.port ? a : fromUrl && fromUrl.host === a.host ? fromUrl : a;
    if (from !== to) port.value = to === 'tcp' ? String(known.port || (known.scheme === 'https' ? 443 : known.scheme === 'http' ? 80 : '') || '') : '';
    sync();
  });
  const selected = new Set(v.channels || []);
  // Depends on: switch, router or line in front - while that is down this one is a follow-up and sends no alarm.
  // Not offered: itself and what already sits behind it (that would be a circle)
  let others = [];
  try { others = await get('/monitors'); } catch { /* list stays empty */ }
  const below = new Set(m ? [m.id] : []);
  for (let grew = true; grew;) { grew = false; for (const x of others) if (x.parent_id && below.has(x.parent_id) && !below.has(x.id)) { below.add(x.id); grew = true; } }
  const REACH = ['ping', 'tcp', 'http', 'snmp'];
  const parentChoices = others.filter((x) => !below.has(x.id)).sort((a, b) => (REACH.includes(b.type) - REACH.includes(a.type)) || a.name.localeCompare(b.name, undefined, { numeric: true }));
  const parentSel = select('parent_id', [['', t('mon.f.parentNone')], ...parentChoices.map((x) => [String(x.id), `${x.name} · ${t(`mon.type.${x.type}`)}`])], v.parent_id ? String(v.parent_id) : '');
  const parentBox = field(t('mon.f.parent'), parentSel, t('mon.f.parentHint'));
  // The group: one of its own ("Websites"); empty = the location of its device. The names in use are offered.
  const groupNames = [...new Set(others.map(groupOf).filter(Boolean))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));
  const groupList = h('datalist', { id: 'dl-mon-groups' }, groupNames.map((g) => h('option', { value: g })));
  const groupIn = input('group_name', v.group_name || '', { maxlength: 60, list: 'dl-mon-groups', placeholder: v.location_name || t('mon.f.groupPh') });
  const groupBox = field(t('mon.f.group'), [groupIn, groupList], t('mon.f.groupHint'));
  // A group monitor: which group, and down when one member is down or only when all are
  const go = v.type === 'group' ? v.options || {} : {};
  const grpSel = select('grp_group', [['', t('mon.f.grpPick')], ...groupNames.map((g) => [g, g]), ...(go.group && !groupNames.includes(go.group) ? [[go.group, go.group]] : [])], go.group || '');
  const grpMode = select('grp_mode', [['any', t('mon.f.grpAny')], ['all', t('mon.f.grpAll')]], go.mode === 'all' ? 'all' : 'any');
  const grpBox = h('div', { class: 'form-grid full' },
    field(t('mon.f.grpGroup'), grpSel, groupNames.length ? t('mon.f.grpGroupHint') : t('mon.f.grpNone')),
    field(t('mon.f.grpMode'), grpMode, t('mon.f.grpModeHint')));
  grpSel.addEventListener('change', () => { if (!m && grpSel.value && !nameIn.dataset.touched) nameIn.value = t('mon.f.grpName', { group: grpSel.value }); });
  const chanBox = chans.length ? h('div', { class: 'full field' }, t('mon.f.channels'),
    h('div', { class: 'chips' }, chans.map((c) => h('label', { class: 'check', style: { marginRight: '14px' } },
      h('input', { type: 'checkbox', name: `ch_${c.id}`, checked: selected.size ? selected.has(c.id) : false }), `${c.name}${c.is_default ? ` (${t('mon.f.default')})` : ''}`))),
    h('span', { class: 'hint' }, t('mon.f.channelsHint')))
    : h('p', { class: 'full muted small' }, state.user.isAdmin ? t('mon.f.noChannelsAdmin') : t('mon.f.noChannels'));
  // Escalation: still down after X minutes → also to these channels. Empty = the setting for all monitors
  const escDefault = state.meta?.escalateMin ? t('mon.f.escDefaultOn', { n: state.meta.escalateMin }) : t('mon.f.escDefaultOff');
  const escMin = v.escalate_min === null || v.escalate_min === undefined ? '' : String(v.escalate_min);
  const ESC_STEPS = [15, 30, 60, 120, 240, 480];
  const escSel = select('escalate_min', [['', escDefault], ['0', t('mon.f.escOff')],
    ...[...new Set([...ESC_STEPS, ...(escMin && escMin !== '0' ? [Number(escMin)] : [])])].sort((a, b) => a - b).map((n) => [String(n), t('mon.f.escAfter', { n })])], escMin,
    { 'aria-label': t('mon.f.escalate') });
  const escSelected = new Set(v.escalate_channels || []);
  const escChans = h('div', { class: 'chips' }, chans.map((c) => h('label', { class: 'check', style: { marginRight: '14px' } },
    h('input', { type: 'checkbox', name: `esc_${c.id}`, checked: escSelected.has(c.id) }), c.name)));
  const escBox = h('div', { class: 'full field' }, t('mon.f.escalate'),
    h('div', { class: 'esc-row' }, escSel),
    chans.length ? [escChans, h('span', { class: 'hint' }, t('mon.f.escHint'))] : null);
  const form = h('form', { class: 'form-grid' },
    h('div', { class: 'full' }, field(t('mon.f.name'), nameIn)),
    field(t('mon.f.type'), typeSel, offerScript ? t('mon.f.typeScript') : null),
    groupBox,
    grpBox,
    targetWrap,
    portBox,
    sensorBox,
    snmpBox,
    eventBox,
    Object.values(protoBoxes),
    condBox,
    dockerBox,
    dbBox,
    smbBox,
    chanBox,
    parentBox,
    // Rarely changed: how often, when to alarm, HTTP details - folded away with sensible defaults
    h('details', { class: 'adv full', open: !!m && ((m.type === 'http' && (m.http_keyword || m.http_status !== '200-399')) || (m.escalate_min !== null && m.escalate_min !== undefined)) },
      h('summary', {}, t('mon.f.advanced')),
      h('div', { class: 'form-grid' },
        field(t('mon.f.interval'), input('interval_s', v.interval_s, { type: 'number', min: 20, max: 86400 }), t('mon.f.intervalHint')),
        field(t('mon.f.retries'), input('fail_threshold', v.fail_threshold, { type: 'number', min: 1, max: 10 }), t('mon.f.retriesHint')),
        field(t('mon.f.timeout'), input('timeout_s', v.timeout_s, { type: 'number', min: 1, max: 60 })),
        field(t('mon.f.resend'), input('resend_min', v.resend_min, { type: 'number', min: 0, max: 1440 }), t('mon.f.resendHint')),
        escBox,
        httpBox)));
  sync();
  const dlg = modal(m ? m.name : t('mon.add'), form, { wide: true, onSubmit: save, actions: [
    btn(t('cancel'), { onclick: () => dlg.close() }),
    h('button', { class: 'btn btn-primary', type: 'submit' }, t('save')),
  ] });
  async function save() {
    const d = formData(form);
    const body = { name: d.name, type: d.type, target: d.target.trim(), port: d.port, interval_s: d.interval_s, timeout_s: d.timeout_s,
      fail_threshold: d.fail_threshold, resend_min: d.resend_min, http_status: d.http_status, http_keyword: d.http_keyword,
      tls_verify: d.tls_verify, cert_check: d.cert_check, cert_days: d.cert_days,
      channels: chans.filter((c) => d[`ch_${c.id}`]).map((c) => c.id), parent_id: d.parent_id ? Number(d.parent_id) : null,
      escalate_min: d.escalate_min ?? '', escalate_channels: chans.filter((c) => d[`esc_${c.id}`]).map((c) => c.id), group_name: (d.group_name || '').trim() };
    if (d.type === 'group') { body.target = ''; body.options = { group: d.grp_group, mode: d.grp_mode }; }
    // An address typed as URL for a host check ("https://nas:5001" with ping) only needs the host
    if (!['http', 'docker', 'smb'].includes(d.type) && /^[a-z][a-z0-9+.-]*:\/\//i.test(body.target)) body.target = splitAddress(body.target).host;
    if (d.type === 'docker') body.docker_host_id = d.docker_host_id;
    if (d.type === 'sensor') {
      // The chosen value decides what is stored: a value of the device or one of the hypervisor
      const x = chosen();
      if (!x) { toast(t('err.sensorMetric'), 'error'); return; }
      body.target = '';
      const label = choiceLabel(x);
      if (x.src === 'device') {
        body.device_id = x.device;
        body.options = { metric: x.metric, key: x.key ?? '', op: d.op, threshold: d.threshold, label };
      } else {
        body.type = 'proxmox';
        body.options = { host: x.host, metric: x.metric, key: x.key ?? '', op: d.op, threshold: d.threshold, label };
      }
    }
    if (d.type === 'snmp') body.options = { oid: d.oid.trim(), op: d.op, threshold: d.threshold, label: '' };
    if (d.type === 'dns') body.options = { server: d.dns_server.trim(), rtype: d.dns_rtype, expect: d.dns_expect.trim() };
    if (d.type === 'mail') body.options = { proto: d.mail_proto, tls: d.mail_tls };
    if (d.type === 'ldap') body.options = { tls: d.ldap_tls };
    if (d.type === 'ntp') body.options = { maxOffsetMs: Number(d.ntp_max) || 1000 };
    if (d.type === 'mssql') body.options = { instance: d.sql_instance.trim() };
    if (d.type === 'sip') body.options = { transport: d.sip_transport };
    if (d.type === 'dicom') body.options = { calledAe: d.dicom_called.trim(), callingAe: d.dicom_calling.trim() };
    if (d.type === 'event') {
      body.target = '';
      body.device_id = d.ev_device ? Number(d.ev_device) : null;
      body.options = { source: d.ev_source, maxSeverity: Number(d.ev_sev), match: d.ev_match.trim(), holdMin: Number(d.ev_hold) || 15 };
    }
    if (d.type === 'smb') {
      const u = parseUnc(d.target);
      if (u) { body.target = u.host; d.smb_share = d.smb_share || u.share; d.smb_path = d.smb_path || u.path; }
      body.options = { share: d.smb_share.trim(), path: d.smb_path.trim(), user: d.smb_user.trim(), domain: d.smb_domain.trim(),
        minFreePct: d.smb_min_pct || 0, minFreeGb: d.smb_min_gb || 0 };
      if (d.smb_password) body.password = d.smb_password;
    }
    if (DBT.includes(d.type)) {
      body.options = { user: d.db_user, database: d.database, tls: d.db_tls, verify: d.db_verify };
      if (d.password) body.password = d.password;
    }
    if (!m && preset?.device_id && body.type !== 'proxmox' && body.device_id === undefined) body.device_id = preset.device_id;
    try {
      const r = m ? await put(`/monitors/${m.id}`, body) : await post('/monitors', body);
      dlg.close();
      toast(t('saved'));
      if (done) done(r); else navigate(`/monitoring/${r.id}`);
    } catch (e) { fail(e); }
  }
}

/**
 * Change several monitors or sensors at once: the fields of "Advanced" in the single form (and the limit of sensors).
 * Every field starts as "unchanged"; only what is filled in or switched on is sent, everything else stays per monitor.
 */
async function bulkMonitorEdit(list, kind, done) {
  let chans = [];
  try { chans = await get('/channels'); } catch { /* list stays empty */ }
  let groupNames = [];
  try { groupNames = [...new Set((await get('/monitors')).map(groupOf).filter(Boolean))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })); } catch { /* none offered */ }
  const KEEP = '__keep__';
  const keep = t('inv.keep');
  const numIn = (name, min, max) => input(name, '', { type: 'number', min, max, placeholder: keep, inputmode: 'numeric' });
  const escDefault = state.meta?.escalateMin ? t('mon.f.escDefaultOn', { n: state.meta.escalateMin }) : t('mon.f.escDefaultOff');
  const escSel = select('escalate_min', [[KEEP, keep], ['', escDefault], ['0', t('mon.f.escOff')], ...[15, 30, 60, 120, 240, 480].map((n) => [String(n), t('mon.f.escAfter', { n })])], KEEP);
  // Channels: a plain tick list cannot say "leave as it is" - so the list only counts once "change channels" is on
  const chanPart = (prefix, title, hint) => {
    const boxes = h('div', { class: 'chips', hidden: true }, chans.map((c) => h('label', { class: 'check', style: { marginRight: '14px' } },
      h('input', { type: 'checkbox', name: `${prefix}_${c.id}`, disabled: true }), `${c.name}${prefix === 'ch' && c.is_default ? ` (${t('mon.f.default')})` : ''}`)));
    const on = h('input', { type: 'checkbox', name: `${prefix}_change`, 'aria-label': `${title}: ${t('mon.bulkChangeChannels')}`, onchange: () => {
      boxes.hidden = !on.checked;
      for (const b of boxes.querySelectorAll('input')) b.disabled = !on.checked;
    } });
    return h('div', { class: 'full field' }, title, h('label', { class: 'check' }, on, h('span', {}, t('mon.bulkChangeChannels'))), boxes, h('span', { class: 'hint' }, hint));
  };
  const sensors = kind === 'sensors';
  // has_limit (from the server): a sensor with a condition and limit of its own - a state sensor (online, healthy …) has none
  const withLimit = list.filter((m) => m.has_limit).length;
  const form = h('form', { class: 'form-grid' },
    h('p', { class: 'full muted', style: { margin: 0 } }, t(sensors ? 'mon.bulkLeadSensors' : 'mon.bulkLead', { n: list.length })),
    // the group: a name puts them all in it, "no group of its own" takes them out (back to the location of the device)
    h('div', { class: 'full' }, field(t('mon.f.group'), [input('group_name', '', { maxlength: 60, placeholder: keep, list: 'dl-bulk-groups' }),
      h('datalist', { id: 'dl-bulk-groups' }, groupNames.map((g) => h('option', { value: g }))),
      h('label', { class: 'check', style: { marginTop: '6px' } }, h('input', { type: 'checkbox', name: 'group_clear' }), t('mon.bulkNoGroup'))], t('mon.bulkGroupHint'))),
    field(t('mon.f.interval'), numIn('interval_s', 20, 86400), t('mon.f.intervalHint')),
    field(t('mon.f.retries'), numIn('fail_threshold', 1, 10)),
    field(t('mon.f.timeout'), numIn('timeout_s', 1, 60)),
    field(t('mon.f.resend'), numIn('resend_min', 0, 1440), t('mon.f.resendHint')),
    sensors ? field(t('sens.op'), select('op', [[KEEP, keep], ...OPS.map((x) => [x, t(`sens.op.${x}`)])], KEEP)) : null,
    sensors ? field(t('sens.threshold'), input('threshold', '', { maxlength: 60, class: 'mono', placeholder: keep }),
      t('mon.bulkLimitHint', { n: withLimit, total: list.length })) : null,
    field(t('mon.f.escalate'), escSel),
    chans.length ? chanPart('esc', t('mon.bulkEscChannels'), t('mon.f.escHint')) : null,
    chans.length ? chanPart('ch', t('mon.f.channels'), t('mon.f.channelsHint')) : null);
  const dlg = modal(t(sensors ? 'mon.bulkEditSensors' : 'mon.bulkEdit'), form, { wide: true, onSubmit: async () => {
    const d = formData(form);
    const changes = {};
    for (const k of ['interval_s', 'fail_threshold', 'timeout_s', 'resend_min']) if (String(d[k] ?? '').trim()) changes[k] = d[k].trim();
    if (d.group_clear) changes.group_name = ''; else if (String(d.group_name ?? '').trim()) changes.group_name = d.group_name.trim();
    if (d.escalate_min !== KEEP) changes.escalate_min = d.escalate_min === '' ? null : d.escalate_min;
    if (sensors && d.op !== KEEP) changes.op = d.op;
    if (sensors && d.threshold.trim()) changes.threshold = d.threshold.trim();
    if (d.ch_change) changes.channels = chans.filter((c) => d[`ch_${c.id}`]).map((c) => c.id);
    if (d.esc_change) changes.escalate_channels = chans.filter((c) => d[`esc_${c.id}`]).map((c) => c.id);
    if (!Object.keys(changes).length) { dlg.close(); return; }
    try {
      const r = await post('/monitors/bulk', { ids: list.map((m) => m.id), action: 'edit', changes });
      dlg.close();
      toast(r.skipped ? `${t('mon.bulkDone.edit', { n: r.changed })} · ${t('mon.bulkSkipped', { n: r.skipped })}` : t('mon.bulkDone.edit', { n: r.changed }));
      done();
    } catch (e) { fail(e); }
  }, actions: [
    btn(t('cancel'), { onclick: () => dlg.close() }),
    h('button', { class: 'btn btn-primary', type: 'submit' }, t('inv.bulkApply')),
  ] });
}

// ------------------------------------------------------------------------------------------- maintenance windows
const DAYS = [1, 2, 3, 4, 5, 6, 0];

async function renderMaintenance(main) {
  const edit = state.user.canEdit;
  const [list, monitors] = await Promise.all([get('/maintenance'), get('/monitors')]);
  const reload = () => renderMaintenance(main);
  const names = Object.fromEntries(monitors.map((m) => [m.id, m.name]));
  const when = (w) => (w.kind === 'once'
    ? `${fmtDate(w.starts_at, getLang())} - ${fmtDate(w.ends_at, getLang())}`
    : `${w.weekdays.slice().sort((a, b) => DAYS.indexOf(a) - DAYS.indexOf(b)).map((d) => t(`day.${d}`)).join(', ')} · ${w.time_from}–${w.time_to}`);
  mount(main, h('div', { class: 'page' },
    pageHead(t('mon.tab.maintenance'), t('maint.lead'), edit ? btn(t('maint.add'), { class: 'btn btn-primary', onclick: () => maintenanceForm(null, monitors, reload) }, 'plus') : null),
    tabBar('maintenance'),
    h('section', { class: 'panel' }, list.length ? h('div', { class: 'table-wrap' }, h('table', { class: 'data' },
      h('thead', {}, h('tr', {}, h('th', {}, t('maint.name')), h('th', {}, t('maint.when')), h('th', {}, t('maint.scope')), h('th', {}))),
      h('tbody', {}, list.map((w) => h('tr', {},
        h('td', {}, h('span', { class: 'name' }, w.name), w.enabled ? null : h('span', { class: 'badge', style: { marginLeft: '6px' } }, t('mon.status.paused')),
          w.active_until ? h('div', { style: { marginTop: '4px' } }, maintBadge({ until: w.active_until }), h('span', { class: 'muted small' }, ` ${t('maint.runningNow')}`)) : null),
        h('td', {}, when(w)),
        h('td', { title: w.monitor_ids.map((i) => names[i] || `#${i}`).join('\n') }, w.monitor_ids.length
          ? `${w.monitor_ids.slice(0, 3).map((i) => names[i] || `#${i}`).join(', ')}${w.monitor_ids.length > 3 ? ` ${t('maint.more', { n: w.monitor_ids.length - 3 })}` : ''}` : t('maint.all')),
        h('td', { class: 'min' }, edit ? h('div', { class: 'actions' },
          btn(t('edit'), { class: 'btn btn-sm', onclick: () => maintenanceForm(w, monitors, reload) }),
          h('button', { type: 'button', class: 'icon-btn', 'aria-label': `${t('delete')}: ${w.name}`, html: icon('trash'), onclick: async () => {
            if (!await confirmDialog(t('delete'), t('maint.deleteConfirm', { name: w.name }), t('delete'), t('cancel'), { danger: true })) return;
            try { await del(`/maintenance/${w.id}`); toast(t('deleted')); reload(); } catch (e) { fail(e); }
          } })) : null))))))
      : h('div', { class: 'empty' }, h('p', {}, t('maint.empty'))))));
}

const localInput = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

/** When the time of a window is, in words: "Mo-So 20:00-23:00", "12.11. 09:00 - 12.11. 11:00" */
function windowWhen(w) {
  if (w.kind === 'once') return `${fmtDate(w.starts_at, getLang())} - ${fmtDate(w.ends_at, getLang())}`;
  const days = w.weekdays.length === 7 ? t('maint.daily') : DAYS.filter((d) => w.weekdays.includes(d)).map((d) => t(`day.${d}`)).join(', ');
  return `${days} ${w.time_from}-${w.time_to}`;
}

/**
 * On the page of a monitor: the times in which it does not alarm (maintenance windows for it or for all), and a
 * window for just this one - e.g. "every day 20:00-23:00, during the backup the SSD gets warm"
 */
function quietPanel(m, windows, edit, reload) {
  const mine = windows.filter((w) => !w.monitor_ids.length || w.monitor_ids.includes(m.id));
  const add = async () => {
    try {
      const monitors = await get('/monitors');
      maintenanceForm(null, monitors, reload, { name: t('maint.forOne', { name: m.name }), monitor_ids: [m.id], weekdays: [...DAYS], time_from: '20:00', time_to: '23:00' });
    } catch (e) { fail(e); }
  };
  return h('section', { class: 'panel panel-pad' },
    h('div', { class: 'panel-head', style: { padding: 0, marginBottom: '8px' } }, h('h2', { class: 'section-title', style: { margin: 0 } }, t('maint.quietTitle')),
      edit ? btn(t('maint.quietAdd'), { class: 'btn btn-sm', onclick: add }, 'plus') : null),
    mine.length ? h('ul', { class: 'port-macs' }, mine.map((w) => h('li', {},
      h('strong', {}, w.name), h('span', { class: 'muted small mono' }, windowWhen(w)),
      w.monitor_ids.length ? null : h('span', { class: 'badge' }, t('maint.all')),
      w.enabled ? null : h('span', { class: 'badge' }, t('maint.off')))))
      : h('p', { class: 'muted small', style: { margin: 0 } }, t('maint.quietNone')));
}

const SENSOR_TYPES = ['sensor', 'snmp', 'proxmox'];
export const isSensor = (m) => SENSOR_TYPES.includes(m.type);

/**
 * Which monitors and sensors a maintenance window is for: two parts (monitors, sensors), each by device, searchable,
 * a whole device with one tick, the number chosen at the top. Nothing ticked = all.
 */
function scopePicker(monitors, chosenIds, hosts = new Map()) {
  const chosen = new Set(chosenIds);
  const boxes = [];
  const count = h('span', { class: 'muted small' });
  const update = () => { const n = boxes.filter((b) => b.input.checked).length; count.textContent = n ? t('maint.chosen', { n }) : t('maint.chosenNone'); };
  const group = (title, list) => {
    const inputs = list.map((m) => {
      const input = h('input', { type: 'checkbox', checked: chosen.has(m.id), onchange: () => { syncAll(); update(); } });
      const label = h('label', { class: 'check scope-item', 'data-q': `${m.name} ${title} ${m.target || ''}`.toLowerCase() }, input,
        h('span', {}, m.name), isSensor(m) ? null : h('span', { class: 'muted small mono' }, t(`mon.type.${m.type}`)));
      boxes.push({ id: m.id, input, label });
      return { input, label };
    });
    const all = h('input', { type: 'checkbox', 'aria-label': t('maint.wholeDevice', { name: title }), onchange: () => { for (const x of inputs) if (!x.label.hidden) x.input.checked = all.checked; update(); } });
    const syncAll = () => { all.checked = inputs.every((x) => x.input.checked); all.indeterminate = !all.checked && inputs.some((x) => x.input.checked); };
    syncAll();
    const det = h('details', { class: 'scope-group' }, h('summary', {}, all, h('strong', {}, title), h('span', { class: 'muted small' }, ` · ${list.length}`)),
      h('div', { class: 'scope-items' }, inputs.map((x) => x.label)));
    det.open = inputs.some((x) => x.input.checked) || monitors.length <= 12;
    return det;
  };
  const byDevice = (list) => {
    const map = new Map();
    for (const m of list) {
      // a group of its own first ("all websites" with one tick), else by device as before
      const k = m.group_name ? t('maint.group', { name: m.group_name }) : m.device_name || (m.type === 'proxmox' ? hosts.get(Number(m.options?.host)) || t('mon.type.proxmox') : t('maint.noDevice'));
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(m);
    }
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([k, l]) => group(k, l));
  };
  const mons = monitors.filter((m) => !isSensor(m)); const sens = monitors.filter(isSensor);
  const parts = [[t('mon.tab.monitors'), mons], [t('mon.tab.sensors'), sens]].filter(([, l]) => l.length)
    .map(([title, l]) => h('div', { class: 'scope-part' }, h('div', { class: 'scope-head' }, title), byDevice(l)));
  const search = h('input', { type: 'search', placeholder: t('maint.filter'), 'aria-label': t('maint.filter'), oninput: () => {
    const q = search.value.trim().toLowerCase();
    for (const b of boxes) b.label.hidden = !!q && !b.label.dataset.q.includes(q);
    for (const d of el.querySelectorAll('.scope-group')) { const any = [...d.querySelectorAll('.scope-item')].some((l) => !l.hidden); d.hidden = !any; if (q && any) d.open = true; }
  } });
  const el = h('div', { class: 'scope-picker' }, h('div', { class: 'scope-top' }, search, count), parts);
  update();
  return { el, chosen: () => boxes.filter((b) => b.input.checked).map((b) => b.id) };
}

async function maintenanceForm(w, monitors, done, preset = null) {
  // Names of the hypervisors and controllers: their sensors are grouped by them
  const hosts = new Map((await get('/proxmox').catch(() => [])).map((x) => [x.id, x.name]));
  const v = w || { kind: 'weekly', weekdays: [0], time_from: '22:00', time_to: '02:00', monitor_ids: [], enabled: true, ...(preset || {}) };
  const kind = select('kind', [['weekly', t('maint.weekly')], ['once', t('maint.once')]], v.kind);
  const onceBox = h('div', { class: 'form-grid full' },
    field(t('maint.from'), input('starts_at', localInput(v.starts_at), { type: 'datetime-local' })),
    field(t('maint.to'), input('ends_at', localInput(v.ends_at), { type: 'datetime-local' })));
  const weeklyBox = h('div', { class: 'form-grid full' },
    h('div', { class: 'full field' }, t('maint.days'), h('div', { class: 'chips' }, DAYS.map((d) => h('label', { class: 'check', style: { marginRight: '12px' } },
      h('input', { type: 'checkbox', name: `d_${d}`, checked: v.weekdays.includes(d) }), t(`day.${d}`))))),
    field(t('maint.timeFrom'), input('time_from', v.time_from || '', { type: 'time' })),
    field(t('maint.timeTo'), input('time_to', v.time_to || '', { type: 'time' }), t('maint.midnight')));
  const sync = () => { onceBox.hidden = kind.value !== 'once'; weeklyBox.hidden = kind.value !== 'weekly'; };
  kind.addEventListener('change', sync);
  const picker = scopePicker(monitors, v.monitor_ids, hosts);
  const form = h('form', { class: 'form-grid' },
    h('div', { class: 'full' }, field(t('maint.name'), input('name', v.name || '', { required: true, maxlength: 80, placeholder: t('maint.namePh') }))),
    field(t('maint.kind'), kind),
    field(t('user.active'), h('input', { type: 'checkbox', name: 'enabled', checked: v.enabled !== false })),
    onceBox, weeklyBox,
    monitors.length ? h('div', { class: 'full field' }, t('maint.scope'), picker.el, h('span', { class: 'hint' }, t('maint.scopeHint'))) : null);
  sync();
  const dlg = modal(w ? w.name : t('maint.add'), form, { wide: true, onSubmit: async () => {
    const d = formData(form);
    const body = { name: d.name, kind: d.kind, enabled: d.enabled,
      starts_at: d.starts_at ? new Date(d.starts_at).toISOString() : null, ends_at: d.ends_at ? new Date(d.ends_at).toISOString() : null,
      weekdays: DAYS.filter((x) => d[`d_${x}`]), time_from: d.time_from, time_to: d.time_to,
      monitor_ids: picker.chosen() };
    try { if (w) await put(`/maintenance/${w.id}`, body); else await post('/maintenance', body); dlg.close(); toast(t('saved')); done(); } catch (e) { fail(e); }
  }, actions: [
    btn(t('cancel'), { onclick: () => dlg.close() }),
    h('button', { class: 'btn btn-primary', type: 'submit' }, t('save')),
  ] });
}
