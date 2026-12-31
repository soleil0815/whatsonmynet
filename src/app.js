// Assembles the Express application (without listening - so it can be tested).
import path from 'node:path';
import express from 'express';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { config, paths } from './config.js';
import { createSettings } from './settings.js';
import { createSessions, parseCookies, createLoginLimiter } from './auth/session.js';
import { createUsers } from './auth/users.js';
import { createInventory } from './inventory.js';
import { createLocations } from './locations.js';
import { createScanner } from './scan/engine.js';
import { createMailer } from './mail/smtp.js';
import { createApi } from './routes/api.js';
import { createMonitoringApi } from './routes/monitoring.js';
import { createChannels } from './monitor/notify.js';
import { createMaintenance } from './monitor/maintenance.js';
import { createMonitoring } from './monitor/index.js';
import { createNightly } from './scan/nightly.js';
import { createPlugins } from './plugins.js';
import { createUpdateCheck } from './updatecheck.js';
import { createPrinters } from './printers.js';
import { createDockerHosts } from './monitor/docker.js';
import { createSnmpDevices } from './snmpdevices.js';
import { createInternetLine } from './internetline.js';
import { createHosts } from './hosts.js';
import { syncStoredFacts } from './devicefill.js';
import { createDirectory } from './auth/directory.js';
import { createAgents } from './agents.js';
import { createReports } from './reports.js';
import { createStatusPages, renderStatusPage, renderNotFound } from './statuspages.js';
import { createProxmox } from './proxmox.js';
import { createBackups } from './backup.js';
import { HttpError } from './lib/http.js';
import { randomToken } from './lib/crypto.js';
import { t, langFromHeader, normalizeLang, hasKey } from './i18n.js';
import { log } from './lib/log.js';
import { httpPortMiddleware, proxyHttpsMiddleware, directHstsMiddleware, createHttpsHosts } from './https.js';
import { createSensorChoices } from './monitor/choices.js';
import { nameSensorsOnce } from './monitor/sensornames.js';
import { createFailover } from './failover.js';
import { createEventWorker, createCheckpointer } from './eventworker.js';
import { uniqueKeys } from './trust.js';
import { createAutoWatch } from './monitor/autowatch.js';
import { createDiagnostics } from './diagnostics.js';
import { createEvents, eventMatches } from './events.js';
import { createEventRules } from './eventrules.js';
import { createSilentSenders } from './silentsenders.js';
import { createApiTokens, renderMetrics } from './metrics.js';
import { mergeDuplicatesOnce } from './monitor/dedupe.js';
import { createDiagnosticsApi } from './routes/diagnostics.js';
import { createFailoverApi } from './routes/failover.js';

/**
 * WOMN_TRUST_PROXY: addresses/networks of the reverse proxy. Empty = no proxy (nothing is trusted).
 * "true"/numbers are rejected - they would trust every X-Forwarded-For header.
 */
export function applyTrustProxy(app, raw) {
  const value = String(raw ?? '').trim();
  if (!value) { app.set('trust proxy', false); return ''; }
  if (/^(true|false|yes|no|ja|nein|on|off|\d+)$/i.test(value)) {
    log.warn(`WOMN_TRUST_PROXY="${value}" is not valid - enter the address of the reverse proxy, e.g. 10.0.10.5. No proxy is trusted.`);
    app.set('trust proxy', false);
    return '';
  }
  try { app.set('trust proxy', value); } catch (e) {
    log.warn(`WOMN_TRUST_PROXY="${value}" is invalid (${e.message}) - no proxy is trusted.`);
    app.set('trust proxy', false);
    return '';
  }
  return value;
}

/**
 * @param db open database
 * @param opts.tls certificate store (src/tls.js) - optional in tests
 * @param opts.plainHttp tests only: serve the app on plain HTTP instead of redirecting
 * @param opts.dataDir where failover.json lives (tests: one folder per installation)
 */
