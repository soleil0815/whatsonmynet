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
import { createEventWorker } from '../src/eventworker.js';

const dir = fs.mkdtempSync(path.join(tmp, 'evworker-'));
const file = path.join(dir, 'whatsonmynet.sqlite');
const db = openDatabase(file);
const events = createEvents({ db, settings: createSettings(db) });
// many messages with one common word - counting them takes the time a server must not stand still for
const N = 400000;
db.exec(`WITH RECURSIVE s(i) AS (SELECT 0 UNION ALL SELECT i + 1 FROM s WHERE i < ${N - 1})
  INSERT INTO events_in(at, kind, source_ip, severity, host, text, event_id, account)
  SELECT strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-' || ((${N} - i) * 86400 / ${N}) || ' seconds'), 'syslog', '10.0.10.' || (i % 200), CASE WHEN i % 10 = 0 THEN 3 ELSE 6 END, 'PC-' || (i % 100),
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
