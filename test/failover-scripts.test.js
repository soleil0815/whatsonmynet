// Machine scripts, Hyper-V/libvirt scripts and scan agents during a takeover: they learn the other server of a
// master/standby pair and send there when the one in charge cannot be reached (reported: after a takeover every script
// sensor would have gone "no report" on the standby, and a standby made master needed every script rolled out again)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import https from 'node:https';
import crypto from 'node:crypto';
import { execFile, execFileSync } from 'node:child_process';
import { startApp, tmp } from './helpers.js';
import { hostScript } from '../src/hostscripts.js';
import { keyInfo, createTls } from '../src/tls.js';
import { agentConfig, createClient } from '../src/agent.js';
import { parseCode } from '../src/failover.js';

// (only a PowerShell that really runs - as in the other script tests)
const pwsh = ['pwsh', process.env.PWSH].filter(Boolean).find((p) => { try { execFileSync(p, ['-NoProfile', '-Command', '1'], { stdio: 'ignore' }); return true; } catch { return false; } }) || null;
const dir = fs.mkdtempSync(path.join(tmp, 'fo-scripts-'));
const cert = (name) => {
  execFileSync('openssl', ['req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:prime256v1', '-nodes', '-days', '2', '-subj', `/CN=${name}`,
    '-addext', `subjectAltName=DNS:${name}`, '-keyout', path.join(dir, `${name}-k.pem`), '-out', path.join(dir, `${name}-c.pem`)], { stdio: 'ignore' });
  return { cert: fs.readFileSync(path.join(dir, `${name}-c.pem`), 'utf8'), key: fs.readFileSync(path.join(dir, `${name}-k.pem`), 'utf8') };
};
const freePort = async () => { const s = http.createServer(); await new Promise((r) => s.listen(0, '127.0.0.1', r)); const p = s.address().port; await new Promise((r) => s.close(r)); return p; };

