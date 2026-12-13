// Heavy reads of the messages in a thread of their own: the timeline over a search counts every message that matches
// in the time range - for a common word or event id ("netlogon", 4624) hundreds of thousands to millions, seconds of
// work. In the main thread that held up the whole server for as long: no page, no API, no health check answered
// (reported: "Der Server antwortet nicht" while searching the messages). Here a second, read-only connection to the
// same files does it (WAL: readers do not wait for the writer, the writer not for them); the main thread only waits.
//
// One thread, one job at a time, in the order they came. A job that takes longer than JOB_MS is given up: the thread
// is ended (SQLite stops with it) and started again. Without a file (tests with ':memory:') or when the thread cannot
// start, the same work runs in the main thread as before.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { log } from './lib/log.js';

const JOB_MS = 120000;
// waiting jobs at most - more: "busy", try again (a page that asks again and again must not pile up work)
const QUEUE_MAX = 8;

if (!isMainThread && workerData?.womnEventWorker) {
  const { default: Database } = await import('better-sqlite3');
  const { createSettings } = await import('./settings.js');
  const { createEvents } = await import('./events.js');
  const { dbFile, eventsFile } = workerData;
  // read only: this thread never writes (no index, no counts, no cleanup - the main thread does that)
  const db = new Database(dbFile, { readonly: true, fileMustExist: true });
  db.pragma('busy_timeout = 5000');
  db.prepare('ATTACH DATABASE ? AS ev').run(eventsFile);
  const events = createEvents({ db, settings: createSettings(db) });
  const OPS = {
    histogram: (a) => events.histogram(a),
    // (an array with a property does not cross to the main thread whole: list and "older from" apart)
    list: (a) => { const l = events.list(a); return { list: [...l], olderFrom: l.olderFrom ?? null }; },
    storage: () => events.storageNow(),
  };
  parentPort.on('message', ({ id, op, arg }) => {
    try {
      if (!OPS[op]) throw new Error(`unknown job ${op}`);
      parentPort.postMessage({ id, ok: true, value: OPS[op](arg) });
    } catch (e) {
      parentPort.postMessage({ id, ok: false, error: { message: e.message, status: e.status, code: e.code } });
    }
  });
  parentPort.postMessage({ ready: true });
}

// Writing what is in the write-ahead log into the files ("checkpoint") in a thread of its own. SQLite does it by
// itself inside the commit that fills the log past 1000 pages - in the main thread, with the disk sync; measured
// with millions of messages: a cleanup step of 0.4-1.5 s instead of a few ms, the server stood still. This thread does
// it every everyMs, PASSIVE: it never waits for the writer nor the writer for it.
// The main connection keeps its own as a safety net, at BACKSTOP_PAGES: a log is only started anew by a writer that
// finds it fully copied - while messages are written without a pause (a large cleanup) that never happens, and without
// the net the log grew past 37 GB (measured with 20 million messages, the disk ran full). (journal_size_limit, db.js:
// the file shrinks again once the log starts anew.)
if (!isMainThread && workerData?.womnCheckpointer) {
  const { default: Database } = await import('better-sqlite3');
  const { dbFile, eventsFile, everyMs } = workerData;
  const db = new Database(dbFile, { fileMustExist: true });
  db.pragma('busy_timeout = 0');
  db.prepare('ATTACH DATABASE ? AS ev').run(eventsFile);
  // after each round: how many pages of the log are not in the files yet (the main thread holds back work that can
  // wait - cleanup, index - while it is many)
  const once = () => {
    try {
      let behind = 0;
      for (const p of ['wal_checkpoint(PASSIVE)', 'ev.wal_checkpoint(PASSIVE)']) { const r = db.pragma(p)[0] || {}; if (r.log > 0) behind = Math.max(behind, r.log - r.checkpointed); }
      parentPort.postMessage({ behind });
    } catch (e) { parentPort.postMessage({ warn: e.message }); }
  };
  setInterval(once, everyMs);
  parentPort.on('message', (m) => { if (m === 'now') { once(); parentPort.postMessage({ done: true }); } });
  parentPort.postMessage({ ready: true });
}

/**
 * The checkpoint thread for a connection (see above). Without a file it does nothing. If the thread stops, the
 * connection does its checkpoints by itself again (as before) - the log must never grow without end.
 */
