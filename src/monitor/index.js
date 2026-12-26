// Monitoring: monitors (ping, TCP port, web address), the scheduler that runs their checks, status changes with
// notifications (only after several failed checks in a row), certificate expiry warnings, availability statistics.
import { HttpError, line, str, int, ids } from '../lib/http.js';
import { isIPv4, normalizeMac } from '../lib/net.js';
import { log } from '../lib/log.js';
import { runCheck, validStatusSpec } from './checks.js';
import { CONTAINER_NAME, DEFAULT_PORTS } from './services.js';
import { OPS, validOid, monitoringStarted } from './sensors.js';
import { SHARE, SMB_USER, SMB_DOMAIN, smbPath } from './smb.js';
import { encrypt, decrypt } from '../lib/crypto.js';
import { pingAvailable } from '../scan/probes.js';
import { bestWebUrl } from '../scan/engine.js';
import { forgetMonitors } from '../lib/idlists.js';
import { onIpMovedPaused } from '../devicechange.js';
import { findSame } from './dedupe.js';
import { explain } from './explain.js';
import { isIP } from 'node:net';
import { DNS_TYPES, MAIL_PORTS, SIP_PORTS, AE_TITLE } from './protocols.js';
import { createDeviceSnmp } from '../devicesnmp.js';

const HOST = /^(?=.{1,253}$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/i;
const MAX_PARALLEL = 25;
export const KEEP_CHECKS_DAYS = 7;
export const KEEP_HOURLY_DAYS = 400;
const parse = (s, def) => { try { return JSON.parse(s); } catch { return def; } };
const iso = (d = new Date()) => d.toISOString();
const hourOf = (d) => `${d.toISOString().slice(0, 13)}:00`;

export function parseCertDays(v) {
  const list = String(v ?? '30,14,7').split(/[,\s]+/).filter(Boolean).map(Number);
  if (!list.length) return [];
  if (list.some((n) => !Number.isInteger(n) || n < 1 || n > 365) || list.length > 5) throw new HttpError(400, 'err.certDays', undefined, 'cert_days');
  return [...new Set(list)].sort((a, b) => b - a);
}

/**
 * Which warning step applies for `days` left: the smallest threshold that is still ≥ days; -1 when expired;
 * null when outside all thresholds.
 */
export function certStep(days, thresholds) {
  if (days < 0) return -1;
  const fit = thresholds.filter((t) => days <= t);
  return fit.length ? Math.min(...fit) : null;
}

export const MONITOR_TYPES = ['http', 'tcp', 'ping', 'docker', 'mysql', 'postgres', 'redis', 'sensor', 'snmp', 'proxmox', 'smb', 'event', 'dns', 'mail', 'ldap', 'ntp', 'mssql', 'sip', 'dicom', 'group'];
export const PROXMOX_METRICS = ['nodeOnline', 'nodeCpu', 'nodeMem', 'nodeTemp', 'storage', 'guestRunning', 'backupAge', 'backupFailed', 'datastore', 'groupAge', 'tasksFailed', 'netOnline', 'netClients', 'netCpu', 'netMem', 'clientsTotal', 'netUpdates',
  'rfHealth', 'rfPower', 'rfFan', 'rfTemp', 'rfPsu', 'rfDrive', 'rfDriveLife', 'rfVolume', 'rfWatts',
  'cloudCheck', 'cloudCpu', 'dbState', 'dbCpu', 'dbStorage', 'lbUnhealthy', 'cloudAlarms', 'cloudResources', 'costMonth',
  'jobResult', 'jobAge', 'repoUsed', 'jobsFailed', 'm365Service', 'm365Issues', 'm365Sku', 'm365Free', 'pool', 'poolUsed', 'poolScrub', 'poolDown', 'nasAlerts', 'nasAlertsCrit', 'replication',
  'fwGateway', 'fwGatewayDelay', 'fwGatewayLoss', 'fwTunnel', 'fwUpdates'];
export const SENSOR_METRICS = ['supply', 'pages', 'printerErrors', 'volume', 'temp', 'diskTemp', 'disk', 'raid', 'health', 'port', 'portErrors', 'portLoad', 'portSpeed', 'portErrorsNew', 'localCheck', 'localValue', 'hostOnline', 'hostCpu', 'hostMem', 'hostDisk', 'servicesFailed', 'service', 'upsPower', 'upsCharge', 'upsRuntime', 'upsLoad',
  'lineState', 'lineSyncDown', 'lineSyncUp', 'lineLoadDown', 'lineLoadUp', 'lineIp', 'lineMarginDown', 'lineMarginUp', 'lineAttDown', 'lineAttUp', 'lineUpdate',
  'hostPdHealth', 'hostPdTemp', 'hostPdWear', 'hostPool', 'hostPoolUsed', 'hostPoolScrub', 'hostPoolDown', 'hostUpdates', 'hostUpdatesSec', 'hostReboot', 'hostAv', 'hostFirewall', 'hostEvCritical', 'hostEvErrors', 'hostCert', 'hostTemp', 'hostTempMax'];
const DB_TYPES = ['mysql', 'postgres', 'redis'];
const CONNECT_TYPES = ['http', 'tcp', 'ping'];
const VALUE_TYPES = ['sensor', 'snmp', 'proxmox'];

/** A stored password only stays with the address it was entered for: whoever moves the monitor to another host or port
 *  must type it again - otherwise an editor could have it sent to a machine of his own */
function keepSecret(old, v) {
  if (!old.secret) return '';
  if (String(old.target || '').toLowerCase() !== String(v.target || '').toLowerCase() || Number(old.port) !== Number(v.port)) throw new HttpError(400, 'err.passwordAgain');
  return old.secret;
}
const SECRET_TYPES = [...DB_TYPES, 'smb'];
// Monitors that say whether a device is reachable at all - only these make sense as "everything behind it" parent
export const REACH_TYPES = ['ping', 'tcp', 'http', 'snmp'];
const MAX_DEPTH = 20;
// Allowed ranges of the "how often, when to alarm" values: [min, max, default]. A single monitor clamps to them,
// a change of several monitors at once refuses a value outside (nobody should get 20 s where he typed 5 without noticing)
export const LIMITS = { interval_s: [20, 86400, 60], timeout_s: [1, 60, 10], fail_threshold: [1, 10, 3], resend_min: [0, 1440, 0], escalate_min: [0, 1440, 0] };
const clamp = (k, raw) => { const [lo, hi, def] = LIMITS[k]; return Math.min(hi, Math.max(lo, int(String(raw)) || def)); };
// Values that are a state (on/off, healthy …): no own condition and limit, always "alarm when not ok"
export const SENSOR_STATE_METRICS = ['printerErrors', 'health', 'disk', 'raid', 'port', 'hostOnline', 'service', 'upsPower', 'hostPdHealth', 'hostPool', 'hostReboot', 'hostAv', 'hostFirewall', 'localCheck', 'lineState', 'lineIp', 'lineUpdate'];
export const PROXMOX_STATE_METRICS = ['nodeOnline', 'guestRunning', 'netOnline', 'rfHealth', 'rfPower', 'rfFan', 'rfPsu', 'rfDrive', 'rfVolume', 'cloudCheck', 'dbState', 'jobResult', 'm365Service', 'm365Sku', 'pool', 'replication', 'fwGateway', 'fwTunnel'];
/** Does this monitor compare a measured value against a limit of its own (condition + threshold)? */
export function hasLimit(m) {
  const metric = (typeof m.options === 'string' ? parse(m.options, {}) : m.options || {}).metric;
  if (m.type === 'snmp') return true;
  if (m.type === 'sensor') return !SENSOR_STATE_METRICS.includes(metric);
  if (m.type === 'proxmox') return !PROXMOX_STATE_METRICS.includes(metric);
  return false;
}
// What a change of several monitors at once may set (the "advanced" part of the form plus the limit of sensors)
const BULK_FIELDS = ['group_name', 'interval_s', 'fail_threshold', 'timeout_s', 'resend_min', 'escalate_min', 'escalate_channels', 'channels', 'op', 'threshold'];
export const BULK_MAX = 1000;
// Types that contact no address of their own (the values come from the database, a Docker host or hypervisor set up by an admin)
const NO_HOST_TYPES = ['sensor', 'proxmox', 'group', 'event', 'docker'];
/** The hosts (IP or name) a monitor makes the server contact - for the target rule of non-admins */
export function monitorHosts(v) {
  if (NO_HOST_TYPES.includes(v.type)) return [];
  if (v.type === 'http') { try { return [new URL(v.target).hostname]; } catch { return [v.target]; } }
  // DNS: the name is only asked; contacted is the server set in the monitor (else the resolver of the host)
  if (v.type === 'dns') { const server = parse(v.options, {}).server; return server ? [server] : []; }
  return [v.target];
}
const hostsChanged = (v, old) => !old || v.type !== old.type || v.target !== old.target || Number(v.port) !== Number(old.port)
  || (v.type === 'dns' && parse(v.options, {}).server !== parse(old.options, {}).server);

export function createMonitoring({ db, channels, maintenance, settings = null, now = () => new Date() }) {
  const access = settings ? createDeviceSnmp({ db, settings }) : null;
  const checkCtx = {
    dockerUrl: (id) => (id ? db.prepare('SELECT url FROM docker_hosts WHERE id=?').get(id)?.url : null),
    secret: (m) => { if (!m.secret) return ''; try { return decrypt(m.secret); } catch { return ''; } },
    db,
    // the stored access data (where a non-admin may point an SNMP monitor is checked when it is saved)
    communities: (ip, m) => (access ? access.forMonitor(ip, m?.device_id) : ['public']),
    group: (m) => groupCheck(m),
  };
  // The group a monitor is shown in: its own, else the location of its device
  const GROUP_OF = "COALESCE(NULLIF(m.group_name, ''), l.name, '')";
  /**
   * A group monitor: down when one member is down (mode any) or all are (mode all). Down and "behind something that is
   * down" count; paused ones, members in a maintenance window and ones not checked yet do not. Its own alarms, channels,
   * escalation and maintenance windows as every monitor.
   */
  function groupCheck(m) {
    const o = parse(m.options, {});
    const name = String(o.group || '');
    const members = db.prepare(`SELECT m.id, m.name, m.status, m.enabled FROM monitors m LEFT JOIN devices d ON d.id = m.device_id
      LEFT JOIN locations l ON l.id = d.location_id WHERE m.type <> 'group' AND lower(${GROUP_OF}) = lower(?) ORDER BY m.name`).all(name)
      .filter((x) => x.enabled).map((x) => ({ ...x, shown: shownStatus(x) }));
    const counted = members.filter((x) => ['up', 'down', 'unreachable'].includes(x.shown));
    const bad = counted.filter((x) => x.shown !== 'up');
    if (!members.length) return { ok: false, ms: null, message: `group "${name}" has no members` };
    if (!counted.length) return { ok: true, ms: null, message: `no member checked (${members.length} in maintenance, paused or waiting)` };
    const down = o.mode === 'all' ? bad.length === counted.length : bad.length > 0;
    const names = bad.slice(0, 5).map((x) => x.name).join(', ') + (bad.length > 5 ? ` (+${bad.length - 5} more)` : '');
    return { ok: !down, ms: null, message: bad.length ? `${bad.length} of ${counted.length} down: ${names}` : `${counted.length} of ${counted.length} up` };
  }
  const sensorOptions = (input, old) => {
    const prev = old ? parse(old.options, {}) : {};
    const o = input.options && typeof input.options === 'object' ? input.options : {};
    const op = o.op ?? prev.op;
    if (!OPS.includes(op)) throw new HttpError(400, 'err.sensorOp');
    return { op, threshold: line(o.threshold ?? prev.threshold ?? '', 60), label: line(o.label ?? prev.label ?? '', 120) };
  };
  const nextRun = new Map();
  const running = new Set();
  let timer = null;

  // ---------------------------------------------------------------------------------------------------- escalation
  /** { min, ids } for a monitor: its own values, otherwise the setting for all monitors */
  function escalation(m) {
    const own = parse(m.escalate_channels, []);
    const min = m.escalate_min === null || m.escalate_min === undefined ? Number(settings?.get('escalate.min')) || 0 : m.escalate_min;
    const ids = own.length ? own : (settings?.get('escalate.channels') || []);
    return { min, ids: ids.map(Number).filter((x) => Number.isInteger(x) && x > 0) };
  }
  /** The channels the normal messages of a monitor go to (empty list = the default channels) */
  function normalChannelIds(m) {
    const own = parse(m.channels, []);
    return own.length ? own : db.prepare('SELECT id FROM channels WHERE enabled=1 AND is_default=1').all().map((r) => r.id);
  }

  // ---------------------------------------------------------------------------------------------------- dependencies
  const parentStmt = db.prepare('SELECT id, name, status, fail_count, enabled, parent_id FROM monitors WHERE id=?');
  /** "Depends on": an existing monitor, not itself, and no circle (A behind B behind A) */
  function cleanParent(input, old) {
    const raw = input.parent_id !== undefined ? input.parent_id : old?.parent_id;
    if (raw === null || raw === undefined || raw === '' || raw === 0 || raw === '0') return null;
    const pid = int(String(raw));
    if (!pid || !parentStmt.get(pid)) throw new HttpError(400, 'err.parentMonitor');
    if (old) {
      let id = pid;
      for (let i = 0; id && i < MAX_DEPTH; i++) {
        if (id === old.id) throw new HttpError(400, 'err.parentCycle');
        id = parentStmt.get(id)?.parent_id;
      }
    }
    return pid;
  }

  /**
   * Is something in front of this monitor down? → { state: 'down', mon } (then this one is only a follow-up),
   * { state: 'wait', mon } when the one in front failed its last check but is not down yet (checked again right away).
   */
  function blocker(m) {
    let id = m.parent_id;
    const seen = new Set([m.id]);
    while (id && !seen.has(id) && seen.size <= MAX_DEPTH) {
      seen.add(id);
      const p = parentStmt.get(id);
      if (!p) break;
      // In maintenance counts like down: the work on the switch is the reason, not the NAS behind it
      if (p.enabled && (p.status === 'down' || p.status === 'unreachable' || p.status === 'maintenance')) return { state: 'down', mon: p };
      if (p.enabled && p.fail_count > 0) return { state: 'wait', mon: p };
      id = p.parent_id;
    }
    return null;
  }

  // Which switch is a device plugged in at? The port with the fewest addresses (an uplink sees many devices).
  const locateStmt = db.prepare(`SELECT s.switch_id FROM switch_macs s WHERE s.mac=?
    ORDER BY (SELECT COUNT(*) FROM switch_macs x WHERE x.switch_id=s.switch_id AND x.if_index=s.if_index), s.seen_at DESC LIMIT 1`);
  function switchOf(deviceId) {
    const mac = normalizeMac(db.prepare('SELECT mac FROM devices WHERE id=?').get(deviceId)?.mac);
    const sw = mac ? locateStmt.get(mac)?.switch_id : null;
    return sw && sw !== deviceId ? sw : null;
  }
  /** The monitor that tells whether a device is reachable (ping first) */
  function reachMonitorOf(deviceId) {
    return db.prepare(`SELECT id, name FROM monitors WHERE device_id=? AND type IN (${REACH_TYPES.map(() => '?').join(',')})
      ORDER BY enabled DESC, CASE type WHEN 'ping' THEN 0 WHEN 'snmp' THEN 1 WHEN 'tcp' THEN 2 ELSE 3 END, id LIMIT 1`).get(deviceId, ...REACH_TYPES) || null;
  }
  /** For a new monitor of a device: the monitor of the switch it is plugged in at */
  function suggestParent(deviceId) {
    const sw = deviceId ? switchOf(deviceId) : null;
    return sw ? reachMonitorOf(sw) : null;
  }
  /** Monitors of devices plugged in at the device of this monitor that have no dependency yet */
  function childCandidates(id) {
    const m = db.prepare('SELECT id, type, device_id FROM monitors WHERE id=?').get(id);
    if (!m || !m.device_id || !REACH_TYPES.includes(m.type)) return [];
    return db.prepare('SELECT id, name, device_id FROM monitors WHERE parent_id IS NULL AND device_id IS NOT NULL AND device_id<>? AND id<>?').all(m.device_id, id)
      .filter((c) => switchOf(c.device_id) === m.device_id);
  }
  /** Set this monitor as dependency of the given monitors (only candidates, never a circle) */
  function adoptChildren(id, only) {
    const list = childCandidates(id).filter((c) => !only || only(c));
    const up = db.prepare('UPDATE monitors SET parent_id=? WHERE id=? AND parent_id IS NULL');
    let n = 0;
    db.transaction(() => { for (const c of list) if (!wouldCycle(c.id, id)) n += up.run(id, c.id).changes; })();
    return n;
  }
  function wouldCycle(childId, parentId) {
    let id = parentId;
    for (let i = 0; id && i < MAX_DEPTH; i++) { if (id === childId) return true; id = parentStmt.get(id)?.parent_id; }
    return false;
  }

  // ---------------------------------------------------------------------------------------------------- input
  async function clean(input, old = null) {
    const type = old ? (input.type ?? old.type) : input.type;
    if (!MONITOR_TYPES.includes(type)) throw new HttpError(400, 'err.monitorType');
    const v = {
      name: line(input.name ?? old?.name, 120),
      type,
      interval_s: clamp('interval_s', input.interval_s ?? old?.interval_s ?? 60),
      timeout_s: clamp('timeout_s', input.timeout_s ?? old?.timeout_s ?? 10),
      fail_threshold: clamp('fail_threshold', input.fail_threshold ?? old?.fail_threshold ?? 3),
      resend_min: clamp('resend_min', input.resend_min ?? old?.resend_min ?? 0),
      http_status: line(input.http_status ?? old?.http_status ?? '200-399', 60) || '200-399',
      http_keyword: str(input.http_keyword ?? old?.http_keyword ?? '', 200),
      tls_verify: (input.tls_verify ?? old?.tls_verify) ? 1 : 0,
      cert_check: (input.cert_check ?? old?.cert_check ?? 1) ? 1 : 0,
      cert_days: parseCertDays(input.cert_days ?? old?.cert_days).join(','),
      channels: JSON.stringify(ids(input.channels ?? parse(old?.channels, []), 50)),
      // Escalation: '' / null = the setting for all monitors, 0 = never, otherwise minutes
      escalate_min: (() => {
        const raw = input.escalate_min !== undefined ? input.escalate_min : old?.escalate_min;
        if (raw === null || raw === undefined || raw === '') return null;
        return clamp('escalate_min', raw);
      })(),
      escalate_channels: JSON.stringify(ids(input.escalate_channels ?? parse(old?.escalate_channels, []), 50)),
      // a group of its own (empty: the location of its device)
      group_name: line(input.group_name ?? old?.group_name ?? '', 60),
    };
    if (!v.name) throw new HttpError(400, 'err.nameRequired', undefined, 'name');
    v.parent_id = cleanParent(input, old);
    if (!validStatusSpec(v.http_status)) throw new HttpError(400, 'err.httpStatus', undefined, 'http_status');
    v.timeout_s = Math.min(v.timeout_s, v.interval_s - 1);
    for (const c of parse(v.channels, [])) if (!db.prepare('SELECT 1 FROM channels WHERE id=?').get(c)) throw new HttpError(400, 'err.channel');
    const target = line(input.target ?? old?.target, 1000);
    v.docker_host_id = null;
    v.options = '{}';
    if (!SECRET_TYPES.includes(type)) v.secret = '';
    if (type === 'sensor') {
      const prev = old && old.type === 'sensor' ? parse(old.options, {}) : {};
      const o = input.options && typeof input.options === 'object' ? input.options : {};
      const metric = o.metric ?? prev.metric;
      if (!SENSOR_METRICS.includes(metric)) throw new HttpError(400, 'err.sensorMetric');
      // On a change the sensor may move to another value of another device (also from a hypervisor value to the script of a node)
      const deviceId = input.device_id !== undefined && input.device_id !== null && input.device_id !== '' ? Number(input.device_id) : old?.device_id;
      if (!deviceId || !db.prepare('SELECT 1 FROM devices WHERE id=?').get(deviceId)) throw new HttpError(400, 'err.sensorDevice');
      if (old) v.device_id = deviceId;
      const base = SENSOR_STATE_METRICS.includes(metric) ? { op: 'eq', threshold: '', label: line(o.label ?? prev.label ?? '', 120) } : sensorOptions(input, old && old.type === 'sensor' ? old : null);
      v.options = JSON.stringify({ metric, key: line(o.key ?? prev.key ?? '', 120), ...base });
      v.target = (base.label || metric).slice(0, 200);
      v.port = null;
    } else if (type === 'proxmox') {
      const prev = old && old.type === 'proxmox' ? parse(old.options, {}) : {};
      const o = input.options && typeof input.options === 'object' ? input.options : {};
      const host = Number(o.host ?? prev.host);
      if (!host || !db.prepare('SELECT 1 FROM proxmox_hosts WHERE id=?').get(host)) throw new HttpError(400, 'err.proxmoxHost');
      const metric = o.metric ?? prev.metric;
      if (!PROXMOX_METRICS.includes(metric)) throw new HttpError(400, 'err.sensorMetric');
      const base = PROXMOX_STATE_METRICS.includes(metric) ? { op: 'eq', threshold: '', label: line(o.label ?? prev.label ?? '', 120) } : sensorOptions(input, old && old.type === 'proxmox' ? old : null);
      v.options = JSON.stringify({ host, metric, key: line(o.key ?? prev.key ?? '', 200), ...base });
      // A device sensor that becomes a hypervisor value no longer belongs to the device (hypervisors have no location)
      if (old && old.type === 'sensor') v.device_id = null;
      v.target = (base.label || metric).slice(0, 200);
      v.port = null;
    } else if (type === 'group') {
      // A group monitor: the group it watches and when it counts as down (one member down / all down)
      const prev = old && old.type === 'group' ? parse(old.options, {}) : {};
      const o = input.options && typeof input.options === 'object' ? input.options : {};
      const group = line(o.group ?? prev.group ?? '', 60);
      if (!group) throw new HttpError(400, 'err.groupRequired', undefined, 'group');
      const mode = (o.mode ?? prev.mode) === 'all' ? 'all' : 'any';
      v.options = JSON.stringify({ group, mode });
      v.target = group;
      v.port = null;
      v.device_id = null;
      // it shows up in the group it watches; the members have their own retries already
      if (!v.group_name) v.group_name = group;
      if (!old) v.fail_threshold = 1;
    } else if (type === 'event') {
      // Messages a device sends (trap/syslog): from one device of the inventory or from any sender
      const prev = old && old.type === 'event' ? parse(old.options, {}) : {};
      const o = input.options && typeof input.options === 'object' ? input.options : {};
      const source = ['any', 'trap', 'syslog'].includes(o.source ?? prev.source) ? (o.source ?? prev.source) : 'any';
      const sev = Number(o.maxSeverity ?? prev.maxSeverity ?? 4);
      if (!Number.isInteger(sev) || sev < 0 || sev > 7) throw new HttpError(400, 'err.eventSeverity');
      const hold = Number(o.holdMin ?? prev.holdMin ?? 15);
      if (!Number.isInteger(hold) || hold < 1 || hold > 1440) throw new HttpError(400, 'err.eventHold', undefined, 'holdMin');
      const match = line(o.match ?? prev.match ?? '', 200);
      const dev = input.device_id !== undefined ? (input.device_id ? Number(input.device_id) : null) : old?.device_id ?? null;
      const device = dev ? db.prepare('SELECT id, name FROM devices WHERE id=?').get(dev) : null;
      if (dev && !device) throw new HttpError(400, 'err.notFound');
      v.device_id = device ? device.id : null;
      v.options = JSON.stringify({ source, maxSeverity: sev, holdMin: hold, match });
      v.target = (device ? device.name : '*').slice(0, 200);
      v.port = null;
      // the first matching message is the alarm - there is nothing to try again
      if (!old) v.fail_threshold = 1;
    } else if (['dns', 'mail', 'ldap', 'ntp', 'mssql', 'sip', 'dicom'].includes(type)) {
      // Protocol checks (protocols.js): the host, its port (default per protocol) and what to ask
      if (!(isIPv4(target) || HOST.test(target))) throw new HttpError(400, 'err.host', undefined, 'target');
      v.target = target.toLowerCase();
      const prev = old && old.type === type ? parse(old.options, {}) : {};
      const o = input.options && typeof input.options === 'object' ? input.options : {};
      const pick = (k, list, def) => (list.includes(o[k] ?? prev[k]) ? (o[k] ?? prev[k]) : def);
      const rawPort = int(String(input.port ?? (old?.type === type ? old.port : '') ?? ''));
      if (rawPort && (rawPort < 1 || rawPort > 65535)) throw new HttpError(400, 'err.port', undefined, 'port');
      if (type === 'dns') {
        const server = line(o.server ?? prev.server ?? '', 64);
        if (server && !(isIPv4(server) || isIP(server) === 6)) throw new HttpError(400, 'err.dnsServer', undefined, 'server');
        const rtype = pick('rtype', DNS_TYPES, 'A');
        if (rtype === 'PTR' && !isIPv4(v.target)) throw new HttpError(400, 'err.host', undefined, 'target');
        v.options = JSON.stringify({ server, rtype, expect: line(o.expect ?? prev.expect ?? '', 200) });
        v.port = rawPort || 53;
      } else if (type === 'mail') {
        const proto = pick('proto', ['smtp', 'imap', 'pop3'], 'smtp');
        const mode = pick('tls', ['starttls', 'implicit', 'none'], 'starttls');
        v.options = JSON.stringify({ proto, tls: mode });
        v.port = rawPort || MAIL_PORTS[proto][mode];
      } else if (type === 'ldap') {
        const mode = pick('tls', ['ldaps', 'starttls', 'none'], 'ldaps');
        v.options = JSON.stringify({ tls: mode });
        v.port = rawPort || (mode === 'ldaps' ? 636 : 389);
      } else if (type === 'ntp') {
        const max = Number(o.maxOffsetMs ?? prev.maxOffsetMs ?? 1000);
        if (!Number.isInteger(max) || max < 1 || max > 600000) throw new HttpError(400, 'err.ntpOffset', undefined, 'maxOffsetMs');
        v.options = JSON.stringify({ maxOffsetMs: max });
        v.port = rawPort || 123;
      } else if (type === 'sip') {
        const transport = pick('transport', ['udp', 'tcp', 'tls'], 'udp');
        v.options = JSON.stringify({ transport });
        v.port = rawPort || SIP_PORTS[transport];
      } else if (type === 'dicom') {
        // AE titles: up to 16 characters, no backslash, no control characters; spaces at the ends do not count
        const title = (k, def) => {
          const x = String(o[k] ?? prev[k] ?? def).trim();
          if (!AE_TITLE.test(x)) throw new HttpError(400, 'err.aeTitle', undefined, k);
          return x;
        };
        v.options = JSON.stringify({ calledAe: title('calledAe', 'ANY-SCP'), callingAe: title('callingAe', 'WHATSONMYNET') });
        v.port = rawPort || 104;
      } else {
        const instance = line(o.instance ?? prev.instance ?? '', 16);
        if (instance && !/^[A-Za-z0-9_$-]{1,16}$/.test(instance)) throw new HttpError(400, 'err.sqlInstance', undefined, 'instance');
        v.options = JSON.stringify({ instance });
        // a named instance without port: its port comes from the SQL Browser
        v.port = rawPort || (instance ? null : 1433);
      }
    } else if (type === 'snmp') {
      if (!(isIPv4(target) || HOST.test(target))) throw new HttpError(400, 'err.host', undefined, 'target');
      v.target = target.toLowerCase();
      const p = int(String(input.port ?? old?.port ?? '')) || 161;
      if (p < 1 || p > 65535) throw new HttpError(400, 'err.port', undefined, 'port');
      v.port = p;
      const prev = old && old.type === 'snmp' ? parse(old.options, {}) : {};
      const oid = line(input.options?.oid ?? prev.oid ?? '', 200).replace(/^\./, '');
      if (!validOid(oid)) throw new HttpError(400, 'err.oid', undefined, 'oid');
      v.options = JSON.stringify({ oid, ...sensorOptions(input, old && old.type === 'snmp' ? old : null) });
    } else if (type === 'smb') {
      // Network drive: \\host\share, optional folder or file, read-only account, warning below free space
      if (!(isIPv4(target) || HOST.test(target))) throw new HttpError(400, 'err.host', undefined, 'target');
      v.target = target.toLowerCase();
      const p = int(String(input.port ?? old?.port ?? '')) || 445;
      if (p < 1 || p > 65535) throw new HttpError(400, 'err.port', undefined, 'port');
      v.port = p;
      const prev = old && old.type === 'smb' ? parse(old.options, {}) : {};
      const o = input.options && typeof input.options === 'object' ? input.options : {};
      const share = line(o.share ?? prev.share ?? '', 80).replace(/^[\\/]+|[\\/]+$/g, '');
      if (!SHARE.test(share)) throw new HttpError(400, 'err.smbShare');
      const path = smbPath(o.path ?? prev.path ?? '');
      if (path === null) throw new HttpError(400, 'err.smbPath');
      const user = line(o.user ?? prev.user ?? '', 104);
      if (user && !SMB_USER.test(user)) throw new HttpError(400, 'err.smbUser');
      const domain = line(o.domain ?? prev.domain ?? '', 63);
      if (domain && !SMB_DOMAIN.test(domain)) throw new HttpError(400, 'err.smbDomain');
      const pct = Number(o.minFreePct ?? prev.minFreePct ?? 0) || 0;
      const gb = Number(o.minFreeGb ?? prev.minFreeGb ?? 0) || 0;
      if (pct < 0 || pct > 99 || gb < 0 || gb > 1e6) throw new HttpError(400, 'err.smbFree');
      v.options = JSON.stringify({ share, path, user, domain, minFreePct: Math.round(pct * 10) / 10, minFreeGb: Math.round(gb * 10) / 10 });
      if (typeof input.password === 'string' && input.password !== '') v.secret = encrypt(input.password.slice(0, 512));
      else if (input.clearPassword || !user) v.secret = '';
      else if (old && old.type === 'smb') v.secret = keepSecret(old, v);
      else v.secret = '';
    } else if (type === 'docker') {
      if (!CONTAINER_NAME.test(target)) throw new HttpError(400, 'err.container', undefined, 'target');
      const hostId = int(String(input.docker_host_id ?? old?.docker_host_id ?? ''));
      if (!hostId || !db.prepare('SELECT 1 FROM docker_hosts WHERE id=?').get(hostId)) throw new HttpError(400, 'err.dockerHost', undefined, 'docker_host_id');
      v.target = target;
      v.docker_host_id = hostId;
      v.port = null;
    } else if (DB_TYPES.includes(type)) {
      if (!(isIPv4(target) || HOST.test(target))) throw new HttpError(400, 'err.host', undefined, 'target');
      v.target = target.toLowerCase();
      const p = int(String(input.port ?? old?.port ?? '')) || DEFAULT_PORTS[type];
      if (p < 1 || p > 65535) throw new HttpError(400, 'err.port', undefined, 'port');
      v.port = p;
      const oldOpts = old && old.type === type ? parse(old.options, {}) : {};
      const o = input.options && typeof input.options === 'object' ? input.options : {};
      v.options = JSON.stringify({
        user: line(o.user ?? oldOpts.user ?? '', 120),
        database: type === 'redis' ? '' : line(o.database ?? oldOpts.database ?? '', 120),
        tls: !!(o.tls ?? oldOpts.tls),
        // Check the server's certificate too (otherwise TLS encrypts, but anyone in between could pose as the server)
        verify: !!(o.tls ?? oldOpts.tls) && !!(o.verify ?? oldOpts.verify),
      });
      // Password: only replaced when a new one is sent; kept otherwise (never sent back to the browser)
      if (typeof input.password === 'string' && input.password !== '') v.secret = encrypt(input.password.slice(0, 512));
      else if (input.clearPassword) v.secret = '';
      else if (old && old.type === type) v.secret = keepSecret(old, v);
      else v.secret = '';
    } else if (type === 'http') {
      let u;
      try { u = new URL(target); } catch { throw new HttpError(400, 'err.url', undefined, 'target'); }
      if (!['http:', 'https:'].includes(u.protocol) || u.username || u.password) throw new HttpError(400, 'err.url', undefined, 'target');
      v.target = u.toString();
      v.port = null;
    } else {
      if (!(isIPv4(target) || HOST.test(target))) throw new HttpError(400, 'err.host', undefined, 'target');
      v.target = target.toLowerCase();
      if (type === 'tcp') {
        const p = int(String(input.port ?? old?.port ?? ''));
        if (!p || p < 1 || p > 65535) throw new HttpError(400, 'err.port', undefined, 'port');
        v.port = p;
      } else {
        v.port = null;
        if (!old || old.type !== 'ping') { if (!(await pingAvailable())) throw new HttpError(400, 'err.pingUnavailable'); }
      }
    }
    if (!old && type !== 'event' && type !== 'group') {
      const dev = input.device_id ? Number(input.device_id) : null;
      if (type === 'sensor' && !dev) throw new HttpError(400, 'err.sensorDevice');
      if (dev && !db.prepare('SELECT 1 FROM devices WHERE id=?').get(dev)) throw new HttpError(400, 'err.notFound');
      v.device_id = dev;
    }
    if ('enabled' in input) v.enabled = input.enabled ? 1 : 0;
    return v;
  }

  /** Sensible first monitor for an inventory device: its web interface, else ping, else an open port */
  async function suggestionFor(deviceId) {
    const d = db.prepare('SELECT * FROM devices WHERE id=?').get(deviceId);
    if (!d) throw new HttpError(404, 'err.notFound');
    if (!d.ip) throw new HttpError(400, 'err.noIp');
    const facts = parse(d.facts, {});
    const parent = suggestParent(d.id);
    const base = await suggestKind(d, facts);
    return parent ? { ...base, parent_id: parent.id } : base;
  }

  async function suggestKind(d, facts) {
    const web = d.web_url && /^https?:/i.test(d.web_url) ? d.web_url : bestWebUrl(d.ip, facts, d.type);
    if (web) return { name: d.name, type: 'http', target: web, tls_verify: false, device_id: d.id };
    if (await pingAvailable()) return { name: d.name, type: 'ping', target: d.ip, device_id: d.id };
    const port = (facts.ports || [])[0] || 22;
    return { name: d.name, type: 'tcp', target: d.ip, port, device_id: d.id };
  }

  // ---------------------------------------------------------------------------------------------------- CRUD
  /** Refuses a second monitor/sensor for what one watches already (several services of one server stay possible) */
  function refuseSame(v, old = null) {
    const same = findSame(db, { type: v.type, target: v.target, port: v.port, device_id: 'device_id' in v ? v.device_id : old?.device_id,
      options: v.options, http_keyword: v.http_keyword, docker_host_id: v.docker_host_id }, old?.id ?? null);
    if (same) throw new HttpError(409, 'err.monitorExists', same.name);
  }

  // guard(hosts, v): optional check of the addresses (non-admins: lib/targetguard.js) - on a change only when the address
  // (or the type) changed; guard.rule is the user's rule, kept with the monitor so every check
  // run checks the resolved address again (runCheck in checks.js)
  const ruleOf = (guard, v) => (guard?.rule && monitorHosts(v).length ? JSON.stringify(guard.rule) : null);
  // rule: for monitors nobody typed (automatic watching) - checked the same way when the check runs
  async function create(input, { guard = null, rule = null } = {}) {
    const v = await clean(input);
    if (guard) await guard(monitorHosts(v), v);
    refuseSame(v);
    const ts = iso();
    const cols = { ...v, created_at: ts, updated_at: ts, status: 'pending', status_since: ts, target_rule: ruleOf(guard || (rule ? { rule } : null), v) };
    const keys = Object.keys(cols);
    const id = Number(db.prepare(`INSERT INTO monitors(${keys.join(',')}) VALUES(${keys.map(() => '?').join(',')})`).run(...keys.map((k) => cols[k])).lastInsertRowid);
    nextRun.set(id, 0);
    return get(id);
  }

  async function update(id, input, { guard = null } = {}) {
    const old = db.prepare('SELECT * FROM monitors WHERE id=?').get(id);
    if (!old) throw new HttpError(404, 'err.notFound');
    const v = await clean(input, old);
    if (guard && hostsChanged(v, old)) await guard(monitorHosts(v), v);
    refuseSame(v, old);
    // who set the contacted host decides how it is checked when the check runs: a new host takes the rule of who typed
    // it (an admin's: none); other changes (port, path, type) keep the rule of the host that stays
    const contacted = (x) => JSON.stringify(monitorHosts(x).map((h) => String(h || '').toLowerCase()));
    if (contacted({ ...old, ...v }) !== contacted(old)) v.target_rule = ruleOf(guard, { ...old, ...v });
    else if (guard?.rule && !old.target_rule && hostsChanged(v, old) && monitorHosts({ ...old, ...v }).length) v.target_rule = ruleOf(guard, { ...old, ...v });
    // Paused because its device got a new IP (see devicechange.js): saved with a newly typed password it runs again
    // (at the address it was saved for - the dialog offers the new one)
    const ipMoved = !old.enabled && !!parse(old.data, {})?.ipMoved;
    const resumed = ipMoved && typeof input.password === 'string' && input.password !== '' && !!v.secret && !('enabled' in input && !input.enabled);
    if (resumed) { v.enabled = 1; v.last_message = ''; v.data = '{}'; }
    const keys = Object.keys(v);
    db.prepare(`UPDATE monitors SET ${keys.map((k) => `${k}=?`).join(',')}, updated_at=? WHERE id=?`).run(...keys.map((k) => v[k]), iso(), id);
    if (resumed || v.target !== old.target || v.type !== old.type || v.port !== old.port || v.docker_host_id !== old.docker_host_id || ('device_id' in v && v.device_id !== old.device_id)) {
      db.prepare("UPDATE monitors SET status='pending', status_since=?, fail_count=0, cert_valid_to=NULL, cert_alert_days=NULL, data='{}' WHERE id=?").run(iso(), id);
    }
    nextRun.set(id, 0);
    return get(id);
  }

  function setEnabled(id, on) {
    // Resumed by hand: the note about a new IP of the device is done with (the monitor keeps its address)
    const r = db.prepare(`UPDATE monitors SET enabled=?, status=?, status_since=?, fail_count=0, updated_at=?,
      data=CASE WHEN ? AND json_valid(data) AND json_extract(data,'$.ipMoved') IS NOT NULL THEN json_remove(data,'$.ipMoved') ELSE data END WHERE id=?`)
      .run(on ? 1 : 0, on ? 'pending' : 'paused', iso(), iso(), on ? 1 : 0, id);
    if (!r.changes) throw new HttpError(404, 'err.notFound');
    nextRun.set(id, 0);
    return get(id);
  }

  function remove(id) {
    db.transaction(() => {
      if (!db.prepare('DELETE FROM monitors WHERE id=?').run(id).changes) throw new HttpError(404, 'err.notFound');
      forgetMonitors(db, [id]);
    })();
    nextRun.delete(id);
  }

  // ---------------------------------------------------------------------------------------------------- several at once
  /** What a change of several monitors may set, checked once: { input, limit } (limit = { op?, threshold? } or null) */
  function bulkChanges(changes) {
    if (!changes || typeof changes !== 'object' || Array.isArray(changes)) throw new HttpError(400, 'err.bulkNothing');
    for (const k of Object.keys(changes)) if (!BULK_FIELDS.includes(k)) throw new HttpError(400, 'err.badRequest', k);
    const input = {};
    const ranged = (k, raw) => {
      const n = int(String(raw));
      const [lo, hi] = LIMITS[k];
      if (n === null || n < lo || n > hi) throw new HttpError(400, 'err.range', `${lo}–${hi}`, k);
      return n;
    };
    const empty = (x) => x === undefined || x === null || x === '';
    for (const k of ['interval_s', 'timeout_s', 'fail_threshold', 'resend_min']) if (!empty(changes[k])) input[k] = ranged(k, changes[k]);
    // the group: '' takes them out of their group
    if ('group_name' in changes) input.group_name = line(changes.group_name ?? '', 60);
    // escalation: null or '' = back to the setting for all monitors
    if ('escalate_min' in changes) input.escalate_min = empty(changes.escalate_min) ? null : ranged('escalate_min', changes.escalate_min);
    for (const k of ['channels', 'escalate_channels']) {
      if (changes[k] === undefined) continue;
      if (!Array.isArray(changes[k])) throw new HttpError(400, 'err.channel');
      input[k] = ids(changes[k], 50);
    }
    let limit = null;
    if (!empty(changes.op)) {
      if (!OPS.includes(changes.op)) throw new HttpError(400, 'err.sensorOp', undefined, 'op');
      limit = { op: changes.op };
    }
    if (!empty(changes.threshold) && line(changes.threshold, 60)) limit = { ...limit, threshold: line(changes.threshold, 60) };
    if (!Object.keys(input).length && !limit) throw new HttpError(400, 'err.bulkNothing');
    return { input, limit };
  }

  /**
   * Several monitors at once (the caller has checked that the user may change each of them).
   * action: edit | pause | resume | delete. edit: only the fields in `changes` change; every monitor goes through the
   * same clean() as a single edit, and one invalid value refuses the whole change. A condition or limit only goes to
   * monitors that compare a value against one (not to state sensors) - the others count as skipped.
   * → { changed, skipped }
   */
  async function bulk(idList, action, changes) {
    const rows = idList.map((id) => db.prepare('SELECT * FROM monitors WHERE id=?').get(id)).filter(Boolean);
    let changed = 0; let skipped = 0;
    if (action === 'pause' || action === 'resume') {
      const on = action === 'resume';
      db.transaction(() => {
        for (const m of rows) {
          if (!!m.enabled === on) { skipped++; continue; }
          setEnabled(m.id, on);
          changed++;
        }
      })();
      return { changed, skipped };
    }
    if (action === 'delete') {
      db.transaction(() => {
        for (const m of rows) changed += db.prepare('DELETE FROM monitors WHERE id=?').run(m.id).changes;
        forgetMonitors(db, rows.map((m) => m.id));
      })();
      for (const m of rows) nextRun.delete(m.id);
      return { changed, skipped };
    }
    if (action !== 'edit') throw new HttpError(400, 'err.badRequest', action);
    const { input, limit } = bulkChanges(changes);
    // Checked first for all, written afterwards in one go: an error leaves every monitor as it was
    const cols = [...Object.keys(input), 'timeout_s'];
    const plans = [];
    for (const old of rows) {
      const own = { ...input };
      if (limit && hasLimit(old)) own.options = limit;
      else if (limit) skipped++;
      if (!Object.keys(own).length) continue;
      const v = await clean(own, old);
      // only what was asked for (and the timeout, which never may reach the interval) - nothing else is rewritten
      const set = {};
      for (const k of own.options ? [...cols, 'options'] : cols) if (k in v && v[k] !== old[k]) set[k] = v[k];
      plans.push({ id: old.id, set });
    }
    const ts = iso();
    db.transaction(() => {
      for (const p of plans) {
        const keys = Object.keys(p.set);
        if (keys.length) db.prepare(`UPDATE monitors SET ${keys.map((k) => `${k}=?`).join(',')}, updated_at=? WHERE id=?`).run(...keys.map((k) => p.set[k]), ts, p.id);
      }
    })();
    // like a single edit: checked again right away with the new settings
    for (const p of plans) if (Object.keys(p.set).length) nextRun.set(p.id, 0);
    return { changed: plans.length, skipped };
  }

  // ---------------------------------------------------------------------------------------------------- stats
  function uptime(id, hours) {
    const since = hourOf(new Date(now().getTime() - hours * 3600 * 1000));
    const r = db.prepare('SELECT SUM(ok) ok, SUM(total) total, SUM(ms_sum) ms FROM monitor_hourly WHERE monitor_id=? AND hour>=?').get(id, since);
    return r.total ? { pct: Math.round((r.ok / r.total) * 10000) / 100, avgMs: r.ok ? Math.round(r.ms / r.ok) : null, checks: r.total } : { pct: null, avgMs: null, checks: 0 };
  }

  // Long ranges from the hourly table, grouped into buckets so that a year stays a readable chart
  const MAX_HOURS = 24 * 366;
  const bucketHours = (span) => (span <= 24 * 31 ? 6 : 24);
  /** [{ at, ok, total, avg, min, max }] per bucket, oldest first; empty buckets are left out */
  function history(id, span) {
    const size = bucketHours(span) * 3600 * 1000;
    const since = hourOf(new Date(now().getTime() - span * 3600 * 1000));
    const out = new Map();
    for (const r of db.prepare('SELECT hour, ok, total, v_n, v_sum, v_min, v_max FROM monitor_hourly WHERE monitor_id=? AND hour>=? ORDER BY hour').iterate(id, since)) {
      const t0 = Math.floor(Date.parse(`${r.hour}:00Z`) / size) * size;
      let b = out.get(t0);
      if (!b) out.set(t0, (b = { at: new Date(t0).toISOString(), ok: 0, total: 0, n: 0, sum: 0, min: null, max: null }));
      b.ok += r.ok; b.total += r.total; b.n += r.v_n; b.sum += r.v_sum;
      if (r.v_min !== null && (b.min === null || r.v_min < b.min)) b.min = r.v_min;
      if (r.v_max !== null && (b.max === null || r.v_max > b.max)) b.max = r.v_max;
    }
    return [...out.values()].map(({ n, sum, ...b }) => ({ ...b, avg: n ? Math.round((sum / n) * 100) / 100 : null }));
  }

  /**
   * Status as the user sees it: a maintenance window shows "maintenance" from its first minute (not only after the next
   * check), and a window that is over no longer does ("pending" until the next check says up or down). Only what is
   * shown changes - the stored status, alarms and dependencies still follow the checks.
   */
  function shownStatus(m, at = now()) {
    if (!m.enabled || m.status === 'paused') return m.status;
    if (maintenance?.activeFor?.(m.id, at)) return 'maintenance';
    return m.status === 'maintenance' ? 'pending' : m.status;
  }

  function shape(m) {
    if (!m) return null;
    const certDays = m.cert_valid_to ? Math.floor((Date.parse(m.cert_valid_to) - now().getTime()) / 86400000) : null;
    const { secret, data, target_rule: _rule, ...rest } = m;
    const status = shownStatus(m);
    // in a maintenance window: which one and until when ("in maintenance until 10:00") - so nobody gets a fright
    const maint = status === 'maintenance' ? maintenance?.infoFor?.(m.id, now()) || null : null;
    return { ...rest, status, maint, data: parse(data, {}), channels: parse(m.channels, []), escalate_channels: parse(m.escalate_channels, []), options: parse(m.options, {}), has_password: !!secret, enabled: !!m.enabled, tls_verify: !!m.tls_verify,
      cert_check: !!m.cert_check, cert_days_left: certDays, has_limit: hasLimit(m),
      docker_host: m.docker_host_id ? db.prepare('SELECT id, name FROM docker_hosts WHERE id=?').get(m.docker_host_id) || null : null };
  }

  const brief = (r) => (r ? { id: r.id, name: r.name, status: shownStatus(r) } : null);

  function get(id) { return shape(db.prepare('SELECT * FROM monitors WHERE id=?').get(id)); }

  function list() {
    // owner: the device a monitor watches - its own, or for values of a hypervisor or controller the device that connection
    // belongs to (the page "Monitoring" lists everything by device)
    const rows = db.prepare(`SELECT m.*, d.name device_name, l.name location_name, COALESCE(m.device_id, ph.device_id) owner_id, COALESCE(d.name, od.name) owner_name
      FROM monitors m LEFT JOIN devices d ON d.id=m.device_id LEFT JOIN locations l ON l.id=d.location_id
      LEFT JOIN proxmox_hosts ph ON m.type='proxmox' AND json_valid(m.options) AND ph.id=json_extract(m.options,'$.host') LEFT JOIN devices od ON od.id=ph.device_id
      ORDER BY m.name`).all();
    // the last 40 checks of the day per monitor: one look into the index each (numbering every check of the day of all
    // monitors - some hundred thousand rows - took the list half a second)
    const since = iso(new Date(now().getTime() - 86400000));
    const last = db.prepare('SELECT ok, ms, at, message FROM checks WHERE monitor_id=? AND at>=? ORDER BY at DESC, id DESC LIMIT 40');
    const beatsOf = (id) => last.all(id, since).reverse().map((b) => ({ ok: !!b.ok, ms: b.ms, at: b.at, message: b.message }));
    return rows.map((m) => ({ ...shape(m), owner_id: m.owner_id ?? null, owner_name: m.owner_name || null, uptime24: uptime(m.id, 24).pct, beats: beatsOf(m.id) }));
  }

  function detail(id, hours = 24) {
    const m = get(id);
    if (!m) throw new HttpError(404, 'err.notFound');
    const span = Math.min(MAX_HOURS, Math.max(1, Number(hours) || 24));
    // Up to 7 days every single check, beyond that the hourly summary (raw checks are kept 7 days)
    const long = span > KEEP_CHECKS_DAYS * 24;
    const checks = long ? [] : db.prepare('SELECT at, ok, ms, message FROM checks WHERE monitor_id=? AND at>=? ORDER BY at')
      .all(id, iso(new Date(now().getTime() - span * 3600 * 1000))).map((c) => ({ ...c, ok: !!c.ok }));
    const device = m.device_id ? db.prepare('SELECT id, name, type FROM devices WHERE id=?').get(m.device_id) : null;
    return {
      ...m, device,
      uptime: { h24: uptime(id, 24), d7: uptime(id, 24 * 7), d30: uptime(id, 24 * 30), ...(long ? { span: uptime(id, span) } : {}) },
      checks,
      ...(long ? { history: history(id, span), bucketHours: bucketHours(span) } : {}),
      events: db.prepare('SELECT * FROM monitor_events WHERE monitor_id=? ORDER BY id DESC LIMIT 100').all(id),
      parent: m.parent_id ? brief(db.prepare('SELECT id, name, status, enabled FROM monitors WHERE id=?').get(m.parent_id)) : null,
      dependents: db.prepare('SELECT id, name, status, enabled FROM monitors WHERE parent_id=? ORDER BY name').all(id).map(brief),
      candidates: childCandidates(id).length,
      maintenance: !!maintenance.activeFor(id, now()),
      // how it is checked: method, source of the values and their age, when it alarms (see explain.js)
      how: explain(db, settings || { get: () => null }, db.prepare('SELECT * FROM monitors WHERE id=?').get(id)),
    };
  }

  /** keep(m): optional filter (location limit of the user) */
  function summary(keep = null) {
    const rows = db.prepare('SELECT id, name, type, status, status_since, last_message, enabled, cert_valid_to, device_id FROM monitors').all().filter((m) => !keep || keep(m))
      .map((m) => ({ ...m, status: shownStatus(m) }));
    const soon = rows.filter((m) => m.cert_valid_to && (Date.parse(m.cert_valid_to) - now().getTime()) / 86400000 <= 30)
      .map((m) => ({ id: m.id, name: m.name, cert_valid_to: m.cert_valid_to }));
    return {
      total: rows.length,
      up: rows.filter((m) => m.status === 'up').length,
      down: rows.filter((m) => m.status === 'down').map((m) => ({ id: m.id, name: m.name, type: m.type, since: m.status_since, message: m.last_message })),
      unreachable: rows.filter((m) => m.status === 'unreachable').length,
      pending: rows.filter((m) => m.status === 'pending' && m.enabled).length,
      paused: rows.filter((m) => !m.enabled).length,
      maintenance: rows.filter((m) => m.status === 'maintenance').length,
      inMaintenance: rows.filter((m) => m.status === 'maintenance').slice(0, 20).map((m) => {
        const i = maintenance?.infoFor?.(m.id, now());
        return { id: m.id, name: m.name, window: i?.name || '', until: i?.until || null };
      }),
      certs: soon,
    };
  }

  /** Devices with a monitor in a maintenance window right now: { device_id: { name, until } } (the longest) */
  function deviceMaintenance() {
    const map = {};
    for (const row of db.prepare('SELECT id, device_id, status, enabled FROM monitors WHERE device_id IS NOT NULL AND enabled=1').all()) {
      if (shownStatus(row) !== 'maintenance') continue;
      const i = maintenance?.infoFor?.(row.id, now());
      if (i && (!map[row.device_id] || i.until > map[row.device_id].until)) map[row.device_id] = { name: i.name, until: i.until };
    }
    return map;
  }

  /** Status per inventory device (worst of its monitors): up | down | unreachable | pending | maintenance | paused */
  function deviceStatus() {
    const order = { down: 6, unreachable: 5, pending: 4, maintenance: 3, up: 2, paused: 1 };
    const map = {};
    for (const row of db.prepare('SELECT id, device_id, status, enabled FROM monitors WHERE device_id IS NOT NULL').all()) {
      const m = { ...row, status: shownStatus(row) };
      if (!map[m.device_id] || (order[m.status] || 0) > (order[map[m.device_id]] || 0)) map[m.device_id] = m.status;
    }
    return map;
  }

  // ---------------------------------------------------------------------------------------------------- checks
  function event(m, kind, message, notified = []) {
    db.prepare('INSERT INTO monitor_events(monitor_id,at,kind,message,notified) VALUES(?,?,?,?,?)').run(m.id, iso(now()), kind, String(message).slice(0, 500), notified.join(', '));
  }

  // A monitor with a stored password paused because its device has a new IP (devicechange.js): its channels are
  // told like for any other alarm - a database or share check must not stop silently
  onIpMovedPaused(db, async (list) => {
    for (const x of list) {
      const ev = db.prepare("SELECT id, at FROM monitor_events WHERE id=? AND monitor_id=? AND kind='ipMoved'").get(x.eventId, x.monitorId);
      const m = ev && db.prepare('SELECT * FROM monitors WHERE id=?').get(x.monitorId);
      if (!m) continue; // rolled back or deleted meanwhile
      const mon = { id: m.id, name: m.name, type: m.type, label: parse(m.options, {}).label || '', target: m.type === 'tcp' ? `${m.target}:${m.port}` : m.target, channels: m.channels };
      const reached = await channels.notify(mon, { kind: 'ipMoved', from: x.from, to: x.to, message: `${x.from} → ${x.to}`, monitor: mon, at: ev.at });
      db.prepare('UPDATE monitor_events SET notified=? WHERE id=?').run(reached.join(', '), ev.id);
    }
  });

  async function checkNow(id) {
    const m = db.prepare('SELECT * FROM monitors WHERE id=?').get(id);
    if (!m) throw new HttpError(404, 'err.notFound');
    await runOne(m);
    return get(id);
  }

  async function runOne(m) {
    if (running.has(m.id)) return;
    running.add(m.id);
    try {
      const res = await runCheck(m, checkCtx);
      await record(m, res);
    } catch (e) {
      log.warn(`Monitor ${m.id} (${m.name}): ${e.message}`);
    } finally {
      running.delete(m.id);
      nextRun.set(m.id, performance.now() + m.interval_s * 1000);
    }
  }

  async function record(m0, res) {
    const at = now();
    const m = db.prepare('SELECT * FROM monitors WHERE id=?').get(m0.id);
    if (!m) return; // deleted meanwhile
    const ok = res.ok ? 1 : 0;
    const msg = String(res.message || '').slice(0, 300);
    db.transaction(() => {
      db.prepare('INSERT INTO checks(monitor_id,at,ok,ms,message) VALUES(?,?,?,?,?)').run(m.id, iso(at), ok, res.ms ?? null, msg);
      // v_*: every measured value (response time, sensor value - also while the alarm is on) for the long history
      const v = Number.isFinite(res.ms) ? res.ms : null;
      db.prepare(`INSERT INTO monitor_hourly(monitor_id,hour,ok,total,ms_sum,v_n,v_sum,v_min,v_max) VALUES(?,?,?,1,?,?,?,?,?)
        ON CONFLICT(monitor_id,hour) DO UPDATE SET ok=ok+excluded.ok, total=total+1, ms_sum=ms_sum+excluded.ms_sum,
          v_n=v_n+excluded.v_n, v_sum=v_sum+excluded.v_sum,
          v_min=CASE WHEN excluded.v_min IS NULL THEN v_min WHEN v_min IS NULL OR excluded.v_min<v_min THEN excluded.v_min ELSE v_min END,
          v_max=CASE WHEN excluded.v_max IS NULL THEN v_max WHEN v_max IS NULL OR excluded.v_max>v_max THEN excluded.v_max ELSE v_max END`)
        .run(m.id, hourOf(at), ok, ok ? (res.ms || 0) : 0, v === null ? 0 : 1, v ?? 0, v, v);
    })();
    // Paused while this check was running: the result is kept, but no state change and no alarm
    if (!m.enabled) return;

    const inMaintenance = !!maintenance.activeFor(m.id, at);
    const set = { last_check: iso(at), last_ms: res.ms ?? null, last_message: msg };
    if (res.data && typeof res.data === 'object') set.data = JSON.stringify({ ...res.data, at: iso(at) });
    // Measured values: without a value in this check the old one must not stay on display
    else if (['sensor', 'snmp', 'proxmox'].includes(m.type)) set.data = '{}';
    let notifyEv = null;
    // Start of the outage that was alarmed: a maintenance window in between moved status_since to its own start, the
    // "down" event of the alarm still has the real one
    // (the first "down" event after the last "up" - later ones are repeated alarms)
    const outageStart = () => {
      if (m.status !== 'maintenance') return m.status_since;
      const ev = db.prepare(`SELECT MIN(at) at FROM monitor_events WHERE monitor_id=? AND kind='down'
        AND id > COALESCE((SELECT MAX(id) FROM monitor_events WHERE monitor_id=? AND kind='up'), 0)`).get(m.id, m.id);
      return ev?.at && ev.at <= m.status_since ? ev.at : m.status_since;
    };
    // Alarmed outage, maintenance over, still failing: the same outage goes on - back to down without a second alarm
    // (only when no check inside the window succeeded - a recovery in between makes the next failure a new outage)
    const outageGoesOn = !inMaintenance && !ok && m.status === 'maintenance' && !!m.notified_down
      && !db.prepare('SELECT 1 FROM checks WHERE monitor_id=? AND ok=1 AND at>=? LIMIT 1').get(m.id, m.status_since);

    if (outageGoesOn) {
      set.fail_count = Math.max(m.fail_count + 1, m.fail_threshold);
      set.status = 'down';
      set.status_since = outageStart();
    } else if (inMaintenance) {
      if (m.status !== 'maintenance') { set.status = 'maintenance'; set.status_since = iso(at); event(m, 'maintenance', msg); }
      set.fail_count = 0;
    } else if (ok) {
      set.fail_count = 0;
      if (m.status !== 'up') {
        set.status = 'up';
        set.status_since = iso(at);
        if (m.notified_down) {
          const downSince = Date.parse(outageStart()) || at.getTime();
          notifyEv = { kind: 'up', downtimeMin: Math.max(1, Math.round((at.getTime() - downSince) / 60000)) };
          set.notified_down = 0;
        }
        if (m.status === 'down' || m.status === 'unreachable' || notifyEv) event(m, 'up', msg);
        // What hangs behind it is checked again right away: still failing means a problem of its own
        if (m.status === 'down' || m.status === 'unreachable') {
          for (const c of db.prepare("SELECT id FROM monitors WHERE parent_id=? AND status IN ('unreachable','pending')").all(m.id)) nextRun.set(c.id, 0);
        }
      }
    } else {
      set.fail_count = m.fail_count + 1;
      // Something in front of it (switch, router, line) is down: follow-up outage, no own alarm
      const b = set.fail_count >= m.fail_threshold && m.status !== 'down' ? blocker(m) : null;
      if (b?.state === 'down') {
        if (m.status !== 'unreachable') { set.status = 'unreachable'; set.status_since = iso(at); event(m, 'unreachable', b.mon.name); }
      } else if (b?.state === 'wait') {
        // The one in front failed too but is not down yet - wait for it instead of raising an alarm of our own
        if (m.status !== 'pending') { set.status = 'pending'; set.status_since = iso(at); }
        nextRun.set(b.mon.id, 0);
      } else if (set.fail_count >= m.fail_threshold) {
        if (m.status !== 'down') {
          set.status = 'down';
          set.status_since = iso(at);
          notifyEv = { kind: 'down', message: msg };
          set.notified_down = 1;
          set.last_alert_at = iso(at);
        } else if (m.resend_min > 0 && m.last_alert_at && at.getTime() - Date.parse(m.last_alert_at) >= m.resend_min * 60000) {
          notifyEv = { kind: 'down', message: msg };
          set.last_alert_at = iso(at);
        }
      } else if (m.status === 'up' || m.status === 'maintenance') {
        set.status = 'pending';
        set.status_since = iso(at);
      }
    }

    // Escalation: still down after the set time - once more, to further channels (e.g. the boss, a second team)
    let escEv = null;
    const esc = escalation(m);
    const stillDown = (set.status ?? m.status) === 'down' && !inMaintenance;
    // Reset only when it is up again: an outage that went into a maintenance window still gets its all clear
    // to the escalation channels afterwards
    if (!stillDown) {
      if (m.escalated_at && (set.status ?? m.status) === 'up') set.escalated_at = null;
    } else if (!m.escalated_at && esc.min > 0 && esc.ids.length && (m.notified_down || set.notified_down)) {
      const since = Date.parse(set.status_since ?? m.status_since) || at.getTime();
      const downMin = Math.floor((at.getTime() - since) / 60000);
      if (downMin >= esc.min) { escEv = { kind: 'escalate', message: msg, downMin }; set.escalated_at = iso(at); }
    }

    // Certificate expiry
    let certEv = null;
    if (res.cert?.validTo && m.cert_check) {
      set.cert_valid_to = res.cert.validTo;
      const days = Math.floor((Date.parse(res.cert.validTo) - at.getTime()) / 86400000);
      const step = certStep(days, parseCertDays(m.cert_days));
      if (step === null) set.cert_alert_days = null;
      // During maintenance the warning waits (stored only once it was sent - otherwise it would be lost for good)
      else if ((m.cert_alert_days === null || step < m.cert_alert_days) && !inMaintenance) {
        set.cert_alert_days = step;
        certEv = { kind: 'cert', certDays: days, certValidTo: res.cert.validTo };
      }
    }

    const keys = Object.keys(set);
    db.prepare(`UPDATE monitors SET ${keys.map((k) => `${k}=?`).join(',')} WHERE id=?`).run(...keys.map((k) => set[k]), m.id);

    const mon = { id: m.id, name: m.name, type: m.type, label: parse(m.options, {}).label || '', target: m.type === 'tcp' ? `${m.target}:${m.port}` : m.target, channels: m.channels };
    // For the words of the alarm: connection (http, tcp, ping) - measured value over its limit - state - no values at all
    const family = CONNECT_TYPES.includes(m.type) ? 'reach' : res.data && res.data.v !== undefined && res.data.op ? 'value'
      : VALUE_TYPES.includes(m.type) && !res.data ? 'nodata' : 'state';
    for (const ev of [notifyEv, escEv]) if (ev) ev.family = family;
    if (escEv) {
      const reached = await channels.notifyIds(esc.ids, { ...escEv, monitor: mon, at: iso(at) });
      event(m, 'escalated', String(escEv.downMin), reached);
    }
    // All clear after an escalation: also to the escalation channels that did not get the normal message
    if (notifyEv?.kind === 'up' && m.escalated_at) {
      const normal = new Set(normalChannelIds(m));
      const extra = esc.ids.filter((id) => !normal.has(id));
      if (extra.length) await channels.notifyIds(extra, { ...notifyEv, monitor: mon, at: iso(at) });
    }
    for (const ev of [notifyEv, certEv].filter(Boolean)) {
      const reached = await channels.notify(mon, { ...ev, monitor: mon, at: iso(at) });
      if (ev.kind === 'down') event(m, 'down', msg, reached);
      if (ev.kind === 'cert') event(m, 'cert', `${ev.certDays}`, reached);
      if (ev.kind === 'up') db.prepare("UPDATE monitor_events SET notified=? WHERE id=(SELECT MAX(id) FROM monitor_events WHERE monitor_id=? AND kind='up')").run(reached.join(', '), m.id);
    }
  }

  function tick() {
    // Planned on the monotonic clock: setting the system time back (NTP, snapshot) must not pause the checks
    const t = performance.now();
    const due = db.prepare('SELECT * FROM monitors WHERE enabled=1').all()
      .filter((m) => !running.has(m.id) && (nextRun.get(m.id) ?? 0) <= t);
    for (const m of due.slice(0, Math.max(0, MAX_PARALLEL - running.size))) {
      nextRun.set(m.id, t + m.interval_s * 1000);
      runOne(m);
    }
  }

  return {
    create, update, remove, bulk, get, list, detail, summary, deviceStatus, deviceMaintenance, shownStatus: (m) => shownStatus(m), suggestionFor, checkNow, childCandidates, adoptChildren,
    pause: (id) => setEnabled(id, false),
    resume: (id) => setEnabled(id, true),
    record,
    start() {
      if (timer) return;
      // script data that could not reach this server so far counts as silent only from now on (sensors.js)
      monitoringStarted();
      // Spread the first checks over a few seconds after start
      for (const m of db.prepare('SELECT id, interval_s FROM monitors').all()) nextRun.set(m.id, performance.now() + Math.floor(Math.random() * Math.min(15, m.interval_s) * 1000));
      timer = setInterval(tick, 1000);
      timer.unref();
    },
    stop() { if (timer) clearInterval(timer); timer = null; },
    /** Checks these monitors at the next tick (a message just came in) - only while the monitoring runs */
    soon(ids) { if (timer) for (const id of ids) nextRun.set(id, 0); },
    /**
     * Old checks, hourly values and events out - monitor by monitor along the index, with a break for the web pages
     * after each one: all at once a day of checks of a few hundred monitors (some 600 000 rows) held the whole server
     * up for a second. Rows of monitors that are gone already left with them (ON DELETE CASCADE).
     */
    async cleanup() {
      const checksBefore = iso(new Date(Date.now() - KEEP_CHECKS_DAYS * 86400000));
      const hourBefore = hourOf(new Date(Date.now() - KEEP_HOURLY_DAYS * 86400000));
      const eventsBefore = iso(new Date(Date.now() - KEEP_HOURLY_DAYS * 86400000));
      const checks = db.prepare('DELETE FROM checks WHERE monitor_id=? AND at < ?');
      const hourly = db.prepare('DELETE FROM monitor_hourly WHERE monitor_id=? AND hour < ?');
      const events = db.prepare('DELETE FROM monitor_events WHERE monitor_id=? AND at < ?');
      let n = 0;
      for (const { id } of db.prepare('SELECT id FROM monitors').all()) {
        n += db.transaction(() => checks.run(id, checksBefore).changes + hourly.run(id, hourBefore).changes + events.run(id, eventsBefore).changes)();
        await new Promise((r) => setImmediate(r));
      }
      return n;
    },
  };
}
