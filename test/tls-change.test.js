// Changing the HTTPS certificate: the page learns beforehand whether the key changes and what trusts the current key
// (reported: after uploading an own certificate all host scripts and the standby stopped without any hint)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { startApp, tmp } from './helpers.js';
import { createTls, keyPin, keyInfo } from '../src/tls.js';
import { hostScript } from '../src/hostscripts.js';
import { unzip } from '../src/lib/zip.js';

const dir = fs.mkdtempSync(path.join(tmp, 'tls-change-'));
const tls = createTls(path.join(dir, 'tls'));
await tls.ensure();
const app = await startApp({ setupToken: 'tls-setup', tls, dataDir: dir });
const { call, ctx } = app;
test.after(async () => { ctx.failover?.stop(); await app.close(); });

const own = (name, key = null) => {
  const k = key || path.join(dir, `${name}-k.pem`);
  if (!key) execFileSync('openssl', ['ecparam', '-genkey', '-name', 'prime256v1', '-noout', '-out', k], { stdio: 'ignore' });
  const c = path.join(dir, `${name}-c.pem`);
  execFileSync('openssl', ['req', '-x509', '-key', k, '-nodes', '-days', '30', '-subj', '/CN=womn.firma.local', '-addext', 'subjectAltName=DNS:womn.firma.local', '-out', c], { stdio: 'ignore' });
  return { cert: fs.readFileSync(c, 'utf8'), key: fs.readFileSync(k, 'utf8'), keyFile: k };
};

test('setup', async () => {
  assert.equal((await call('POST', '/api/setup', { code: 'tls-setup', username: 'admin', password: 'Admin-Passwort-1', email: 'a@firma.local' })).status, 200);
});

test('dependents: host scripts, Hyper-V/libvirt scripts, scan agents and a standby are counted', async () => {
  let d = (await call('GET', '/api/tls/dependents')).data;
  assert.deepEqual(d, { source: 'self-signed', hostScripts: 0, pushHosts: 0, scanAgents: 0, standby: false });
  assert.equal((await call('POST', '/api/hosts', { name: 'PC-0001', os: 'windows', server: 'https://womn.firma.local' })).status, 201);
  assert.equal((await call('POST', '/api/hosts', { name: 'srv-linux', os: 'linux', server: 'https://womn.firma.local' })).status, 201);
  const loc = (await call('POST', '/api/locations', { name: 'Außenstelle', subnets: ['10.0.10.0/24'] })).data;
  assert.equal((await call('POST', '/api/agents', { name: 'Nord', location_id: loc.id })).status, 201);
  const hv = ctx.proxmox.create({ name: 'Hyper-V Cluster', kind: 'hyperv', url: 'egal', token_id: 'egal' });
  ctx.proxmox.create({ name: 'KVM', kind: 'libvirt', url: 'egal', token_id: 'egal' }); // no script yet: not counted
  const s = (await call('POST', `/api/proxmox/${hv.id}/token`, { server: 'https://womn.firma.local' })).data;
  // the Hyper-V script trusts the key too - it stays when the self-signed certificate is renewed (before only the fingerprint)
  const x = new crypto.X509Certificate(tls.current().cert);
  assert.ok(s.text.includes(`$PublicKey = '${keyPin(x.publicKey)}'`), 'Hyper-V script pins the key');
  d = (await call('GET', '/api/tls/dependents')).data;
  assert.deepEqual(d, { source: 'self-signed', hostScripts: 2, pushHosts: 1, scanAgents: 1, standby: false });
  // a master with a standby that has been in touch
  ctx.failover.makeMaster();
  assert.equal((await call('GET', '/api/tls/dependents')).data.standby, false, 'no standby paired yet');
  const status = ctx.failover.status;
  ctx.failover.status = () => ({ ...status(), master: { createdAt: null, peer: { ip: '10.0.10.6', version: '0.62.3', at: new Date().toISOString() } } });
  try { assert.equal((await call('GET', '/api/tls/dependents')).data.standby, true); } finally { ctx.failover.status = status; }
  // on a standby nothing trusts its key: the scripts and agents send to the master
  ctx.failover.status = () => ({ ...status(), role: 'standby' });
  try { assert.deepEqual((await call('GET', '/api/tls/dependents')).data, { source: 'self-signed', hostScripts: 0, pushHosts: 0, scanAgents: 0, standby: false }); } finally { ctx.failover.status = status; }
});