// (pages of 4 KB: about 200 MB - never reached in operation: work that can wait is held back long before, see brake)
export const BACKSTOP_PAGES = 50000;
// How often: every 200 ms a little rather than every second a lot - with 20 million messages the larger copies held up
// the writes of the server (the disk syncs them in turn): cleanup steps of up to 0.54 s, at 200 ms up to 0.23 s (measured).
export const CHECKPOINT_MS = 200;
// Pages of the log not in the files yet above which work that can wait (cleanup, building the index) pauses until the
// thread has caught up: a large cleanup wrote faster than a slow disk takes it, the net of the main connection took
// over - with the disk sync, single steps of 4-5 s (measured with 20 million messages). Messages that come in are never
// held back.
export const BRAKE_PAGES = 2000;

export function createCheckpointer({ db, everyMs = CHECKPOINT_MS, backstopPages = BACKSTOP_PAGES, brakePages = BRAKE_PAGES }) {
  const dbFile = db?.name;
  let eventsFile = null;
  try { eventsFile = db.prepare("SELECT file FROM pragma_database_list WHERE name = 'ev'").pluck().get() || null; } catch { eventsFile = null; }
  if (!dbFile || dbFile === ':memory:' || db.memory || !eventsFile) return { stop: async () => {}, active: () => false, brake: () => false, now: async () => {} };
  let w = null; let on = false; let stopped = false; let waiting = null; let behind = 0; let behindAt = 0;
  const fallback = (why) => {
    if (on) { try { db.pragma('wal_autocheckpoint = 1000'); } catch { /* closed */ } on = false; }
    if (why && !stopped) log.warn(`Database: checkpoint thread stopped (${why}) - the server does them itself again`);
  };
  try {
    w = new Worker(new URL(import.meta.url), { workerData: { womnCheckpointer: true, dbFile, eventsFile, everyMs } });
    w.unref();
    w.on('message', (m) => {
      if (m?.ready && !stopped) { db.pragma(`wal_autocheckpoint = ${backstopPages}`); on = true; }
      if (m?.warn) log.debug(`Database: checkpoint: ${m.warn}`);
      if (typeof m?.behind === 'number') { behind = m.behind; behindAt = Date.now(); }
      if (m?.done && waiting) { const r = waiting; waiting = null; r(); }
    });
    w.on('error', (e) => fallback(e.message));
    w.on('exit', (code) => { if (!stopped) fallback(`ended ${code}`); });
  } catch (e) { fallback(e.message); }
  return {
    active: () => on,
    /**
     * Should work that can wait pause? While the log is far ahead of the files - and the thread said so lately (if it
     * stopped answering, nothing is held back for ever: the net of the main connection does the copies then).
     */
    brake: () => on && behind > brakePages && Date.now() - behindAt < 30000,
    /** a checkpoint at once (tests, the diagnostic package) */
    now: () => (on ? new Promise((r) => { waiting = r; w.postMessage('now'); }) : Promise.resolve()),
    async stop() { stopped = true; fallback(); if (w) await w.terminate().catch(() => {}); },
  };
}

/**
 * @param db the main connection (its file and the attached messages file are opened again in the thread)
 * @param fallback (op, arg) => value - the same work in the main thread (no file, or the thread does not start)
 */
