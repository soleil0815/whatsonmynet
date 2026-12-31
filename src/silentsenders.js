// A computer that runs but sends no messages any more: its log shipper has crashed, someone switched logging off, a
// firewall is in between - nobody notices, because ping stays green. This says so, once, and when it sends again.
//
// Only what is sure is reported:
//   - the machine runs all the time: a monitor of the device (ping, website, port …) is up, or its host script reports.
//     Off or without any monitor = nothing is said here (that is what the monitors are for)
//   - it normally sends. From the hour counts of the week before its last message:
//       steady  messages in 95 % of the hours → silent for 3 hours, or twice its longest pause if that is longer
//       daily   a Windows computer with messages on 5 of 7 days → silent for 24 hours while it was running
//     all others (a switch with a message now and then) are left alone
//   - silence counts from its last message, from when the machine came up, and from the start of this server
// Many at once are one notification. Only the active installation says something (failover.js starts and stops this).
import { log } from './lib/log.js';

const HOUR = 3600000;
const ROUND_MS = 10 * 60 * 1000;
const FIRST_MS = 15 * 60 * 1000;
const WEEK_H = 168;
const MIN_DAYS = 3;
const STEADY_MIN_H = 3;
const DAILY_H = 24;
const REPORT_FRESH_MS = 20 * 60 * 1000;
const RECEIVER = { udp: 'events.syslog', tcp: 'events.syslogTcp', tls: 'events.syslogTls', trap: 'events.traps' };
const parse = (s) => { try { return JSON.parse(s) || {}; } catch { return {}; } };

/** Hours of silence after which it is unusual for a sender - null: it has no rhythm. hours: the hours (since 1970) with
 * messages, [from, to) the time they were looked for in */
export function silenceLimit(hours, from, to, windows) {
  const len = to - from;
  if (len < MIN_DAYS * 24) return null;
  const h = [...new Set(hours)].filter((x) => x >= from && x < to).sort((a, b) => a - b);
  if (h.length >= len * 0.95) {
    let gap = 0; let before = from - 1;
    for (const x of [...h, to]) { gap = Math.max(gap, x - before - 1); before = x; }
    return Math.max(STEADY_MIN_H, gap * 2);
  }
  // days counted back from the end, not by the calendar
  const days = new Set(h.map((x) => Math.floor((to - 1 - x) / 24)));
  return windows && days.size >= Math.ceil((len / 24) * (5 / 7)) ? DAILY_H : null;
}