const PERMISSIONS_POLICY = ['camera=()', 'microphone=()', 'geolocation=()', 'payment=()', 'usb=()', 'serial=()', 'hid=()', 'bluetooth=()',
  'midi=()', 'magnetometer=()', 'gyroscope=()', 'accelerometer=()', 'display-capture=()', 'screen-wake-lock=()', 'xr-spatial-tracking=()',
  'publickey-credentials-get=()', 'fullscreen=(self)', 'clipboard-read=()', 'clipboard-write=(self)'].join(', ');

export function createApp(db, { tls = null, plainHttp = false, dataDir = config.dataDir } = {}) {
  const settings = createSettings(db);
  const sessions = createSessions(db);
  const users = createUsers(db);
  const inventory = createInventory(db);
  const locations = createLocations(db);
  const scanner = createScanner({ db, settings, inventory });
  scanner.recover();
  const mailer = createMailer(settings);
  const limiter = createLoginLimiter();
  const channels = createChannels(db, mailer, settings);
  const maintenance = createMaintenance(db);
  const monitoring = createMonitoring({ db, channels, maintenance, settings });
  const nightly = createNightly({ db, settings, scanner, channels });
  const printers = createPrinters({ db, settings, channels });
  const dockerHosts = createDockerHosts(db);
  const snmpDevices = createSnmpDevices({ db, settings, channels });
  const internetLine = createInternetLine({ db, channels, message: (ip, ev) => events.queue('syslog', ip, ev, true, 'box') });
  const plugins = createPlugins({ db });
  // the keys the machine scripts, Hyper-V/libvirt scripts and scan agents are told to trust: those of this server and
  // those of the other server of a master/standby pair (they send there when this one is down) - failover comes later
  const trustedKeys = () => uniqueKeys([...(tls?.trustedKeys?.() || []), ...(failover?.peers?.() || []).flatMap((x) => x.keys)]);
  const hosts = createHosts({ db, plugins, settings, trustedKeys });
  // Serial numbers etc. already polled before this version knew how to take them over
  try { const n = syncStoredFacts(db); if (n) log.info(`Device details taken over from earlier polls: ${n} device(s)`); } catch (e) { log.warn(`Device details: ${e.message}`); }
  // Monitors/sensors that watch the same thing twice: merged once (the one that runs stays)
  try { const g = mergeDuplicatesOnce(db, settings); if (g.length) log.info(`Duplicates merged: ${g.length} group(s)`); } catch (e) { log.warn(`Merging duplicates: ${e.message}`); }
  // Sensors named after their value (once, after the update that brought it)
  try { const n = nameSensorsOnce(db, settings); if (n) log.info(`Sensors named after their value: ${n}`); } catch (e) { log.warn(`Sensor names: ${e.message}`); }
  const directory = createDirectory(settings);
  const agents = createAgents({ db, settings, inventory, scanner, trustedKeys });
  const reports = createReports({ db, settings, mailer });
  const statusPages = createStatusPages({ db, shownStatus: (m) => monitoring.shownStatus(m) });
  const proxmox = createProxmox({ db, settings, trustedKeys, channels });
  // Restart after a restore: the normal shutdown (Docker starts the container again)
  const backups = createBackups({ db, settings, dbFile: paths.db, backupsDir: paths.backups, restart: () => setTimeout(() => process.kill(process.pid, 'SIGTERM'), 800).unref() });

  // Initial setup: one-time code from the log, only as long as there is no user
  const setup = { token: null };
  if (users.count() === 0) {
    setup.token = process.env.WOMN_SETUP_TOKEN || randomToken(9);
    const bar = '='.repeat(64);
    const where = config.baseUrl || `https://<address of this server>:${config.httpsPort}`;
    console.log(`\n${bar}\n  WhatsOnMyNet - Ersteinrichtung / initial setup\n  Einrichtungscode / setup code:  ${setup.token}\n  ${where}/setup\n${bar}\n`);
  }

  const sensorChoices = createSensorChoices({ db, settings });
  // New devices and hosts get a first monitor and a few sensors by themselves
  const autoWatch = createAutoWatch({ db, settings, monitoring });
  // Event rules: chosen messages to chosen channels (mail, ticket system, webhook) - apart from the monitors
  const eventRules = createEventRules({ db, channels, settings });
  // (events is created further down - it is only asked while running)
  const silentSenders = createSilentSenders({ db, settings, channels, heardAt: (ip) => events.heardAt(ip) });
  // Is there a newer version? Only when an administrator wants it (button, or once a day while active)
  const updateCheck = createUpdateCheck({ settings, version: config.version, sourceUrl: config.sourceUrl,
    notify: (ids, ev) => channels.notifyIds(ids, { ...ev, at: new Date().toISOString() }) });
  // Failover: what only runs on the installation that is active (alone, master, or a standby that has taken over)
  const failover = createFailover({ db, settings, dataDir,
    engines: [monitoring, nightly, printers, snmpDevices, internetLine, reports, proxmox, autoWatch, eventRules, silentSenders, updateCheck],
    notify: (ev) => channels.notifyIds([], { ...ev, at: new Date().toISOString() }),
    certPem: () => tls?.current()?.cert || '',
    trustedKeys: () => tls?.trustedKeys?.() || [],
    snapshot: () => backups.snapshot(), discard: (f) => backups.discard(f),
    // the messages: created further down (they need the TLS of this server) - reached when used
    onSynced: () => events.refresh(),
    events: { exportSince: (...a) => events.exportSince(...a), importCopies: (...a) => events.importCopies(...a) },
    audit: (action, detail) => { try { db.prepare('INSERT INTO audit(at,user,action,detail) VALUES(?,?,?,?)').run(new Date().toISOString(), 'system', action, String(detail ?? '').slice(0, 500)); } catch { /* never stops */ } } });
  // Diagnostic package: the program's own log (server.js attaches it), versions, placeholders
  // (the threads are made further down - asked only when a package is made)
  const diagnostics = createDiagnostics({ db, settings, failover, tls, threads: () => ({ list: listWorker.inThread(), timeline: eventWorker.inThread(), checkpoints: checkpointer.active() }), dbFile: path.join(dataDir, 'whatsonmynet.sqlite'), backupsDir: path.join(dataDir, 'backups') });
  // A message came in: the event monitors it matches are checked right away (not only at their next turn)
  // (the event monitors read again every 5 seconds - not for each of thousands of messages a second)
  let eventMonitors = null; let eventMonitorsAt = 0;
  const eventMonitorList = () => {
    if (!eventMonitors || Date.now() - eventMonitorsAt > 5000) {
      eventMonitors = db.prepare("SELECT id, device_id, options FROM monitors WHERE type='event' AND enabled=1").all()
        .map((m) => { let o = {}; try { o = JSON.parse(m.options); } catch { /* none */ } return { id: m.id, device_id: m.device_id, o }; });
      eventMonitorsAt = Date.now();
    }
    return eventMonitors;
  };
  const events = createEvents({ db, settings, tls, onEvent: (row) => {
    const ids = eventMonitorList().filter((m) => eventMatches(row, m.o, m.device_id)).map((m) => m.id);
    if (ids.length) monitoring.soon(ids);
    eventRules.onEvent(row);
  } });
  const apiTokens = createApiTokens({ settings });
  diagnostics.useSources({ events, eventRules, apiTokens });
  // Heavy reads of the messages in threads of their own (eventworker.js): the timeline over a search counts every
  // message that matches - seconds with millions; the list and the space figures in a second one, so that a long count
  // does not hold them up. The checkpoints of the database in a third (see createCheckpointer).
  const eventWorker = createEventWorker({ db, fallback: (op, arg) => events[op](arg) });
  const listWorker = createEventWorker({ db, fallback: (op, arg) => {
    // (the same shape as from the thread)
    if (op === 'list') { const l = events.list(arg); return { list: [...l], olderFrom: l.olderFrom ?? null }; }
    return op === 'storage' ? events.storageNow() : events[op](arg);
  } });
  if (listWorker.inThread()) events.setStorageWorker(() => listWorker.run('storage'));
  const checkpointer = createCheckpointer({ db });
  events.setWriteBrake(() => checkpointer.brake());
  const ctx = { db, settings, events, eventWorker, listWorker, checkpointer, eventRules, silentSenders, apiTokens, sensorChoices, failover, autoWatch, diagnostics, sessions, users, inventory, locations, scanner, mailer, limiter, setup, tls, channels, maintenance, monitoring, nightly, printers, dockerHosts, snmpDevices, internetLine, hosts, directory, agents, reports, proxmox, backups, statusPages, updateCheck, plugins,
    // replaced by server.js: loads a new certificate into the running HTTPS server
    applyTls: () => {} };

  const app = express();
  app.disable('x-powered-by');
  ctx.trustProxy = applyTrustProxy(app, config.trustProxy);

  // Plain HTTP port: only redirects to HTTPS (a trusted reverse proxy is served)
  if (!plainHttp) {
    const httpPort = httpPortMiddleware(app, { baseUrl: config.baseUrl, httpsPort: config.httpsPort });
    app.use((req, res, next) => (req.socket.encrypted ? next() : httpPort(req, res, next)));
  }

  app.use(helmet({
    contentSecurityPolicy: {
      useDefaults: true,
      directives: {
        'script-src': ["'self'"],
        'style-src': ["'self'"],
        'img-src': ["'self'", 'data:'],
        'connect-src': ["'self'"],
        'font-src': ["'self'"],
        'form-action': ["'self'"],
        'frame-ancestors': ["'none'"],
      },
    },
    // HSTS: see https.js (never with a self-signed certificate)
    strictTransportSecurity: false,
    crossOriginOpenerPolicy: { policy: 'same-origin' },
    // The interface loads nothing from other origins; the report preview frame is same-origin
    crossOriginEmbedderPolicy: { policy: 'require-corp' },
    crossOriginResourcePolicy: { policy: 'same-origin' },
    referrerPolicy: { policy: 'same-origin' },
  }));
  // Browser features the interface never needs are switched off; clipboard-write stays for the copy buttons
  app.use((_req, res, next) => { res.setHeader('Permissions-Policy', PERMISSIONS_POLICY); next(); });
  app.use(directHstsMiddleware({ hsts: config.hsts, cert: () => tls?.describe() }));
  const proxy = proxyHttpsMiddleware(app, { baseUrl: config.baseUrl, hsts: config.hsts, hosts: createHttpsHosts(paths.httpsHosts) });
  if (proxy) app.use(proxy);

  app.get('/healthz', (_req, res) => {
    try { db.prepare('SELECT 1').get(); res.json({ ok: true, version: config.version }); }
    catch { res.status(503).json({ ok: false }); }
  });

  // Prometheus: only with a key made under Settings → Interface (Bearer); without one the endpoint does not exist.
  // No cookies, no session - and its own limit per address (a scrape every few seconds is plenty).
  const metricsLimit = rateLimit({ windowMs: 60 * 1000, limit: 120, standardHeaders: 'draft-7', legacyHeaders: false, validate: { xForwardedForHeader: false },
    handler: (_req, res) => res.status(429).type('text/plain').send('too many requests\n') });
  app.get('/metrics', metricsLimit, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!apiTokens.any()) return res.status(404).type('text/plain').send('not found\n');
    if (!apiTokens.check(req.get('authorization'))) {
      res.setHeader('WWW-Authenticate', 'Bearer realm="WhatsOnMyNet metrics"');
      return res.status(401).type('text/plain').send('key missing or wrong\n');
    }
    let role = 'master';
    try { const s = failover.status(); role = s.role === 'standby' ? `standby-${s.standby?.state || ''}` : s.role; } catch { /* alone */ }
    res.type('text/plain; version=0.0.4; charset=utf-8').send(renderMetrics(db, { version: config.version, role }));
  });

  // Status pages: without login, no cookies, no session - only what the page was made to show (see statuspages.js).
  // Unknown, switched off or not for this network: the same "not found". Own limit per address.
  const statusLimit = rateLimit({ windowMs: 60 * 1000, limit: 60, standardHeaders: 'draft-7', legacyHeaders: false, validate: { xForwardedForHeader: false },
    handler: (_req, res) => res.status(429).type('text/plain').send('too many requests\n') });
  app.get('/status/:slug', statusLimit, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    let v = null;
    try { v = statusPages.forVisitor(req.params.slug, req.ip); } catch (e) { log.error(`status page: ${e.message}`); }
    if (!v) return res.status(404).type('html').send(renderNotFound(langFromHeader(req.get('accept-language')) === 'en' ? 'en' : 'de'));
    res.type('html').send(renderStatusPage(v));
  });

  app.use(parseCookies);
  app.use(sessions.middleware);
  // Scan agents send larger result lists (own limit on that route)
  const jsonBody = express.json({ limit: '1mb' });
  app.use((req, res, next) => (req.path === '/api/agent/results' ? next() : jsonBody(req, res, next)));
  app.use((req, _res, next) => { if (!req.body || typeof req.body !== 'object') req.body = {}; next(); });

  app.use('/api', (_req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); });
  // Upper limit per address: generous for the interface (it polls every few seconds), stops scripted floods
  app.use('/api', rateLimit({
    windowMs: 60 * 1000,
    limit: 600,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    validate: { xForwardedForHeader: false },
    handler: (_req, _res, next) => next(new HttpError(429, 'err.rateLimit')),
  }));
  // CSRF protection: writing API calls need a custom header (only sent cross-site after a CORS grant - none exists)
  app.use('/api', (req, _res, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
    if (req.get('X-WOMN-Request') !== '1') return next(new HttpError(403, 'err.csrf'));
    next();
  });
  // Failover: the endpoints for the standby and the settings; on a standby the rest of the API only reads
  app.use('/api', failover.middleware());
  app.use('/api', createFailoverApi(ctx));
  app.use('/api', createApi(ctx));
  app.use('/api', createDiagnosticsApi(ctx));
  app.use('/api', createMonitoringApi(ctx));
  app.use('/api', (_req, _res, next) => next(new HttpError(404, 'err.notFound')));

  // Static files + single-page app (always revalidated: after an update the new interface arrives at once)
  app.use(express.static(config.publicDir, { index: false, redirect: false, maxAge: 0, setHeaders: (res) => res.setHeader('Cache-Control', 'no-cache') }));
  const indexHtml = path.join(config.publicDir, 'index.html');
  app.get(/^\/(?!api\/).*/, (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(indexHtml);
  });

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, _next) => {
    const lang = normalizeLang(req.user?.language || langFromHeader(req.get('accept-language')));
    let status = err.status || err.statusCode || 500;
    let code = err instanceof HttpError ? err.code : (status === 400 ? 'err.badRequest' : 'err.internal');
    if (err.type === 'entity.parse.failed' || err.type === 'entity.too.large') { status = err.type === 'entity.too.large' ? 413 : 400; code = 'err.badRequest'; }
    if (status >= 500 && !(err instanceof HttpError)) log.error(`${req.method} ${req.originalUrl}: ${err.stack || err.message}`);
    // `field` (optional): the input the error belongs to - the interface shows the message next to it
    const field = err instanceof HttpError && typeof err.field === 'string' ? err.field : undefined;
    res.status(status).json({ error: { code, message: hasKey(code) ? t(lang, code, { detail: err.detail ?? '' }) : code, detail: err.detail, field } });
  });

  return { app, ctx };
}
