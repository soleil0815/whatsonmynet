// Phone systems (SIP OPTIONS) and imaging devices (DICOM C-ECHO) against small stand-in servers: only the answer to
// the own request counts, lost UDP packets are sent again, "authentication required" is an answer, a server error is
// not; a DICOM device that rejects the AE title says which one - and the forms in the API.
import test from 'node:test';
import assert from 'node:assert/strict';
import dgram from 'node:dgram';
import net from 'node:net';
import tls from 'node:tls';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { startApp, tmp } from './helpers.js';
import { sipCheck, sipOptions, parseSip, dicomCheck, associateRq, echoRq } from '../src/monitor/protocols.js';
import { checkText } from '../public/js/checktext.js';
import { pinnedLookup } from '../src/monitor/checks.js';

const key = path.join(tmp, 'sip.key'); const crt = path.join(tmp, 'sip.crt');
execFileSync('openssl', ['req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:prime256v1', '-nodes', '-keyout', key, '-out', crt, '-days', '20', '-subj', '/CN=pbx.firma.local'], { stdio: 'ignore' });
const creds = { key: fs.readFileSync(key), cert: fs.readFileSync(crt) };
const listen = (srv) => new Promise((r) => srv.listen(0, '127.0.0.1', () => r(srv.address().port)));

// ------------------------------------------------------------------------------------------------ SIP
const header = (req, name) => (new RegExp(`^${name}:\\s*(.*)$`, 'mi').exec(req) || [])[1];
/** An answer that copies what RFC 3261 says must be copied (Via, From, To, Call-ID, CSeq) */
const answer = (req, code, reason, extra = []) => [`SIP/2.0 ${code} ${reason}`, `Via: ${header(req, 'Via')}`, `From: ${header(req, 'From')}`,
  `To: ${header(req, 'To')};tag=pbx1`, `Call-ID: ${header(req, 'Call-ID')}`, `CSeq: ${header(req, 'CSeq')}`, ...extra, 'Content-Length: 0', '', ''].join('\r\n');
function sipUdp(handler) {
  return new Promise((r) => {
    const s = dgram.createSocket('udp4');
    let n = 0;
    s.on('message', (m, ri) => { n += 1; for (const out of [handler(m.toString('latin1'), n)].flat().filter(Boolean)) s.send(Buffer.from(out, 'latin1'), ri.port, ri.address); });
    s.bind(0, '127.0.0.1', () => r({ port: s.address().port, close: () => s.close(), count: () => n }));
  });
}

test('SIP: the request names the asked address, the answer must belong to it', () => {
  const ids = { branch: 'b1', tag: 't1', callId: 'c1' };
  const req = sipOptions('pbx.firma.local', 5061, 'tls', { address: '10.0.10.5', port: 40000 }, ids);
  assert.match(req, /^OPTIONS sip:pbx\.firma\.local;transport=tls SIP\/2\.0\r\n/);
  assert.match(req, /\r\nVia: SIP\/2\.0\/TLS 10\.0\.10\.5:40000;branch=z9hG4bKb1;rport\r\n/);
  assert.match(req, /\r\nCSeq: 1 OPTIONS\r\nContact: <sip:whatsonmynet@10\.0\.10\.5:40000;transport=tls>\r\n/);
  assert.ok(req.endsWith('Content-Length: 0\r\n\r\n'));
  assert.match(sipOptions('10.0.10.20', 5070, 'udp', { address: '10.0.10.5', port: 1 }, ids), /^OPTIONS sip:10\.0\.10\.20:5070 SIP\/2\.0/);
  const ok = 'SIP/2.0 200 OK\r\nCall-ID: c1@whatsonmynet\r\nCSeq: 1 OPTIONS\r\nServer: FPBX-16.0.40(18.20.0)\r\n\r\n';
  assert.deepEqual(parseSip(ok, ids), { code: 200, reason: 'OK', agent: 'FPBX-16.0.40(18.20.0)', allow: '' });
  // compact form of Call-ID ("i"), User-Agent instead of Server
  assert.equal(parseSip('SIP/2.0 404 Not Found\r\ni: c1@whatsonmynet\r\nCSeq: 1 OPTIONS\r\nUser-Agent: Fritz!Box\r\n\r\n', ids).agent, 'Fritz!Box');
  assert.equal(parseSip(ok.replace('c1@', 'other@'), ids), null, 'another call');
  assert.equal(parseSip(ok.replace('1 OPTIONS', '1 INVITE'), ids), null, 'another request');
  assert.equal(parseSip('HTTP/1.1 400 Bad Request\r\n\r\n', ids), null);
});

