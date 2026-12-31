// A computer runs but sends no messages any more: said once, and when it sends again - never for one that is off, that
// has no rhythm, whose messages a filter drops, or whose receiver was switched off here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, memoryDb } from './helpers.js';
import { silenceLimit, createSilentSenders } from '../src/silentsenders.js';
import { eventText } from '../src/monitor/notify.js';
import { DEFAULTS } from '../src/settings.js';

const H = 3600000;
const T0 = Date.UTC(2026, 11, 28, 12);
const iso = (ms) => new Date(ms).toISOString();

function setup() {
  const db = memoryDb();
  const own = { 'events.syslog': true, 'events.syslogTcp': true };
  const settings = { get: (k) => (k in own ? own[k] : DEFAULTS[k]), set: (k, v) => { own[k] = v; } };
  const sent = []; const heard = new Map(); const w = { now: T0, reach: ['mail'] };
  const engine = createSilentSenders({ db, settings, channels: { notifyIds: async (ids, ev) => { sent.push(ev); return w.reach; } }, heardAt: (ip) => heard.get(ip) || 0, now: () => w.now });
  const device = (name, ip, { up = T0 - 60 * 24 * H, status = 'up', monitor = true } = {}) => {
    const id = db.prepare("INSERT INTO devices(name,type,ip,created_at,updated_at) VALUES(?,'server',?,?,?)").run(name, ip, iso(T0), iso(T0)).lastInsertRowid;
    if (monitor) db.prepare("INSERT INTO monitors(name,type,target,device_id,status,status_since,created_at,updated_at) VALUES(?,'ping',?,?,?,?,?,?)").run(name, ip, id, status, iso(up), iso(T0), iso(T0));
    return id;
  };
  /** One message in every hour of the last days until `last` for which when(hour) says so */
  const sender = (ip, { host = '', days = 10, last = T0, when = () => true, eventId = null, transport = 'udp' } = {}) => {
    const end = Math.floor(last / H);
    const cnt = db.prepare("INSERT OR REPLACE INTO events_hour(hour,source_ip,kind,severity,n) VALUES(?,?,'syslog',6,1)");
    for (let h = end - days * 24; h <= end; h++) if (when(end - h)) cnt.run(h, ip);
    const add = db.prepare("INSERT INTO events_in(at,kind,source_ip,severity,host,app,text,event_id) VALUES(?,'syslog',?,6,?,'x','x',?)");
    const lastId = add.run(iso(last), ip, host, eventId).lastInsertRowid;
    db.prepare('INSERT OR REPLACE INTO event_senders(source_ip,host,first_at,last_at,last_id,transport) VALUES(?,?,?,?,?,?)').run(ip, host, iso(last - days * 24 * H), iso(last), lastId, transport);
  };
  // the oldest message kept: 20 days ago
  db.prepare("INSERT INTO events_in(at,kind,source_ip,severity,host,app,text) VALUES(?,'syslog','10.0.10.250',6,'','x','x')").run(iso(T0 - 20 * 24 * H));
  // the hours are what the test says, not what the trigger of a message counts
  return { db, own, sent, heard, w, engine, device, sender, names: () => sent.map((e) => [e.back ? 'back' : 'silent', ...e.devices.map((d) => d.name)]) };
}

test('the rhythm: steady, daily, none', () => {
  const all = Array.from({ length: 168 }, (_, i) => i);
  assert.equal(silenceLimit(all, 0, 168, false), 3);
  assert.equal(silenceLimit(all.filter((h) => h < 100 || h >= 104), 0, 168, false), 8, 'twice its longest pause');
  assert.equal(silenceLimit(all.filter((h) => h % 24 >= 8 && h % 24 < 17 && h < 120), 0, 168, true), 24, 'a Windows computer on working days');
  assert.equal(silenceLimit(all.filter((h) => h % 24 >= 8 && h % 24 < 17 && h < 120), 0, 168, false), null, 'the same from a switch');
  assert.equal(silenceLimit([3, 90], 0, 168, true), null);
  assert.equal(silenceLimit(all.slice(0, 48), 0, 48, true), null, 'two days are too few');
});

test('a running server goes silent: one notification, one when it is back', async () => {
  const s = setup();
  s.device('SRV-01', '10.0.10.5'); s.sender('10.0.10.5');
  s.w.now = T0 + 2 * H; await s.engine.round();
  assert.deepEqual(s.names(), [], 'two hours: not yet');
  s.w.now = T0 + 3.1 * H; await s.engine.round(); s.w.now += H; await s.engine.round();
  assert.deepEqual(s.names(), [['silent', 'SRV-01']]);
  assert.equal(s.engine.list()[0].since, iso(T0));
  s.db.prepare('UPDATE event_senders SET last_at=?').run(iso(s.w.now)); await s.engine.round();
  assert.deepEqual(s.names(), [['silent', 'SRV-01'], ['back', 'SRV-01']]);
  assert.deepEqual(s.engine.list(), []);
  assert.match(eventText(s.sent[0], 'de'), /SRV-01 läuft, schickt aber keine Meldungen mehr/);
  assert.match(eventText(s.sent[1], 'en'), /Sends messages again: SRV-01/);
});

test('nobody reached: tried again; back is only said to someone who was told', async () => {
  const s = setup();
  s.device('SRV-01', '10.0.10.5'); s.sender('10.0.10.5');
  s.w.reach = []; s.w.now = T0 + 4 * H; await s.engine.round(); await s.engine.round();
  assert.equal(s.sent.length, 2);
  s.db.prepare('UPDATE event_senders SET last_at=?').run(iso(s.w.now)); await s.engine.round();
  assert.equal(s.sent.length, 2);
});