test('an upload is only checked with check: true - same key or a new one; nothing is installed', async () => {
  const before = tls.describe().fingerprint;
  const mine = own('mine');
  const r = await call('POST', '/api/tls', { cert: mine.cert, key: mine.key, check: true });
  assert.equal(r.status, 200);
  assert.deepEqual(r.data, { sameKey: false });
  assert.equal(tls.describe().fingerprint, before, 'not installed');
  assert.equal(tls.describe().source, 'self-signed');
  // the same key as the current certificate (e.g. the self-signed key signed by the own CA)
  const curKey = path.join(dir, 'cur-k.pem');
  fs.writeFileSync(curKey, tls.current().key);
  const same = own('same', curKey);
  assert.deepEqual((await call('POST', '/api/tls', { cert: same.cert, key: same.key, check: true })).data, { sameKey: true });
  // a broken upload is refused as before
  assert.equal((await call('POST', '/api/tls', { cert: mine.cert, key: same.key, check: true })).status, 400);
  // installed without check, as before - the self-signed one is kept (scripts set up with its key need it)
  const prev = tls.current().cert;
  const inst = await call('POST', '/api/tls', { cert: mine.cert, key: mine.key });
  assert.equal(inst.status, 200);
  assert.ok(fs.readdirSync(path.join(dir, 'tls')).some((f) => /^cert\.pem\..*\.bak$/.test(f) && fs.readFileSync(path.join(dir, 'tls', f), 'utf8') === prev), 'self-signed certificate kept');
  assert.equal(tls.describe().source, 'custom');
  assert.deepEqual((await call('POST', '/api/tls', { cert: mine.cert, key: mine.key, check: true })).data, { sameKey: true });
});