test('server: master learns where scripts reach its standby, names it with its key; a standby in charge takes reports', async () => {
  const tls = createTls(path.join(dir, 'tls'));
  await tls.ensure();
  const app = await startApp({ setupToken: 'fo-setup', tls, dataDir: fs.mkdtempSync(path.join(dir, 'data-')) });
  const { call, ctx } = app;
  try {
    await call('POST', '/api/setup', { code: 'fo-setup', username: 'admin', password: 'Admin-Passwort-1', email: 'a@firma.local' });
    const sb = cert('womn2.firma.local');
    // the standby asks with its secret and names its address and certificate
    const { code } = ctx.failover.makeMaster();
    const { secret } = parseCode(code);
    const hello = (headers) => fetch(`${app.url}/api/failover/hello`, { headers: { Authorization: `Bearer ${secret}`, 'X-WOMN-Request': '1', ...headers } });
    assert.equal((await hello({ 'X-WOMN-Address': 'https://womn2.firma.local:8743', 'X-WOMN-Cert': Buffer.from(sb.cert).toString('base64') })).status, 200);
    const k = keyInfo(new crypto.X509Certificate(sb.cert).publicKey);
    assert.deepEqual(ctx.failover.peers(), [{ address: 'https://womn2.firma.local:8743', keys: [k] }]);
    assert.equal(ctx.failover.status().master.peer.address, 'https://womn2.firma.local:8743', 'shown on the failover page');
    assert.equal(ctx.failover.status().master.peer.cert, undefined, 'the certificate is not sent to the page');
    // without WOMN_BASE_URL: the address seen here and its port
    await hello({ 'X-WOMN-Port': '8743', 'X-WOMN-Cert': Buffer.from(sb.cert).toString('base64') });
    assert.equal(ctx.failover.peers()[0].address, 'https://127.0.0.1:8743');
    // nonsense is not taken (it would end up in the files of the scripts)
    await hello({ 'X-WOMN-Address': 'https://evil.example/path,https://x', 'X-WOMN-Port': 'x', 'X-WOMN-Cert': 'kaputt' });
    assert.deepEqual(ctx.failover.peers(), []);
    await hello({ 'X-WOMN-Address': 'https://womn2.firma.local:8743', 'X-WOMN-Cert': Buffer.from(sb.cert).toString('base64') });

    // a machine reports: the answer names this server first (by the address it used), then the standby - and its key
    const dev = ctx.db.prepare("INSERT INTO devices(name, type, ip, mac, created_at, updated_at) VALUES('PC-0001', 'computer', '10.0.10.21', 'aa:bb:cc:00:00:21', ?, ?)").run(new Date().toISOString(), new Date().toISOString()).lastInsertRowid;
    const tok = (await call('POST', '/api/hosts', { device_id: dev, os: 'windows', server: 'https://womn.firma.local' })).data.token;
    const push = () => fetch(`${app.url}/api/hosts/push`, { method: 'POST', headers: { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json', 'X-WOMN-Request': '1' },
      body: JSON.stringify({ hostname: 'PC-0001', os: 'Windows 11', macs: ['aa:bb:cc:00:00:21'], ips: ['10.0.10.21'] }) });
    let r = await (await push()).json();
    assert.equal(r.servers, `http://${new URL(app.url).host},https://womn2.firma.local:8743`);
    assert.ok(r.trust.includes(`${k.id}=${k.win}`), 'the key of the standby is named too');

    // now this installation is the standby of that master
    const st = ctx.failover._state();
    const master = cert('womn1.firma.local');
    Object.assign(st, { role: 'standby', standby: { address: 'https://womn1.firma.local:8743', pin: 'x', pem: master.cert, token: '', delayMin: 10, state: 'listening' } });
    // not taken over: reports are refused (the script tries the master), agents get no jobs
    assert.equal((await push()).status, 409);
    const agentTok = ctx.db.prepare('SELECT 1').get() && 'x'.repeat(30);
    assert.equal((await fetch(`${app.url}/api/agent/poll`, { headers: { Authorization: `Bearer ${agentTok}` } })).status, 409);
    // taken over: reports come in, the answer names this one first and the master second (with its key)
    st.standby.state = 'active';
    r = await (await push()).json();
    const mk = keyInfo(new crypto.X509Certificate(master.cert).publicKey);
    assert.equal(r.servers, `http://${new URL(app.url).host},https://womn1.firma.local:8743`);
    assert.ok(r.trust.includes(`${mk.id}=${mk.win}`));
    assert.ok(ctx.db.prepare('SELECT at FROM host_reports WHERE device_id=?').get(dev));
    // other changes stay refused on a standby, also while it has taken over
    assert.equal((await call('PUT', '/api/settings/general', { name: 'x' })).status, 409);
    Object.assign(st, { role: 'alone' });
    delete st.standby;
  } finally { ctx.failover.stop(); await app.close(); }
});

test('Windows script: the master cannot be reached or is not in charge - the report goes to the standby', { skip: !pwsh && 'pwsh missing' }, async () => {
  const wdir = fs.mkdtempSync(path.join(dir, 'win-'));
  const dead = await freePort();
  let masterAnswer = 0; let masterSaw = 0; let standbySaw = 0;
  const serve = (fn) => { const s = http.createServer((req, res) => { req.resume(); req.on('end', () => fn(req, res)); }); return new Promise((r) => s.listen(0, '127.0.0.1', () => r(s))); };
  const master = await serve((req, res) => { masterSaw++; res.writeHead(masterAnswer, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: { message: masterAnswer === 409 ? 'standby' : 'Bitte melde dich an.' } })); });
  const standby = await serve((req, res) => { standbySaw++; res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ ok: true, servers: `http://127.0.0.1:${standby.address().port},http://127.0.0.1:${master.address().port}` })); });
  const part = fs.readFileSync('src/hostscripts/send.ps1.part', 'utf8');
  const run = (url) => new Promise((resolve) => {
    const f = path.join(wdir, 'send.ps1');
    fs.writeFileSync(f, `$ErrorActionPreference = 'Stop'\n$Url = '${url}'\n$Token = 'tok-123'\n$ScriptVersion = '0.64.0'\n$Dir = '${wdir}'\n$Dest = Join-Path $Dir 'womn-host.ps1'\n${part}\nSend-Report '{"hostname":"PC-0001"}'\nif ($SendFailed) { exit 2 }\n`);
    execFile(pwsh, ['-NoProfile', '-NonInteractive', '-File', f], { timeout: 90000 }, (err, _o, stderr) => resolve({ code: err ? err.code : 0, stderr: String(stderr) }));
  });
  const state = () => JSON.parse(fs.readFileSync(path.join(wdir, 'womn-host-send.json'), 'utf8').replace(/^﻿/, ''));
  const serversFile = path.join(wdir, 'womn-host-servers.txt');
  const sbBase = `http://127.0.0.1:${standby.address().port}`;
  try {
    // made with the master's address, which is down; the last answer named master and standby
    fs.writeFileSync(serversFile, `http://127.0.0.1:${dead},${sbBase}`);
    let r = await run(`http://127.0.0.1:${dead}/api/hosts/push`);
    assert.deepEqual([r.code, r.stderr], [0, '']);
    assert.deepEqual([state().ok, state().server, standbySaw], [true, sbBase, 1]);
    assert.equal(fs.readFileSync(serversFile, 'utf8'), `${sbBase},http://127.0.0.1:${master.address().port}`, 'the answer of the standby: itself first');
    // the master answers but is not in charge (409): the standby
    masterAnswer = 409;
    fs.writeFileSync(serversFile, `http://127.0.0.1:${master.address().port},${sbBase}`);
    r = await run(`http://127.0.0.1:${master.address().port}/api/hosts/push`);
    assert.deepEqual([r.code, masterSaw, standbySaw, state().server], [0, 1, 2, sbBase]);
    // the master refuses the key (401): that is the answer - the standby is not asked
    masterAnswer = 401;
    fs.writeFileSync(serversFile, `http://127.0.0.1:${master.address().port},${sbBase}`);
    r = await run(`http://127.0.0.1:${master.address().port}/api/hosts/push`);
    assert.deepEqual([r.code, masterSaw, standbySaw, state().status], [2, 2, 2, 401]);
    // never from the scheme of the script to another (https script → no http server, http script → no https entry)
    fs.writeFileSync(serversFile, `https://127.0.0.1:${standby.address().port},${sbBase}`);
    masterAnswer = 409;
    r = await run(`http://127.0.0.1:${master.address().port}/api/hosts/push`);
    assert.deepEqual([r.code, standbySaw], [0, 3], 'the https entry is skipped, the http one used');
  } finally { master.close(); standby.close(); }
});

