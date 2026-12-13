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
  const OPS = { histogram: (a) => events.histogram(a) };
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
  let running = null;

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
    running = job.id;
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

  /** Does op(arg) in the thread; resolves with its result (ms: given up after that long, default JOB_MS) */
  function run(op, arg, { ms } = {}) {
    if (!usable || broken) {
      try { return Promise.resolve(fallback(op, arg)); } catch (e) { return Promise.reject(e); }
    }
    if (queue.length >= queueMax) return Promise.reject(Object.assign(new Error('too many searches at once'), { status: 503, code: 'err.searchBusy' }));
    const id = nextId++;
    // (plain data only: what crosses to the thread is copied)
    const job = { id, op, arg: JSON.parse(JSON.stringify(arg ?? null)), ms };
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
