// REST API of the web interface.
import { searchAll } from '../search.js';
import { parseV3, v3FromForm, communitiesFromForm, snmpCredentials } from '../snmpcreds.js';
import { createDeviceSnmp } from '../devicesnmp.js';
import { createPrivacy } from '../privacy.js';
import { ACCESS_METRICS } from '../internetline.js';
import { matchHosts, moreMacs } from '../boxhosts.js';
import { ACCESS_PICKS } from '../monitor/autowatch.js';
import { snmpSystem } from '../scan/probes.js';
import net from 'node:net';
import express from 'express';
import { SCRIPT_KINDS, uninstallScript } from '../hostscripts.js';
import os from 'node:os';
import { config } from '../config.js';
import { HttpError, line, str, int, ids, oneOf } from '../lib/http.js';
import { safeEqual } from '../lib/crypto.js';
import { requireAuth, requireRole, can, twoFactorRequiredFor, twoFactorGate } from '../auth/session.js';
import { localInterfaces, defaultGateways, parseCidr, cidrContains, scanTargetAllowed } from '../lib/net.js';
import { assertTargetsAllowed } from '../lib/targetguard.js';
import { pingAvailable } from '../scan/probes.js';
import { TYPES } from '../scan/classify.js';
import { validTime } from '../scan/nightly.js';
import { plainName, DEFAULT_FILTER } from '../auth/directory.js';
import { otpauthUri, qrSvg } from '../auth/totp.js';
import { scopeOf, inScope, deviceInScope, requireUnscoped } from '../auth/scope.js';
import { buildTopology } from '../topology.js';
import { metricsFor } from '../monitor/sensors.js';
import { mergeDuplicates } from '../monitor/dedupe.js';
import { SERVICE_NAMES, GENTLE_PORTS } from '../scan/ports.js';
import { toCsv } from '../inventory.js';
import { t } from '../i18n.js';
import { log } from '../lib/log.js';
import { scriptPin } from '../tls.js';
import { trustIds, knows, originOf } from '../trust.js';

const parse = (s, def = {}) => { try { return JSON.parse(s); } catch { return def; } };