test('Linux script: tries the servers in turn, keeps the order the one in charge names', () => {
  const ldir = fs.mkdtempSync(path.join(dir, 'lnx-'));
  const bin = path.join(ldir, 'bin');
  fs.mkdirSync(bin);
  const w = (name, body) => fs.writeFileSync(path.join(bin, name), `#!/bin/sh\n${body}\n`, { mode: 0o755 });
  w('id', 'echo 1000');
  w('hostname', 'echo web01');
  // the search for updates after a run: a stand-in - the real apt-get of a GitHub runner took longer than the time allowed
  w('apt-get', 'exit 0'); w('dnf', 'exit 0');
  w('crontab', `if [ "$1" = -l ]; then cat "${ldir}/crontab" 2>/dev/null; else cat > "${ldir}/crontab"; fi`);
  // like curl: womn1 is down (no answer), womn2 answers and names itself first
  w('curl', `cat > /dev/null; out=""; prev=""; for x in "$@"; do [ "$prev" = -o ] && out=$x; prev=$x; done; url=$prev
printf '%s\\n' "$url" >> "${ldir}/urls"
case "$url" in *womn1*) printf 000; exit 7 ;; esac
printf '%s' '{"ok":true,"servers":"https://womn2.firma.local:8743,https://womn1.firma.local:8743"}' > "$out"; printf 200`);
  const s = hostScript('linux', { url: 'https://womn1.firma.local:8743/api/hosts/push', token: 'tok-123', pin: { spki: 'OWN=' } });
  const file = path.join(ldir, s.file);
  fs.writeFileSync(file, s.text);
  // nothing of the machine running the tests is read (checks, plugins, sensors) - on a busy runner that alone took
  // longer than the time allowed (the security update failed on it)
  const none = path.join(ldir, 'none');
  const env = { PATH: `${bin}:/usr/bin:/bin`, HOME: ldir, WOMN_CHECKS: none, WOMN_PLUGINS: none, WOMN_HWMON: none, WOMN_THERMAL: none };
  // first run: knows only the master (down) - nothing else to try
  execFileSync('sh', [file], { env, timeout: 60000 });
  assert.deepEqual(fs.readFileSync(path.join(ldir, 'urls'), 'utf8').trim().split('\n'), ['https://womn1.firma.local:8743/api/hosts/push']);
  // the master named its standby before it went down
  fs.writeFileSync(path.join(ldir, '.cache/whatsonmynet/servers'), 'https://womn1.firma.local:8743,https://womn2.firma.local:8743,http://downgrade.firma.local\n');
  fs.writeFileSync(path.join(ldir, 'urls'), '');
  execFileSync('sh', [path.join(ldir, '.local/bin/womn-host.sh'), '--run'], { env, timeout: 60000 });
  assert.deepEqual(fs.readFileSync(path.join(ldir, 'urls'), 'utf8').trim().split('\n'), ['https://womn1.firma.local:8743/api/hosts/push', 'https://womn2.firma.local:8743/api/hosts/push'], 'master, then standby - never plain HTTP');
  assert.equal(fs.readFileSync(path.join(ldir, '.cache/whatsonmynet/servers'), 'utf8'), 'https://womn2.firma.local:8743,https://womn1.firma.local:8743\n');
  // next run: the standby first, as it named itself
  fs.writeFileSync(path.join(ldir, 'urls'), '');
  execFileSync('sh', [path.join(ldir, '.local/bin/womn-host.sh'), '--run'], { env, timeout: 60000 });
  assert.deepEqual(fs.readFileSync(path.join(ldir, 'urls'), 'utf8').trim().split('\n'), ['https://womn2.firma.local:8743/api/hosts/push']);
});

