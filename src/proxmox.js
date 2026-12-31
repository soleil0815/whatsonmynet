// Proxmox VE and Proxmox Backup Server via their REST API - nothing is installed there. An API token with read-only
// rights is enough (PVE: role PVEAuditor; PBS: role Audit/DatastoreAudit). The token secret is stored encrypted.
//
// PVE: nodes (online, CPU, RAM), storages (usage), VMs/containers (running/stopped), backup jobs (vzdump tasks).
// PBS: datastores (usage), backup groups (age of the last backup), failed tasks.
import crypto from 'node:crypto';
import https from 'node:https';
import tls from 'node:tls';
import net from 'node:net';
import { HttpError, line, str } from './lib/http.js';
import { encrypt, decrypt } from './lib/crypto.js';
import { log } from './lib/log.js';
import { fetchTlsChain, describe, publiclyTrusted, toPem } from './auth/dccert.js';
import { NET_KINDS, NET_READERS } from './netctl.js';
import { fillDevice } from './devicefill.js';
import { serverBase, nodeTempsInto, nodeScriptsInto } from './hosts.js';
import { readRedfish, redfishMetrics, labelSerial } from './redfish.js';
import { trustAnswer } from './trust.js';
import { READERS, API_KINDS, PUSH_KINDS, newPushToken, pushTokenOk, cleanPush, mergePush, markStale, pushScript } from './virt.js';
import { CLOUD_KINDS, CLOUD_READERS, cloudMetrics, cleanCloud } from './cloud.js';
import { readVeeam, veeamMetrics } from './veeam.js';
import { zfsFromPve, cephPool, poolMetrics } from './pools.js';
import { readTrueNas, truenasMetrics } from './truenas.js';
import { FW_KINDS, FW_READERS, firewallMetrics } from './firewall.js';
import { takeFirewallForwards, tellFirewallForwards, firewallForwardsOf, setFirewallNotify } from './portforwards.js';
import { readCeph, cephMetrics } from './ceph.js';

/** Every kind of host on the page: Proxmox, hypervisors asked through their API, hypervisors that send on their own */
// (the firewalls by name: firewall.js takes tlsRequest from here - its list may not be ready yet when this line runs)
export const HOST_KINDS = ['pve', 'pbs', ...API_KINDS, ...PUSH_KINDS, ...NET_KINDS, 'opnsense', 'pfsense', 'redfish', ...CLOUD_KINDS, 'veeam', 'truenas', 'ceph'];
// Asked with user and password (everything but Proxmox and the hosts that send on their own)
const ACCOUNT_KINDS = [...API_KINDS, ...NET_KINDS, 'opnsense', 'pfsense', 'redfish', 'veeam', 'truenas', 'ceph'];

const URL_RE = /^https:\/\/[a-z0-9.\-[\]:]+(:\d{1,5})?$/i;
const PVE_TOKEN = /^[\w.@-]+![\w.-]+$/;   // user@realm!tokenid
// Hypervisors, controllers and management chips are queried every 5 minutes (push kinds report on their own)
const POLL_EVERY_MS = 5 * 60 * 1000;
const parse = (s, def) => { try { return JSON.parse(s); } catch { return def; } };
const pct = (used, total) => (total > 0 ? Math.round((used / total) * 100) : null);

/** Fingerprints of a certificate chain as Node reports it (leaf → issuer → …) */
function chainFingerprints(cert) {
  const out = [];
  for (let c = cert, i = 0; c && i < 10; i++) {
    if (c.fingerprint256) out.push(c.fingerprint256);
    if (!c.issuerCertificate || c.issuerCertificate === c) break;
    c = c.issuerCertificate;
  }
  return out;
}

/** TLS options for a host: the pasted certificate pinned (name does not matter then), else the normal check or none */
export function tlsOptions(host) {
  if (host.ca) {
    const x = new crypto.X509Certificate(host.ca);
    const pinned = x.fingerprint256;
    // allowPartialTrustChain: the pinned certificate may also be the server's own (not only a CA).
    // The server's own certificate pinned: the name does not matter. A CA pinned (fetched from a server with a company
    // CA): the name must still fit - otherwise any certificate of that CA (a printer's) would pass as this host.
    return { ca: [host.ca], allowPartialTrustChain: true, checkServerIdentity: (name, cert) => {
      if (!chainFingerprints(cert).includes(pinned)) return new Error('certificate is not the pasted one');
      return x.ca && cert.fingerprint256 !== pinned ? tls.checkServerIdentity(name, cert) : undefined;
    } };
  }
  return { rejectUnauthorized: !!host.verify };
}

/** Network and TLS errors in words that say what to do */
export function netError(e) {
  return new Error({ DEPTH_ZERO_SELF_SIGNED_CERT: 'self-signed certificate - Edit → Fetch certificate',
    SELF_SIGNED_CERT_IN_CHAIN: 'certificate of an unknown CA - Edit → Fetch certificate', UNABLE_TO_VERIFY_LEAF_SIGNATURE: 'certificate cannot be verified - Edit → Fetch certificate',
    ECONNREFUSED: 'connection refused', ENOTFOUND: 'name not found (DNS)', EHOSTUNREACH: 'host unreachable', ECONNRESET: 'connection reset' }[e.code]
    || (/not the pasted one/.test(e.message) ? 'certificate changed - fetch it again (Edit → Fetch certificate)' : e.message));
}

/**
 * One HTTPS request to a hypervisor (Proxmox, vCenter, XCP-ng, Nutanix, oVirt) with the TLS rules of the host.
 * Resolves { status, headers, text } for every answer; rejects only on network/TLS errors.
 */
