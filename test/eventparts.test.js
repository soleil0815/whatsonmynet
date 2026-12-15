// The search index in parts: one per day and at most so many messages each. An old part goes as a whole once its
// messages are gone (no words taken out piece by piece - with millions of messages the merging after that held up the
// server for seconds). What the index finds is always checked against the messages: the words of messages gone, and of
// numbers given again, never find anything.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { tmp } from './helpers.js';
import { openDatabase } from '../src/db.js';
import { createSettings } from '../src/settings.js';
import { createEvents } from '../src/events.js';

const dirOf = (name) => fs.mkdtempSync(path.join(tmp, `${name}-`));
const ins = db => (at, text) => db.prepare("INSERT INTO events_in(at,kind,source_ip,severity,host,text) VALUES(?, 'syslog', '10.0.10.5', 6, 'PC-0001', ?)").run(at, text).lastInsertRowid;
const partsOf = (db) => db.prepare('SELECT n, name, lo, top, closed, merged, gone_at FROM events_fts_parts ORDER BY n').all();
// the index tables themselves (not the tables FTS5 keeps for each)
const tables = (db) => db.prepare("SELECT name FROM ev.sqlite_master WHERE type = 'table' AND sql LIKE 'CREATE VIRTUAL TABLE%' ORDER BY name").pluck().all();
const texts = (rows) => rows.map((r) => r.text);
const realNow = Date.now;
const at = (msAgo = 0) => new Date(Date.now() - msAgo).toISOString();

test('a new part after so many messages and each day; the search finds across all of them', (t) => {
  t.after(() => { Date.now = realNow; });
  const db = openDatabase(path.join(dirOf('pt1'), 'whatsonmynet.sqlite'));
  const ev = createEvents({ db, settings: createSettings(db), indexPartRows: 100 });
  const add = ins(db);
  db.transaction(() => { for (let i = 0; i < 250; i++) add(at(), i % 50 ? `Meldung ${i}` : `Kennwort abgelaufen ${i}`); })();
  while (ev.indexBatch(60) > 0);
  // 60 a batch: 120, then 120, then 10 (a part closes once it has 100, after the batch that got it there)
  const p = partsOf(db).filter((x) => x.n > 0);
  assert.deepEqual(p.map((x) => [x.lo, x.top, x.closed]), [[1, 120, 1], [121, 240, 1], [241, 250, 0]]);
  assert.deepEqual(texts(ev.list({ q: 'kennwort' })).sort(), ['Kennwort abgelaufen 0', 'Kennwort abgelaufen 100', 'Kennwort abgelaufen 150', 'Kennwort abgelaufen 200', 'Kennwort abgelaufen 50']);
  assert.equal(ev.histogram({ q: 'kennwort', from: at(3600000) }).total, 5);
  // a new day: a new part, even with few messages
  Date.now = () => realNow() + 86400000;
  add(at(), 'Kennwort abgelaufen morgen');
  ev.indexBatch();
  const q = partsOf(db).filter((x) => x.n > 0);
  assert.equal(q.length, 4);
  assert.deepEqual([q[2].closed, q[3].lo, q[3].top], [1, 251, 251]);
  assert.equal(ev.list({ q: 'kennwort' }).length, 6);
  // the words of each part of the right messages (and no part from the far side of a range searched)
  assert.deepEqual(texts(ev.list({ q: 'kennwort', from: new Date(realNow() + 86400000 - 60000).toISOString() })), ['Kennwort abgelaufen morgen']);
  ev.stop();
  db.close();
});

test('a part goes as a whole once its messages are gone - after a grace time for searches still running', (t) => {
  t.after(() => { Date.now = realNow; });
  const db = openDatabase(path.join(dirOf('pt2'), 'whatsonmynet.sqlite'));
  const settings = createSettings(db);
  const ev = createEvents({ db, settings, indexPartRows: 100 });
  const add = ins(db);
  // 300 messages 40 days old, then 50 of today (kept 30 days)
  db.transaction(() => { for (let i = 0; i < 300; i++) add(at(40 * 86400000), `alt Konto ${i}`); for (let i = 0; i < 50; i++) add(at(), `neu Konto ${i}`); })();
  while (ev.indexBatch(100) > 0);
  assert.equal(partsOf(db).filter((x) => x.n > 0).length, 4);
  const before = tables(db);
  while (ev.prune() > 0);
  assert.equal(db.prepare('SELECT COUNT(*) FROM events_in').pluck().get(), 50);
  // the parts of the old messages are no longer searched, but still there
  const gone = partsOf(db).filter((x) => x.gone_at !== null).map((x) => x.name);
  assert.deepEqual(gone, ['events_fts', 'events_fts_p1', 'events_fts_p2', 'events_fts_p3']);
  assert.deepEqual(tables(db), before);
  assert.equal(ev.list({ q: 'alt' }).length, 0);
  assert.equal(ev.list({ q: 'konto' }).length, 50);
  // 5 minutes later: one a round
  Date.now = () => realNow() + 5 * 60000 + 1000;
  ev.prune();
  assert.equal(tables(db).length, before.length - 1);
  for (let i = 0; i < 5; i++) ev.prune();
  assert.deepEqual(partsOf(db).map((x) => x.name), ['events_fts_p4']);
  assert.deepEqual(tables(db), ['events_fts_p4']);
  assert.equal(ev.list({ q: 'konto' }).length, 50);
  ev.stop();
  db.close();
});