test('scan agent: asks the standby the master named when the master is down, with the key it announced', async () => {
  const sb = cert('womn2.firma.local');
  const m = cert('womn1.firma.local');
  let saw = 0;
  const srv = https.createServer({ cert: sb.cert, key: sb.key }, (req, res) => { saw++; req.resume(); res.setHeader('Content-Type', 'application/json'); res.end(req.method === 'GET' ? '{"jobs":[],"subnets":[]}' : '{"accepted":0}'); });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const dead = await freePort();
  try {
    const cfg = agentConfig({ WOMN_AGENT_SERVER: `https://127.0.0.1:${dead}`, WOMN_AGENT_TOKEN: 't'.repeat(40), WOMN_AGENT_CA: Buffer.from(m.cert).toString('base64') });
    const k = keyInfo(new crypto.X509Certificate(sb.cert).publicKey);
    const standby = `https://127.0.0.1:${srv.address().port}`;
    // nothing named yet: only the master - fails
    await assert.rejects(createClient(cfg).poll());
    cfg.servers = [`https://127.0.0.1:${dead}`, standby];
    cfg.trust = [{ id: k.id, pin: k.pin }];
    const client = createClient(cfg);
    assert.deepEqual((await client.poll()).jobs, []);
    assert.equal(client.current(), standby);
    await client.report({ results: [] });
    assert.equal(saw, 2, 'the results went to the server that handed out the jobs');
    // the standby with another key than the announced one: refused before anything is sent
    cfg.trust = [];
    const strict = createClient(cfg);
    await assert.rejects(strict.poll());
    assert.equal(saw, 2);
  } finally { srv.close(); }
});