export function tlsRequest(host, method, path, { body = null, headers = {}, timeoutMs = 15000, maxBytes = 16 * 1024 * 1024 } = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(path, host.url);
    const data = body === null ? null : Buffer.from(body);
    // timeout = silence on the socket; the whole request gets a deadline too (an answer trickling in byte by byte
    // would otherwise hold the polling of all hosts)
    // https.request throws synchronously on a header it refuses (line break, character above U+00FF): the deadline
    // timer is only started once the request exists, so it can never touch an uninitialised request
    let req;
    try {
      req = https.request(u, { method, timeout: timeoutMs, agent: false, headers: { ...(data ? { 'Content-Length': data.length } : {}), ...headers }, ...tlsOptions(host) }, (res) => {
        const chunks = []; let size = 0;
        res.on('data', (d) => { size += d.length; if (size < maxBytes) chunks.push(d); else res.destroy(new Error('answer too large')); });
        res.on('end', () => { clearTimeout(deadline); resolve({ status: res.statusCode, headers: res.headers, text: Buffer.concat(chunks).toString('utf8') }); });
        res.on('error', (e) => { clearTimeout(deadline); reject(netError(e)); });
      });
    } catch (e) {
      reject(netError(e));
      return;
    }
    const deadline = setTimeout(() => req.destroy(new Error('timeout')), timeoutMs * 4);
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', (e) => { clearTimeout(deadline); reject(netError(e)); });
    req.end(data || undefined);
  });
}

/** GET on the Proxmox API (token in the header) */
export async function apiGet(host, path, timeoutMs = 15000) {
  const auth = host.kind === 'pbs' ? `PBSAPIToken=${host.token_id}:${host.secretPlain}` : `PVEAPIToken=${host.token_id}=${host.secretPlain}`;
  const res = await tlsRequest(host, 'GET', `/api2/json${path}`, { headers: { Authorization: auth, Accept: 'application/json' }, timeoutMs, maxBytes: 8 * 1024 * 1024 });
  if (res.status === 401) throw Object.assign(new Error('sign-in refused (401) - token ID or secret wrong'), { status: 401 });
  if (res.status === 403) throw Object.assign(new Error('access denied (403) - the token lacks the role PVEAuditor/Audit'), { status: 403 });
  if (res.status !== 200) throw new Error(`HTTP ${res.status}`);
  return parse(res.text, null)?.data;
}

/** Reads a PVE cluster/node */
// Read rights a monitoring token needs (roles PVEAuditor / Audit). Proxmox does not refuse a token without them - it
// just shows almost nothing (nodes without values, no VMs, no storage) - so the missing ones are named in the interface.
const NEEDED = { pve: ['Sys.Audit', 'VM.Audit', 'Datastore.Audit'], pbs: ['Sys.Audit', 'Datastore.Audit'] };

/** Effective rights of the token (GET /access/permissions) → missing ones, or null if they cannot be read */
export async function missingRights(host, kind) {
  try {
    const perms = await apiGet(host, '/access/permissions');
    const have = new Set();
    for (const privs of Object.values(perms || {})) for (const [k, v] of Object.entries(privs || {})) if (v) have.add(k);
    return NEEDED[kind].filter((p) => !have.has(p));
  } catch {
    return null;
  }
}

export async function readPve(host) {
  const res = await apiGet(host, '/cluster/resources');
  const nodes = []; const storages = []; const guests = [];
  for (const r of res || []) {
    if (r.type === 'node') nodes.push({ name: r.node, online: r.status === 'online', cpu: typeof r.cpu === 'number' ? Math.round(r.cpu * 100) : null, mem: pct(r.mem, r.maxmem), memUsed: r.mem || 0, memTotal: r.maxmem || 0, disk: pct(r.disk, r.maxdisk), uptime: r.uptime || 0 });
    else if (r.type === 'storage') storages.push({ name: r.storage, node: r.node, active: r.status === 'available', used: r.disk || 0, total: r.maxdisk || 0, pct: pct(r.disk, r.maxdisk) });
    else if (r.type === 'qemu' || r.type === 'lxc') guests.push({ vmid: r.vmid, name: r.name || String(r.vmid), kind: r.type, node: r.node, status: r.status, template: !!r.template, cpu: Math.round((r.cpu || 0) * 100), mem: pct(r.mem, r.maxmem) });
  }
  // Backups: vzdump tasks of the last 8 days per node
  const backups = [];
  const since = Math.floor(Date.now() / 1000) - 8 * 86400;
  for (const n of nodes.filter((x) => x.online)) {
    try {
      const tasks = await apiGet(host, `/nodes/${encodeURIComponent(n.name)}/tasks?typefilter=vzdump&limit=200&since=${since}`);
      for (const t of tasks || []) backups.push({ node: n.name, vmid: t.id || '', start: t.starttime, end: t.endtime || null, ok: t.status === 'OK', status: t.status || 'running', upid: t.upid || '' });
    } catch (e) { log.debug(`Proxmox ${host.name}: tasks of ${n.name}: ${e.message}`); }
  }
  backups.sort((a, b) => b.start - a.start);
  // failed backups of the last day: why (from the task log)
  const dayAgo = Date.now() / 1000 - 86400;
  for (const b of backups.filter((x) => !x.ok && x.end && x.start > dayAgo).slice(0, 8)) b.reason = (await taskLog(host, b.node, b.upid)).reason;
  for (const b of backups) delete b.upid;
  return { kind: 'pve', missing: await missingRights(host, 'pve'), nodes, pools: await readPvePools(host, nodes), storages: storages.sort((a, b) => a.name.localeCompare(b.name)), guests: guests.filter((g) => !g.template).sort((a, b) => a.vmid - b.vmid), backups: backups.slice(0, 100) };
}

/**
 * ZFS pools of every node (with their vdevs, errors and the last scrub) and the Ceph cluster, if there is one - the
 * same read rights (Sys.Audit). A node without ZFS answers an empty list; a cluster without Ceph an error, which only
 * means "no Ceph".
 */