export function createSilentSenders({ db, settings, channels, heardAt = () => 0, now = () => Date.now() }) {
  let timer = null; let first = null; let startedAt = now(); let busy = false;
  const devices = db.prepare("SELECT id, name FROM devices WHERE ip=? LIMIT 2");
  const monitors = db.prepare("SELECT status, status_since FROM monitors WHERE device_id=? AND enabled=1 AND type NOT IN ('sensor','event','docker','push')");
  const report = db.prepare('SELECT at, data FROM host_reports WHERE device_id=?');
  // one seek per hour (the key begins with the hour) - not a pass over the counts of all senders
  const hoursOf = db.prepare(`WITH RECURSIVE t(h) AS (SELECT ? UNION ALL SELECT h + 1 FROM t WHERE h + 1 < ?)
    SELECT h FROM t WHERE EXISTS (SELECT 1 FROM events_hour e WHERE e.hour = t.h AND e.source_ip = ? AND e.n > 0)`).pluck();

  /** Since when the device runs without a break (ms), or null when that is not known */
  function runningSince(deviceId) {
    const list = monitors.all(deviceId);
    if (list.some((m) => m.status === 'maintenance' || m.status === 'down')) return null;
    const since = list.filter((m) => m.status === 'up' && m.status_since).map((m) => Date.parse(m.status_since));
    const r = report.get(deviceId);
    if (r && now() - Date.parse(r.at) < REPORT_FRESH_MS) {
      const up = Number(parse(r.data).uptime) || 0;
      if (up > 0) since.push(Date.parse(r.at) - up * 1000);
    }
    return since.length ? Math.min(...since) : null;
  }
  const lastOf = (s) => Math.max(Date.parse(s.last_at) || 0, heardAt(s.source_ip));

  /** Is this sender silent though it runs? { since } or null */
  function judge(s, oldest) {
    const last = lastOf(s);
    if (now() - Math.max(last, startedAt) < STEADY_MIN_H * HOUR) return null;
    // the way it sent is switched off here: then it is no wonder
    // read by WhatsOnMyNet itself (FRITZ!Box): it does not send
    if (s.transport === 'box') return null;
    if (RECEIVER[s.transport] && !settings.get(RECEIVER[s.transport])) return null;
    const own = devices.all(s.source_ip);
    if (own.length !== 1) return null;
    const up = runningSince(own[0].id);
    if (up === null) return null;
    const quiet = now() - Math.max(last, up, startedAt);
    if (quiet < STEADY_MIN_H * HOUR) return null;
    // the same computer sends from another address by now
    if (s.host && db.prepare('SELECT 1 FROM event_senders WHERE host=? AND source_ip<>? AND last_at > ?').get(s.host, s.source_ip, s.last_at)) return null;
    const to = Math.floor(Date.parse(s.last_at) / HOUR) + 1;
    const from = Math.max(to - WEEK_H, Math.ceil(oldest / HOUR));
    if (Date.parse(s.first_at) > from * HOUR + HOUR) return null;
    const ev = db.prepare('SELECT event_id FROM events_in WHERE id=?').get(s.last_id);
    const limit = silenceLimit(hoursOf.all(from, to, s.source_ip), from, to, Number.isInteger(ev?.event_id));
    return limit !== null && quiet >= limit * HOUR ? { since: new Date(last).toISOString(), name: own[0].name } : null;
  }

  async function round() {
    if (busy) return { silent: 0, back: 0 };
    busy = true;
    try {
      const state = new Map(db.prepare('SELECT * FROM silent_senders').all().map((r) => [r.source_ip, r]));
      const senders = db.prepare('SELECT source_ip, host, first_at, last_at, last_id, transport FROM event_senders').all();
      const known = new Set(senders.map((s) => s.source_ip));
      const oldest = Date.parse(db.prepare('SELECT at FROM events_in ORDER BY id LIMIT 1').pluck().get() || '') || now();
      const back = []; let n = 0;
      for (const s of senders) {
        // thousands of senders: the server goes on in between
        if (++n % 100 === 0) await new Promise((r) => setImmediate(r));
        const st = state.get(s.source_ip);
        if (st?.since) {
          if (lastOf(s) > Date.parse(st.since) + 1000) {
            db.prepare('UPDATE silent_senders SET since=NULL, told=0 WHERE source_ip=?').run(s.source_ip);
            if (st.told && !st.muted) back.push({ name: devices.get(s.source_ip)?.name || s.host || s.source_ip, ip: s.source_ip, since: st.since });
          }
          continue;
        }
        if (st?.muted) continue;
        const j = judge(s, oldest);
        if (j) db.prepare('INSERT INTO silent_senders(source_ip, since) VALUES(?,?) ON CONFLICT(source_ip) DO UPDATE SET since=excluded.since, told=0').run(s.source_ip, j.since);
      }
      // all its messages are gone by age: nothing to compare with any more
      for (const [ip, st] of state) if (!known.has(ip) && st.since) db.prepare('UPDATE silent_senders SET since=NULL, told=0 WHERE source_ip=?').run(ip);
      db.prepare('DELETE FROM silent_senders WHERE since IS NULL AND muted=0').run();
      const on = !!settings.get('events.silentNotify');
      const to = settings.get('events.silentChannels');
      const open = on ? list().filter((x) => !x.told) : [];
      if (open.length) {
        const reached = await channels.notifyIds(to, { kind: 'silentSenders', devices: open.map(({ name, ip, since }) => ({ name, ip, since })), all: senders.length > 2 && list().length >= senders.length / 2, at: new Date(now()).toISOString() });
        log.info(`Messages: ${open.length} sender(s) run but send nothing any more: ${open.slice(0, 5).map((x) => x.name).join(', ')}${reached.length ? '' : ' - nobody reached'}`);
        // nobody reached (mail server down): again next round
        if (reached.length) for (const x of open) db.prepare('UPDATE silent_senders SET told=1 WHERE source_ip=?').run(x.ip);
      }
      if (on && back.length) await channels.notifyIds(to, { kind: 'silentSenders', back: true, devices: back, at: new Date(now()).toISOString() });
      return { silent: open.length, back: back.length };
    } finally { busy = false; }
  }

  /** Those silent now: [{ ip, name, device_id, since, told }] */
  function list() {
    return db.prepare(`SELECT q.source_ip ip, q.since, q.told, s.host, (SELECT d.id FROM devices d WHERE d.ip=q.source_ip LIMIT 1) device_id, (SELECT d.name FROM devices d WHERE d.ip=q.source_ip LIMIT 1) device_name
      FROM silent_senders q LEFT JOIN event_senders s ON s.source_ip=q.source_ip WHERE q.since IS NOT NULL AND q.muted=0 ORDER BY q.since`).all()
      .map((r) => ({ ip: r.ip, name: r.device_name || r.host || r.ip, device_id: r.device_id, since: r.since, told: !!r.told }));
  }

  return {
    round,
    list,
    muted: () => new Set(db.prepare('SELECT source_ip FROM silent_senders WHERE muted=1').pluck().all()),
    /** No warning for this sender (a device meant to be silent), or again */
    setMuted(ip, on) {
      if (on) db.prepare('INSERT INTO silent_senders(source_ip, muted) VALUES(?,1) ON CONFLICT(source_ip) DO UPDATE SET muted=1, since=NULL, told=0').run(ip);
      else db.prepare('DELETE FROM silent_senders WHERE source_ip=? AND muted=1').run(ip);
    },
    start() {
      if (timer) return;
      startedAt = now();
      const run = () => round().catch((e) => log.warn(`Silent senders: ${e.message}`));
      timer = setInterval(run, ROUND_MS); timer.unref();
      first = setTimeout(run, FIRST_MS); first.unref();
    },
    stop() { clearInterval(timer); clearTimeout(first); timer = null; },
  };
}
