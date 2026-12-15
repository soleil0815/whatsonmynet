// A Windows event sent again ("nachgeschickt"): NXLog CE keeps its place in the event log only when its service stops
// cleanly - after a crash or a computer switched off it sends again what it had sent. For syslog the time of a message
// is the time it came in, so failed logons of days before looked new and set off "10 in 10 minutes". Such an event is
// recognised by its own time (older than what the same computer sent before), kept, marked, and starts no rule.
import test from 'node:test';
import assert from 'node:assert/strict';
import { memoryDb } from './helpers.js';
import { createSettings } from '../src/settings.js';
import { createEvents, parseSyslog, stampOf } from '../src/events.js';

const NOW = Date.UTC(2026, 11, 15, 9, 0, 0); // 15.12.2026 10:00 in Germany
const bsd = (ms) => { const d = new Date(ms); return `${'JanFebMarAprMayJunJulAugSepOctNovDec'.slice(d.getUTCMonth() * 3, d.getUTCMonth() * 3 + 3)} ${String(d.getUTCDate()).padStart(2, ' ')} ${d.toISOString().slice(11, 19)}`; };
// as the NXLog config of the manual sends it: the time of the event in the local time of the computer, no zone
const nx = (localMs, id = 4625, host = 'PC-0019.firma.local') => parseSyslog(`<14>${bsd(localMs)} ${host} Microsoft-Windows-Security-Auditing[640]: [${id}] [Security] Fehler beim Anmelden eines Kontos. Konto, für das die Anmeldung fehlgeschlagen ist: Kontoname: max Kontodomäne: FIRMA`);
const H = 3600000;

test('the time of a message: with a zone a moment, without one the clock of the sender; RFC 3164 gets its year', () => {
  assert.deepEqual(stampOf('2026-12-10T10:30:12+01:00'), { ms: Date.UTC(2026, 11, 10, 9, 30, 12), zone: true });
  assert.deepEqual(stampOf('2026-12-10 10:30:12 +0100'), { ms: Date.UTC(2026, 11, 10, 9, 30, 12), zone: true }, 'Fluent Bit');
  assert.deepEqual(stampOf('2026-12-10T09:30:12.250Z'), { ms: Date.UTC(2026, 11, 10, 9, 30, 12, 250), zone: true });
  assert.deepEqual(stampOf('2026-12-10 10:30:12'), { ms: Date.UTC(2026, 11, 10, 10, 30, 12), zone: false });
  assert.deepEqual(stampOf('Dec 10 10:30:12', NOW), { ms: Date.UTC(2026, 11, 10, 10, 30, 12), zone: false });
  assert.deepEqual(stampOf('Dec 31 23:59:00', Date.UTC(2027, 0, 1, 0, 5)), { ms: Date.UTC(2026, 11, 31, 23, 59), zone: false }, 'new year: last year');
  assert.equal(stampOf('2026-13-01 10:00:00'), null);
  assert.equal(stampOf('gestern'), null);
  // Windows events carry it - NXLog in the head, Fluent Bit as TimeCreated; other messages do not (they never count as sent again)
  assert.equal(nx(NOW).sentZone, false);
  const fb = parseSyslog(JSON.stringify({ EventID: 4625, Channel: 'Security', Computer: 'PC-0019', TimeCreated: '2026-12-10 10:30:12 +0100', Message: 'x' }));
  assert.deepEqual([fb.sentAt, fb.sentZone], [Date.UTC(2026, 11, 10, 9, 30, 12), true]);
  assert.deepEqual(parseSyslog('<13>Oct 11 22:14:15 fs01 smartd[512]: Device /dev/sda: 8 Currently unreadable sectors'),
    { severity: 5, facility: 1, host: 'fs01', app: 'smartd', text: 'Device /dev/sda: 8 Currently unreadable sectors' });
});

