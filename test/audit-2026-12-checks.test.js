// Code audit 2026-12, active checks: a SIP check over UDP whose connect fails must report the error instead of
// ending the whole process, and the MySQL check with "verify" must also check the host name before it sends the login.
import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import tls from 'node:tls';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { tmp } from './helpers.js';
import { sipCheck } from '../src/monitor/protocols.js';
import { mysqlCheck } from '../src/monitor/services.js';

test('SIP over UDP: a failed connect (broadcast address) is a failed check, not an uncaught exception', async () => {
  let uncaught = null;
  const onErr = (e) => { uncaught = e; };
  process.prependListener('uncaughtException', onErr);
  try {
    const r = await sipCheck('255.255.255.255', 5060, { transport: 'udp' }, 2);
    await new Promise((resolve) => setTimeout(resolve, 700)); // a retransmit timer would throw here
    assert.equal(r.ok, false);
    assert.ok(r.message, 'the reason is shown');
    assert.equal(uncaught, null, `no uncaught exception: ${uncaught}`);
  } finally {
    process.removeListener('uncaughtException', onErr);
  }
});

// a test CA trusted for this process, and a server certificate from it for another name
const dir = fs.mkdtempSync(path.join(tmp, 'mysqlca-'));
const ossl = (...a) => execFileSync('openssl', a, { stdio: 'ignore' });
ossl('req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:prime256v1', '-nodes', '-keyout', path.join(dir, 'ca.key'),
  '-out', path.join(dir, 'ca.pem'), '-days', '20', '-subj', '/CN=Test CA');
ossl('req', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:prime256v1', '-nodes', '-keyout', path.join(dir, 'srv.key'),
  '-out', path.join(dir, 'srv.csr'), '-subj', '/CN=other.firma.local');
fs.writeFileSync(path.join(dir, 'ext'), 'subjectAltName=DNS:other.firma.local\n');
ossl('x509', '-req', '-in', path.join(dir, 'srv.csr'), '-CA', path.join(dir, 'ca.pem'), '-CAkey', path.join(dir, 'ca.key'),
  '-CAcreateserial', '-out', path.join(dir, 'srv.pem'), '-days', '20', '-extfile', path.join(dir, 'ext'));

fs.writeFileSync(path.join(dir, 'ext-ip'), 'subjectAltName=IP:127.0.0.1\n');
ossl('x509', '-req', '-in', path.join(dir, 'srv.csr'), '-CA', path.join(dir, 'ca.pem'), '-CAkey', path.join(dir, 'ca.key'),
  '-CAcreateserial', '-out', path.join(dir, 'srv-ip.pem'), '-days', '20', '-extfile', path.join(dir, 'ext-ip'));

/** A stand-in MySQL server with TLS; true when the client sent its login over TLS */
async function loginSent(certFile, host) {
  const before = tls.getCACertificates('default');
  tls.setDefaultCACertificates([...before, fs.readFileSync(path.join(dir, 'ca.pem'), 'utf8')]);
  const pkt = (seq, body) => Buffer.concat([Buffer.from([body.length & 255, (body.length >> 8) & 255, body.length >> 16, seq]), body]);
  const caps = 0x1 | 0x8 | 0x200 | 0x800 | 0x8000 | 0x80000;
  const hello = Buffer.concat([Buffer.from([10]), Buffer.from('8.0.36\0'), Buffer.from([1, 0, 0, 0]), Buffer.from('abcdefgh'), Buffer.from([0]),
    Buffer.from([caps & 255, (caps >> 8) & 255]), Buffer.from([33, 2, 0]), Buffer.from([(caps >> 16) & 255, (caps >> 24) & 255]), Buffer.from([21]),
    Buffer.alloc(10), Buffer.from('ijklmnopqrst\0'), Buffer.from('caching_sha2_password\0')]);
  let gotLogin = false;
  const srv = net.createServer((s) => {
    s.on('error', () => {});
    s.write(pkt(0, hello));
    s.once('data', (d0) => { // the SSL request, then the TLS handshake
      s.pause();
      if (d0.length > 36) s.unshift(d0.subarray(36));
      const t = new tls.TLSSocket(s, { isServer: true, cert: fs.readFileSync(path.join(dir, certFile)), key: fs.readFileSync(path.join(dir, 'srv.key')) });
      t.on('error', () => {});
      t.once('data', () => { gotLogin = true; t.destroy(); });
    });
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  try {
    await mysqlCheck({ host, port: srv.address().port, user: 'monitor', password: 'not-a-real-one', tls: true, verify: true }, 5);
    return gotLogin;
  } finally {
    srv.close();
    tls.setDefaultCACertificates(before);
  }
}

test('MySQL with TLS and verify: a trusted certificate for another name gets no login', async () => {
  assert.equal(await loginSent('srv.pem', 'localhost'), false, 'no login over a connection to a certificate for another name');
  assert.equal(await loginSent('srv.pem', '127.0.0.1'), false, 'an IP target is checked against its address');
});

test('MySQL with TLS and verify: an IP target with a certificate for that address still works', async () => {
  assert.equal(await loginSent('srv-ip.pem', '127.0.0.1'), true);
});