test('SIP over UDP: 100 Trying is waited past, lost packets are sent again, 401 is an answer, 503 is not', async () => {
  // first two requests lost, then "100 Trying" and the answer
  const lossy = await sipUdp((req, n) => (n < 3 ? null : [answer(req, 100, 'Trying'), answer(req, 200, 'OK', ['Server: Asterisk PBX 20.5.0'])]));
  const auth = await sipUdp((req) => answer(req, 401, 'Unauthorized'));
  const busy = await sipUdp((req) => answer(req, 503, 'Service Unavailable'));
  // a stranger: answers with another Call-ID only
  const stranger = await sipUdp((req) => answer(req.replace(/^Call-ID: .*$/m, 'Call-ID: forged@x'), 200, 'OK'));
  try {
    const r = await sipCheck('127.0.0.1', lossy.port, { transport: 'udp' }, 5);
    assert.deepEqual([r.ok, r.message], [true, 'SIP 200 OK · Asterisk PBX 20.5.0']);
    assert.equal(lossy.count(), 3, 'sent again after 0.5 s and 1.5 s');
    assert.deepEqual(Object.values(await sipCheck('127.0.0.1', auth.port, {}, 3)).slice(0, 1), [true]);
    // a monitor of a non-admin: the name is not resolved again, the address checked before is asked
    const pinned = await sipCheck('pbx.firma.invalid', auth.port, { lookup: pinnedLookup('127.0.0.1', 4) }, 3);
    assert.deepEqual([pinned.ok, pinned.message], [true, 'SIP 401 Unauthorized']);
    const b = await sipCheck('127.0.0.1', busy.port, {}, 3);
    assert.deepEqual([b.ok, b.message], [false, 'SIP 503 Service Unavailable']);
    assert.equal((await sipCheck('127.0.0.1', stranger.port, {}, 1)).message, 'timeout (1 s)');
  } finally { lossy.close(); auth.close(); busy.close(); stranger.close(); }
});

test('SIP over TCP and TLS: answer in pieces, certificate of the phone system, nothing that is no SIP', async () => {
  const onReq = (s) => { let buf = ''; s.on('data', (d) => { buf += d; if (buf.includes('\r\n\r\n')) { const a = answer(buf, 100, 'Trying') + answer(buf, 200, 'OK', ['Server: 3CXPhoneSystem 20.0.2']); s.write(a.slice(0, 50)); setTimeout(() => s.write(a.slice(50)), 30); } }); s.on('error', () => {}); };
  const tcp = net.createServer(onReq); const pt = await listen(tcp);
  const sec = tls.createServer(creds, onReq); const ps = await listen(sec);
  const web = net.createServer((s) => { s.once('data', () => s.end('HTTP/1.1 400 Bad Request\r\n\r\n')); s.on('error', () => {}); }); const pw = await listen(web);
  try {
    const r = await sipCheck('127.0.0.1', pt, { transport: 'tcp' }, 5);
    assert.deepEqual([r.ok, r.message, r.cert], [true, 'SIP 200 OK · 3CXPhoneSystem 20.0.2', null]);
    const s = await sipCheck('127.0.0.1', ps, { transport: 'tls' }, 5);
    assert.deepEqual([s.ok, s.message, s.cert.subject], [true, 'SIP 200 OK · 3CXPhoneSystem 20.0.2 · TLS', 'pbx.firma.local']);
    assert.equal((await sipCheck('127.0.0.1', ps, { transport: 'tls', verify: true }, 5)).message, 'self-signed certificate');
    const w = await sipCheck('127.0.0.1', pw, { transport: 'tcp' }, 3);
    assert.deepEqual([w.ok, w.message], [false, 'connection closed']);
  } finally { tcp.close(); sec.close(); web.close(); }
});