test('events the computer sent before are kept and marked, but start no rule; new ones do', () => {
  const db = memoryDb();
  const fired = [];
  const ev = createEvents({ db, settings: createSettings(db), onEvent: (r) => fired.push(r.id) });
  const local = (ms) => ms + H; // the clock of the computer: an hour ahead of UTC
  const at = (ms) => new Date(ms);
  // in operation: events as they happen
  const a = ev.receive('syslog', '10.0.10.19', nx(local(NOW - 60000)), at(NOW - 59000), 'tcp');
  const b = ev.receive('syslog', '10.0.10.19', nx(local(NOW)), at(NOW + 1000), 'tcp');
  assert.deepEqual([a.sent_at, b.sent_at], [null, null]);
  // NXLog after the computer was switched off: what it had sent since 10.12. once more
  const again = [5 * 24, 4 * 24, 2].map((hAgo, i) => ev.receive('syslog', '10.0.10.19', nx(local(NOW - hAgo * H)), at(NOW + 60000 + i), 'tcp'));
  assert.deepEqual(again.map((r) => r.sent_at), ['2026-12-10T10:00:00', '2026-12-11T10:00:00', '2026-12-15T08:00:00'], 'the clock of the computer, as it said');
  assert.deepEqual(fired, [a.id, b.id], 'no rule, no monitor for them');
  assert.equal(db.prepare('SELECT sent_at FROM events_in WHERE id = ?').pluck().get(again[0].id), '2026-12-10T10:00:00');
  assert.equal(ev.status().late, 3);
  // then the events that are new: they count again
  const c = ev.receive('syslog', '10.0.10.19', nx(local(NOW + 120000)), at(NOW + 121000), 'tcp');
  assert.equal(c.sent_at, null);
  assert.deepEqual(fired, [a.id, b.id, c.id]);
  ev.stop();
});

test('no false alarm the other way: the clock going back, other computers, other messages, a first message', () => {
  const db = memoryDb();
  const fired = [];
  const ev = createEvents({ db, settings: createSettings(db), onEvent: (r) => fired.push(r.id) });
  const at = (ms) => new Date(ms);
  ev.receive('syslog', '10.0.10.19', nx(NOW + H), at(NOW), 'tcp');
  // autumn: the local clock goes back an hour - not "sent again"
  assert.equal(ev.receive('syslog', '10.0.10.19', nx(NOW), at(NOW + 1000), 'tcp').sent_at, null);
  // events of computers sent on by one collector (Windows Event Forwarding): each computer by itself - a laptop that
  // was away sends what it has now
  assert.equal(ev.receive('syslog', '10.0.10.19', nx(NOW - 30 * H, 4625, 'NB-0007.firma.local'), at(NOW + 2000), 'tcp').sent_at, '2026-12-14T03:00:00',
    'nothing known of this computer yet and more than a day old: sent again');
  assert.equal(ev.receive('syslog', '10.0.10.19', nx(NOW - 5 * H, 4625, 'NB-0008.firma.local'), at(NOW + 3000), 'tcp').sent_at, null,
    'a first message hours old: could be the time zone - counts');
  // a device that is no Windows computer, its clock back in 1970 after a power cut: its alarms stay
  const sw = ev.receive('syslog', '10.0.10.2', parseSyslog('<11>Jan  1 00:00:05 sw-01 kernel: port 5 down'), at(NOW + 4000), 'udp');
  assert.equal(sw.sent_at, null);
  // the same over a zone: 15 minutes are enough (no clock going back)
  const fb = (t, n) => parseSyslog(JSON.stringify({ EventID: 4625, Channel: 'Security', Computer: 'SRV-01', TimeCreated: t, Message: `x ${n}` }));
  assert.equal(ev.receive('syslog', '10.0.10.5', fb('2026-12-15 10:00:00 +0100', 1), at(NOW), 'tcp').sent_at, null);
  assert.equal(ev.receive('syslog', '10.0.10.5', fb('2026-12-15 09:50:00 +0100', 2), at(NOW + 1000), 'tcp').sent_at, null, 'ten minutes: order of the logs');
  assert.equal(ev.receive('syslog', '10.0.10.5', fb('2026-12-15 09:30:00 +0100', 3), at(NOW + 2000), 'tcp').sent_at, '2026-12-15T08:30:00.000Z');
  assert.equal(fired.length, 6, 'all but the two sent again');
  ev.stop();
});

test('a standby takes the mark over with the copies', () => {
  const db = memoryDb();
  const ev = createEvents({ db, settings: createSettings(db) });
  ev.receive('syslog', '10.0.10.19', nx(NOW + 3600000), new Date(NOW), 'tcp');
  // (more than 10 s later: else the standby takes it for the same message sent to both)
  const old = ev.receive('syslog', '10.0.10.19', nx(NOW - 48 * 3600000), new Date(NOW + 20000), 'tcp');
  const { rows } = ev.exportSince(0);
  assert.equal(rows.at(-1)[13], old.sent_at);
  const db2 = memoryDb();
  const ev2 = createEvents({ db: db2, settings: createSettings(db2) });
  assert.equal(ev2.importCopies(rows.concat([[99, new Date(NOW).toISOString(), 'syslog', '10.0.10.20', 6, 1, '', '', '', 'y', 4625, 'Security', '', '<b>']])), 3);
  assert.deepEqual(db2.prepare('SELECT sent_at FROM events_in ORDER BY at, source_ip').pluck().all(), [null, null, old.sent_at], 'nothing but a time is taken');
  ev.stop(); ev2.stop();
});
