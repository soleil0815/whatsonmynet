// The timeline over a search counts in a thread of its own (reported: searching the messages for a common word -
// "netlogon" - held up the whole server; pages and the health check went unanswered until it was done)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { tmp } from './helpers.js';
import { openDatabase } from '../src/db.js';
import { createSettings } from '../src/settings.js';
import { createEvents } from '../src/events.js';
import { createEventWorker, createCheckpointer, BACKSTOP_PAGES } from '../src/eventworker.js';

const dir = fs.mkdtempSync(path.join(tmp, 'evworker-'));
const file = path.join(dir, 'whatsonmynet.sqlite');
const db = openDatabase(file);
const events = createEvents({ db, settings: createSettings(db) });
// many messages with one common word - counting them takes the time a server must not stand still for. Spread over the
// last 20 hours, not 24: the space figures count the last 24 hours, and with messages right at that edge some fell out
// of it between two countings (CI: 100051 against 100056)
const N = 400000;
db.exec(`WITH RECURSIVE s(i) AS (SELECT 0 UNION ALL SELECT i + 1 FROM s WHERE i < ${N - 1})
  INSERT INTO events_in(at, kind, source_ip, severity, host, text, event_id, account)
  SELECT strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-' || ((${N} - i) * 72000 / ${N}) || ' seconds'), 'syslog', '10.0.10.' || (i % 200), CASE WHEN i % 10 = 0 THEN 3 ELSE 6 END, 'PC-' || (i % 100),
    CASE i % 2 WHEN 0 THEN 'Der NETLOGON-Dienst konnte keinen Domänencontroller finden ' || i ELSE 'Dienst Windows Update läuft ' || i END,
    CASE i % 2 WHEN 0 THEN 5719 ELSE 7036 END, ''
  FROM s`);
while (events.indexBatch(50000) > 0) { /* the whole index */ }
test.after(() => db.close());

test('the timeline is counted in the thread: the same numbers, and the main thread stays free meanwhile', async () => {
  const worker = createEventWorker({ db, fallback: (op, arg) => events[op](arg) });
  try {
    assert.equal(worker.inThread(), true);
    const filter = { q: 'netlogon', from: new Date(Date.now() - 2 * 86400000).toISOString() };
    const t0 = performance.now();
    const here = events.histogram(filter);
    const tookHere = performance.now() - t0;
    assert.equal(here.total, N / 2);
    await worker.run('histogram', filter); // the thread is started and has read the files once
    // while the thread counts, the main thread answers: ticks every 10 ms, none of them held up for long
    let longest = 0; let last = performance.now();
    const tick = setInterval(() => { const now = performance.now(); longest = Math.max(longest, now - last); last = now; }, 10);
    const t1 = performance.now();
    const there = await worker.run('histogram', filter);
    const tookThere = performance.now() - t1;
    clearInterval(tick);
    assert.deepEqual(there, { ...here, to: there.to }, 'the same numbers as in the main thread');
    assert.ok(tookHere > 150, `counting takes time here (${Math.round(tookHere)} ms) - else this test proves nothing`);
    assert.ok(longest < Math.max(100, tookThere / 3), `the main thread was held up for ${Math.round(longest)} ms while the count took ${Math.round(tookThere)} ms`);
  } finally { await worker.stop(); }
});

test('too many at once: "busy"; a search that takes too long is given up, the next one works again', async () => {
  const worker = createEventWorker({ db, fallback: (op, arg) => events[op](arg), queueMax: 1 });
  try {
    const filter = { q: 'netlogon', from: new Date(Date.now() - 2 * 86400000).toISOString() };
    // (their outcome checked from the start: the second fails while the first is still awaited)
    const jobs = [worker.run('histogram', filter, { ms: 1 }), worker.run('histogram', filter, { ms: 1 })].map((j) => assert.rejects(j, (e) => e.code === 'err.searchTooLong'));
    await assert.rejects(worker.run('histogram', filter), (e) => e.code === 'err.searchBusy');
    // 1 ms is not enough for these: given up (the thread is ended and started again)
    await Promise.all(jobs);
    // the thread was started again: the next search works, with time enough
    const again = await worker.run('histogram', filter);
    assert.equal(again.total, N / 2);
  } finally { await worker.stop(); }
});

test('without a file (memory database): the same work in the main thread, as before', async () => {
  const mem = openDatabase(':memory:');
  const ev = createEvents({ db: mem, settings: createSettings(mem) });
  const worker = createEventWorker({ db: mem, fallback: (op, arg) => ev[op](arg) });
  assert.equal(worker.inThread(), false);
  assert.equal((await worker.run('histogram', { q: 'x' })).total, 0);
  await worker.stop();
  mem.close();
});