async function readPvePools(host, nodes) {
  const out = [];
  for (const n of nodes.filter((x) => x.online)) {
    const node = encodeURIComponent(n.name);
    let list = [];
    try { list = await apiGet(host, `/nodes/${node}/disks/zfs`); } catch (e) { log.debug(`Proxmox ${host.name}: ZFS of ${n.name}: ${e.message}`); continue; }
    for (const z of (Array.isArray(list) ? list : []).slice(0, 16)) {
      let detail = null;
      try { detail = await apiGet(host, `/nodes/${node}/disks/zfs/${encodeURIComponent(z.name)}`); } catch (e) { log.debug(`Proxmox ${host.name}: ZFS ${z.name}: ${e.message}`); }
      out.push(zfsFromPve(z, detail, n.name));
    }
  }
  try {
    const c = cephPool(await apiGet(host, '/cluster/ceph/status'), 'Ceph');
    if (c) out.push(c);
  } catch (e) { log.debug(`Proxmox ${host.name}: no Ceph (${e.message})`); }
  return out;
}

/**
 * The nodes of a Proxmox VE cluster with their address and certificate - asked through the node that answers, with the
 * same token. Used as fallbacks when the entered node is down (a cluster answers the same on every node).
 * prev: the list of the last time (a node that is offline now keeps its certificate from then).
 * Returns null for a single node (no cluster).
 */