test('not said: off, down, in maintenance, just started, unknown, no rhythm, filtered, moved, muted', async () => {
  const s = setup();
  s.device('ohne Monitor', '10.0.10.11', { monitor: false }); s.sender('10.0.10.11');
  s.device('aus', '10.0.10.12', { status: 'down' }); s.sender('10.0.10.12');
  s.device('Wartung', '10.0.10.13', { status: 'maintenance' }); s.sender('10.0.10.13');
  s.device('eben gestartet', '10.0.10.14', { up: T0 + 3 * H }); s.sender('10.0.10.14');
  s.sender('10.0.10.15');
  s.device('Switch', '10.0.10.16'); s.sender('10.0.10.16', { when: (ago) => ago % 30 === 0 });
  s.device('gefiltert', '10.0.10.17'); s.sender('10.0.10.17'); s.heard.set('10.0.10.17', T0 + 4 * H);
  s.device('PC-0021', '10.0.10.18'); s.sender('10.0.10.18', { host: 'PC-0021' }); s.sender('10.0.10.19', { host: 'PC-0021', last: T0 + 4 * H });
  s.device('stumm', '10.0.10.20'); s.sender('10.0.10.20'); s.engine.setMuted('10.0.10.20', true);
  s.device('neu', '10.0.10.21'); s.sender('10.0.10.21', { days: 2 });
  s.w.now = T0 + 5 * H; await s.engine.round();
  assert.deepEqual(s.names(), []);
  s.engine.setMuted('10.0.10.20', false); await s.engine.round();
  assert.deepEqual(s.names(), [['silent', 'stumm']], 'no longer muted: said');
  assert.equal(s.engine.muted().size, 0);
});

test('the receiver was switched off here: no wonder', async () => {
  const s = setup();
  s.device('SRV-01', '10.0.10.5'); s.sender('10.0.10.5', { transport: 'tcp' });
  s.own['events.syslogTcp'] = false; s.w.now = T0 + 5 * H; await s.engine.round();
  assert.deepEqual(s.names(), []);
});

test('a Windows computer on working days: after 24 hours of running, not after a weekend off', async () => {
  const s = setup();
  const days = (ago) => ago % 24 < 9 && Math.floor(ago / 24) < 5;
  s.device('PC-0001', '10.0.10.31', { up: T0 + 62 * H }); s.sender('10.0.10.31', { when: days, eventId: 4634 });
  s.w.now = T0 + 70 * H; await s.engine.round();
  assert.deepEqual(s.names(), [], 'off over the weekend, on for 8 hours');
  s.w.now = T0 + 87 * H; await s.engine.round();
  assert.deepEqual(s.names(), [['silent', 'PC-0001']]);
});

test('the host script shows that it runs; many at once are one notification and point to the receiving side', async () => {
  const s = setup();
  for (let i = 1; i <= 4; i++) {
    const id = s.device(`SRV-0${i}`, `10.0.10.4${i}`, { monitor: false }); s.sender(`10.0.10.4${i}`);
    s.db.prepare('INSERT INTO host_reports(device_id, at, data) VALUES(?,?,?)').run(id, iso(T0 + 4 * H), JSON.stringify({ uptime: 9e5 }));
  }
  s.w.now = T0 + 4 * H; await s.engine.round();
  assert.equal(s.sent.length, 1);
  assert.deepEqual([s.sent[0].devices.length, s.sent[0].all], [4, true]);
});

test('after a start of the server the silence counts anew; switched off: shown, not sent', async () => {
  const s = setup();
  s.device('SRV-01', '10.0.10.5'); s.sender('10.0.10.5');
  s.w.now = T0 + 10 * H; s.engine.start(); s.engine.stop(); await s.engine.round();
  assert.deepEqual(s.engine.list(), []);
  s.own['events.silentNotify'] = false; s.w.now = T0 + 14 * H; await s.engine.round();
  assert.deepEqual([s.engine.list().length, s.sent.length], [1, 0]);
});

test('the page: settings, muting per sender, rights', async () => {
  const app = await startApp();
  try {
    const { call, db, ctx } = app;
    assert.equal((await call('POST', '/api/setup', { username: 'testadmin', password: 'Sicher-Passwort-1', code: 'setup-123' })).status, 200);
    const at = new Date().toISOString();
    db.prepare("INSERT INTO event_senders(source_ip,host,first_at,last_at,last_id) VALUES('10.0.10.5','SRV-01',?,?,0)").run(at, at);
    db.prepare("INSERT INTO silent_senders(source_ip,since) VALUES('10.0.10.5',?)").run(at);
    let r = (await call('GET', '/api/events/senders')).data;
    assert.deepEqual([r.settings.silentNotify, r.silent.map((x) => x.name), r.senders[0].silentSince, r.senders[0].silentMuted], [true, ['SRV-01'], at, false]);
    assert.equal((await call('PUT', '/api/events/senders/filter', { source: '10.0.10.5', min: null, silentMuted: true })).status, 200);
    r = (await call('GET', '/api/events/senders')).data;
    assert.deepEqual([r.silent, r.senders[0].silentMuted], [[], true]);
    assert.equal((await call('PUT', '/api/events/settings', { keepDays: 30, silentNotify: false, silentChannels: [3, 'x', -1] })).status, 200);
    assert.deepEqual([ctx.settings.get('events.silentNotify'), ctx.settings.get('events.silentChannels')], [false, [3]]);
    // dropped by a filter: heard all the same
    ctx.events.setSenderFilter('10.0.10.6', -1);
    ctx.events.receive('syslog', '10.0.10.6', { severity: 6, text: 'x' });
    assert.ok(ctx.events.heardAt('10.0.10.6') > Date.now() - 5000);
  } finally { app.close(); }
});
