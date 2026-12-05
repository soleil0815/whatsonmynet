// Code audit 2026-12, certificate files: an empty *.tmp left by a crash while the certificate was written must not be
// installed over a working pair, and an empty key.pem is not a usable pair (HTTPS would refuse every connection).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { tmp } from './helpers.js';
import { createTls } from '../src/tls.js';

const fresh = (name) => { const d = path.join(tmp, name); fs.mkdirSync(d, { recursive: true }); return d; };

test('an empty key.pem.tmp from a crash is not installed over the working key', async () => {
  const dir = fresh('tls-empty-key-tmp');
  const t = createTls(dir);
  await t.ensure();
  const before = t.current();
  fs.writeFileSync(path.join(dir, 'key.pem.tmp'), '');
  assert.equal(await t.ensure(), false, 'nothing to renew');
  const now = t.current();
  assert.equal(now.key, before.key, 'the working key stays');
  assert.equal(now.cert, before.cert);
});

test('an empty cert.pem.tmp from a crash does not replace the certificate (and so does not cost the key)', async () => {
  const dir = fresh('tls-empty-cert-tmp');
  const t = createTls(dir);
  await t.ensure();
  const before = t.current();
  fs.writeFileSync(path.join(dir, 'cert.pem.tmp'), '');
  fs.writeFileSync(path.join(dir, 'key.pem.tmp'), before.key);
  await t.ensure();
  assert.equal(t.current().key, before.key, 'same key: pinned host scripts and agents go on working');
  assert.equal(t.current().cert, before.cert);
});

test('an empty key.pem is replaced by a working pair instead of being served', async () => {
  const dir = fresh('tls-empty-key');
  const t = createTls(dir);
  await t.ensure();
  fs.writeFileSync(path.join(dir, 'key.pem'), '');
  assert.equal(await t.ensure(), true, 'a new pair');
  const now = t.current();
  assert.ok(now.key.length > 0);
});