export function createEventWorker({ db, fallback, queueMax = QUEUE_MAX }) {
  const jobMs = JOB_MS;
  const dbFile = db?.name;
  let eventsFile = null;
  try { eventsFile = db.prepare("SELECT file FROM pragma_database_list WHERE name = 'ev'").pluck().get() || null; } catch { eventsFile = null; }
  const usable = !!dbFile && dbFile !== ':memory:' && !db.memory && !!eventsFile;
  let worker = null; let ready = null; let nextId = 1; let broken = false;
  const pending = new Map();
  // FIFO: one job in the thread at a time; the timer runs from when it starts there, not from when it waited
  const queue = [];
  let running = null; let runningKey = null;

  function spawn() {
    const w = new Worker(new URL(import.meta.url), { workerData: { womnEventWorker: true, dbFile, eventsFile } });
    worker = w;
    w.unref();
    ready = new Promise((resolve, reject) => {
      const onMsg = (m) => { if (m?.ready) { w.off('message', onMsg); resolve(); } };
      w.on('message', onMsg);
      w.once('error', reject);
    });
    // (each handler for its own thread only: an ended one must not touch the one started after it)
    w.on('message', (m) => {
      if (worker !== w || m?.ready || !pending.has(m?.id)) return;
      const p = pending.get(m.id); pending.delete(m.id);
      clearTimeout(p.timer);
      running = null;
      if (m.ok) p.resolve(m.value); else p.reject(Object.assign(new Error(m.error?.message || 'search failed'), m.error?.status ? { status: m.error.status, code: m.error.code } : {}));
      pump();
    });
    w.on('error', (e) => { if (worker !== w) return; log.warn(`Messages: search thread: ${e.message}`); restart(e); });
    w.on('exit', (code) => { if (worker === w) restart(new Error(`search thread ended (${code})`)); });
  }

  // the thread is gone or hangs: whatever it was doing fails, the rest goes on in a new one
  function restart(err) {
    const w = worker; worker = null; ready = null;
    if (running) { const p = pending.get(running); pending.delete(running); if (p) { clearTimeout(p.timer); p.reject(err); } running = null; }
    if (w) w.terminate().catch(() => {});
    if (queue.length) pump();
  }

  async function pump() {
    if (running || !queue.length) return;
    const job = queue.shift();
    running = job.id; runningKey = job.key || null;
    try {
      if (!worker) spawn();
      await ready;
    } catch (e) {
      // the thread does not start (e.g. no worker support): from now on in the main thread, as before
      log.warn(`Messages: the search thread does not start (${e.message}) - searching in the main thread`);
      broken = true; worker = null; running = null;
      const p = pending.get(job.id); pending.delete(job.id);
      try { p.resolve(fallback(job.op, job.arg)); } catch (err) { p.reject(err); }
      while (queue.length) { const j = queue.shift(); const q = pending.get(j.id); pending.delete(j.id); try { q.resolve(fallback(j.op, j.arg)); } catch (err) { q.reject(err); } }
      return;
    }
    const p = pending.get(job.id);
    if (!p) { running = null; pump(); return; }
    const ms = job.ms || jobMs;
    p.timer = setTimeout(() => {
      log.warn(`Messages: a search took longer than ${Math.round(ms / 1000)} s - given up`);
      restart(Object.assign(new Error('search took too long'), { status: 503, code: 'err.searchTooLong' }));
    }, ms);
    worker.postMessage({ id: job.id, op: job.op, arg: job.arg });
  }

  /**
   * Does op(arg) in the thread; resolves with its result (ms: given up after that long, default JOB_MS). key: whose
   * it is (e.g. the session) - a newer job with the same key replaces one still waiting and ends one still running
   * (someone who searches again does not want the old timeline any more; it must not hold up the new one).
   */
  function run(op, arg, { ms, key } = {}) {
    if (!usable || broken) {
      try { return Promise.resolve(fallback(op, arg)); } catch (e) { return Promise.reject(e); }
    }
    if (key) {
      const superseded = () => Object.assign(new Error('replaced by a newer search'), { status: 409, code: 'err.searchReplaced' });
      for (let i = queue.length - 1; i >= 0; i--) {
        if (queue[i].key !== key) continue;
        const [old] = queue.splice(i, 1);
        const p = pending.get(old.id); pending.delete(old.id); p?.reject(superseded());
      }
      if (running && runningKey === key) restart(superseded());
    }
    if (queue.length >= queueMax) return Promise.reject(Object.assign(new Error('too many searches at once'), { status: 503, code: 'err.searchBusy' }));
    const id = nextId++;
    // (plain data only: what crosses to the thread is copied)
    const job = { id, op, arg: JSON.parse(JSON.stringify(arg ?? null)), ms, key };
    const promise = new Promise((resolve, reject) => pending.set(id, { resolve, reject, timer: null }));
    queue.push(job);
    pump();
    return promise;
  }

  async function stop() {
    for (const [, p] of pending) { clearTimeout(p.timer); p.reject(new Error('stopped')); }
    pending.clear(); queue.length = 0; running = null;
    const w = worker; worker = null;
    if (w) await w.terminate().catch(() => {});
  }

  return { run, stop, inThread: () => usable && !broken };
}