test('prepared certificate: its key goes out with every answer, who knows it is shown, then it is switched to', async () => {
  // a certificate is in use (from the test above) - prepare one with a new key
  const before = tls.describe().fingerprint;
  const next = own('next');
  const st = await call('POST', '/api/tls', { cert: next.cert, key: next.key, stage: true });
  assert.equal(st.status, 200);
  assert.equal(tls.describe().fingerprint, before, 'still the old one in use');
  const nextKey = keyInfo(new crypto.X509Certificate(next.cert).publicKey);
  const curKey = keyInfo(tls.describe().x509.publicKey);
  assert.deepEqual(tls.trustedKeys().map((k) => k.id), [curKey.id, nextKey.id]);
  let s = (await call('GET', '/api/tls/staged')).data;
  assert.equal(s.staged.fingerprint, new crypto.X509Certificate(next.cert).fingerprint256);
  assert.equal(s.staged.key, undefined, 'no key material on the page');
  // a Windows machine reports: the answer names both keys in the Windows form
  const win = (await call('POST', '/api/hosts', { name: 'PC-0002', os: 'windows', server: 'https://womn.firma.local' })).data;
  const dev = ctx.db.prepare("INSERT INTO devices(name, type, ip, mac, created_at, updated_at) VALUES('PC-0002', 'computer', '10.0.10.22', 'aa:bb:cc:00:00:22', ?, ?)").run(new Date().toISOString(), new Date().toISOString()).lastInsertRowid;
  ctx.db.prepare('UPDATE host_tokens SET device_id=? WHERE id=?').run(dev, win.id);
  const push = async (token, trust) => (await call('POST', '/api/hosts/push', { hostname: 'PC-0002', os: 'Windows Server 2022', macs: ['aa:bb:cc:00:00:22'], ips: ['10.0.10.22'] },
    { who: 'script', headers: { Authorization: `Bearer ${token}`, ...(trust ? { 'X-WOMN-Trust': trust } : {}) } })).data;
  const ans = await push(win.token, curKey.id);
  assert.equal(ans.trust, `${curKey.id}=${curKey.win},${nextKey.id}=${nextKey.win}`);
  s = (await call('GET', '/api/tls/staged')).data;
  assert.deepEqual([s.ready.scripts.ready, s.ready.scripts.missing], [0, ['PC-0002']]);
  await push(win.token, `${curKey.id},${nextKey.id}`);
  s = (await call('GET', '/api/tls/staged')).data;
  assert.deepEqual([s.ready.scripts.ready, s.ready.scripts.total], [1, 1]);
  // a scan agent learns the keys with its poll and reports them back
  const agent = ctx.db.prepare('SELECT * FROM agents').get();
  assert.deepEqual(ctx.agents.poll(agent, nextKey.id).trust, [{ id: curKey.id, pin: curKey.pin }, { id: nextKey.id, pin: nextKey.pin }]);
  assert.equal((await call('GET', '/api/tls/staged')).data.ready.agents.ready, 1);
  // switched: the prepared one is in use, the old one kept, the answer names only the new key
  // the diagnostics package shows the pending switch (kind, dates, key ids - no names)
  const zipRes = await call('GET', '/api/diagnostics/package?days=1', undefined, { raw: true });
  const env = JSON.parse(unzip(Buffer.from(await zipRes.arrayBuffer()))['umgebung.json'].toString('utf8'));
  assert.deepEqual([env.tls.inUse.key, env.tls.staged.key, env.tls.staged.source], [curKey.id, nextKey.id, 'custom']);
  assert.ok(!JSON.stringify(env.tls).includes('womn.firma.local'));
  const prev = tls.current().cert;
  assert.equal((await call('POST', '/api/tls/staged/commit')).status, 200);
  assert.equal(tls.describe().fingerprint, new crypto.X509Certificate(next.cert).fingerprint256);
  assert.ok(fs.readdirSync(path.join(dir, 'tls')).some((f) => /^cert\.pem\..*\.bak$/.test(f) && fs.readFileSync(path.join(dir, 'tls', f), 'utf8') === prev), 'the previous certificate is kept');
  assert.equal((await call('GET', '/api/tls/staged')).data.staged, null);
  assert.equal((await push(win.token, nextKey.id)).trust, `${nextKey.id}=${nextKey.win}`);
  assert.equal((await call('POST', '/api/tls/staged/commit')).status, 409, 'nothing prepared');
  // a new self-signed one prepared and discarded: nothing changes
  assert.equal((await call('POST', '/api/tls/self-signed', { stage: true })).status, 200);
  assert.equal(tls.trustedKeys().length, 2);
  assert.equal((await call('DELETE', '/api/tls/staged')).status, 200);
  assert.deepEqual(tls.trustedKeys().map((k) => k.id), [nextKey.id]);
  assert.equal(tls.describe().fingerprint, new crypto.X509Certificate(next.cert).fingerprint256);
});