// ------------------------------------------------------------------------------------------------ DICOM
const u16 = (n) => { const b = Buffer.alloc(2); b.writeUInt16BE(n); return b; };
const u32 = (n) => { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b; };
const item = (type, v) => Buffer.concat([Buffer.from([type, 0]), u16(v.length), v]);
const pdu = (type, body) => Buffer.concat([Buffer.from([type, 0]), u32(body.length), body]);
/** A PACS as small as possible: AE title PACS01, knows only Verification; mode changes what it does */
function pacs(mode = 'ok') {
  const seen = [];
  const srv = net.createServer((s) => {
    let buf = Buffer.alloc(0);
    s.on('error', () => {});
    s.on('data', (d) => {
      buf = Buffer.concat([buf, d]);
      while (buf.length >= 6 && buf.length >= 6 + buf.readUInt32BE(2)) {
        const type = buf[0]; const body = buf.subarray(6, 6 + buf.readUInt32BE(2)); buf = buf.subarray(6 + body.length);
        seen.push(type);
        if (mode === 'garbage') { s.end('HTTP/1.1 400 Bad Request\r\n\r\n'); return; }
        if (mode === 'huge') { s.write(Buffer.concat([Buffer.from([2, 0]), u32(10 * 1024 * 1024)])); return; }
        if (type === 0x01) {
          const called = body.subarray(4, 20).toString('latin1').trim(); const calling = body.subarray(20, 36).toString('latin1').trim();
          if (called !== 'PACS01') { s.write(pdu(0x03, Buffer.from([0, 1, 1, 7]))); continue; }
          if (mode === 'callers' && calling !== 'WOMN') { s.write(pdu(0x03, Buffer.from([0, 1, 1, 3]))); continue; }
          if (mode === 'busy') { s.write(pdu(0x03, Buffer.from([0, 2, 3, 1]))); continue; }
          const ctx = Buffer.concat([Buffer.from([1, 0, mode === 'noverify' ? 3 : 0, 0]), item(0x40, Buffer.from('1.2.840.10008.1.2'))]);
          const user = Buffer.concat([item(0x51, u32(32768)), item(0x52, Buffer.from('1.2.3.4')), item(0x55, Buffer.from('FAKEPACS_1'))]);
          s.write(pdu(0x02, Buffer.concat([body.subarray(0, 68), item(0x10, Buffer.from('1.2.840.10008.3.1.1.1')), item(0x21, ctx), item(0x50, user)])));
        } else if (type === 0x04) {
          if (mode === 'abort') { s.write(pdu(0x07, Buffer.alloc(4))); continue; }
          // C-ECHO-RSP: command field 0x8030, message id being responded to, no data set, status
          const el = (e, v) => { const h = Buffer.alloc(8); h.writeUInt16LE(0, 0); h.writeUInt16LE(e, 2); h.writeUInt32LE(v.length, 4); return Buffer.concat([h, v]); };
          const le = (n) => { const b = Buffer.alloc(2); b.writeUInt16LE(n); return b; };
          const rest = Buffer.concat([el(0x0002, Buffer.from('1.2.840.10008.1.1\0')), el(0x0100, le(0x8030)), el(0x0120, le(1)), el(0x0800, le(0x0101)), el(0x0900, le(mode === 'status' ? 0x0110 : 0))]);
          const gl = Buffer.alloc(4); gl.writeUInt32LE(rest.length);
          const cmd = Buffer.concat([el(0x0000, gl), rest]);
          s.write(pdu(0x04, Buffer.concat([u32(cmd.length + 2), Buffer.from([1, 0x03]), cmd])));
        } else if (type === 0x05) s.end(pdu(0x06, Buffer.alloc(4)));
      }
    });
  });
  return listen(srv).then((port) => ({ port, seen, close: () => srv.close() }));
}

test('DICOM: the association request and C-ECHO as the standard has them', () => {
  const rq = associateRq('PACS01', 'WHATSONMYNET');
  assert.deepEqual([rq[0], rq.readUInt32BE(2), rq.length], [0x01, rq.length - 6, rq.length]);
  assert.equal(rq.subarray(10, 26).toString('latin1'), 'PACS01          ', 'called AE title, padded to 16');
  assert.equal(rq.subarray(26, 42).toString('latin1'), 'WHATSONMYNET    ');
  assert.ok(rq.includes(Buffer.from('1.2.840.10008.1.1')) && rq.includes(Buffer.from('1.2.840.10008.1.2')) && rq.includes(Buffer.from('1.2.840.10008.3.1.1.1')));
  const e = echoRq(1);
  assert.deepEqual([e[0], e.readUInt32BE(2), e.readUInt32BE(6), e[10], e[11]], [0x04, e.length - 6, e.length - 10, 1, 0x03]);
  // the group length counts the rest of the command; the UID is padded to an even length
  assert.equal(e.readUInt32LE(20), e.length - 24);
  assert.ok(e.includes(Buffer.from('1.2.840.10008.1.1\0')));
});