export function createApi(ctx) {
  const { db, users, sessions, limiter, settings, inventory, locations, scanner, mailer, tls, setup } = ctx;
  const r = express.Router();
  const editor = requireRole('editor');
  const admin = requireRole('admin');
  const who = (req) => req.user?.username || '';
  const audit = (req, action, detail = '') => {
    db.prepare('INSERT INTO audit(at,user,action,detail) VALUES(?,?,?,?)').run(new Date().toISOString(), who(req), action, String(detail).slice(0, 500));
  };
  // The user for the browser, with the location limit (null = all locations)
  // serverPages: events, virtualisation, controllers, server hardware, cloud - editors without a location limit
  // (those pages belong to no location; the server refuses them to limited users)
  const userOut = (u) => { const sc = scopeOf(db, u); return { ...publicUser(u), locations: sc ? [...sc] : null, serverPages: can(u, 'editor') && !sc }; };
  const idParam = (req) => {
    const n = int(req.params.id);
    if (!n || n < 1) throw new HttpError(404, 'err.notFound');
    return n;
  };

  // --- Public ---------------------------------------------------------------------------------------------

  r.get('/bootstrap', (req, res) => {
    res.json({
      setupRequired: users.count() === 0,
      version: config.version,
      title: settings.get('general.title'),
      sourceUrl: config.sourceUrl,
      user: req.user ? userOut(req.user) : null,
      // a newer version (only known when an administrator lets WhatsOnMyNet ask) - for administrators only
      update: req.user && can(req.user, 'admin') ? ctx.updateCheck.hint() : null,
    });
  });

  r.post('/setup', (req, res) => {
    if (users.count() > 0 || !setup.token) throw new HttpError(409, 'err.setupDone');
    limiter.check(req.ip, '_setup');
    if (!safeEqual(String(req.body.code || '').trim(), setup.token)) {
      limiter.fail(req.ip, '_setup');
      throw new HttpError(403, 'err.setupCode');
    }
    const u = users.create({ ...req.body, role: 'admin' });
    setup.token = null;
    if (req.body.title) settings.set('general.title', line(req.body.title, 60) || 'WhatsOnMyNet');
    sessions.create(req, res, u.id);
    req.user = u;
    audit(req, 'setup', `admin ${u.username}`);
    log.info(`Initial setup completed - administrator "${u.username}" created`);
    res.json({ user: userOut(u) });
  });

  r.post('/login', async (req, res) => {
    const name = line(req.body.username, 64);
    const password = str(req.body.password, 1024);
    // One counter per account, whatever way the name is written (FIRMA\carol, OTHER\carol, carol@firma.de, Carol)
    const key = plainName(name).toLowerCase().replace(/@.*$/, '');
    limiter.check(req.ip, key);
    let u = users.authenticate(name, password);
    let counted = false;
    // Active Directory: only for names that are not a local account (a local admin can never be taken over)
    if (!u && ctx.directory.enabled() && users.sourceOf(plainName(name)) !== 'local' && users.sourceOf(name) !== 'local') {
      // Counted before asking the directory: many requests at the same time must not all get past the limit
      // while the domain controller is still answering the first one
      limiter.fail(req.ip, key);
      counted = true;
      try {
        const info = await ctx.directory.verify(name, password);
        if (!info.role) {
          // To the outside like a wrong password: otherwise the sign-in page would tell whether an AD password is right
          log.warn(`Directory sign-in of "${name}" refused: in none of the WhatsOnMyNet groups`);
          throw new HttpError(401, 'err.login');
        }
        u = users.upsertDirectory(info);
        if (u) db.prepare('INSERT INTO audit(at,user,action,detail) VALUES(?,?,?,?)').run(new Date().toISOString(), u.username, 'login.ad', `role ${u.role}`);
      } catch (e) {
        // 401 = unknown user or wrong password → normal failed sign-in below; other errors without details
        // (addresses, certificate texts of the domain controller are for the log, not for whoever opens the page)
        if (e.status !== 401) {
          log.warn(`Directory sign-in failed: ${e.detail || e.message}`);
          throw new HttpError(e.status || 502, e.status ? e.code : 'err.internal');
        }
      }
    }
    if (!u) {
      if (!counted) limiter.fail(req.ip, key);
      log.warn(`Failed sign-in for "${name}" from ${req.ip}`);
      throw new HttpError(401, 'err.login');
    }
    if (counted) limiter.undo(req.ip);
    // Second factor: the browser sends name + password again together with the code
    if (u.source === 'local' && u.totp_enabled) {
      const code = str(req.body.code, 40).trim();
      if (!code) throw new HttpError(401, 'err.totpRequired');
      if (!users.checkSecondFactor(u.id, code)) {
        limiter.fail(req.ip, key);
        log.warn(`Wrong second factor for "${name}" from ${req.ip}`);
        throw new HttpError(401, 'err.totpWrong');
      }
    }
    limiter.success(req.ip, key);
    sessions.create(req, res, u.id);
    res.json({ user: userOut(u) });
  });

  /**
   * The servers a script or agent should send to, the one in charge first: this one (by the address it used) and the
   * other of a master/standby pair. '' when this one is not in charge or the address it used is unusual.
   */
  const serversFor = (req) => {
    if (ctx.failover && !ctx.failover.inCharge()) return '';
    const self = originOf(req);
    if (!self) return '';
    return [...new Set([self, ...(ctx.failover?.peers() || []).map((x) => x.address)])].slice(0, 3).join(',');
  };
  // --- Scan agents (own token, no session) -----------------------------------------------------------------
  // Windows/Linux machines with the host script (key of the device or the shared key, no session)
  r.post('/hosts/push', (req, res) => {
    const m = /^Bearer\s+(\S{20,200})$/.exec(String(req.get('authorization') || ''));
    if (!m) throw new HttpError(401, 'err.unauthorized');
    res.json({ ...ctx.hosts.push(m[1], req.body, req.ip, trustIds(req.get('x-womn-trust'))), servers: serversFor(req) });
  });
  // Self-update of a machine script: the template of its newer version (its key; the answer to its report named it)
  r.get('/hosts/script', (req, res) => {
    const m = /^Bearer\s+(\S{20,200})$/.exec(String(req.get('authorization') || ''));
    if (!m) throw new HttpError(401, 'err.unauthorized');
    const tpl = ctx.hosts.template(m[1]);
    res.set('Content-Type', 'text/plain; charset=utf-8').set('Cache-Control', 'no-store').set('X-WOMN-Script-Version', tpl.version).set('X-WOMN-Script-Sha256', tpl.sha256);
    res.send(tpl.bytes);
  });
  // Hyper-V / KVM hosts send their data themselves (token of the host, no session)
  r.post('/proxmox/:id/push', (req, res) => {
    const m = /^Bearer\s+(\S{20,200})$/.exec(String(req.get('authorization') || ''));
    if (!m) throw new HttpError(401, 'err.unauthorized');
    const id = int(req.params.id);
    if (!id || id < 1) throw new HttpError(401, 'err.unauthorized');
    res.json({ ...ctx.proxmox.push(id, m[1], req.body, trustIds(req.get('x-womn-trust'))), servers: serversFor(req) });
  });
  r.get('/agent/poll', (req, res) => {
    // a standby that has not taken over hands out no jobs (the agent asks the master, or tries again)
    if (ctx.failover && !ctx.failover.inCharge()) throw new HttpError(409, 'err.foStandby');
    const servers = serversFor(req);
    res.json({ ...ctx.agents.poll(ctx.agents.authenticate(req), trustIds(req.get('x-womn-trust'))), servers: servers ? servers.split(',') : [] });
  });
  r.post('/agent/results', express.json({ limit: '16mb' }), async (req, res) => {
    const agent = ctx.agents.authenticate(req);
    const out = ctx.agents.report(agent, req.body || {});
    log.info(`Scan agent ${agent.name}: ${out.accepted} device(s)${out.rejected ? `, ${out.rejected} outside its subnets refused` : ''}`);
    await scanner.runFinishedHooks({ id: out.scanId, kind: req.body?.kind === 'light' ? 'light' : 'network', status: 'done' });
    res.json(out);
  });

  r.post('/logout', (req, res) => {
    sessions.destroy(req, res);
    res.json({ ok: true });
  });

  // --- Signed in ------------------------------------------------------------------------------------------
  r.use(requireAuth);
  // Admin setting: local administrators must use two-factor sign-in - until set up only the own account works
  // (the same gate guards the failover routes, see routes/failover.js)
  const twoFactorRequired = (u) => twoFactorRequiredFor(settings, u);
  r.use(twoFactorGate(settings));
  // Location limit of the user (null = everything); also used by the monitoring routes
  r.use((req, _res, next) => { req.scope = scopeOf(db, req.user); next(); });
  const visible = (req, deviceId) => deviceInScope(db, req.scope, deviceId);
  const seeDeviceId = (req, deviceId) => !req.scope || (deviceId && inScope(req.scope, db.prepare('SELECT location_id FROM devices WHERE id=?').get(deviceId)?.location_id));

  r.get('/me', (req, res) => res.json(userOut(req.user)));

  // Two-factor sign-in of the own account (local accounts)
  r.get('/me/2fa', (req, res) => res.json({ enabled: !!req.user.totp_enabled, available: req.user.source === 'local', recoveryLeft: users.recoveryLeft(req.user.id),
    required: twoFactorRequired(req.user) }));
  r.post('/me/2fa/setup', async (req, res) => {
    const secret = users.startTotp(req.user.id);
    const uri = otpauthUri(secret, req.user.username, settings.get('general.title') || 'WhatsOnMyNet');
    res.json({ secret, uri, svg: await qrSvg(uri) });
  });
  // Switching on, off or new recovery codes: password (and, if on, a code) again
  const recheck = (req) => {
    limiter.check(req.ip, req.user.username);
    if (!users.authenticate(req.user.username, str(req.body.password, 1024))) { limiter.fail(req.ip, req.user.username); throw new HttpError(400, 'err.passwordWrong'); }
    if (req.user.totp_enabled && !users.checkSecondFactor(req.user.id, str(req.body.code, 40))) { limiter.fail(req.ip, req.user.username); throw new HttpError(400, 'err.totpWrong'); }
  };
  r.post('/me/2fa/enable', (req, res) => {
    // a stolen session alone must not put an own authenticator on the account (and lock the owner out)
    recheck(req);
    limiter.check(req.ip, `2fa:${req.user.username}`);
    try {
      const codes = users.enableTotp(req.user.id, str(req.body.code, 20));
      // from now on a sign-in needs the second factor: sessions elsewhere (signed in without it) end, this one stays
      sessions.destroyAllForUser(req.user.id, req.sessionId);
      audit(req, '2fa.enable');
      res.json({ recoveryCodes: codes });
    } catch (e) { limiter.fail(req.ip, `2fa:${req.user.username}`); throw e; }
  });
  r.post('/me/2fa/disable', (req, res) => {
    recheck(req);
    if (twoFactorRequired(req.user)) throw new HttpError(400, 'err.totpRequiredByAdmin');
    users.disableTotp(req.user.id);
    audit(req, '2fa.disable');
    res.json({ ok: true });
  });
  r.post('/me/2fa/recovery', (req, res) => {
    recheck(req);
    audit(req, '2fa.recovery');
    res.json({ recoveryCodes: users.newRecoveryCodes(req.user.id) });
  });
  r.patch('/me', (req, res) => {
    // On a standby only the look of one's own account (name, mail … come from the master and would be overwritten)
    const body = ctx.failover?.readOnly() ? Object.fromEntries(Object.entries(req.body || {}).filter(([k]) => k === 'theme' || k === 'language' || k === 'guide')) : req.body;
    const u = users.update(req.user.id, body, { self: true });
    res.json(userOut(u));
  });
  r.post('/me/password', (req, res) => {
    if (req.user.source && req.user.source !== 'local') throw new HttpError(400, 'err.adPassword');
    limiter.check(req.ip, req.user.username);
    if (!users.authenticate(req.user.username, str(req.body.current, 1024))) {
      limiter.fail(req.ip, req.user.username);
      throw new HttpError(400, 'err.passwordWrong');
    }
    users.setPassword(req.user.id, req.body.password);
    sessions.destroyAllForUser(req.user.id, req.sessionId);
    audit(req, 'password.own');
    res.json({ ok: true });
  });

  r.get('/meta', (_req, res) => {
    res.json({ types: TYPES, services: SERVICE_NAMES, gentlePorts: GENTLE_PORTS, printerThreshold: Number(settings.get('printer.threshold')) || 15,
      nasThreshold: Number(settings.get('nas.threshold')) || 90, escalateMin: Number(settings.get('escalate.min')) || 0, escalateChannels: (settings.get('escalate.channels') || []).length });
  });

  // "First steps" of a new installation (administrators): what is done already, read from the data itself
  const firstSteps = (req) => {
    if (req.user.role !== 'admin' || settings.get('ui.startHidden')) return null;
    const n = (sql) => db.prepare(sql).get().n;
    return {
      location: n('SELECT COUNT(*) n FROM subnets') > 0,
      scan: n('SELECT COUNT(*) n FROM scans') > 0,
      devices: n('SELECT COUNT(*) n FROM devices') > 0,
      channel: n('SELECT COUNT(*) n FROM channels WHERE enabled=1') > 0,
      monitor: n('SELECT COUNT(*) n FROM monitors') > 0,
      // only for own accounts (a directory account signs in with its own rules)
      totp: req.user.source === 'local' ? !!req.user.totp_enabled : null,
    };
  };
  r.put('/settings/start', admin, (req, res) => {
    settings.set('ui.startHidden', !!req.body.hidden);
    res.json({ hidden: settings.get('ui.startHidden') });
  });
  // Plugins of the host script (administrators only: they run with the rights of the host script on the machines)
  r.get('/plugins', admin, (_req, res) => res.json(ctx.plugins.list()));
  r.get('/plugins/choices', admin, (_req, res) => res.json(ctx.plugins.choices()));
  r.get('/plugins/:id', admin, (req, res) => res.json(ctx.plugins.get(int(req.params.id))));
  r.post('/plugins', admin, (req, res) => {
    const p = ctx.plugins.create(req.body, req.user.username);
    audit(req, 'plugin.create', `${p.name} (${p.os})`);
    res.status(201).json(p);
  });
  r.put('/plugins/:id', admin, (req, res) => {
    const p = ctx.plugins.update(int(req.params.id), req.body, req.user.username);
    audit(req, 'plugin.update', `${p.name} v${p.version}`);
    res.json(p);
  });
  r.delete('/plugins/:id', admin, (req, res) => {
    const p = ctx.plugins.get(int(req.params.id));
    ctx.plugins.remove(p.id);
    audit(req, 'plugin.delete', p.name);
    res.json({ ok: true });
  });
  r.get('/plugins/:id/download', admin, (req, res) => {
    const f = ctx.plugins.download(int(req.params.id));
    audit(req, 'plugin.download', f.file);
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="${f.file}"`);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-SHA256', f.sha);
    res.send(f.bytes);
  });
  // The tiles at the top of the inventory: how many devices (and how many with problems), and the kind and state of
  // each connection (an administrator's page counts the problems of connections from their data, like their list) - for those who see the connections at all (editors without a limit to locations)
  r.get('/inventory/overview', (req, res) => {
    if (!userOut(req.user).serverPages) throw new HttpError(403, 'err.forbidden');
    // "with problems" as the chip of the inventory list counts it: a monitor down or not seen in the newest scan -
    // not while in a maintenance window
    const mon = ctx.monitoring.deviceStatus();
    const maint = ctx.monitoring.deviceMaintenance();
    const bad = new Set([...Object.keys(mon).filter((id) => mon[id] === 'down'), ...inventory.missingIds().map(String)].filter((id) => !maint[id]));
    res.json({ devices: db.prepare('SELECT COUNT(*) FROM devices').pluck().get(), devicesBad: bad.size,
      connections: ctx.proxmox.list().map((x) => ({ kind: x.kind, last_at: x.last_at, last_ok: x.last_ok })) });
  });
  // Search over everything (Ctrl+K): only what this user may see
  r.get('/search', (req, res) => res.json(searchAll(db, str(req.query.q, 100), { user: req.user, scope: req.scope, shownStatus: ctx.monitoring.shownStatus })));
  r.get('/dashboard', (req, res) => {
    // Limited users: only monitors of their devices
    const mon = ctx.monitoring.summary(req.scope ? (m) => seeDeviceId(req, m.device_id) : null);
    const quiet = new Set(Object.keys(ctx.monitoring.deviceMaintenance()).map(Number));
    res.json({ ...inventory.stats({ allowed: req.scope, quiet, scanVisible: (s) => scanVisible(req, s) }), monitoring: mon, start: firstSteps(req),
      printersLow: ctx.printers.low().filter((x) => seeDeviceId(req, x.deviceId)),
      nasProblems: ctx.snmpDevices.problems().filter((x) => seeDeviceId(req, x.deviceId)),
      // machine scripts older than the current one (only for admins: they hand them out)
      // (the counts only - the list with the reasons is on the settings page)
      scripts: req.user.role === 'admin' ? (({ outdated, action, selfUpdate }) => ({ outdated, action, selfUpdate }))(ctx.hosts.scripts(req.scope ? (id) => seeDeviceId(req, id) : null)) : null });
  });

  r.get('/network', async (_req, res) => {
    const ifaces = localInterfaces();
    res.json({
      hostname: os.hostname(),
      interfaces: ifaces,
      gateways: defaultGateways(),
      pingAvailable: await pingAvailable(),
      // Without host networking Docker only shows its own bridge - then MAC addresses cannot be seen
      hostNetwork: ifaces.some((i) => !i.virtual),
      // the nightly scan: off until an administrator switches it on - the scan page says so
      nightly: { enabled: !!settings.get('lightscan.enabled'), time: settings.get('lightscan.time') },
      suggestions: [...new Set(ifaces.filter((i) => !i.virtual && i.prefix >= 20).map((i) => i.cidr))],
    });
  });

  // Devices
  r.get('/devices', (req, res) => {
    const mon = ctx.monitoring.deviceStatus();
    const maint = ctx.monitoring.deviceMaintenance();
    res.json(inventory.list({ q: str(req.query.q, 100), type: str(req.query.type, 30), location: str(req.query.location, 12), tag: str(req.query.tag, 60), allowed: req.scope })
      .map((d) => ({ ...d, monitor: mon[d.id] || null, maint: maint[d.id] || null })));
  });
  r.get('/devices/suggestions', (req, res) => res.json(inventory.suggestions(req.scope)));
  r.post('/devices/bulk', editor, (req, res) => {
    const list = ids(req.body.ids, 2000).filter((id) => seeDeviceId(req, id));
    if (req.body.set !== undefined && (!req.body.set || typeof req.body.set !== 'object' || Array.isArray(req.body.set))) throw new HttpError(400, 'err.badRequest');
    if (req.scope && req.body.set && 'location_id' in req.body.set && !inScope(req.scope, req.body.set.location_id)) throw new HttpError(403, 'err.scope', undefined, 'location_id');
    const n = inventory.bulkUpdate(list, { set: req.body.set, tagsAdd: req.body.tagsAdd, tagsRemove: req.body.tagsRemove }, who(req));
    if (n) audit(req, 'device.bulkUpdate', `${n} device(s): ${Object.keys(req.body.set || {}).join(', ')}`);
    res.json({ updated: n });
  });
  r.post('/devices/bulk-delete', editor, (req, res) => {
    const n = inventory.bulkRemove(ids(req.body.ids, 2000).filter((id) => seeDeviceId(req, id)));
    if (n) audit(req, 'device.bulkDelete', `${n} device(s)`);
    res.json({ deleted: n });
  });
  r.get('/devices/export.csv', (req, res) => {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="whatsonmynet-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.send(toCsv(inventory.list({ q: str(req.query.q, 100), type: str(req.query.type, 30), location: str(req.query.location, 12), allowed: req.scope })));
  });
  r.get('/devices/export.json', (req, res) => {
    res.setHeader('Content-Disposition', `attachment; filename="whatsonmynet-${new Date().toISOString().slice(0, 10)}.json"`);
    res.json({ exported: new Date().toISOString(), version: config.version,
      devices: inventory.list({ allowed: req.scope }).map((d) => ({ ...d, facts: inventory.get(d.id)?.facts })) });
  });
  // Probably one device twice (same host name): a tip in the inventory, merged on request
  r.get('/devices/duplicates', (req, res) => {
    res.json({ list: inventory.duplicates().filter((p) => seeDeviceId(req, p.keep.id) && seeDeviceId(req, p.drop.id)) });
  });
  r.post('/devices/:id/merge', editor, (req, res) => {
    const keepId = idParam(req);
    const dropId = int(String(req.body.from ?? ''));
    if (!dropId) throw new HttpError(400, 'err.badRequest');
    visible(req, keepId); visible(req, dropId);
    const name = inventory.get(dropId)?.name;
    const d = inventory.merge(keepId, dropId, who(req));
    // its monitors/sensors may watch the same things as the kept ones now
    const merged = mergeDuplicates(db, { deviceId: keepId });
    audit(req, 'device.merge', `${name} → ${d.name}${merged.length ? ` (${merged.reduce((n, g) => n + g.removed.length, 0)} duplicate monitor(s) merged)` : ''}`);
    res.json({ device: d, monitorsMerged: merged.reduce((n, g) => n + g.removed.length, 0) });
  });
  // The SNMP access of one device (as those of the settings: administrators only; stored encrypted, never sent back)
  const deviceSnmp = createDeviceSnmp({ db, settings });
  r.put('/devices/:id/snmp-access', admin, (req, res) => {
    const id = idParam(req);
    const out = deviceSnmp.set(id, req.body);
    audit(req, 'device.snmpAccess', `${db.prepare('SELECT name FROM devices WHERE id=?').get(id).name} · ${out.mode}`);
    res.json(out);
  });
  // Does the device answer to the access as typed (or, without its own, to those of the settings)? Stores nothing.
  r.post('/devices/:id/snmp-access/test', admin, async (req, res) => {
    const d = db.prepare('SELECT id, name, ip FROM devices WHERE id=?').get(idParam(req));
    if (!d) throw new HttpError(404, 'err.notFound');
    if (!d.ip) throw new HttpError(400, 'err.noIp');
    const s = await snmpSystem(d.ip, deviceSnmp.toTest(d.id, req.body), 2000);
    audit(req, 'device.snmpTest', d.name);
    res.json(s ? { ok: true, access: s.access, version: s.version, name: s.name || '', descr: String(s.descr || '').slice(0, 160) } : { ok: false });
  });
  // The internet line of a FRITZ!Box (UPnP, without a password): on - only when the box answers - or off with its sensors
  r.put('/devices/:id/internet-line', editor, async (req, res) => {
    const id = idParam(req);
    visible(req, id);
    const d = db.prepare('SELECT id, name, ip FROM devices WHERE id=?').get(id);
    if (!d) throw new HttpError(404, 'err.notFound');
    const on = req.body.on === true;
    if (on) {
      if (d.ip) await assertTargetsAllowed(db, req.user, [d.ip], { snmp: true });
      const line = await ctx.internetLine.enable(id);
      const sensors = await ctx.autoWatch.forLine(id, req.user.language);
      audit(req, 'device.internetLine', `${d.name} · on`);
      return res.json({ line, sensors });
    }
    ctx.internetLine.disable(id);
    const gone = db.prepare("SELECT id FROM monitors WHERE type='sensor' AND device_id=? AND json_extract(options,'$.metric') GLOB 'line[A-Z]*'").pluck().all(id);
    for (const m of gone) ctx.monitoring.remove(m);
    audit(req, 'device.internetLine', `${d.name} · off${gone.length ? ` (${gone.length} sensor(s) removed)` : ''}`);
    return res.json({ line: null, sensors: -gone.length });
  });
  r.post('/devices/:id/internet-line/poll', editor, async (req, res) => {
    const id = idParam(req);
    visible(req, id);
    if (!ctx.internetLine.of(id)) throw new HttpError(404, 'err.notFound');
    await assertTargetsAllowed(db, req.user, [db.prepare('SELECT ip FROM devices WHERE id=?').pluck().get(id)].filter(Boolean), { snmp: true });
    const line = await ctx.internetLine.poll(id);
    await ctx.internetLine.pollAccess(id, { force: true });
    res.json({ line, access: lineAccessFor(req, id) });
  });
  // A user of the FRITZ!Box for more values (TR-064): administrators only, kept encrypted, the password never sent back.
  // Everybody who sees the box sees what was read with it; the devices signed in there with their place in the inventory
  const lineAccessFor = (req, id) => {
    const a = ctx.internetLine.access(id);
    if (!a) return null;
    const byId = db.prepare('SELECT id, name, type, mac FROM devices WHERE id=?');
    const found = matchHosts(db, id, a.hosts);
    const hosts = a.hosts.map((x, i) => {
      const m = found[i];
      return { ...x, known: !!m, how: m?.how || null, device: m && seeDeviceId(req, m.id) ? byId.get(m.id) : null };
    });
    // where a forward leads: the device with this address, if this user may see it
    const at = db.prepare('SELECT id, name FROM devices WHERE ip=? LIMIT 2');
    const forwards = a.forwards && { ...a.forwards, list: a.forwards.list.map((f) => {
      const own = at.all(f.client);
      return { ...f, name: a.hosts.find((h) => h.ip === f.client)?.name || '', device: own.length === 1 && seeDeviceId(req, own[0].id) ? own[0] : null };
    }) };
    return { ...a, hosts, forwards, ...(req.user.role === 'admin' ? {} : { user: undefined, cert: undefined }) };
  };
  r.put('/devices/:id/line-access', admin, async (req, res) => {
    const id = idParam(req);
    await ctx.internetLine.setAccess(id, req.body);
    const sensors = await ctx.autoWatch.forLine(id, req.user.language, ACCESS_PICKS);
    audit(req, 'device.lineAccess', `${db.prepare('SELECT name FROM devices WHERE id=?').pluck().get(id)} · set`);
    res.json({ access: lineAccessFor(req, id), sensors });
  });
  r.put('/devices/:id/line-access/forwards', admin, (req, res) => {
    const id = idParam(req); const on = req.body?.notify === true;
    if (!ctx.internetLine.setForwardsNotify(id, on)) throw new HttpError(404, 'err.notFound');
    audit(req, 'device.lineAccess', `${db.prepare('SELECT name FROM devices WHERE id=?').pluck().get(id)} · new port forwards: ${on ? 'notify' : 'no message'}`);
    res.json({ notify: on });
  });
  r.delete('/devices/:id/line-access', admin, (req, res) => {
    const id = idParam(req);
    if (!ctx.internetLine.removeAccess(id)) throw new HttpError(404, 'err.notFound');
    const gone = db.prepare("SELECT id FROM monitors WHERE type='sensor' AND device_id=? AND json_extract(options,'$.metric') IN (SELECT value FROM json_each(?))").pluck().all(id, JSON.stringify(ACCESS_METRICS));
    for (const m of gone) ctx.monitoring.remove(m);
    audit(req, 'device.lineAccess', `${db.prepare('SELECT name FROM devices WHERE id=?').pluck().get(id)} · removed`);
    res.json({ ok: true });
  });
  // The switch port a device is plugged into - not when the switch belongs to a location the user may not see
  const pluggedFor = (req, d) => {
    const p = d.mac ? ctx.snmpDevices.locate(d.mac) : null;
    return p && seeDeviceId(req, p.switchId) ? p : null;
  };
  r.get('/devices/:id', (req, res) => {
    visible(req, idParam(req));
    const d = inventory.get(idParam(req));
    if (!d) throw new HttpError(404, 'err.notFound');
    const presence = inventory.presenceOf(d.id);
    // its connections (hypervisor, controller, management chip …): all of it for admins, name and state for the others
    // (as on the list of connections); values read through them (sensors of a hypervisor) are watched for this device too
    const links = ctx.proxmox.ofDevice(d.id);
    const own = req.user.role === 'admin' ? links.own : links.own.map((h) => ({ id: h.id, name: h.name, kind: h.kind, last_at: h.last_at, last_ok: h.last_ok, last_error: h.last_error, device_id: h.device_id }));
    const hostIds = links.own.map((h) => h.id);
    const monitors = db.prepare(`SELECT id FROM monitors WHERE device_id=? OR (type='proxmox' AND json_extract(options,'$.host') IN (SELECT value FROM json_each(?))) ORDER BY name`)
      .all(d.id, JSON.stringify(hostIds)).map((m) => ctx.monitoring.get(m.id));
    res.json({ ...d, presence, monitors, links: { own, managedBy: links.managedBy }, printer: d.type === 'printer' ? ctx.printers.status(d.id) : null, host: ctx.hosts.report(d.id), hardware: ctx.proxmox.hardwareOf(d.id), hasSensors: ctx.sensorChoices.hasValues(d.id, { withHosts: !req.scope }),
      hostScript: req.user.role === 'admin' ? ctx.hosts.list().find((t) => t.device_id === d.id) || null : undefined,
      snmpAccess: req.user.role === 'admin' ? deviceSnmp.shape(d.id) : undefined,
      snmp: ['switch', 'nas', 'ups'].includes(d.type) || d.watch_ports ? ctx.snmpDevices.status(d.id) : null, plugged: pluggedFor(req, d), internetLine: ctx.internetLine.of(d.id), lineAccess: lineAccessFor(req, d.id), moreMacs: moreMacs(db, d.id), history: inventory.historyOf(d.id) });
  });
  // A non-admin sets only addresses he may scan: pollers and monitors of the device contact it (with the SNMP access data)
  // The web address of a device becomes the target of its automatic http monitor: the same rule as a monitor target
  const deviceIpOk = async (req, old = {}) => {
    const ip = typeof req.body?.ip === 'string' ? req.body.ip.trim() : '';
    if (ip && ip !== (old.ip ?? null)) await assertTargetsAllowed(db, req.user, [ip], { snmp: true });
    const web = typeof req.body?.web_url === 'string' ? req.body.web_url.trim() : '';
    if (web && web !== (old.web_url ?? null) && /^https?:/i.test(web)) {
      let host = '';
      try { host = new URL(web).hostname.replace(/^\[|\]$/g, ''); } catch { /* the inventory refuses it */ }
      if (host) await assertTargetsAllowed(db, req.user, [host]);
    }
  };
  r.post('/devices', editor, async (req, res) => {
    if (req.scope && !inScope(req.scope, req.body.location_id)) throw new HttpError(403, 'err.scope', undefined, 'location_id');
    await deviceIpOk(req);
    const d = inventory.create(req.body, who(req));
    audit(req, 'device.create', d.name);
    ctx.autoWatch.markDevices([d.id], req.user.language);
    res.status(201).json(d);
  });
  // The tip "monitor with the script": not for this device any more (or again)
  r.put('/devices/:id/script-tip', editor, (req, res) => {
    visible(req, idParam(req));
    const hidden = req.body.hidden ? 1 : 0;
    if (!db.prepare('UPDATE devices SET script_tip_hidden=? WHERE id=?').run(hidden, idParam(req)).changes) throw new HttpError(404, 'err.notFound');
    res.json({ hidden: !!hidden });
  });
  // The script was removed from the machine: its last report and its own key go, the page offers the script again
  r.delete('/devices/:id/host-report', admin, (req, res) => {
    const id = idParam(req);
    const d = db.prepare('SELECT name FROM devices WHERE id=?').get(id);
    if (!d) throw new HttpError(404, 'err.notFound');
    ctx.hosts.forget(id);
    audit(req, 'host.forget', d.name);
    res.json({ ok: true });
  });
  r.patch('/devices/:id', editor, async (req, res) => {
    visible(req, idParam(req));
    if (req.scope && 'location_id' in req.body && !inScope(req.scope, req.body.location_id)) throw new HttpError(403, 'err.scope', undefined, 'location_id');
    await deviceIpOk(req, db.prepare('SELECT ip, web_url FROM devices WHERE id=?').get(idParam(req)) || {});
    res.json(inventory.update(idParam(req), req.body, who(req)));
  });
  r.delete('/devices/:id', editor, (req, res) => {
    const id = idParam(req);
    visible(req, id);
    const d = inventory.get(id);
    inventory.remove(id);
    audit(req, 'device.delete', d?.name);
    res.json({ ok: true });
  });
  // Editors scan only private ranges and the subnets of the locations; public addresses only administrators
  const checkScanTargets = (req, cidrs) => {
    if (req.user.role === 'admin') return;
    const subnets = db.prepare('SELECT cidr FROM subnets').all().map((x) => x.cidr);
    const bad = cidrs.find((c) => parseCidr(c) && !scanTargetAllowed(c, subnets));
    if (bad) throw new HttpError(403, 'err.publicScan', String(bad).slice(0, 40));
  };
  r.post('/devices/:id/deep', editor, (req, res) => {
    visible(req, idParam(req));
    const d = db.prepare('SELECT * FROM devices WHERE id=?').get(idParam(req));
    if (!d) throw new HttpError(404, 'err.notFound');
    if (d.ip) checkScanTargets(req, [d.ip]);
    const id = scanner.startDeep(d, who(req));
    audit(req, 'scan.deep', `${d.name} (${d.ip})`);
    res.status(202).json({ id });
  });

  r.post('/devices/:id/printer', editor, async (req, res) => {
    const id = idParam(req);
    visible(req, id);
    if (!db.prepare("SELECT 1 FROM devices WHERE id=? AND type='printer'").get(id)) throw new HttpError(404, 'err.notFound');
    res.json(await ctx.printers.poll(id));
  });

  // Values of a device that a sensor can watch (from the latest printer/switch/NAS query)
  r.get('/devices/:id/sensors', (req, res) => {
    visible(req, idParam(req));
    res.json(metricsFor(db, idParam(req), { printerThreshold: Number(settings.get('printer.threshold')) || 15, nasThreshold: Number(settings.get('nas.threshold')) || 90 }));
  });
  r.post('/devices/:id/snmp', editor, async (req, res) => { visible(req, idParam(req)); res.json(await ctx.snmpDevices.poll(idParam(req))); });

  r.get('/topology', (req, res) => res.json(buildTopology(db, { allowed: req.scope })));

  // Nightly light scan: start now (same as at night, all subnets of all locations)
  r.post('/lightscan/run', editor, (req, res) => {
    requireUnscoped(req);
    const id = ctx.nightly.run(who(req));
    if (!id) throw new HttpError(400, 'err.noSubnets');
    audit(req, 'scan.light');
    res.status(202).json({ id });
  });

  // Scans
  // A limited user sees scans that only touched his locations (deep checks: of his devices)
  const scanVisible = (req, s) => {
    if (!req.scope) return true;
    const t = parse(s.targets, []);
    if (s.kind === 'deep') return t.every((x) => seeDeviceId(req, x.deviceId));
    return t.length > 0 && t.every((x) => inScope(req.scope, x.locationId));
  };
  r.get('/scans', (req, res) => {
    res.json(db.prepare(`SELECT * FROM scans ORDER BY id DESC LIMIT ${req.scope ? 500 : 30}`).all().filter((s) => scanVisible(req, s)).slice(0, 30).map((s) => ({ ...s, targets: parse(s.targets, []), stats: parse(s.stats),
      counts: db.prepare('SELECT status, COUNT(*) n FROM scan_results WHERE scan_id=? GROUP BY status').all(s.id) })));
  });
  r.get('/scans/:id', (req, res) => {
    const id = idParam(req);
    const s = db.prepare('SELECT * FROM scans WHERE id=?').get(id);
    if (!s || !scanVisible(req, s)) throw new HttpError(404, 'err.notFound');
    // outdated: a newer scan covered the address - the result can be looked at, but not adopted or ignored
    const outdated = inventory.outdatedResults(id);
    const results = db.prepare(`SELECT r.*, d.name device_name, d.type device_type, l.name location_name FROM scan_results r
      LEFT JOIN devices d ON d.id=r.device_id LEFT JOIN locations l ON l.id=r.location_id WHERE r.scan_id=?`).all(id)
      .filter((x) => inScope(req.scope, x.location_id))
      .map((x) => ({ ...x, facts: parse(x.facts), outdated: outdated.has(x.id),
        // probably in the inventory already: a tip instead of a second device
        maybe: x.status === 'new' && !x.handled && !x.device_id ? inventory.likelyExisting(x, req.scope) : null }));
    res.json({ ...s, targets: parse(s.targets, []), stats: parse(s.stats), progress: scanner.progress(id), results });
  });
  r.post('/scans', editor, (req, res) => {
    const locIds = ids(req.body.locationIds, 100);
    const cidrs = Array.isArray(req.body.cidrs) ? req.body.cidrs.slice(0, 32).map((c) => line(c, 40)).filter(Boolean) : [];
    // Limited users scan only the subnets of their locations
    if (req.scope && (cidrs.length || locIds.some((l) => !req.scope.has(l)))) throw new HttpError(403, 'err.scope');
    checkScanTargets(req, cidrs);
    const targets = [
      ...locations.targets(locIds),
      ...cidrs.map((c) => ({ cidr: c, locationId: (parseCidr(c) && locations.locationForCidr(parseCidr(c).cidr)) || null })),
    ];
    // Locations with a scan agent: the agent scans there (ARP only works inside the network)
    const agentJobs = [];
    for (const l of locIds) {
      const name = ctx.agents.jobForLocation(l, 'network', who(req));
      if (name) agentJobs.push(name);
    }
    const local = targets.filter((x) => !(x.locationId && locIds.includes(x.locationId) && ctx.agents.hasAgent(x.locationId)));
    if (agentJobs.length) audit(req, 'scan.agent', agentJobs.join(', '));
    if (!local.length && agentJobs.length) return res.status(202).json({ id: null, agentJobs });
    const id = scanner.startNetwork(local, who(req));
    audit(req, 'scan.start', local.map((x) => x.cidr).join(', '));
    res.status(202).json({ id, agentJobs });
  });
  r.post('/scans/:id/cancel', editor, (req, res) => {
    const s = db.prepare('SELECT * FROM scans WHERE id=?').get(idParam(req));
    if (!s || !scanVisible(req, s)) throw new HttpError(404, 'err.notFound');
    res.json({ ok: scanner.cancel(idParam(req)) });
  });
  r.post('/scans/:id/adopt', editor, (req, res) => {
    const scanId = idParam(req);
    const resultIds = ids(req.body.ids).filter((x) => { const r0 = db.prepare('SELECT location_id FROM scan_results WHERE id=? AND scan_id=?').get(x, scanId); return r0 && inScope(req.scope, r0.location_id); });
    const overrides = {};
    const raw = req.body.overrides && typeof req.body.overrides === 'object' ? req.body.overrides : {};
    for (const rid of resultIds) {
      const o = raw[rid];
      if (o && typeof o === 'object') overrides[rid] = { type: oneOf(o.type, TYPES, undefined), name: line(o.name, 120), force: o.force === true };
    }
    const skipped = [];
    const created = inventory.adopt(resultIds, overrides, who(req), skipped, req.scope);
    if (created.length) audit(req, 'inventory.adopt', `${created.length} device(s) from scan ${scanId}`);
    // watched from the start: a first monitor now, sensors once the devices deliver values
    const watched = ctx.autoWatch.markDevices(created, req.user.language);
    // Windows/Linux machines among them: the script gives their values (the toast points to it)
    const hosts = created.length ? db.prepare(`SELECT COUNT(*) n FROM devices WHERE id IN (${created.map(() => '?').join(',')}) AND type IN ('server','computer','vm')`).get(...created).n : 0;
    res.json({ created, watched, skipped, hosts });
  });
  r.post('/scans/:id/link', editor, (req, res) => {
    const scanId = idParam(req);
    const resultIds = ids(req.body.ids).filter((x) => { const r0 = db.prepare('SELECT location_id FROM scan_results WHERE id=? AND scan_id=?').get(x, scanId); return r0 && inScope(req.scope, r0.location_id); });
    const n = inventory.linkResults(resultIds, who(req), req.scope);
    if (n) audit(req, 'inventory.link', `${n} result(s) of scan ${scanId} to existing devices`);
    res.json({ linked: n });
  });
  r.post('/scans/:id/ignore', editor, (req, res) => {
    const scanId = idParam(req);
    const resultIds = ids(req.body.ids).filter((x) => { const r0 = db.prepare('SELECT location_id FROM scan_results WHERE id=? AND scan_id=?').get(x, scanId); return r0 && inScope(req.scope, r0.location_id); });
    const n = inventory.ignore(resultIds, who(req));
    if (n) audit(req, 'inventory.ignore', `${n} device(s) from scan ${scanId}`);
    res.json({ ignored: n });
  });
  r.post('/scans/:id/unignore', editor, (req, res) => {
    const scanId = idParam(req);
    const resultIds = ids(req.body.ids).filter((x) => { const r0 = db.prepare('SELECT location_id FROM scan_results WHERE id=? AND scan_id=?').get(x, scanId); return r0 && inScope(req.scope, r0.location_id); });
    const n = inventory.unignore(resultIds);
    if (n) audit(req, 'inventory.unignore', `${n} device(s) from scan ${scanId}`);
    res.json({ unignored: n });
  });

  // A user limited to locations only sees entries in the subnets of his locations (the list carries addresses and
  // names of devices of every location)
  r.get('/ignored', (req, res) => {
    const rows = db.prepare('SELECT * FROM ignored ORDER BY created_at DESC').all();
    if (!req.scope) return res.json(rows);
    const nets = db.prepare('SELECT cidr, location_id FROM subnets').all().filter((s) => inScope(req.scope, s.location_id)).map((s) => parseCidr(s.cidr)).filter(Boolean);
    res.json(rows.filter((x) => x.ip && nets.some((c) => cidrContains(c, x.ip))));
  });
  r.delete('/ignored/:id', editor, (req, res) => {
    requireUnscoped(req);
    if (!db.prepare('DELETE FROM ignored WHERE id=?').run(idParam(req)).changes) throw new HttpError(404, 'err.notFound');
    res.json({ ok: true });
  });

  // Locations
  r.get('/locations', (req, res) => res.json(locations.list().filter((l) => inScope(req.scope, l.id))));
  r.post('/locations', admin, (req, res) => { const l = locations.create(req.body); audit(req, 'location.create', l.name); res.status(201).json(l); });
  r.put('/locations/:id', admin, (req, res) => { const l = locations.update(idParam(req), req.body); audit(req, 'location.update', l.name); res.json(l); });
  r.delete('/locations/:id', admin, (req, res) => { locations.remove(idParam(req)); audit(req, 'location.delete', req.params.id); res.json({ ok: true }); });

  // Planned reports (admin): neutral mails, e.g. printer supplies for the office
  r.get('/reports', admin, (_req, res) => res.json(ctx.reports.list()));
  r.get('/reports/candidates', admin, (_req, res) => res.json(ctx.reports.candidates()));
  r.post('/reports', admin, (req, res) => { const x = ctx.reports.create(req.body); audit(req, 'report.create', x.name); res.status(201).json(x); });
  r.put('/reports/:id', admin, (req, res) => { const x = ctx.reports.update(idParam(req), req.body); audit(req, 'report.update', x.name); res.json(x); });
  r.post('/reports/:id/enabled', admin, (req, res) => {
    const x = ctx.reports.setEnabled(idParam(req), req.body?.enabled === true);
    audit(req, 'report.update', `${x.name}${x.enabled ? ' (on)' : ' (off)'}`);
    res.json(x);
  });
  r.delete('/reports/:id', admin, (req, res) => { ctx.reports.remove(idParam(req)); audit(req, 'report.delete', req.params.id); res.json({ ok: true }); });
  // Preview as the recipients see it (own CSP: the mail has inline styles, nothing else is allowed)
  r.get('/reports/:id/preview', admin, (req, res) => {
    const x = ctx.reports.get(idParam(req));
    if (!x) throw new HttpError(404, 'err.notFound');
    const m = ctx.reports.render(x);
    res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'self'");
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.type('html').send(m.html);
  });
  r.post('/reports/:id/send', admin, async (req, res) => {
    const to = req.body.test ? line(req.user.email, 254) : null;
    if (req.body.test && !to) throw new HttpError(400, 'err.email');
    const m = await ctx.reports.send(idParam(req), { to });
    audit(req, 'report.send', `${req.params.id}${to ? ` (test to ${to})` : ''}`);
    res.json({ ok: true, count: m.count, attention: m.attention });
  });

  // Backup and restore (admin)
  r.get('/backups', admin, (_req, res) => res.json({ list: ctx.backups.list(), keep: settings.get('backup.keep') }));
  r.post('/backups', admin, async (req, res) => { const name = await ctx.backups.create(); audit(req, 'backup.create', name); res.json({ name }); });
  r.get('/backups/download', admin, async (req, res) => {
    const f = await ctx.backups.snapshot();
    audit(req, 'backup.download');
    // Removed after sending, on an error and when the browser aborts (close fires in every case)
    let gone = false;
    const drop = () => { if (!gone) { gone = true; ctx.backups.discard(f); } };
    res.once('close', drop);
    // dotfiles: the data directory may lie below a folder whose name starts with a dot (the path is our own)
    res.download(f, `whatsonmynet-${new Date().toISOString().slice(0, 10)}.sqlite`, { dotfiles: 'allow' }, (err) => {
      drop();
      if (err && !res.headersSent) res.status(500).json({ error: { code: 'err.internal', message: t(req.user?.language, 'err.internal') } });
    });
  });
  r.get('/backups/file/:name', admin, (req, res) => { audit(req, 'backup.download', req.params.name); res.download(ctx.backups.file(req.params.name), req.params.name, { dotfiles: 'allow' }); });
  // Restore: the confirmation header protects against a click by mistake (and the CSRF header against other sites)
  const confirmRestore = (req) => { if (req.get('X-WOMN-Confirm') !== 'restore') throw new HttpError(400, 'err.backupConfirm'); };
  r.post('/backups/restore', admin, express.raw({ type: 'application/octet-stream', limit: '2gb' }), async (req, res) => {
    confirmRestore(req);
    if (!Buffer.isBuffer(req.body)) throw new HttpError(400, 'err.backupFile');
    const info = await ctx.backups.restore({ buffer: req.body });
    audit(req, 'backup.restore', `upload (${info.devices} devices)`);
    res.json({ ok: true, ...info });
  });
  // deleting cannot be undone: like a restore only with the confirmation header the page sends after asking
  r.delete('/backups/file/:name', admin, (req, res) => {
    if (req.get('X-WOMN-Confirm') !== 'delete') throw new HttpError(400, 'err.backupConfirm');
    ctx.backups.remove(req.params.name);
    audit(req, 'backup.delete', req.params.name);
    res.json({ ok: true });
  });
  r.post('/backups/file/:name/restore', admin, async (req, res) => {
    confirmRestore(req);
    const info = await ctx.backups.restore({ name: req.params.name });
    audit(req, 'backup.restore', req.params.name);
    res.json({ ok: true, ...info });
  });

  // Scan agents (admin)
  r.get('/agents', admin, (_req, res) => res.json(ctx.agents.list()));
  r.post('/agents', admin, (req, res) => { const a = ctx.agents.create(req.body); audit(req, 'agent.create', `${a.name} (${a.location_name})`); res.status(201).json(a); });
  r.put('/agents/:id', admin, (req, res) => { const a = ctx.agents.update(idParam(req), req.body); audit(req, 'agent.update', a.name); res.json(a); });
  r.post('/agents/:id/token', admin, (req, res) => { const a = ctx.agents.newToken(idParam(req)); audit(req, 'agent.token', a.name); res.json(a); });
  r.delete('/agents/:id', admin, (req, res) => { ctx.agents.remove(idParam(req)); audit(req, 'agent.delete', req.params.id); res.json({ ok: true }); });
  r.post('/agents/:id/scan', admin, (req, res) => {
    const a = ctx.agents.get(idParam(req));
    if (!a) throw new HttpError(404, 'err.notFound');
    ctx.agents.jobForLocation(a.location_id, req.body.kind === 'light' ? 'light' : 'network', who(req));
    audit(req, 'scan.agent', a.name);
    res.status(202).json({ ok: true });
  });
  // Host scripts (Windows/Linux): keys and scripts for admins; the uninstall scripts hold no secret
  const pinOf = () => scriptPin(tls);
  r.get('/hosts/devices', editor, (req, res) => res.json(ctx.hosts.deviceIds().filter((id) => seeDeviceId(req, id))));
  r.get('/hosts', admin, (_req, res) => res.json({ tokens: ctx.hosts.list(), unmatched: ctx.hosts.unmatched(), scripts: ctx.hosts.scripts() }));
  r.post('/hosts', admin, (req, res) => {
    const out = ctx.hosts.create(req.body, { server: str(req.body?.server, 300), pin: pinOf() });
    audit(req, 'host.script', `${out.name} (${out.os})`);
    res.status(201).json(out);
  });
  r.post('/hosts/:id/renew', admin, (req, res) => { const out = ctx.hosts.renew(idParam(req), { server: str(req.body?.server, 300), pin: pinOf() }); audit(req, 'host.renew', out.name); res.json(out); });
  r.delete('/hosts/:id', admin, (req, res) => { const t = ctx.hosts.remove(idParam(req)); audit(req, 'host.delete', t.name); res.json({ ok: true }); });
  r.delete('/hosts/unmatched/:name', admin, (req, res) => { ctx.hosts.forgetUnmatched(req.params.name); res.json({ ok: true }); });
  r.post('/hosts/unmatched/:name/assign', admin, (req, res) => {
    const out = ctx.hosts.assignUnmatched(req.params.name, req.body?.device_id, who(req));
    audit(req, 'host.assign', `${String(req.params.name).slice(0, 80)} → device ${Number(req.body?.device_id) || 0}`);
    res.json(out);
  });
  r.get('/hosts/uninstall/:kind', editor, (req, res) => {
    if (!SCRIPT_KINDS.includes(req.params.kind)) throw new HttpError(404, 'err.notFound');
    res.json(uninstallScript(req.params.kind));
  });
  // Certificate of this server for the scan agents (public anyway: every browser gets it)
  r.get('/tls/agent-ca', admin, (_req, res) => {
    const pem = String(tls?.current()?.cert || '').match(/-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/)?.[0] || '';
    res.json({ ca: pem ? Buffer.from(`${pem}\n`).toString('base64') : '', source: tls?.describe()?.source || '' });
  });

  // --- Administration ---------------------------------------------------------------------------------------
  r.get('/settings', admin, (_req, res) => {
    res.json({ security: { require2faAdmins: !!settings.get('security.require2faAdmins') }, general: settings.publicGroup('general'), scan: settings.publicGroup('scan'), smtp: settings.publicGroup('smtp'), backup: settings.publicGroup('backup'),
      lightscan: { ...settings.publicGroup('lightscan'), last: ctx.nightly.lastLight() }, printer: settings.publicGroup('printer'),
      snmpdev: settings.publicGroup('snmpdev'), nas: settings.publicGroup('nas'), escalate: settings.publicGroup('escalate'), autowatch: settings.publicGroup('autowatch') });
  });
  r.put('/settings/escalate', admin, (req, res) => {
    const b = req.body;
    if ('min' in b) settings.set('escalate.min', Math.min(1440, Math.max(0, int(String(b.min)) || 0)));
    if ('channels' in b) settings.set('escalate.channels', channelIds(b.channels));
    audit(req, 'settings.escalate');
    res.json(settings.publicGroup('escalate'));
  });
  r.put('/settings/autowatch', admin, (req, res) => {
    settings.set('autowatch.enabled', !!req.body.enabled);
    audit(req, 'settings.autowatch', req.body.enabled ? 'on' : 'off');
    res.json(settings.publicGroup('autowatch'));
  });
  // Record of processing activities (Art. 30 GDPR): what the program knows by itself and what was typed
  const privacy = createPrivacy({ db, settings, failover: ctx.failover });
  r.get('/privacy', admin, (_req, res) => res.json(privacy.get()));
  r.put('/privacy', admin, (req, res) => { const out = privacy.save(req.body); audit(req, 'settings.privacy'); res.json(out); });
  // Is there a newer version? (Settings → About) - asks GitHub only from here or once a day when switched on
  r.get('/update', admin, (_req, res) => res.json(ctx.updateCheck.status()));
  r.post('/update/check', admin, async (req, res) => {
    const s = await ctx.updateCheck.check();
    audit(req, 'update.check', s.error || s.latest || '');
    res.json(s);
  });
  r.put('/settings/hosts', admin, (req, res) => {
    if ('selfUpdate' in req.body) settings.set('hosts.selfUpdate', !!req.body.selfUpdate);
    audit(req, 'settings.hosts', `self-update ${settings.get('hosts.selfUpdate') ? 'on' : 'off'}`);
    res.json({ selfUpdate: !!settings.get('hosts.selfUpdate') });
  });
  r.put('/settings/update', admin, (req, res) => {
    const b = req.body;
    if ('auto' in b) settings.set('update.auto', !!b.auto);
    if ('notify' in b) settings.set('update.notify', !!b.notify);
    if ('channels' in b) settings.set('update.channels', channelIds(b.channels));
    audit(req, 'settings.update', `${settings.get('update.auto') ? 'daily' : 'off'}${settings.get('update.notify') ? ', notify' : ''}`);
    res.json(ctx.updateCheck.status());
  });
  r.put('/settings/general', admin, (req, res) => {
    settings.set('general.title', line(req.body.title, 60) || 'WhatsOnMyNet');
    audit(req, 'settings.general');
    res.json(settings.publicGroup('general'));
  });
  // Which stored SNMP access does this device answer to? Reads only its name and description.
  r.post('/settings/scan/snmp-test', admin, async (req, res) => {
    const ip = line(req.body.ip, 64);
    if (!net.isIP(ip)) throw new HttpError(400, 'err.ip');
    const r = await snmpSystem(ip, snmpCredentials(settings), 2000);
    audit(req, 'settings.snmpTest', ip);
    res.json(r ? { ok: true, access: r.access, version: r.version, name: r.name || '', descr: String(r.descr || '').slice(0, 160) } : { ok: false });
  });
  r.put('/settings/scan', admin, (req, res) => {
    const b = req.body;
    if ('ping' in b) settings.set('scan.ping', !!b.ping);
    if ('snmp' in b) settings.set('scan.snmp', !!b.snmp);
    if ('httpTitles' in b) settings.set('scan.httpTitles', !!b.httpTitles);
    if ('routerArp' in b) settings.set('scan.routerArp', !!b.routerArp);
    if ('rate' in b) settings.set('scan.rate', Math.min(200, Math.max(5, int(String(b.rate)) || 40)));
    if ('keepScans' in b) settings.set('scan.keepScans', Math.min(500, Math.max(3, int(String(b.keepScans)) || 20)));
    // Communities: only replaced when a new value is sent (empty string = back to "public")
    if (typeof b.snmpCommunities === 'string') settings.set('scan.snmpCommunities', communitiesFromForm(b.snmpCommunities));
    // SNMPv3 users: a key left empty keeps the one stored for this user (the form never gets the keys)
    if (Array.isArray(b.snmpV3)) settings.set('scan.snmpV3', JSON.stringify(v3FromForm(b.snmpV3, parseV3(settings.get('scan.snmpV3')))));
    audit(req, 'settings.scan');
    res.json(settings.publicGroup('scan'));
  });
  const channelIds = (v) => (Array.isArray(v) ? v : []).map((x) => int(String(x))).filter((x) => x > 0)
    .filter((x) => db.prepare('SELECT 1 FROM channels WHERE id=?').get(x)).slice(0, 20);
  r.put('/settings/lightscan', admin, (req, res) => {
    const b = req.body;
    if ('time' in b && !validTime(b.time)) throw new HttpError(400, 'err.time');
    const was = !!settings.get('lightscan.enabled');
    if ('enabled' in b) settings.set('lightscan.enabled', !!b.enabled);
    if ('time' in b) settings.set('lightscan.time', b.time);
    if ('notify' in b) settings.set('lightscan.notify', !!b.notify);
    if ('channels' in b) settings.set('lightscan.channels', channelIds(b.channels));
    const now = !!settings.get('lightscan.enabled');
    audit(req, 'settings.lightscan', was === now ? '' : now ? `nightly scan switched on (${settings.get('lightscan.time')})` : 'nightly scan switched off');
    res.json({ ...settings.publicGroup('lightscan'), last: ctx.nightly.lastLight() });
  });
  r.put('/settings/printer', admin, (req, res) => {
    const b = req.body;
    if ('enabled' in b) settings.set('printer.enabled', !!b.enabled);
    if ('interval' in b) settings.set('printer.interval', Math.min(1440, Math.max(5, int(String(b.interval)) || 60)));
    if ('threshold' in b) settings.set('printer.threshold', Math.min(50, Math.max(1, int(String(b.threshold)) || 15)));
    if ('notify' in b) settings.set('printer.notify', !!b.notify);
    if ('channels' in b) settings.set('printer.channels', channelIds(b.channels));
    audit(req, 'settings.printer');
    res.json(settings.publicGroup('printer'));
  });
  r.put('/settings/snmpdev', admin, (req, res) => {
    const b = req.body;
    if ('enabled' in b) settings.set('snmpdev.enabled', !!b.enabled);
    if ('interval' in b) settings.set('snmpdev.interval', Math.min(1440, Math.max(5, int(String(b.interval)) || 15)));
    if ('threshold' in b) settings.set('nas.threshold', Math.min(99, Math.max(50, int(String(b.threshold)) || 90)));
    if ('notify' in b) settings.set('nas.notify', !!b.notify);
    if ('channels' in b) settings.set('nas.channels', channelIds(b.channels));
    audit(req, 'settings.snmpdev');
    res.json({ ...settings.publicGroup('snmpdev'), nas: settings.publicGroup('nas') });
  });
  // Active Directory / LDAP
  r.get('/settings/ad', admin, (_req, res) => res.json(adPublic()));
  r.put('/settings/ad', admin, (req, res) => {
    ctx.directory.save(req.body);
    audit(req, 'settings.ad', ctx.directory.config().enabled ? 'on' : 'off');
    res.json(adPublic());
  });
  // Test: service account + search; with a password also the user's own sign-in. Shows groups and the resulting role.
  // Test with the values of the form (also unsaved): every step with its result
  r.post('/settings/ad/test', admin, async (req, res) => {
    const username = line(req.body.username, 120);
    const out = await ctx.directory.test(req.body.settings || {}, username, str(req.body.password, 1024));
    audit(req, 'settings.ad.test', username || '-');
    res.json(out);
  });
  const adPublic = () => {
    const { bindPassword, ca, ...cfg } = ctx.directory.config();
    return { ...cfg, bindPassword: { set: !!bindPassword }, cert: ctx.directory.certInfo(ca), defaultFilter: DEFAULT_FILTER, userFilter: settings.get('ad.userFilter') || '' };
  };
  // TLS certificate of the domain controller: fetch (not trusted yet), confirm (store; root CA from AD), remove
  r.post('/settings/ad/cert/fetch', admin, async (req, res) => {
    res.json(await ctx.directory.fetchCert(req.body || {}));
  });
  r.put('/settings/ad/cert', admin, async (req, res) => {
    const out = await ctx.directory.confirmCert(req.body || {});
    audit(req, 'settings.ad.cert', out.certs.map((c) => `${c.cn} ${c.fingerprint256.slice(0, 23)}`).join('; ').slice(0, 400));
    res.json(out);
  });
  r.delete('/settings/ad/cert', admin, (req, res) => {
    const out = ctx.directory.removeCert();
    audit(req, 'settings.ad.cert', 'removed');
    res.json(out);
  });
  r.put('/settings/smtp', admin, (req, res) => {
    const b = req.body;
    settings.set('smtp.host', line(b.host, 253));
    settings.set('smtp.port', Math.min(65535, Math.max(1, int(String(b.port)) || 587)));
    settings.set('smtp.security', oneOf(b.security, ['starttls', 'tls', 'none'], 'starttls'));
    settings.set('smtp.user', line(b.user, 254));
    if (typeof b.password === 'string' && b.password !== '') settings.set('smtp.password', b.password.slice(0, 512));
    if (b.clearPassword) settings.set('smtp.password', '');
    const from = line(b.from, 254);
    if (from && !/^([^<>]*<)?[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+>?$/.test(from)) throw new HttpError(400, 'err.email');
    settings.set('smtp.from', from);
    settings.set('smtp.allowSelfSigned', !!b.allowSelfSigned);
    audit(req, 'settings.smtp');
    res.json(settings.publicGroup('smtp'));
  });
  r.post('/settings/smtp/test', admin, async (req, res) => {
    const to = line(req.body.to, 254) || req.user.email;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) throw new HttpError(400, 'err.email');
    const lang = req.user.language;
    await mailer.send({ to, subject: t(lang, 'mail.testSubject'), text: t(lang, 'mail.testBody', { detail: `${os.hostname()} (${config.version})` }) });
    audit(req, 'settings.smtp.test', to);
    res.json({ ok: true });
  });
  r.put('/settings/backup', admin, async (req, res) => {
    settings.set('backup.keep', Math.min(90, Math.max(1, int(String(req.body.keep)) || 10)));
    await ctx.backups.tidy();
    audit(req, 'settings.backup', String(settings.get('backup.keep')));
    res.json(settings.publicGroup('backup'));
  });

  // HTTPS certificate
  r.get('/tls', admin, (_req, res) => res.json(tls.describe()));
  // What trusts the key of the current certificate and has to be set up again when it changes (shown before the
  // change): host scripts and Hyper-V/libvirt scripts (pinned while the certificate is self-signed), scan agents and the
  // standby. A standby itself is trusted by nothing - the scripts and agents send to the master.
  r.get('/tls/dependents', admin, (_req, res) => {
    const standbyHere = ctx.failover?.status().role === 'standby';
    const count = (sql) => (standbyHere ? 0 : db.prepare(sql).get().n);
    res.json({
      source: tls.describe()?.source || '',
      hostScripts: count("SELECT COUNT(*) n FROM host_tokens WHERE token_hash <> ''"),
      pushHosts: count("SELECT COUNT(*) n FROM proxmox_hosts WHERE kind IN ('hyperv','libvirt') AND secret <> ''"),
      scanAgents: count('SELECT COUNT(*) n FROM agents'),
      standby: !standbyHere && ctx.failover?.status().role === 'master' && !!ctx.failover.status().master?.peer,
    });
  });
  // The prepared certificate and who knows its key already (from their last report / poll / contact)
  r.get('/tls/staged', admin, (_req, res) => {
    const st = tls.staged();
    if (!st) return res.json({ staged: null });
    const { key, ...info } = st;
    res.json({ staged: info, ready: stagedReadiness(key.id) });
  });
  r.post('/tls/staged/commit', admin, async (req, res) => {
    const info = await tls.commitStaged();
    ctx.applyTls();
    audit(req, 'tls.commit', info.subject);
    res.json(info);
  });
  r.delete('/tls/staged', admin, async (req, res) => {
    await tls.discardStaged();
    audit(req, 'tls.discard');
    res.json({ ok: true });
  });
  /**
   * Per kind: how many know the key (id) and the names of those that do not yet (at most 20). Machines count when they
   * reported in the last 2 days - those that have been silent longer are counted apart (they learn it with their
   * next report, if it comes before the switch).
   */
  function stagedReadiness(id) {
    const since = new Date(Date.now() - 2 * 86400000).toISOString();
    const group = (rows) => {
      const missing = rows.filter((x) => !knows(x.trust, id)).map((x) => x.name);
      return { total: rows.length, ready: rows.length - missing.length, missing: missing.slice(0, 20) };
    };
    const machines = db.prepare(`SELECT d.name, r.at, json_extract(r.data, '$.trust') trust FROM host_reports r JOIN devices d ON d.id = r.device_id
      ORDER BY d.name`).all();
    const peer = ctx.failover?.status().role === 'master' ? ctx.failover.status().master?.peer : null;
    return {
      scripts: { ...group(machines.filter((x) => x.at >= since)), silent: machines.filter((x) => x.at < since).length },
      push: group(db.prepare("SELECT name, trust FROM proxmox_hosts WHERE kind IN ('hyperv','libvirt') AND secret <> '' ORDER BY name").all()),
      agents: group(db.prepare('SELECT name, trust FROM agents WHERE enabled = 1 ORDER BY name').all()),
      standby: peer ? { known: knows(peer.trust, id), at: peer.at } : null,
    };
  }
  r.post('/tls', admin, express.json({ limit: '1mb' }), async (req, res) => {
    const b = req.body || {};
    let pfx = null;
    if (typeof b.pfx === 'string' && b.pfx) {
      pfx = Buffer.from(b.pfx, 'base64');
      if (!pfx.length || pfx.length > 512 * 1024) throw new HttpError(400, 'err.tlsBadPfx');
    }
    const input = { certPem: str(b.cert, 200000), keyPem: str(b.key, 100000), pfx, passphrase: str(b.passphrase, 512) };
    // Only checked, not installed: whether the key stays (the page prepares a certificate with a new key first)
    if (b.check === true) return res.json(await tls.checkCustom(input));
    // Prepared, not in use yet: its key is announced first (see /tls/staged)
    if (b.stage === true) {
      const st = await tls.stage(input);
      audit(req, 'tls.stage', st?.subject || '');
      return res.json(st);
    }
    const info = await tls.installCustom(input);
    ctx.applyTls();
    audit(req, 'tls.upload', info.subject);
    res.json(info);
  });
  r.post('/tls/self-signed', admin, async (req, res) => {
    if (req.body?.stage === true) {
      const st = await tls.stage('self-signed');
      audit(req, 'tls.stage', 'self-signed');
      return res.json(st);
    }
    const info = await tls.resetToSelfSigned();
    ctx.applyTls();
    audit(req, 'tls.selfsigned');
    res.json(info);
  });

  // Users
  r.get('/users', admin, (_req, res) => res.json(users.list()));
  r.post('/users', admin, (req, res) => {
    const u = users.create(req.body);
    audit(req, 'user.create', `${u.username} (${u.role})`);
    res.status(201).json(u);
  });
  r.patch('/users/:id', admin, (req, res) => {
    const id = idParam(req);
    const u = users.update(id, req.body);
    if (!u.active) sessions.destroyAllForUser(id);
    audit(req, 'user.update', `${u.username} (${u.role}${u.active ? '' : ', inactive'})`);
    res.json(u);
  });
  // Admin: switch off the two-factor sign-in of an account (lost phone and codes)
  // (not for the own account: there the password and code are asked again - a stolen session alone must not be enough)
  r.delete('/users/:id/2fa', admin, (req, res) => {
    const id = idParam(req);
    if (id === req.user.id) throw new HttpError(400, 'err.ownAccount');
    users.disableTotp(id);
    sessions.destroyAllForUser(id);
    audit(req, '2fa.reset', String(id));
    res.json({ ok: true });
  });
  r.put('/settings/security', admin, (req, res) => {
    if (req.body.require2faAdmins && !req.user.totp_enabled && req.user.source === 'local') throw new HttpError(400, 'err.totpOwnFirst');
    settings.set('security.require2faAdmins', !!req.body.require2faAdmins);
    audit(req, 'settings.security');
    res.json({ require2faAdmins: !!settings.get('security.require2faAdmins') });
  });
  r.post('/users/:id/password', admin, (req, res) => {
    const id = idParam(req);
    // the own password only with the current one (/me/password), as for everybody - the admin route is for others
    if (id === req.user.id) throw new HttpError(400, 'err.ownAccount');
    users.setPassword(id, req.body.password);
    sessions.destroyAllForUser(id, id === req.user.id ? req.sessionId : null);
    audit(req, 'user.password', String(id));
    res.json({ ok: true });
  });
  r.delete('/users/:id', admin, (req, res) => {
    const id = idParam(req);
    if (id === req.user.id) throw new HttpError(400, 'err.deleteSelf');
    users.remove(id);
    audit(req, 'user.delete', String(id));
    res.json({ ok: true });
  });

  r.get('/audit', admin, (_req, res) => res.json(db.prepare('SELECT * FROM audit ORDER BY id DESC LIMIT 300').all()));

  return r;
}

export function publicUser(u) {
  return { id: u.id, username: u.username, display_name: u.display_name, email: u.email, role: u.role, language: u.language,
    theme: u.theme, source: u.source || 'local', totp: !!u.totp_enabled, guide: u.guide || '', canEdit: can(u, 'editor'), isAdmin: can(u, 'admin') };
}