test('Linux script keeps the keys named in the answer and trusts them on the next run (no CA on the machine)', () => {
  const ldir = fs.mkdtempSync(path.join(dir, 'lnx-'));
  const bin = path.join(ldir, 'bin');
  fs.mkdirSync(bin);
  const w = (name, body) => fs.writeFileSync(path.join(bin, name), `#!/bin/sh\n${body}\n`, { mode: 0o755 });
  w('id', 'echo 1000');
  w('hostname', 'echo web01');
  // the search for updates after a run: a stand-in - the real apt-get of a GitHub runner took longer than the time allowed
  w('apt-get', 'exit 0'); w('dnf', 'exit 0');
  w('crontab', `if [ "$1" = -l ]; then cat "${ldir}/crontab" 2>/dev/null; else cat > "${ldir}/crontab"; fi`);
  const a = `${'a'.repeat(42)}A=`; const b = `${'b'.repeat(42)}B=`;
  // the answer names the key in use and a prepared one (as WhatsOnMyNet does)
  // like curl: the answer into the file of -o, the HTTP status for -w
  const curl = (answer) => `printf '%s\\n' "$*" >> "${ldir}/args"; cat > /dev/null; out=""; prev=""; for x in "$@"; do [ "$prev" = -o ] && out=$x; prev=$x; done; printf '%s' '${answer}' > "$out"; printf 200`;
  w('curl', curl(`{"ok":true,"plugins":"","nics":false,"trust":"0123456789abcdef=sha256//${a},fedcba9876543210=sha256//${b}"}`));
  const s = hostScript('linux', { url: 'https://womn:8443/api/hosts/push', token: 'tok-123', pin: { spki: 'OWN=' } });
  const file = path.join(ldir, s.file);
  fs.writeFileSync(file, s.text);
  execFileSync('sh', ['-n', file]);
  // nothing of the machine running the tests is read (checks, plugins, sensors) - on a busy runner that alone took
  // longer than the time allowed (the security update failed on it)
  const none = path.join(ldir, 'none');
  const env = { PATH: `${bin}:/usr/bin:/bin`, HOME: ldir, WOMN_CHECKS: none, WOMN_PLUGINS: none, WOMN_HWMON: none, WOMN_THERMAL: none };
  execFileSync('sh', [file], { env, timeout: 60000 });
  assert.equal(fs.readFileSync(path.join(ldir, '.cache/whatsonmynet/keys'), 'utf8'), `0123456789abcdef=sha256//${a},fedcba9876543210=sha256//${b}\n`);
  fs.writeFileSync(path.join(ldir, 'args'), '');
  execFileSync('sh', [path.join(ldir, '.local/bin/womn-host.sh'), '--run'], { env, timeout: 60000 });
  const args = fs.readFileSync(path.join(ldir, 'args'), 'utf8').split('\n')[0];
  assert.match(args, new RegExp(`-k --pinnedpubkey sha256//OWN=;sha256//${a};sha256//${b} `), 'own key and the announced ones');
  assert.match(args, /X-WOMN-Trust: 0123456789abcdef,fedcba9876543210/);
  // a broken or foreign keys file is not used
  fs.writeFileSync(path.join(ldir, '.cache/whatsonmynet/keys'), 'x=sha256//EVIL; rm -rf /\n');
  w('curl', curl('{"ok":true}'));
  fs.writeFileSync(path.join(ldir, 'args'), '');
  execFileSync('sh', [path.join(ldir, '.local/bin/womn-host.sh'), '--run'], { env, timeout: 60000 });
  const args2 = fs.readFileSync(path.join(ldir, 'args'), 'utf8').split('\n')[0];
  assert.match(args2, /-k --pinnedpubkey sha256\/\/OWN= -H Authorization/);
  assert.doesNotMatch(args2, /EVIL|X-WOMN-Trust/);
});

test('standby: a new certificate of the master with a key it announced is taken over - another key is not', async () => {
  const https = await import('node:https');
  const { pinnedRequest, spkiPin } = await import('../src/failover.js');
  const old = own('master-old');
  const neu = own('master-new');
  const srv = https.createServer({ cert: neu.cert, key: neu.key }, (req, res) => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify({ ok: true, trust: req.headers['x-womn-trust'] })); });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  try {
    const address = `https://127.0.0.1:${srv.address().port}`;
    let pinned = null;
    const peer = { address, pin: spkiPin(old.cert), pem: old.cert, secret: 's'.repeat(43), trust: [spkiPin(neu.cert)], onPin: (p) => { pinned = p; } };
    const r = await pinnedRequest(peer, 'GET', '/api/failover/hello');
    assert.equal(r.status, 200);
    assert.equal(pinned, spkiPin(neu.cert), 'the announced key is the one from now on');
    assert.equal(r.json.trust.split(',').length, 1, 'reports the keys it trusts (short ids)');
    // without the announcement: refused, nothing sent
    await assert.rejects(pinnedRequest({ address, pin: spkiPin(old.cert), pem: old.cert, secret: 's'.repeat(43) }, 'GET', '/api/failover/hello'), (e) => e.code === 'EPIN');
  } finally { srv.close(); }
});