test('DICOM: C-ECHO answered, AE titles rejected with their reason, things that are no DICOM', async () => {
  const servers = {};
  for (const m of ['ok', 'callers', 'busy', 'noverify', 'abort', 'status', 'garbage', 'huge']) servers[m] = await pacs(m);
  const at = (m, o = {}) => dicomCheck('127.0.0.1', servers[m].port, { calledAe: 'PACS01', ...o }, 3);
  try {
    const r = await at('ok');
    assert.deepEqual([r.ok, r.message], [true, 'C-ECHO ok · PACS01 · FAKEPACS_1']);
    assert.deepEqual(servers.ok.seen, [0x01, 0x04, 0x05], 'association, C-ECHO, polite release');
    assert.equal((await dicomCheck('pacs.firma.invalid', servers.ok.port, { calledAe: 'PACS01', lookup: pinnedLookup('127.0.0.1', 4) }, 3)).ok, true, 'pinned address');
    assert.equal((await at('ok', { calledAe: 'ANY-SCP' })).message, 'association rejected: called AE title not recognized');
    assert.equal((await at('callers')).message, 'association rejected: calling AE title not recognized');
    assert.equal((await at('callers', { callingAe: 'WOMN' })).ok, true);
    assert.equal((await at('busy')).message, 'association rejected (for now): temporary congestion');
    assert.equal((await at('noverify')).message, 'Verification refused: Verification not supported');
    assert.equal((await at('abort')).message, 'association aborted by the device');
    assert.equal((await at('status')).message, 'C-ECHO status 0x0110');
    assert.equal((await at('garbage')).message, 'unexpected answer (no DICOM?)');
    assert.equal((await at('huge')).message, 'answer too long');
    assert.equal(checkText('association rejected: calling AE title not recognized'), 'Verbindung abgelehnt: eigener AE-Titel dort unbekannt');
    assert.equal(checkText('association rejected (for now): temporary congestion'), 'Verbindung abgelehnt (vorübergehend): vorübergehend überlastet');
    assert.equal(checkText('Verification refused: Verification not supported'), 'Verification abgelehnt: Verification nicht unterstützt');
    assert.equal(checkText('unexpected answer (no DICOM?)'), 'unerwartete Antwort (kein DICOM?)');
  } finally { for (const s of Object.values(servers)) s.close(); }
});

test('forms: SIP port per transport, DICOM AE titles checked; the monitor runs through the scheduler', async () => {
  const app = await startApp();
  try {
    assert.equal((await app.call('POST', '/api/setup', { username: 'testadmin', password: 'Sicher-Passwort-1', code: 'setup-123' })).status, 200);
    const mk = (body) => app.call('POST', '/api/monitors', { interval_s: 300, ...body });
    const sip = await mk({ name: 'Telefonanlage', type: 'sip', target: 'pbx.firma.local' });
    assert.equal(sip.status, 201, JSON.stringify(sip.data));
    assert.deepEqual([sip.data.port, sip.data.options], [5060, { transport: 'udp' }]);
    assert.equal((await mk({ name: 'SIP TLS', type: 'sip', target: 'pbx2.firma.local', options: { transport: 'tls' } })).data.port, 5061);
    assert.deepEqual((await mk({ name: 'SIP x', type: 'sip', target: 'pbx3.firma.local', options: { transport: 'sctp' } })).data.options, { transport: 'udp' });
    const dc = await mk({ name: 'PACS', type: 'dicom', target: 'pacs.firma.local', port: 11112, options: { calledAe: ' PACS01 ', callingAe: 'WOMN' } });
    assert.equal(dc.status, 201, JSON.stringify(dc.data));
    assert.deepEqual([dc.data.port, dc.data.options], [11112, { calledAe: 'PACS01', callingAe: 'WOMN' }]);
    assert.deepEqual((await mk({ name: 'Röntgen', type: 'dicom', target: 'xray.firma.local' })).data.options, { calledAe: 'ANY-SCP', callingAe: 'WHATSONMYNET' });
    assert.equal((await mk({ name: 'x', type: 'dicom', target: 'a.b', options: { calledAe: 'A\\B' } })).data.error.code, 'err.aeTitle');
    assert.equal((await mk({ name: 'x', type: 'dicom', target: 'a.b', options: { callingAe: 'X'.repeat(17) } })).data.error.code, 'err.aeTitle');
    assert.equal((await mk({ name: 'x', type: 'dicom', target: 'a.b', options: { callingAe: '   ' } })).data.error.code, 'err.aeTitle');
    const how = (await app.call('GET', `/api/monitors/${dc.data.id}`)).data.how;
    assert.deepEqual([how.calledAe, how.callingAe, how.port], ['PACS01', 'WOMN', 11112]);
    // a real check through the scheduler: the stand-in PACS on this machine
    const p = await pacs('ok');
    try {
      const local = await mk({ name: 'PACS lokal', type: 'dicom', target: '127.0.0.1', port: p.port, options: { calledAe: 'PACS01' } });
      const r = await app.call('POST', `/api/monitors/${local.data.id}/check`);
      assert.equal(r.status, 200, JSON.stringify(r.data));
      const m = (await app.call('GET', `/api/monitors/${local.data.id}`)).data;
      assert.deepEqual([m.status, m.last_message], ['up', 'C-ECHO ok · PACS01 · FAKEPACS_1']);
    } finally { p.close(); }
  } finally { await app.close(); }
});