test('numbers given again: the words of messages gone never find the new ones', () => {
  const db = openDatabase(path.join(dirOf('pt3'), 'whatsonmynet.sqlite'));
  const ev = createEvents({ db, settings: createSettings(db) });
  const add = ins(db);
  for (let i = 0; i < 10; i++) add(at(), `Meldung ${i}`);
  const last = add(at(), 'Virus gefunden');
  ev.indexBatch();
  assert.equal(ev.list({ q: 'virus' }).length, 1);
  // the newest message goes (its number comes again), a new one with other words takes it
  db.prepare('DELETE FROM events_in WHERE id = ?').run(last);
  assert.equal(ev.list({ q: 'virus' }).length, 0);
  assert.equal(add(at(), 'Drucker bereit'), last, 'the same number again');
  // before and after the index took it
  assert.equal(ev.list({ q: 'virus' }).length, 0);
  assert.deepEqual(texts(ev.list({ q: 'drucker' })), ['Drucker bereit']);
  ev.indexBatch();
  assert.equal(ev.list({ q: 'virus' }).length, 0);
  assert.deepEqual(texts(ev.list({ q: 'drucker' })), ['Drucker bereit']);
  assert.equal(ev.histogram({ q: 'virus', from: at(3600000) }).total, 0);
  ev.stop();
  db.close();
});

test('a file from before the parts: its index is searched as the first part until its messages are gone', (t) => {
  t.after(() => { Date.now = realNow; });
  const dir = dirOf('pt4');
  openDatabase(path.join(dir, 'whatsonmynet.sqlite')).close();
  // the messages file as 0.64 left it: one index, kept in step by triggers
  const f = new Database(path.join(dir, 'events.sqlite'));
  f.exec(`DROP TABLE events_fts_parts; DROP TRIGGER events_fts_gone; DROP TABLE events_fts;
    CREATE VIRTUAL TABLE events_fts USING fts5(text, app, host, channel, account, source_ip, content='events_in', content_rowid='id', tokenize='unicode61 remove_diacritics 2');
    CREATE TRIGGER events_fts_gone AFTER DELETE ON events_in BEGIN
      INSERT INTO events_fts(events_fts, rowid, text, app, host, channel, account, source_ip)
        SELECT 'delete', old.id, old.text, old.app, old.host, old.channel, old.account, old.source_ip
        WHERE old.id <= (SELECT v FROM events_fts_state WHERE k = 'done');
      UPDATE events_fts_state SET v = COALESCE((SELECT MAX(id) FROM events_in), 0)
        WHERE k = 'done' AND v > COALESCE((SELECT MAX(id) FROM events_in), 0);
    END;
    CREATE TRIGGER events_fts_changed AFTER UPDATE OF text, app, host, channel, account, source_ip ON events_in
      WHEN old.id <= (SELECT v FROM events_fts_state WHERE k = 'done') BEGIN
      INSERT INTO events_fts(events_fts, rowid, text, app, host, channel, account, source_ip) VALUES ('delete', old.id, old.text, old.app, old.host, old.channel, old.account, old.source_ip);
      INSERT INTO events_fts(rowid, text, app, host, channel, account, source_ip) VALUES (new.id, new.text, new.app, new.host, new.channel, new.account, new.source_ip);
    END;
    PRAGMA user_version = 7;`);
  const add = ins(f);
  f.transaction(() => { for (let i = 0; i < 100; i++) add(at(40 * 86400000), `alt Kennwort ${i}`); for (let i = 0; i < 20; i++) add(at(), `neu Kennwort ${i}`); })();
  f.exec(`INSERT INTO events_fts(rowid, text, app, host, channel, account, source_ip) SELECT id, text, app, host, channel, account, source_ip FROM events_in;
    UPDATE events_fts_state SET v = 120 WHERE k = 'done'`);
  f.close();
  const db = openDatabase(path.join(dir, 'whatsonmynet.sqlite'));
  assert.equal(db.pragma('ev.user_version', { simple: true }), 9);
  assert.deepEqual(partsOf(db).map((x) => [x.name, x.lo, x.top, x.closed]), [['events_fts', 1, 120, 1]]);
  const ev = createEvents({ db, settings: createSettings(db) });
  assert.equal(ev.indexBatch(), 0, 'nothing to index again');
  assert.equal(ev.list({ q: 'kennwort', limit: 500 }).length, 120);
  // the old messages go: the index from before keeps its words (no more triggers), the search does not find them
  while (ev.prune() > 0);
  assert.equal(db.prepare('SELECT COUNT(*) FROM events_fts_docsize').pluck().get(), 120);
  assert.equal(ev.list({ q: 'alt' }).length, 0);
  assert.equal(ev.list({ q: 'kennwort', limit: 500 }).length, 20);
  // new messages go into a part of their own
  ins(db)(at(), 'heute Kennwort 99');
  ev.indexBatch();
  assert.deepEqual(partsOf(db).map((x) => [x.name, x.lo, x.top]), [['events_fts', 1, 120], ['events_fts_p1', 121, 121]]);
  assert.equal(ev.list({ q: 'kennwort', limit: 500 }).length, 21);
  // once the last message of the index from before is gone, it goes as a whole
  db.prepare('DELETE FROM events_in WHERE id <= 120').run();
  ev.prune();
  Date.now = () => realNow() + 6 * 60000;
  ev.prune();
  assert.deepEqual(partsOf(db).map((x) => x.name), ['events_fts_p1']);
  assert.deepEqual(tables(db), ['events_fts_p1']);
  assert.deepEqual(texts(ev.list({ q: 'kennwort' })), ['heute Kennwort 99']);
  ev.stop();
  db.close();
});