export async function readClusterNodes(host, prev = []) {
  const status = await apiGet(host, '/cluster/status');
  const list = (Array.isArray(status) ? status : []).filter((x) => x?.type === 'node' && x.name && net.isIP(String(x.ip || ''))).slice(0, 32);
  if (list.length < 2) return null;
  const out = [];
  for (const n of list) {
    const old = (prev || []).find((x) => x.name === n.name && x.ip === n.ip);
    let pem = old?.pem || '';
    if (n.online) {
      try {
        // The certificate the node shows: an own one (pveproxy-ssl.pem, e.g. ACME) or the one of the cluster CA
        const certs = await apiGet(host, `/nodes/${encodeURIComponent(n.name)}/certificates/info`);
        const c = (certs || []).find((x) => x?.filename === 'pveproxy-ssl.pem') || (certs || []).find((x) => x?.filename === 'pve-ssl.pem');
        if (c?.pem) pem = new crypto.X509Certificate(c.pem).toString();
      } catch (e) { log.debug(`Proxmox ${host.name}: certificate of ${n.name}: ${e.message}`); }
    }
    out.push({ name: String(n.name).slice(0, 80), ip: String(n.ip), pem });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Where else the cluster can be asked: the other nodes, at the port of the entered address. TLS as entered - a pinned
 * company CA stays (it vouches for every node); a pinned certificate of the entered node is replaced by the node's
 * own one from the cluster (read through the API); without one that node is left out.
 */
export function fallbackHosts(host, cluster) {
  if (!Array.isArray(cluster) || !cluster.length) return [];
  let u;
  try { u = new URL(host.url); } catch { return []; }
  const here = u.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  // A pinned CA vouches for every node; a pinned certificate of one node (also a self-signed one marked as CA) only
  // for that node
  let pinnedCa = false;
  if (host.ca) {
    try {
      const x = new crypto.X509Certificate(host.ca);
      const fp = (pem) => { try { return new crypto.X509Certificate(pem).fingerprint256; } catch { return ''; } };
      pinnedCa = x.ca && !cluster.some((n) => n.pem && fp(n.pem) === x.fingerprint256);
    } catch { return []; }
  }
  const out = [];
  for (const n of cluster) {
    if (n.ip.toLowerCase() === here || n.name.toLowerCase() === here.split('.')[0]) continue;
    if (host.ca && !pinnedCa && !n.pem) continue;
    const alt = new URL(host.url);
    alt.hostname = net.isIPv6(n.ip) ? `[${n.ip}]` : n.ip;
    out.push({ ...host, url: alt.toString().replace(/\/+$/, ''), ca: host.ca && !pinnedCa ? n.pem : host.ca, viaNode: n.name });
  }
  return out;
}

/** Reads a Proxmox Backup Server */
// Tasks whose failure means a backup is at risk; everything else (package lists, certificates, log rotation …) is
// upkeep of the server: shown as a note, not as a failed backup
export const CRITICAL_TASKS = new Set(['backup', 'verify', 'verificationjob', 'verify_group', 'verify_snapshot', 'sync', 'syncjob', 'prune', 'prunejob',
  'garbage_collection', 'tape-backup', 'tape-backup-job', 'vzdump', 'zfscreate']);
const ERROR_LINE = /(error|failed|failure|unable|cannot|can't|denied|timeout|timed out|refused|unauthorized|not found|^E:|^Err:|^W:|exit code)/i;

/** The lines of a task log that say what went wrong (the last few error lines, else the last lines) - max 600 chars */
export function taskReason(lines) {
  const text = (lines || []).map((l) => String(l?.t ?? l ?? '').trim()).filter(Boolean);
  const errs = text.filter((l) => ERROR_LINE.test(l) && !/^TASK OK/.test(l));
  const pick = (errs.length ? errs : text).slice(-4);
  return pick.join('\n').slice(-600);
}

// Package sources of Proxmox and Debian; anything else (Webmin, Docker, own mirrors …) is a third-party source
const OFFICIAL_REPO = /(^|[/.@])(proxmox\.com|debian\.org)(?=[/:\s]|$)/i;
const REPO_URL = /\b(?:https?|ftp):\/\/([^/\s]+)/gi;

/**
 * An "apt update" that failed: which sources failed? official = a Proxmox/Debian source (alarm - updates of the server
 * itself are at stake), foreign = only third-party sources such as Webmin (not counted as a failure), null = unknown.
 */
export function aptSources(lines) {
  const text = (lines || []).map((l) => String(l?.t ?? l ?? ''));
  const bad = text.filter((l) => /^(Err:|E:|W:)/.test(l.trim()) || /\b(error|failed|unauthorized|NO_PUBKEY|not signed)\b/i.test(l));
  const hosts = new Set();
  for (const l of bad) for (const m of l.matchAll(REPO_URL)) hosts.add(m[1].toLowerCase());
  if (!hosts.size) return { repo: null, hosts: [] };
  const official = [...hosts].some((x) => OFFICIAL_REPO.test(x));
  return { repo: official ? 'official' : 'foreign', hosts: [...hosts].slice(0, 5) };
}

/** Log of a task (read only), first 400 lines → { reason, lines }; empty when it cannot be read */
async function taskLog(host, node, upid) {
  if (!upid) return { reason: '', lines: [] };
  try {
    const lines = await apiGet(host, `/nodes/${encodeURIComponent(node)}/tasks/${encodeURIComponent(upid)}/log?start=0&limit=400`, 8000);
    return { reason: taskReason(lines), lines: lines || [] };
  } catch { return { reason: '', lines: [] }; }
}

export async function readPbs(host) {
  const usage = await apiGet(host, '/status/datastore-usage');
  const datastores = (usage || []).map((d) => ({ name: d.store, used: d.used || 0, total: d.total || 0, pct: pct(d.used, d.total), gc: d['gc-status']?.['upid'] ? true : undefined }));
  const groups = [];
  for (const d of datastores) {
    try {
      for (const g of await apiGet(host, `/admin/datastore/${encodeURIComponent(d.name)}/groups`) || []) {
        groups.push({ store: d.name, type: g['backup-type'], id: String(g['backup-id']), last: g['last-backup'] || null, count: g['backup-count'] || 0, comment: g.comment || '' });
      }
    } catch (e) { log.debug(`PBS ${host.name}: groups of ${d.name}: ${e.message}`); }
  }
  let failed = [];
  try {
    const since = Math.floor(Date.now() / 1000) - 86400;
    failed = ((await apiGet(host, `/nodes/localhost/tasks?errors=true&limit=100&since=${since}`)) || [])
      .filter((t) => t.status && t.status !== 'OK').map((t) => ({ type: t.worker_type, id: t.worker_id || '', start: t.starttime, status: String(t.status).slice(0, 200),
        critical: CRITICAL_TASKS.has(t.worker_type), upid: t.upid || '' }));
    // what went wrong, from the log of the task (the status alone often says "unknown")
    for (const f of failed.slice(0, 8)) {
      const lg = await taskLog(host, 'localhost', f.upid);
      f.reason = lg.reason;
      // apt update: only a failing Proxmox/Debian source is a failure; third-party sources (Webmin …) are not
      if (f.type === 'aptupdate') {
        const src = aptSources(lg.lines);
        f.repo = src.repo;
        f.hosts = src.hosts;
        f.critical = src.repo === 'official';
      }
      delete f.upid;
    }
    for (const f of failed.slice(8)) delete f.upid;
  } catch (e) { log.debug(`PBS ${host.name}: tasks: ${e.message}`); }
  return { kind: 'pbs', missing: await missingRights(host, 'pbs'), datastores, groups: groups.sort((a, b) => `${a.store}/${a.type}/${a.id}`.localeCompare(`${b.store}/${b.type}/${b.id}`, undefined, { numeric: true })), failed };
}

/** Everything a Proxmox sensor can watch: [{ metric, key, name, value, unit, kind, op, threshold }] */
export function proxmoxMetrics(data) {
  const out = [];
  if (!data) return out;
  // Server hardware through its management chip (iDRAC, iLO, XClarity …)
  if (data.kind === 'redfish') return redfishMetrics(data);
  if (data.cloud) return cloudMetrics(data);
  if (data.kind === 'veeam') return veeamMetrics(data);
  if (data.kind === 'truenas') return truenasMetrics(data);
  if (FW_KINDS.includes(data.kind)) return firewallMetrics(data);
  if (data.kind === 'ceph') return cephMetrics(data);
  if (data.netdevices) {
    // Network controller: per device online, clients, load; all clients together
    for (const x of data.netdevices) {
      const name = x.name || x.mac;
      out.push({ metric: 'netOnline', key: x.mac, name, value: x.online ? 'online' : 'offline', kind: 'state', uptime: x.uptime, cpu: x.cpu, mem: x.mem });
      if (x.clients !== null && x.clients !== undefined) out.push({ metric: 'netClients', key: x.mac, name, value: x.clients, unit: '', kind: 'number', op: 'ge', threshold: 60 });
      if (x.cpu !== null && x.cpu !== undefined) out.push({ metric: 'netCpu', key: x.mac, name, value: x.cpu, unit: '%', kind: 'number', op: 'ge', threshold: 90 });
      if (x.mem !== null && x.mem !== undefined) out.push({ metric: 'netMem', key: x.mac, name, value: x.mem, unit: '%', kind: 'number', op: 'ge', threshold: 90 });
    }
    if (data.kind !== 'mikrotik') out.push({ metric: 'clientsTotal', key: '', name: '', value: data.clients ?? 0, unit: '', kind: 'number', op: 'lt', threshold: 1 });
    out.push({ metric: 'netUpdates', key: '', name: '', value: data.netdevices.filter((x) => x.update).length, unit: '', kind: 'number', op: 'gt', threshold: 0 });
    return out;
  }
  if (data.kind !== 'pbs') {
    for (const n of data.nodes || []) {
      out.push({ metric: 'nodeOnline', key: n.name, name: n.name, value: n.online ? 'online' : 'offline', kind: 'state', uptime: n.uptime || 0, cpu: n.cpu, mem: n.mem });
      out.push({ metric: 'nodeCpu', key: n.name, name: n.name, value: n.cpu, unit: '%', kind: 'number', op: 'ge', threshold: 90 });
      out.push({ metric: 'nodeMem', key: n.name, name: n.name, value: n.mem, unit: '%', kind: 'number', op: 'ge', threshold: 90, used: n.memUsed, total: n.memTotal });
      // Temperature: only when the node also runs the Linux script (Proxmox gives none) - the hottest sensor, its limit
      if (n.temp) out.push({ metric: 'nodeTemp', key: n.name, name: n.name, value: n.temp.c, unit: '°C', kind: 'number', op: 'ge', threshold: n.temp.warn, sensor: n.temp.name });
    }
    // ZFS pools and Ceph (Proxmox; TrueNAS and a Ceph of its own have only these)
    out.push(...poolMetrics(data.pools));
    for (const s of data.storages || []) out.push({ metric: 'storage', key: `${s.node}/${s.name}`, name: `${s.name} (${s.node})`, value: s.pct, unit: '%', kind: 'number', op: 'ge', threshold: 85, used: s.used, total: s.total });
    for (const g of data.guests || []) {
      out.push({ metric: 'guestRunning', key: String(g.vmid), name: `${g.vmid} ${g.name}`, value: g.status, kind: 'state', node: g.node, cpu: g.cpu, mem: g.mem });
      if (data.kind === 'pve') out.push({ metric: 'backupAge', key: String(g.vmid), name: `${g.vmid} ${g.name}`, value: backupAgeHours(data, g.vmid), unit: 'h', kind: 'number', op: 'gt', threshold: 26 });
    }
    if (data.kind === 'pve') out.push({ metric: 'backupFailed', key: '', name: '', value: (data.backups || []).filter((b) => !b.ok && b.end && Date.now() / 1000 - b.start < 86400).length, kind: 'number', op: 'gt', threshold: 0 });
  } else {
    for (const d of data.datastores || []) out.push({ metric: 'datastore', key: d.name, name: d.name, value: d.pct, unit: '%', kind: 'number', op: 'ge', threshold: 85, used: d.used, total: d.total });
    for (const g of data.groups || []) {
      out.push({ metric: 'groupAge', key: `${g.store}/${g.type}/${g.id}`, name: `${g.type}/${g.id}${g.comment ? ` (${g.comment})` : ''} - ${g.store}`,
        value: g.last ? Math.round((Date.now() / 1000 - g.last) / 3600) : null, unit: 'h', kind: 'number', op: 'gt', threshold: 26 });
    }
    // only tasks that put backups at risk; upkeep of the server (apt update …) shows as a note on the page
    out.push({ metric: 'tasksFailed', key: '', name: '', value: (data.failed || []).filter((f) => f.critical !== false && f.repo !== 'foreign').length, kind: 'number', op: 'gt', threshold: 0 });
  }
  return out;
}

/** Hours since the last successful backup of a guest (vzdump task with its vmid), null if none in 8 days */
export function backupAgeHours(data, vmid) {
  const b = (data.backups || []).find((x) => x.ok && String(x.vmid) === String(vmid));
  return b ? Math.round((Date.now() / 1000 - (b.end || b.start)) / 3600) : null;
}

export function createProxmox({ db, trustedKeys = () => [], channels = null }) {
  let timer = null;
  let polling = false;
  const rowOf = (id) => db.prepare('SELECT * FROM proxmox_hosts WHERE id=?').get(id);
  const withSecret = (h) => { let s = ''; try { s = h.secret ? decrypt(h.secret) : ''; } catch { s = ''; } return { ...h, secretPlain: s, options: parse(h.options, {}) }; };
  const caInfo = (pem) => { try { return pem ? describe(new crypto.X509Certificate(pem)) : null; } catch { return null; } };
  const shape = (h) => (h ? { id: h.id, name: h.name, kind: h.kind, url: h.url, token_id: h.token_id, has_secret: !!h.secret, verify: !!h.verify, ca: h.ca, ca_info: caInfo(h.ca),
    created_at: h.created_at, last_at: h.last_at, last_ok: !!h.last_ok, last_error: h.last_error, script_tip_hidden: !!h.script_tip_hidden, options: parse(h.options, {}),
    device_id: h.device_id ?? null, device_name: h.device_id ? db.prepare('SELECT name FROM devices WHERE id=?').get(h.device_id)?.name || null : null, device_manual: !!h.device_manual,
    data: nodeScriptsInto(db, nodeTempsInto(db, parse(h.data, {}))), ...(FW_KINDS.includes(h.kind) ? { forwards: firewallForwardsOf(db, h) } : {}) } : null);

  const hostPort = (u) => { try { const x = new URL(u); return `${x.hostname.toLowerCase()}:${x.port || (x.protocol === 'http:' ? 80 : 443)}`; } catch { return String(u); } };
  function clean(input, old = null) {
    const name = line(input.name, 80);
    if (!name) throw new HttpError(400, 'err.nameRequired');
    const kind = old ? old.kind : HOST_KINDS.includes(input.kind) ? input.kind : 'pve';
    // AWS, Azure, Google Cloud: no address (the provider's own), an account that may only read
    if (CLOUD_KINDS.includes(kind)) return { name, kind, url: '', verify: 1, ca: '', ...cleanCloud(kind, input, old) };
    // Hyper-V, KVM: the host sends - no address, no account; the token is made on creating
    if (PUSH_KINDS.includes(kind)) return { name, kind, url: '', token_id: '', secret: old?.secret || '', verify: 1, ca: '', options: '{}' };
    const url = line(input.url, 300).replace(/\/+$/, '');
    if (!URL_RE.test(url)) throw new HttpError(400, 'err.proxmoxUrl');
    const tokenId = line(input.token_id, 200);
    // Proxmox: token ID user@realm!name; other hypervisors: the user name of a read-only account (DOMAIN\\user, user@domain …)
    if (ACCOUNT_KINDS.includes(kind) ? !tokenId || /[\x00-\x1f]/.test(tokenId) : !PVE_TOKEN.test(tokenId)) throw new HttpError(400, ACCOUNT_KINDS.includes(kind) ? 'err.virtUser' : 'err.proxmoxToken');
    const ca = str(input.ca, 20000).trim();
    if (ca) { try { new crypto.X509Certificate(ca); } catch { throw new HttpError(400, 'err.adCa'); } }
    let secret = old?.secret || '';
    if (typeof input.secret === 'string' && input.secret.trim()) {
      const plain = input.secret.trim().slice(0, 200);
      // Proxmox puts the token secret into the Authorization header as it is: only visible ASCII can go there
      if (!ACCOUNT_KINDS.includes(kind) && !/^[\x21-\x7e]+$/.test(plain)) throw new HttpError(400, 'err.proxmoxSecret');
      secret = encrypt(plain);
    }
    // The stored token or password only goes to the address it was entered for (see keepSecret in monitor/index.js)
    else if (secret && old && hostPort(old.url) !== hostPort(url)) throw new HttpError(400, 'err.passwordAgain');
    if (!secret) throw new HttpError(400, ACCOUNT_KINDS.includes(kind) ? 'err.virtUser' : 'err.proxmoxToken');
    return { name, kind, url, token_id: tokenId, secret, verify: input.verify === false ? 0 : 1, ca, options: '{}' };
  }

  /**
   * Proxmox VE: the entered node first; does it not answer, the other nodes of the cluster one after the other (their
   * addresses and certificates come from the cluster itself, refreshed every 6 hours through the node that answers).
   */
  async function readPveCluster(h) {
    const prevData = parse(h.data, {});
    let data = null; let via = null; let first = null;
    let answering = withSecret(h);
    try {
      data = await readPve(answering);
    } catch (e) {
      first = e;
      for (const alt of fallbackHosts(h, prevData.cluster)) {
        try { answering = withSecret(alt); data = await readPve(answering); via = { node: alt.viaNode, url: alt.url, error: String(e.message).slice(0, 200) }; break; } catch { /* the next one */ }
      }
      if (!data) throw first;
      log.warn(`Proxmox ${h.name}: ${h.url} does not answer (${e.message}) - read through node ${via.node}`);
    }
    let cluster = Array.isArray(prevData.cluster) ? prevData.cluster : null;
    const age = Date.now() - Date.parse(prevData.clusterAt || 0);
    let clusterAt = prevData.clusterAt || null;
    if (!cluster || !(age < 6 * 3600 * 1000)) {
      try { cluster = await readClusterNodes(answering, cluster || []); clusterAt = new Date().toISOString(); } catch (e) { log.debug(`Proxmox ${h.name}: cluster nodes: ${e.message}`); }
    }
    return { ...data, via, cluster, clusterAt };
  }

  async function poll(id) {
    const h = rowOf(id);
    if (!h) throw new HttpError(404, 'err.notFound');
    const at = new Date().toISOString();
    // A host that sends on its own is not asked: only check whether its nodes still report
    if (PUSH_KINDS.includes(h.kind)) return checkPush(h);
    try {
      const data = h.kind === 'pbs' ? await readPbs(withSecret(h)) : h.kind === 'redfish' ? await readRedfish(withSecret(h)) : h.kind === 'veeam' ? await readVeeam(withSecret(h)) : h.kind === 'truenas' ? await readTrueNas(withSecret(h)) : h.kind === 'ceph' ? await readCeph(withSecret(h)) : NET_READERS[h.kind] ? await NET_READERS[h.kind](withSecret(h)) : FW_READERS[h.kind] ? await FW_READERS[h.kind](withSecret(h))
        : READERS[h.kind] ? await READERS[h.kind](withSecret(h)) : CLOUD_READERS[h.kind] ? await CLOUD_READERS[h.kind](withSecret(h), parse(h.data, {})) : await readPveCluster(h);
      if (data.netdevices) syncNetDevices(data);
      if (data.kind === 'redfish') syncRedfish(data);
      // the port forwards have a table of their own: what is new there is reported
      const { forwards } = data; delete data.forwards;
      db.prepare("UPDATE proxmox_hosts SET last_at=?, last_ok=1, last_error='', data=? WHERE id=?").run(at, JSON.stringify(data), id);
      if (forwards) {
        takeFirewallForwards(db, id, forwards, at);
        if (channels) await tellFirewallForwards(db, channels, id).catch((e) => log.warn(`Firewall ${h.name}: ${e.message}`));
      }
    } catch (e) {
      db.prepare('UPDATE proxmox_hosts SET last_at=?, last_ok=0, last_error=? WHERE id=?').run(at, String(e.message).slice(0, 300), id);
    }
    // the server behind a management chip is only known after a read; a device scanned later is found then too
    try { autoLink(id); } catch (e) { log.debug(`Connection ${id}: no device found: ${e.message}`); }
    return shape(rowOf(id));
  }

  /**
   * Devices of a network controller → inventory (by MAC): model, serial number, firmware, manufacturer and type from
   * the controller - the same rules as for SNMP (empty or still as reported → filled/kept current; exchanged → new).
   * Marks each controller device with its inventory id, so the page shows what is not in the inventory yet.
   */
  function syncNetDevices(data) {
    const vendor = { unifi: 'Ubiquiti', omada: 'TP-Link', mikrotik: 'MikroTik' }[data.kind];
    for (const x of data.netdevices) {
      const dev = x.mac ? db.prepare('SELECT id FROM devices WHERE mac=?').get(x.mac) : null;
      x.deviceId = dev?.id || null;
      if (dev) fillDevice(db, dev.id, { serial: x.serial, model: x.model, os: x.firmware, vendor, type: x.type }, 'controller');
    }
  }

  /**
   * The server behind a management chip → its inventory entry: found by the MAC addresses of its network cards (as the
   * scan saw them) or by its serial number; manufacturer, model and serial number by the usual rules.
   */
  function syncRedfish(data) {
    const serial = labelSerial(data);
    let dev = null;
    for (const mac of data.macs || []) { dev = db.prepare('SELECT id FROM devices WHERE mac=?').get(mac); if (dev) break; }
    if (!dev && serial) dev = db.prepare('SELECT id FROM devices WHERE serial=? COLLATE NOCASE').get(serial);
    data.deviceId = dev?.id || null;
    if (dev) fillDevice(db, dev.id, { serial, model: data.model, vendor: data.vendor, type: 'server' }, 'redfish');
  }

  /**
   * The device a connection reads, when nobody chose one: the server behind a management chip (found by MAC or serial
   * number), else the device whose address or name is the address entered (one only - two candidates: none); a host
   * that sends by script: the device named like its single node. Cloud accounts and Microsoft 365 have none.
   */
  function deviceFor(h) {
    if (CLOUD_KINDS.includes(h.kind)) return null;
    const data = parse(h.data, {});
    if (h.kind === 'redfish') return data.deviceId && db.prepare('SELECT 1 FROM devices WHERE id=?').get(data.deviceId) ? data.deviceId : null;
    let host = '';
    if (h.url) { try { host = new URL(h.url).hostname.toLowerCase().replace(/^\[|\]$/g, ''); } catch { host = ''; } }
    else if (PUSH_KINDS.includes(h.kind) && (data.nodes || []).length === 1) host = String(data.nodes[0].name || '').toLowerCase();
    if (!host) return null;
    // the same name also short or long ("pve01" and "pve01.firma.local"), compared as text (no LIKE: "_" is a name character)
    const found = db.prepare(`SELECT id FROM devices WHERE ip = :h OR lower(hostname) = :h OR lower(name) = :h
      OR substr(lower(hostname), 1, length(:h) + 1) = :h || '.'
      OR (hostname <> '' AND substr(:h, 1, length(hostname) + 1) = lower(hostname) || '.')
      OR (name <> '' AND substr(:h, 1, length(name) + 1) = lower(name) || '.') LIMIT 2`).all({ h: host });
    return found.length === 1 ? found[0].id : null;
  }
  /** Links a connection to its device unless someone chose (also "none"); returns whether it changed */
  function autoLink(id) {
    const h = rowOf(id);
    if (!h || h.device_manual || h.device_id) return false;
    const dev = deviceFor(h);
    if (!dev) return false;
    db.prepare('UPDATE proxmox_hosts SET device_id=? WHERE id=? AND device_manual=0 AND device_id IS NULL').run(dev, id);
    return true;
  }
  /** Someone chooses the device of a connection (null: none - then it stays without, also when one would fit) */
  function setDevice(id, deviceId) {
    if (!rowOf(id)) throw new HttpError(404, 'err.notFound');
    const dev = deviceId === null || deviceId === undefined || deviceId === '' ? null : Number(deviceId);
    if (dev !== null && !(Number.isInteger(dev) && db.prepare('SELECT 1 FROM devices WHERE id=?').get(dev))) throw new HttpError(400, 'err.notFound');
    db.prepare('UPDATE proxmox_hosts SET device_id=?, device_manual=1 WHERE id=?').run(dev, id);
    return shape(rowOf(id));
  }
  /** The connections of a device, and the controllers that manage it (a switch or access point of a UniFi …) */
  function ofDevice(deviceId) {
    const own = db.prepare('SELECT * FROM proxmox_hosts WHERE device_id=? ORDER BY name').all(deviceId).map(shape);
    const managedBy = db.prepare(`SELECT DISTINCT h.id, h.name, h.kind FROM proxmox_hosts h, json_each(CASE WHEN json_valid(h.data) THEN h.data ELSE '{}' END, '$.netdevices') x
      WHERE json_extract(x.value, '$.deviceId') = ? ORDER BY h.name`).all(deviceId);
    return { own, managedBy };
  }

  /** after the update that brought devices to connections (and at each start): each one to the device it reads */
  function linkAll() { let n = 0; for (const { id } of db.prepare('SELECT id FROM proxmox_hosts WHERE device_id IS NULL AND device_manual=0').all()) if (autoLink(id)) n++; return n; }

  /** The hardware of the server of a device, when a management chip reports it */
  function hardwareOf(deviceId) {
    const h = db.prepare("SELECT id, name, url, last_at, last_ok, last_error, data FROM proxmox_hosts WHERE kind='redfish' AND json_extract(data, '$.deviceId')=?").get(deviceId);
    return h ? { id: h.id, name: h.name, url: h.url, last_at: h.last_at, last_ok: !!h.last_ok, last_error: h.last_error, data: parse(h.data, {}) } : null;
  }

  /** Push hosts: nodes silent for 15 minutes count as offline; without any node that reports the host has an error */
  function checkPush(h) {
    const data = markStale(parse(h.data, {}), 15);
    const live = (data.nodes || []).filter((n) => !n.stale);
    const ok = live.length > 0;
    const error = ok ? '' : (data.nodes || []).length ? 'no data from the host script for more than 15 minutes - is the scheduled task running?' : 'waiting for the first data from the host script';
    db.prepare('UPDATE proxmox_hosts SET last_ok=?, last_error=?, data=? WHERE id=?').run(ok ? 1 : 0, error, JSON.stringify(data), h.id);
    return shape(rowOf(h.id));
  }

  /** Data a host script sends (Bearer token of this host) */
  function push(id, token, body, trust = '') {
    const h = rowOf(id);
    if (!h || !PUSH_KINDS.includes(h.kind) || !pushTokenOk(h.secret, token)) throw new HttpError(401, 'err.unauthorized');
    let incoming;
    try { incoming = cleanPush(body); } catch (e) { throw new HttpError(400, 'err.badRequest', e.message); }
    const at = new Date().toISOString();
    const data = mergePush(h.kind, parse(h.data, {}), incoming, at);
    // trust: the keys of the HTTPS certificate the script holds (trust.js) - for switching to a prepared certificate
    db.prepare("UPDATE proxmox_hosts SET last_at=?, last_ok=1, last_error='', data=?, trust=? WHERE id=?").run(at, JSON.stringify(data), trust, id);
    return { ok: true, nodes: incoming.nodes.length, guests: incoming.guests.length, trust: trustAnswer(trustedKeys(), h.kind === 'hyperv' ? 'win' : 'pin') };
  }

  /** New token for a push host and the script with it (the token is shown only now) */
  function newToken(id, { server, pin }) {
    const h = rowOf(id);
    if (!h || !PUSH_KINDS.includes(h.kind)) throw new HttpError(404, 'err.notFound');
    const base = serverBase(server);
    const t = newPushToken();
    db.prepare('UPDATE proxmox_hosts SET secret=? WHERE id=?').run(t.stored, id);
    return { token: t.token, ...pushScript(h.kind, { server: base, id, token: t.token, pin }) };
  }

  async function pollAll() {
    if (polling) return;
    polling = true;
    try {
      const every = POLL_EVERY_MS;
      for (const h of db.prepare('SELECT id, kind, last_at FROM proxmox_hosts').all()) {
        // A negative age means the clock was set back: then it is due, not hours later
        const age = h.last_at ? Date.now() - Date.parse(h.last_at) : Infinity;
        if (!PUSH_KINDS.includes(h.kind) && age >= 0 && age < every) continue;
        await poll(h.id).catch((e) => log.warn(`Proxmox ${h.id}: ${e.message}`));
      }
    } finally { polling = false; }
  }

  /**
   * Certificate of the server for the admin to confirm: { certs, publicTrust, pem }. pem is what gets pinned - the
   * top of the chain the server sends (its own CA if it sends it, otherwise its own certificate); '' if a public CA
   * (e.g. Let's Encrypt via ACME) vouches for it anyway.
   */
  async function fetchCert(rawUrl) {
    const url = line(rawUrl, 300).replace(/\/+$/, '');
    if (!URL_RE.test(url)) throw new HttpError(400, 'err.proxmoxUrl');
    const u = new URL(url);
    let got;
    try {
      got = await fetchTlsChain({ host: u.hostname.replace(/^\[|\]$/g, ''), port: Number(u.port) || 443 });
    } catch (e) {
      if (e.code) throw new HttpError(400, 'err.proxmoxUrl');
      throw new HttpError(502, 'err.proxmoxFetch', e.message.slice(0, 200));
    }
    const publicTrust = publiclyTrusted(got.certs);
    const top = got.certs[got.certs.length - 1];
    return { certs: got.certs.map((c, i) => describe(c, { role: i === 0 && !c.ca ? 'server' : null })), publicTrust, pem: publicTrust ? '' : toPem([top]) };
  }

  return {
    fetchCert, hardwareOf, ofDevice, setDevice, autoLink,
    linkAll,
    list: () => db.prepare('SELECT * FROM proxmox_hosts ORDER BY name').all().map(shape),
    get: (id) => shape(rowOf(id)),
    create(input) {
      const v = clean(input);
      // connected from the page of a device: it belongs to that device (chosen - not changed by the address later)
      const dev = input.device_id === undefined || input.device_id === null || input.device_id === '' ? null : Number(input.device_id);
      if (dev !== null && !(Number.isInteger(dev) && db.prepare('SELECT 1 FROM devices WHERE id=?').get(dev))) throw new HttpError(400, 'err.notFound');
      const id = db.prepare('INSERT INTO proxmox_hosts(name,kind,url,token_id,secret,verify,ca,options,created_at,device_id,device_manual) VALUES(?,?,?,?,?,?,?,?,?,?,?)')
        .run(v.name, v.kind, v.url, v.token_id, v.secret, v.verify, v.ca, v.options, new Date().toISOString(), dev, dev === null ? 0 : 1).lastInsertRowid;
      if (dev === null) autoLink(id);
      return shape(rowOf(id));
    },
    update(id, input) {
      const old = rowOf(id);
      if (!old) throw new HttpError(404, 'err.notFound');
      const v = clean(input, old);
      if (PUSH_KINDS.includes(v.kind)) { db.prepare('UPDATE proxmox_hosts SET name=? WHERE id=?').run(v.name, id); return shape(rowOf(id)); }
      db.prepare('UPDATE proxmox_hosts SET name=?, kind=?, url=?, token_id=?, secret=?, verify=?, ca=?, options=?, last_at=NULL WHERE id=?').run(v.name, v.kind, v.url, v.token_id, v.secret, v.verify, v.ca, v.options, id);
      // another firewall: its forwards are not "new" ones of the one before
      if (hostPort(old.url) !== hostPort(v.url)) {
        db.prepare('DELETE FROM firewall_forwards WHERE host_id=?').run(id);
        db.prepare('UPDATE proxmox_hosts SET forwards_at=NULL WHERE id=?').run(id);
      }
      return shape(rowOf(id));
    },
    push,
    newToken,
    remove(id) {
      if (db.prepare("SELECT 1 FROM monitors WHERE type='proxmox' AND json_extract(options,'$.host')=?").get(id)) throw new HttpError(409, 'err.proxmoxInUse');
      if (!db.prepare('DELETE FROM proxmox_hosts WHERE id=?').run(id).changes) throw new HttpError(404, 'err.notFound');
    },
    poll,
    setForwardsNotify: (id, on) => FW_KINDS.includes(rowOf(id)?.kind) && setFirewallNotify(db, id, on),
    pollAll,
    metrics: (id) => proxmoxMetrics(shape(rowOf(id))?.data),
    start() { try { const n = linkAll(); if (n) log.info(`Connections: ${n} linked to their device`); } catch (e) { log.warn(`Connections: ${e.message}`); } if (!timer) { timer = setInterval(() => pollAll().catch(() => {}), 60 * 1000); timer.unref(); setTimeout(() => pollAll().catch(() => {}), 30 * 1000).unref(); } },
    stop() { clearInterval(timer); timer = null; },
  };
}