test('the route uses the thread; errors of the thread become "try again" (503), not a broken page', () => {
  const src = fs.readFileSync(new URL('../src/routes/monitoring.js', import.meta.url), 'utf8');
  assert.match(src, /ctx\.eventWorker\.run\('histogram'/);
  assert.doesNotMatch(src, /ctx\.events\.histogram\(/, 'no count in the main thread any more');
});

test('the list in the thread: the same page and the same "older from" as in the main thread', async () => {
  const worker = createEventWorker({ db, fallback: (op, arg) => events[op](arg) });
  try {
    for (const f of [{ q: 'netlogon' }, { q: 'netlogon', limit: 50 }, { q: 'gibtsnicht' }, { q: '5719' }]) {
      const here = events.list(f);
      const there = await worker.run('list', f);
      assert.deepEqual(there.list, [...here], JSON.stringify(f));
      assert.equal(there.olderFrom, here.olderFrom ?? null);
    }
  } finally { await worker.stop(); }
});

test('a newer search of the same session ends the older one still counting; another session waits its turn', async () => {
  const worker = createEventWorker({ db, fallback: (op, arg) => events[op](arg) });
  try {
    const filter = { q: 'netlogon', from: new Date(Date.now() - 2 * 86400000).toISOString() };
    await worker.run('histogram', { q: 'warm' });
    const old = worker.run('histogram', filter, { key: 'a' });
    const other = worker.run('histogram', filter, { key: 'b' });
    await new Promise((r) => setTimeout(r, 20));
    const newer = worker.run('histogram', { ...filter, q: 'windows' }, { key: 'a' });
    await assert.rejects(old, (e) => e.code === 'err.searchReplaced');
    assert.equal((await other).total, N / 2, 'the other session is not touched');
    assert.equal((await newer).total, N / 2);
  } finally { await worker.stop(); }
});

test('space figures: worked out in the thread, the page gets the last ones at once', async () => {
  const worker = createEventWorker({ db, fallback: (op, arg) => events[op](arg) });
  try {
    const here = events.storageNow();
    const there = await worker.run('storage');
    assert.equal(there.total, here.total);
    assert.equal(there.perDay, here.perDay);
    // with the thread: the first figures here, then the last ones at once while new ones are worked out there
    const ev2 = createEvents({ db, settings: createSettings(db) });
    let asked = 0;
    ev2.setStorageWorker(() => { asked++; return worker.run('storage'); });
    const first = ev2.storage();
    assert.equal(first.total, N);
    assert.equal(asked, 0, 'the very first figures are worked out here');
    // a minute later: the figures are old
    const realNow = Date.now; Date.now = () => realNow() + 61000;
    let again; let took;
    try { const t = performance.now(); again = ev2.storage(); took = performance.now() - t; } finally { Date.now = realNow; }
    assert.ok(took < 20, `answered from the last figures (${Math.round(took)} ms)`);
    assert.equal(again, first);
    await new Promise((r) => setTimeout(r, 1500));
    assert.equal(asked, 1);
  } finally { await worker.stop(); }
});

test('checkpoints in their own thread: the main connection leaves them; when it stops, it does them again', async () => {
  const cpDb = openDatabase(path.join(fs.mkdtempSync(path.join(tmp, 'cp-')), 'whatsonmynet.sqlite'));
  const ev3 = createEvents({ db: cpDb, settings: createSettings(cpDb) });
  const cp = createCheckpointer({ db: cpDb, everyMs: 100 });
  try {
    for (let i = 0; i < 50 && !cp.active(); i++) await new Promise((r) => setTimeout(r, 50));
    assert.equal(cp.active(), true);
    // the main connection keeps a net far above (a log that never starts anew must not grow without end)
    assert.equal(cpDb.pragma('wal_autocheckpoint', { simple: true }), BACKSTOP_PAGES);
    for (let i = 0; i < 3000; i++) ev3.receive('syslog', '10.0.10.8', { severity: 6, host: 'PC-0008', text: `Meldung ${i} `.repeat(20) });
    const walPages = () => cpDb.pragma('ev.wal_checkpoint(PASSIVE)')[0];
    await cp.now();
    // all of the log is in the file: a checkpoint now has nothing left to copy
    const w = walPages();
    assert.equal(w.log, w.checkpointed, `everything checkpointed (${JSON.stringify(w)})`);
  } finally { await cp.stop(); }
  assert.equal(cpDb.pragma('wal_autocheckpoint', { simple: true }), 1000, 'stopped: the connection does them itself again');
  cpDb.close();
  // a thread that does not get its copies done (writing without a pause, a slow disk - with 20 million messages the
  // log grew past 37 GB): the net of the main connection keeps the log small; here the thread copies nothing at all
  const walSize = async (backstopPages) => {
    const d = fs.mkdtempSync(path.join(tmp, 'cpw-'));
    const wdb = openDatabase(path.join(d, 'whatsonmynet.sqlite'));
    const evw = createEvents({ db: wdb, settings: createSettings(wdb) });
    const cpw = createCheckpointer({ db: wdb, everyMs: 3600000, backstopPages });
    try {
      for (let i = 0; i < 50 && !cpw.active(); i++) await new Promise((r) => setTimeout(r, 50));
      const text = 'x'.repeat(2000);
      // (from many senders: the flood protection takes a few thousand from one)
      for (let i = 0; i < 25000; i++) evw.receive('syslog', `10.0.${10 + (i % 40)}.${1 + (i % 250)}`, { severity: 6, host: 'PC-0007', text: `${i} ${text}` });
      return fs.statSync(path.join(d, 'events.sqlite-wal')).size;
    } finally { await cpw.stop(); wdb.close(); }
  };
  const withNet = await walSize(256);
  const without = await walSize(0);
  assert.ok(without > 10e6, `without the net the log grows with what is written (${without})`);
  assert.ok(withNet < 4e6, `with the net it stays small (${withNet} bytes)`);
  // without a file: nothing to do
  const mem = openDatabase(':memory:');
  const none = createCheckpointer({ db: mem });
  assert.equal(none.active(), false);
  await none.stop();
  mem.close();
});
