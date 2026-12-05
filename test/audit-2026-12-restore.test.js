// Code audit 2026-12, restore: a key of a Hyper-V/KVM host renewed since the backup, a status-page link renewed or a
// page deleted since, and a scan agent moved to another location since must not get their old state back.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { tmp } from './helpers.js';
import { openDatabase, verifyKey, backupDatabase } from '../src/db.js';
import { createBackups, applyPendingRestore, PUSH_KEY_KINDS } from '../src/backup.js';
import '../src/proxmox.js'; // loads virt.js the way the app does (the two load each other)
import { PUSH_KINDS } from '../src/virt.js';

const sha = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
const iso = () => new Date().toISOString();

async function restoreAfter(prepare, change) {
  const dir = fs.mkdtempSync(path.join(tmp, 'c-restore-'));
  const dbFile = path.join(dir, 'whatsonmynet.sqlite');
  const backupsDir = path.join(dir, 'backups');
  let db = openDatabase(dbFile);
  verifyKey(db);
  db.prepare("INSERT INTO users(username,password_hash,role,created_at) VALUES('chef','h','admin',?)").run(iso());
  const ids = prepare(db);
  const name = path.basename(await backupDatabase(db, 10, backupsDir));
  change(db, ids);
  await createBackups({ db, settings: { get: () => 10 }, dbFile, backupsDir, restart: () => {} }).restore({ name });
  db.close();
  applyPendingRestore(dbFile, backupsDir);
  db = openDatabase(dbFile);
  return { db, ids };
}

test('the push kinds of the restore are the ones of virt.js', () => {
  assert.deepEqual(PUSH_KEY_KINDS, PUSH_KINDS);
});

test('restore: a renewed or deleted push key of a Hyper-V/KVM host does not work again', async () => {
  const { db, ids } = await restoreAfter((d) => {
    const add = d.prepare("INSERT INTO proxmox_hosts(name,kind,url,token_id,secret,created_at) VALUES(?,?,'',' ',?,?)");
    return {
      hv: add.run('HV-01', 'hyperv', sha('old-key-1'), iso()).lastInsertRowid,
      kvm: add.run('KVM-01', 'libvirt', sha('old-key-2'), iso()).lastInsertRowid,
      pve: add.run('PVE-01', 'pve', 'enc-api-secret-of-the-backup', iso()).lastInsertRowid,
    };
  }, (d, i) => {
    d.prepare('UPDATE proxmox_hosts SET secret=? WHERE id=?').run(sha('new-key-1'), i.hv);
    d.prepare('DELETE FROM proxmox_hosts WHERE id=?').run(i.kvm);
    d.prepare("UPDATE proxmox_hosts SET secret='enc-api-secret-today' WHERE id=?").run(i.pve);
  });
  try {
    const secret = (id) => db.prepare('SELECT secret FROM proxmox_hosts WHERE id=?').get(id)?.secret;
    assert.equal(secret(ids.hv), sha('new-key-1'), 'key of today');
    assert.equal(secret(ids.kvm), '', 'deleted since: comes back without a key');
    assert.equal(secret(ids.pve), 'enc-api-secret-of-the-backup', 'access data for asking a host are not touched');
  } finally { db.close(); }
});

test('restore: a renewed status-page link stays renewed, a page deleted since gets a new link', async () => {
  const { db, ids } = await restoreAfter((d) => {
    const add = d.prepare("INSERT INTO status_pages(name,slug,created_at,updated_at) VALUES(?,?,?,?)");
    return { a: add.run('Praxis', 'oldlinkaaaaaaaaaaaaaaaaa', iso(), iso()).lastInsertRowid, b: add.run('Labor', 'oldlinkbbbbbbbbbbbbbbbbb', iso(), iso()).lastInsertRowid };
  }, (d, i) => {
    d.prepare("UPDATE status_pages SET slug='newlinkaaaaaaaaaaaaaaaaa' WHERE id=?").run(i.a);
    d.prepare('DELETE FROM status_pages WHERE id=?').run(i.b);
  });
  try {
    const slug = (id) => db.prepare('SELECT slug FROM status_pages WHERE id=?').get(id).slug;
    assert.equal(slug(ids.a), 'newlinkaaaaaaaaaaaaaaaaa');
    assert.notEqual(slug(ids.b), 'oldlinkbbbbbbbbbbbbbbbbb', 'the old link of a deleted page does not work again');
    assert.match(slug(ids.b), /^[a-z0-9]{24}$/);
  } finally { db.close(); }
});

test('restore: a scan agent moved to another location keeps today\'s location', async () => {
  const { db, ids } = await restoreAfter((d) => {
    const loc = d.prepare('INSERT INTO locations(name,created_at) VALUES(?,?)');
    const zentrale = loc.run('Zentrale', iso()).lastInsertRowid;
    const filiale = loc.run('Filiale', iso()).lastInsertRowid;
    const box = d.prepare('INSERT INTO agents(name,location_id,token_hash,created_at) VALUES(?,?,?,?)').run('Box', zentrale, sha('box'), iso()).lastInsertRowid;
    return { zentrale, filiale, box };
  }, (d, i) => {
    d.prepare('UPDATE agents SET location_id=? WHERE id=?').run(i.filiale, i.box);
  });
  try {
    const a = db.prepare('SELECT location_id, token_hash, enabled FROM agents WHERE id=?').get(ids.box);
    assert.equal(a.location_id, ids.filiale, 'not back to the old location');
    assert.equal(a.token_hash, sha('box'));
    assert.equal(a.enabled, 1);
  } finally { db.close(); }
});

test('restore: an agent whose location of today is not in the backup stays switched off', async () => {
  const { db, ids } = await restoreAfter((d) => {
    const zentrale = d.prepare('INSERT INTO locations(name,created_at) VALUES(?,?)').run('Zentrale', iso()).lastInsertRowid;
    const box = d.prepare('INSERT INTO agents(name,location_id,token_hash,created_at) VALUES(?,?,?,?)').run('Box', zentrale, sha('box'), iso()).lastInsertRowid;
    return { zentrale, box };
  }, (d, i) => {
    const neu = d.prepare('INSERT INTO locations(name,created_at) VALUES(?,?)').run('Neu', '2026-12-01T00:00:00.000Z').lastInsertRowid;
    d.prepare('UPDATE agents SET location_id=? WHERE id=?').run(neu, i.box);
  });
  try {
    const a = db.prepare('SELECT location_id, enabled FROM agents WHERE id=?').get(ids.box);
    assert.equal(a.enabled, 0);
  } finally { db.close(); }
});
