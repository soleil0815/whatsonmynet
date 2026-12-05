// Checks that speak the protocol of a service - more than "the port is open":
//   dns    resolve a name (at a given server), optionally expect a value in the answer
//   mail   SMTP, IMAP, POP3: greeting, STARTTLS or TLS, certificate - no sign-in, no mail is sent
//   ldap   LDAP / Active Directory: read the rootDSE (anonymous, allowed by AD), "DC synchronized?", certificate
//   ntp    time server: answers, synchronized, offset to this server's clock within a limit
//   mssql  Microsoft SQL Server: PRELOGIN handshake gives the version (no sign-in); named instances via SQL Browser
//   sip    phone system, trunk, IP phone: OPTIONS over UDP, TCP or TLS - nothing is registered or called
//   dicom  PACS, X-ray, ultrasound: association and C-ECHO ("DICOM ping") - nothing is asked for or stored
// Every check returns { ok, ms, message, cert? } and never throws.
import dgram from 'node:dgram';
import net from 'node:net';
import tls from 'node:tls';
import { promises as dnsp, lookup as dnsLookupCb } from 'node:dns';
import { Client } from 'ldapts';

const clip = (s, n = 160) => String(s ?? '').replace(/[\x00-\x1f\x7f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const NET = { ECONNREFUSED: 'connection refused', ENOTFOUND: 'name not found (DNS)', EHOSTUNREACH: 'host unreachable', ENETUNREACH: 'network unreachable',
  ECONNRESET: 'connection reset', ETIMEDOUT: 'timeout', TIMEOUT: 'timeout', EAI_AGAIN: 'name not found (DNS)', EPIPE: 'connection closed',
  CERT_HAS_EXPIRED: 'certificate expired', DEPTH_ZERO_SELF_SIGNED_CERT: 'self-signed certificate', SELF_SIGNED_CERT_IN_CHAIN: 'self-signed certificate in chain',
  UNABLE_TO_VERIFY_LEAF_SIGNATURE: 'certificate cannot be verified', UNABLE_TO_GET_ISSUER_CERT_LOCALLY: 'certificate cannot be verified', ERR_TLS_CERT_ALTNAME_INVALID: 'certificate is for another name' };
const netMessage = (e) => NET[e?.code] || clip(e?.message || String(e), 160);
const servername = (host) => (net.isIP(host) ? undefined : host);
function certOf(sock) {
  try {
    const c = sock?.getPeerCertificate?.();
    if (!c || !c.valid_to) return null;
    return { validTo: new Date(c.valid_to).toISOString(), subject: c.subject?.CN || '', issuer: c.issuer?.CN || c.issuer?.O || '' };
  } catch { return null; }
}

// ---------------------------------------------------------------------------------------------- DNS
export const DNS_TYPES = ['A', 'AAAA', 'CNAME', 'MX', 'TXT', 'NS', 'SRV', 'PTR', 'SOA'];
function dnsAnswers(type, r) {
  if (type === 'MX') return r.sort((a, b) => a.priority - b.priority).map((x) => `${x.priority} ${x.exchange}`);
  if (type === 'TXT') return r.map((x) => x.join(''));
  if (type === 'SRV') return r.map((x) => `${x.priority} ${x.weight} ${x.port} ${x.name}`);
  if (type === 'SOA') return [`${r.nsname} serial ${r.serial}`];
  return r.map(String);
}
export async function dnsCheck(name, { server = '', port = 53, type = 'A', expect = '' } = {}, timeoutS = 5) {
  const t0 = Date.now();
  const resolver = new dnsp.Resolver({ timeout: Math.max(500, Math.round((timeoutS * 1000) / 2)), tries: 2 });
  if (server) resolver.setServers([net.isIPv6(server) ? `[${server}]:${port}` : `${server}:${port}`]);
  try {
    const raw = type === 'PTR' ? await resolver.reverse(name) : await resolver.resolve(name, type);
    const answers = dnsAnswers(type, raw).map((x) => clip(x, 200));
    const ms = Date.now() - t0;
    if (!answers.length) return { ok: false, ms: null, message: `no ${type} record` };
    const text = answers.slice(0, 4).join(', ') + (answers.length > 4 ? ` (+${answers.length - 4})` : '');
    if (expect && !answers.some((a) => a.toLowerCase().includes(expect.toLowerCase()))) return { ok: false, ms: null, message: `answer without "${clip(expect, 80)}": ${text}` };
    return { ok: true, ms, message: text };
  } catch (e) {
    const m = { ENOTFOUND: 'name not found', ENODATA: `no ${type} record`, ESERVFAIL: 'server failure (SERVFAIL)', EREFUSED: 'query refused (REFUSED)', ETIMEOUT: 'timeout',
      ECONNREFUSED: 'connection refused', EBADNAME: 'invalid name', ENOTIMP: 'not implemented by the server' }[e.code];
    return { ok: false, ms: null, message: m || netMessage(e) };
  } finally { resolver.cancel(); }
}

// ---------------------------------------------------------------------------------------------- conversations over TCP
/** Line reader on a socket: reply(isComplete) waits for a complete answer */
function talk(sock, deadline) {
  let buf = '';
  let waiter = null;
  const feed = () => { if (waiter && waiter.done(buf)) { const w = waiter; waiter = null; const out = buf; buf = ''; w.resolve(out); } };
  const onData = (d) => { buf += d.toString('latin1'); if (buf.length > 65536) buf = buf.slice(-65536); feed(); };
  const onEnd = () => { if (waiter) { const w = waiter; waiter = null; w.reject(Object.assign(new Error('connection closed'), { code: 'EPIPE' })); } };
  sock.on('data', onData); sock.on('end', onEnd); sock.on('close', onEnd);
  return {
    reply: (done) => new Promise((resolve, reject) => { waiter = { done, resolve, reject }; feed(); }),
    send: (line) => sock.write(`${line}\r\n`),
    detach: () => { sock.off('data', onData); sock.off('end', onEnd); sock.off('close', onEnd); },
    deadline,
  };
}
function connect(host, port, { implicitTls, verify, timeoutMs, lookup }) {
  return new Promise((resolve, reject) => {
    // lookup: the address checked before (monitors of non-admins, see checks.js) - TLS still checks the name
    const opts = { host, port, timeout: timeoutMs, ...(lookup ? { lookup } : {}) };
    const sock = implicitTls ? tls.connect({ ...opts, servername: servername(host), rejectUnauthorized: !!verify }) : net.connect(opts);
    sock.once(implicitTls ? 'secureConnect' : 'connect', () => { sock.setTimeout(timeoutMs); resolve(sock); });
    sock.once('timeout', () => { sock.destroy(); reject(Object.assign(new Error('timeout'), { code: 'TIMEOUT' })); });
    sock.once('error', reject);
  });
}
function upgrade(sock, host, verify, timeoutMs) {
  return new Promise((resolve, reject) => {
    const t = tls.connect({ socket: sock, servername: servername(host), rejectUnauthorized: !!verify });
    const timer = setTimeout(() => { t.destroy(); reject(Object.assign(new Error('timeout'), { code: 'TIMEOUT' })); }, timeoutMs);
    t.once('secureConnect', () => { clearTimeout(timer); resolve(t); });
    t.once('error', (e) => { clearTimeout(timer); reject(e); });
  });
}
const withDeadline = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(Object.assign(new Error('timeout'), { code: 'TIMEOUT' })), ms).unref())]);

// ---------------------------------------------------------------------------------------------- mail
export const MAIL_PORTS = { smtp: { none: 25, starttls: 587, implicit: 465 }, imap: { none: 143, starttls: 143, implicit: 993 }, pop3: { none: 110, starttls: 110, implicit: 995 } };
const smtpDone = (b) => /(^|\r?\n)\d{3} [^\r\n]*\r?\n/.test(b);
const SMTP_LAST = (b) => (b.trim().split(/\r?\n/).pop() || '');
export async function mailCheck(host, port, { proto = 'smtp', tls: mode = 'starttls', verify = false, lookup } = {}, timeoutS = 10) {
  const t0 = Date.now();
  const timeoutMs = timeoutS * 1000;
  let sock;
  try {
    return await withDeadline((async () => {
      sock = await connect(host, port, { implicitTls: mode === 'implicit', verify, timeoutMs, lookup });
      let c = talk(sock);
      let greeting;
      if (proto === 'smtp') {
        greeting = SMTP_LAST(await c.reply(smtpDone));
        if (!/^220/.test(greeting)) return { ok: false, ms: null, message: `unexpected greeting: ${clip(greeting)}` };
        if (mode === 'starttls') {
          c.send('EHLO whatsonmynet');
          const ehlo = await c.reply(smtpDone);
          if (!/^250/m.test(SMTP_LAST(ehlo))) return { ok: false, ms: null, message: `EHLO refused: ${clip(SMTP_LAST(ehlo))}` };
          if (!/[\s-]STARTTLS\b/i.test(ehlo)) return { ok: false, ms: null, message: 'server offers no STARTTLS' };
          c.send('STARTTLS');
          const st = SMTP_LAST(await c.reply(smtpDone));
          if (!/^220/.test(st)) return { ok: false, ms: null, message: `STARTTLS refused: ${clip(st)}` };
          c.detach();
          sock = await upgrade(sock, host, verify, timeoutMs);
          c = talk(sock);
          c.send('EHLO whatsonmynet');
          await c.reply(smtpDone);
        }
        c.send('QUIT');
      } else if (proto === 'imap') {
        greeting = (await c.reply((b) => /\r?\n/.test(b))).split(/\r?\n/)[0];
        if (!/^\* (OK|PREAUTH)/i.test(greeting)) return { ok: false, ms: null, message: `unexpected greeting: ${clip(greeting)}` };
        if (mode === 'starttls') {
          c.send('a1 STARTTLS');
          const st = await c.reply((b) => /(^|\n)a1 [^\r\n]*\r?\n/.test(b));
          if (!/(^|\n)a1 OK/i.test(st)) return { ok: false, ms: null, message: 'server offers no STARTTLS' };
          c.detach();
          sock = await upgrade(sock, host, verify, timeoutMs);
          c = talk(sock);
        }
        c.send('a2 LOGOUT');
      } else {
        greeting = (await c.reply((b) => /\r?\n/.test(b))).split(/\r?\n/)[0];
        if (!/^\+OK/i.test(greeting)) return { ok: false, ms: null, message: `unexpected greeting: ${clip(greeting)}` };
        if (mode === 'starttls') {
          c.send('STLS');
          const st = (await c.reply((b) => /\r?\n/.test(b))).split(/\r?\n/)[0];
          if (!/^\+OK/i.test(st)) return { ok: false, ms: null, message: 'server offers no STARTTLS' };
          c.detach();
          sock = await upgrade(sock, host, verify, timeoutMs);
          c = talk(sock);
        }
        c.send('QUIT');
      }
      const cert = mode === 'none' ? null : certOf(sock);
      return { ok: true, ms: Date.now() - t0, message: `${clip(greeting.replace(/^(220[ -]|\* OK |\+OK )/i, ''), 120)}${mode === 'none' ? '' : ' · TLS'}`, cert };
    })(), timeoutMs + 2000);
  } catch (e) {
    return { ok: false, ms: null, message: netMessage(e) };
  } finally { try { sock?.destroy(); } catch { /* closed */ } }
}

// ---------------------------------------------------------------------------------------------- LDAP / Active Directory
const ROOT_ATTRS = ['defaultNamingContext', 'dnsHostName', 'isSynchronized', 'isGlobalCatalogReady', 'domainControllerFunctionality', 'namingContexts', 'supportedLDAPVersion', 'vendorName'];
let LdapClient = Client;
/** Tests use a stand-in for the LDAP client */
export function setLdapClient(c) { LdapClient = c || Client; }
export async function ldapCheck(host, port, { tls: mode = 'ldaps', verify = false, name = '' } = {}, timeoutS = 10) {
  const t0 = Date.now();
  // name: the host name when host is the address checked before (TLS checks the certificate against the name)
  const tlsOptions = { rejectUnauthorized: !!verify, servername: servername(name || host) };
  const h = net.isIPv6(host) ? `[${host}]` : host;
  const client = new LdapClient({ url: `${mode === 'ldaps' ? 'ldaps' : 'ldap'}://${h}:${port}`, timeout: timeoutS * 1000, connectTimeout: timeoutS * 1000, tlsOptions, strictDN: false });
  try {
    if (mode === 'starttls') await client.startTLS(tlsOptions);
    const { searchEntries } = await client.search('', { scope: 'base', filter: '(objectClass=*)', attributes: ROOT_ATTRS });
    const e = searchEntries?.[0] || {};
    const one = (k) => { const v = e[k]; return clip(Array.isArray(v) ? v[0] : Buffer.isBuffer(v) ? v.toString() : v ?? '', 200); };
    const cert = mode === 'none' ? null : certOf(client.socket);
    const ad = one('domainControllerFunctionality') !== '' || one('isSynchronized') !== '';
    if (ad && one('isSynchronized').toUpperCase() === 'FALSE') return { ok: false, ms: null, message: `domain controller not synchronized (${one('dnsHostName') || host})`, cert };
    const name = one('dnsHostName') || one('vendorName') || one('defaultNamingContext') || one('namingContexts');
    return { ok: true, ms: Date.now() - t0, message: [name || 'rootDSE readable', ad ? 'synchronized' : '', ad && one('isGlobalCatalogReady').toUpperCase() === 'TRUE' ? 'global catalog' : '', mode === 'none' ? '' : 'TLS'].filter(Boolean).join(' · '), cert };
  } catch (e) {
    const msg = /operationsError|Operations ?Error/i.test(`${e.name} ${e.message}`) ? 'rootDSE not readable without sign-in' : /StartTLS|unsupported extended|protocolError/i.test(`${e.message}`) && mode === 'starttls' ? 'server offers no StartTLS' : netMessage(e);
    return { ok: false, ms: null, message: msg };
  } finally { try { await client.unbind(); } catch { /* closed */ } }
}

// ---------------------------------------------------------------------------------------------- NTP
const NTP_EPOCH = 2208988800;
const toNtp = (ms, buf, at) => { const s = Math.floor(ms / 1000) + NTP_EPOCH; buf.writeUInt32BE(s >>> 0, at); buf.writeUInt32BE(Math.floor(((ms % 1000) / 1000) * 2 ** 32) >>> 0, at + 4); };
const fromNtp = (buf, at) => (buf.readUInt32BE(at) - NTP_EPOCH) * 1000 + (buf.readUInt32BE(at + 4) / 2 ** 32) * 1000;
/** SNTP query (RFC 4330): offset of the server's clock against this one, stratum, synchronized */
export function ntpCheck(host, port = 123, { maxOffsetMs = 1000 } = {}, timeoutS = 5) {
  return new Promise((resolve) => {
    const sock = dgram.createSocket(net.isIPv6(host) ? 'udp6' : 'udp4');
    let done = false;
    const end = (r) => { if (done) return; done = true; clearTimeout(timer); try { sock.close(); } catch { /* closed */ } resolve(r); };
    const timer = setTimeout(() => end({ ok: false, ms: null, message: `timeout (${timeoutS} s)` }), timeoutS * 1000);
    const req = Buffer.alloc(48);
    req[0] = 0x23; // LI 0, version 4, mode 3 (client)
    const t1 = Date.now();
    toNtp(t1 + Math.random(), req, 40);
    const sent = req.subarray(40, 48);
    sock.on('error', (e) => end({ ok: false, ms: null, message: netMessage(e) }));
    sock.on('message', (b) => {
      const t4 = Date.now();
      // only the answer to this question (origin = what we sent) - a forged or late answer does not count
      if (b.length < 48 || (b[0] & 7) !== 4 || !b.subarray(24, 32).equals(sent)) return;
      const li = b[0] >> 6; const stratum = b[1];
      if (stratum === 0) return end({ ok: false, ms: null, message: `server refuses (kiss code ${clip(b.subarray(12, 16).toString('latin1'), 4)})` });
      if (li === 3 || stratum >= 16) return end({ ok: false, ms: null, message: 'server not synchronized' });
      const t2 = fromNtp(b, 32); const t3 = fromNtp(b, 40);
      const offset = Math.round(((t2 - t1) + (t3 - t4)) / 2);
      const delay = Math.max(0, Math.round((t4 - t1) - (t3 - t2)));
      const sign = offset > 0 ? '+' : '';
      if (Math.abs(offset) > maxOffsetMs) return end({ ok: false, ms: null, message: `offset ${sign}${offset} ms (limit ${maxOffsetMs} ms) · stratum ${stratum}` });
      end({ ok: true, ms: delay, message: `offset ${sign}${offset} ms · stratum ${stratum}` });
    });
    sock.send(req, port, host, (e) => { if (e) end({ ok: false, ms: null, message: netMessage(e) }); });
  });
}

// ---------------------------------------------------------------------------------------------- Microsoft SQL Server
const SQL_NAMES = { 17: '2025', 16: '2022', 15: '2019', 14: '2017', 13: '2016', 12: '2014', 11: '2012', 10: '2008' };
/** PRELOGIN (TDS 7.x): version and encryption of the server, without signing in */
export function prelogin() {
  const payload = Buffer.from([0x00, 0x00, 0x0b, 0x00, 0x06, 0x01, 0x00, 0x11, 0x00, 0x01, 0xff, 0, 0, 0, 0, 0, 0, 0x02]);
  const head = Buffer.from([0x12, 0x01, 0, 0, 0, 0, 0x01, 0x00]);
  head.writeUInt16BE(8 + payload.length, 2);
  return Buffer.concat([head, payload]);
}
export function parsePrelogin(buf) {
  if (buf.length < 8 || buf[0] !== 0x04) return null;
  const p = buf.subarray(8, buf.readUInt16BE(2));
  const out = {};
  for (let i = 0; i < p.length && p[i] !== 0xff; i += 5) {
    const tok = p[i]; const off = p.readUInt16BE(i + 1); const len = p.readUInt16BE(i + 3);
    if (off + len > p.length) return null;
    if (tok === 0x00 && len >= 6) out.version = `${p[off]}.${p[off + 1]}.${p.readUInt16BE(off + 2)}`;
    if (tok === 0x01 && len >= 1) out.encryption = ['off', 'on', 'not supported', 'required'][p[off]] || String(p[off]);
  }
  return out.version ? out : null;
}
/** SQL Browser (UDP 1434): the TCP port of a named instance */
export function browserPort(host, instance, timeoutS = 3) {
  return new Promise((resolve) => {
    const sock = dgram.createSocket(net.isIPv6(host) ? 'udp6' : 'udp4');
    let done = false;
    const end = (v) => { if (!done) { done = true; clearTimeout(timer); try { sock.close(); } catch { /* closed */ } resolve(v); } };
    const timer = setTimeout(() => end(null), timeoutS * 1000);
    sock.on('error', () => end(null));
    sock.on('message', (b) => {
      if (b[0] !== 0x05) return;
      const m = /;tcp;(\d{1,5})(;|$)/i.exec(b.subarray(3).toString('latin1'));
      end(m ? Number(m[1]) : 0);
    });
    sock.send(Buffer.concat([Buffer.from([0x04]), Buffer.from(instance, 'latin1')]), 1434, host, (e) => { if (e) end(null); });
  });
}
export async function mssqlCheck(host, port, { instance = '' } = {}, timeoutS = 10) {
  const t0 = Date.now();
  let p = port;
  if (instance && !p) {
    p = await browserPort(host, instance, Math.min(5, timeoutS));
    if (p === null) return { ok: false, ms: null, message: 'SQL Browser does not answer (UDP 1434)' };
    if (!p) return { ok: false, ms: null, message: `instance ${instance} not found or without TCP` };
  }
  let sock;
  try {
    sock = await connect(host, p || 1433, { implicitTls: false, timeoutMs: timeoutS * 1000 });
    const answer = await withDeadline(new Promise((resolve, reject) => {
      let buf = Buffer.alloc(0);
      sock.on('data', (d) => { buf = Buffer.concat([buf, d]); if (buf.length >= 8 && buf.length >= buf.readUInt16BE(2)) resolve(buf); });
      sock.on('error', reject);
      sock.on('end', () => resolve(buf));
      sock.write(prelogin());
    }), timeoutS * 1000);
    const r = parsePrelogin(answer);
    if (!r) return { ok: false, ms: null, message: 'unexpected answer (no SQL Server?)' };
    const major = Number(r.version.split('.')[0]);
    return { ok: true, ms: Date.now() - t0, message: `SQL Server${SQL_NAMES[major] ? ` ${SQL_NAMES[major]}` : ''} (${r.version})${instance ? ` · ${instance}` : ''}${r.encryption ? ` · encryption ${r.encryption}` : ''}` };
  } catch (e) {
    return { ok: false, ms: null, message: netMessage(e) };
  } finally { try { sock?.destroy(); } catch { /* closed */ } }
}

// ---------------------------------------------------------------------------------------------- SIP (phone systems)
// OPTIONS (RFC 3261 section 11): "what can you do?" - every SIP device answers, also without an account. Shows that the
// SIP service of a phone system, trunk or phone works, not only that port 5060 is open. Nothing is registered or called.
export const SIP_PORTS = { udp: 5060, tcp: 5060, tls: 5061 };
const sipToken = () => Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
const uriHost = (host) => (net.isIPv6(host) ? `[${host}]` : host);
/** The request: the address of this side in Via and Contact, so the answer finds its way back (rport for NAT) */
export function sipOptions(host, port, transport, local, ids) {
  const target = `sip:${uriHost(host)}${port !== SIP_PORTS[transport] ? `:${port}` : ''}${transport === 'udp' ? '' : `;transport=${transport}`}`;
  const me = `${uriHost(local.address || '0.0.0.0')}:${local.port || 0}`;
  return [
    `OPTIONS ${target} SIP/2.0`,
    `Via: SIP/2.0/${transport.toUpperCase()} ${me};branch=z9hG4bK${ids.branch};rport`,
    'Max-Forwards: 70',
    `From: <sip:whatsonmynet@${uriHost(local.address || 'invalid')}>;tag=${ids.tag}`,
    `To: <${target}>`,
    `Call-ID: ${ids.callId}@whatsonmynet`,
    'CSeq: 1 OPTIONS',
    `Contact: <sip:whatsonmynet@${me}${transport === 'udp' ? '' : `;transport=${transport}`}>`,
    'Accept: application/sdp',
    'User-Agent: WhatsOnMyNet',
    'Content-Length: 0',
    '', ''].join('\r\n');
}
/** The final answer to our request (not 1xx, same Call-ID and CSeq) - null otherwise */
export function parseSip(text, ids) {
  const head = String(text).split(/\r?\n\r?\n/)[0];
  const lines = head.split(/\r?\n/);
  const m = /^SIP\/2\.0 (\d{3})(?: (.*))?$/.exec(lines[0] || '');
  if (!m) return null;
  const hdr = {};
  // compact forms of the header names (i = Call-ID) count as well
  const alias = { i: 'call-id', v: 'via', f: 'from', t: 'to', l: 'content-length' };
  for (const l of lines.slice(1)) {
    const x = /^([^:\s]+)\s*:\s*(.*)$/.exec(l);
    if (!x) continue;
    const k = alias[x[1].toLowerCase()] || x[1].toLowerCase();
    if (!(k in hdr)) hdr[k] = x[2].trim();
  }
  if (hdr['call-id'] !== `${ids.callId}@whatsonmynet` || !/^1\s+OPTIONS$/i.test(hdr.cseq || '')) return null;
  return { code: Number(m[1]), reason: clip(m[2] || '', 60), agent: clip(hdr.server || hdr['user-agent'] || '', 60), allow: hdr.allow || '' };
}
/** What the answer means: every answer shows a working SIP service - except "server error" (5xx) */
function sipResult(r, ms, cert, transport) {
  const what = `SIP ${r.code}${r.reason ? ` ${r.reason}` : ''}${r.agent ? ` · ${r.agent}` : ''}${transport === 'tls' ? ' · TLS' : ''}`;
  if (r.code >= 500 && r.code < 600) return { ok: false, ms: null, message: what, cert };
  return { ok: true, ms, message: what, cert };
}
async function addressOf(host, lookup) {
  if (net.isIP(host)) return { address: host, family: net.isIP(host) };
  const fn = lookup || dnsLookupCb;
  return new Promise((resolve, reject) => fn(host, {}, (e, address, family) => (e ? reject(e) : resolve({ address, family: family === 6 || family === 'IPv6' ? 6 : 4 }))));
}
export async function sipCheck(host, port, { transport = 'udp', verify = false, lookup } = {}, timeoutS = 10) {
  const t0 = Date.now();
  const timeoutMs = timeoutS * 1000;
  const p = port || SIP_PORTS[transport] || 5060;
  const ids = { branch: sipToken(), tag: sipToken(), callId: sipToken() };
  if (transport === 'udp') {
    let to;
    try { to = await addressOf(host, lookup); } catch (e) { return { ok: false, ms: null, message: netMessage(e) }; }
    return new Promise((resolve) => {
      const sock = dgram.createSocket(to.family === 6 ? 'udp6' : 'udp4');
      let done = false;
      const timers = [];
      const end = (r) => { if (done) return; done = true; timers.forEach(clearTimeout); try { sock.close(); } catch { /* closed */ } resolve(r); };
      timers.push(setTimeout(() => end({ ok: false, ms: null, message: `timeout (${timeoutS} s)` }), timeoutMs));
      sock.on('error', (e) => end({ ok: false, ms: null, message: netMessage(e) }));
      // only answers of the asked address (connected socket) and to this request
      sock.on('message', (b) => {
        const r = parseSip(b.toString('latin1'), ids);
        if (r && r.code >= 200) end(sipResult(r, Date.now() - t0, null, 'udp'));
      });
      // a failed connect (broadcast address: EACCES, no route) comes as the callback's error, not as an 'error' event;
      // sending on the unconnected socket would then throw outside any handler and end the whole process
      sock.connect(p, to.address, (ce) => {
        if (ce) { end({ ok: false, ms: null, message: netMessage(ce) }); return; }
        if (done) return;
        let msg;
        try { msg = Buffer.from(sipOptions(host, p, 'udp', sock.address(), ids), 'latin1'); } catch (e) { end({ ok: false, ms: null, message: netMessage(e) }); return; }
        // UDP may lose the packet: the same request again after 0.5 s, then after doubled waits (1, 2, 4 s: timer T1 of RFC 3261)
        const send = () => {
          if (done) return;
          try { sock.send(msg, (e) => { if (e) end({ ok: false, ms: null, message: netMessage(e) }); }); } catch (e) { end({ ok: false, ms: null, message: netMessage(e) }); }
        };
        send();
        for (let at = 500, wait = 500; at < timeoutMs; wait *= 2, at += wait) timers.push(setTimeout(() => { if (!done) send(); }, at));
      });
    });
  }
  let sock;
  try {
    return await withDeadline((async () => {
      sock = await connect(host, p, { implicitTls: transport === 'tls', verify, timeoutMs, lookup });
      const answer = await new Promise((resolve, reject) => {
        let buf = '';
        sock.on('data', (d) => {
          buf += d.toString('latin1');
          if (buf.length > 65536) { reject(new Error('answer too long')); return; }
          // several messages may come (100 Trying first): the first final answer counts
          for (const part of buf.split(/(?=^SIP\/2\.0 )/m)) {
            if (!/\r?\n\r?\n/.test(part)) continue;
            const r = parseSip(part, ids);
            if (r && r.code >= 200) { resolve(r); return; }
          }
        });
        sock.on('error', reject);
        sock.on('end', () => reject(Object.assign(new Error('connection closed'), { code: 'EPIPE' })));
        const local = { address: sock.localAddress, port: sock.localPort };
        sock.write(sipOptions(host, p, transport, local, ids));
      });
      return sipResult(answer, Date.now() - t0, transport === 'tls' ? certOf(sock) : null, transport);
    })(), timeoutMs + 2000);
  } catch (e) {
    return { ok: false, ms: null, message: netMessage(e) };
  } finally { try { sock?.destroy(); } catch { /* closed */ } }
}

// ---------------------------------------------------------------------------------------------- DICOM (imaging devices)
// C-ECHO (DICOM PS3.7 9.1.5 and PS3.8): open an association with the Verification service and "ping" it. Shows that the
// PACS, the X-ray or ultrasound device accepts a connection from this AE title - nothing is asked for and nothing stored.
const DICOM = { appContext: '1.2.840.10008.3.1.1.1', verification: '1.2.840.10008.1.1', implicitLE: '1.2.840.10008.1.2',
  implClass: '1.2.826.0.1.3680043.10.1505.1', implVersion: 'WHATSONMYNET' };
export const AE_TITLE = /^[\x20-\x5b\x5d-\x7e]{1,16}$/;
const u16 = (n) => { const b = Buffer.alloc(2); b.writeUInt16BE(n); return b; };
const u32 = (n) => { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b; };
const item = (type, value) => Buffer.concat([Buffer.from([type, 0]), u16(value.length), value]);
const pdu = (type, body) => Buffer.concat([Buffer.from([type, 0]), u32(body.length), body]);
const ae = (s) => Buffer.from(String(s).padEnd(16, ' ').slice(0, 16), 'latin1');
/** A-ASSOCIATE-RQ: Verification with Implicit VR Little Endian, the two AE titles */
export function associateRq(called, calling) {
  const ctx = Buffer.concat([Buffer.from([1, 0, 0, 0]), item(0x30, Buffer.from(DICOM.verification)), item(0x40, Buffer.from(DICOM.implicitLE))]);
  const user = Buffer.concat([item(0x51, u32(16384)), item(0x52, Buffer.from(DICOM.implClass)), item(0x55, Buffer.from(DICOM.implVersion))]);
  return pdu(0x01, Buffer.concat([u16(1), Buffer.alloc(2), ae(called), ae(calling), Buffer.alloc(32),
    item(0x10, Buffer.from(DICOM.appContext)), item(0x20, ctx), item(0x50, user)]));
}
// a command element, implicit VR little endian: group, element, length, value
const elem = (el, value) => { const h = Buffer.alloc(8); h.writeUInt16LE(0, 0); h.writeUInt16LE(el, 2); h.writeUInt32LE(value.length, 4); return Buffer.concat([h, value]); };
const le16 = (n) => { const b = Buffer.alloc(2); b.writeUInt16LE(n); return b; };
/** P-DATA-TF with the C-ECHO-RQ command (message id 1, no data set) */
export function echoRq(ctxId = 1) {
  // a UID is padded to an even length with a zero byte
  const uid = Buffer.from(DICOM.verification.length % 2 ? `${DICOM.verification}\0` : DICOM.verification, 'latin1');
  const rest = Buffer.concat([elem(0x0002, uid), elem(0x0100, le16(0x0030)), elem(0x0110, le16(1)), elem(0x0800, le16(0x0101))]);
  const len = Buffer.alloc(4); len.writeUInt32LE(rest.length);
  const cmd = Buffer.concat([elem(0x0000, len), rest]);
  return pdu(0x04, Buffer.concat([u32(cmd.length + 2), Buffer.from([ctxId, 0x03]), cmd]));
}
/** The elements of a command (group 0000) as { element: Buffer } */
function commandOf(data) {
  const out = {};
  for (let i = 0; i + 8 <= data.length;) {
    const g = data.readUInt16LE(i); const e = data.readUInt16LE(i + 2); const l = data.readUInt32LE(i + 4);
    if (i + 8 + l > data.length) break;
    if (g === 0) out[e] = data.subarray(i + 8, i + 8 + l);
    i += 8 + l;
  }
  return out;
}
const RJ_REASON = { 1: { 1: 'no reason given', 2: 'application context not supported', 3: 'calling AE title not recognized', 7: 'called AE title not recognized' },
  2: { 1: 'no reason given', 2: 'protocol version not supported' }, 3: { 1: 'temporary congestion', 2: 'local limit exceeded' } };
const PC_RESULT = { 1: 'refused by the device', 2: 'refused (no reason)', 3: 'Verification not supported', 4: 'transfer syntax not supported' };
/** Reads the PDUs of an association one by one (the length in front of each) */
function pduReader(sock) {
  let buf = Buffer.alloc(0);
  let waiter = null;
  let failed = null;
  const feed = () => {
    if (!waiter) return;
    if (failed) { const w = waiter; waiter = null; w.reject(failed); return; }
    // the types of PDUs are 1 to 7: anything else is no DICOM (a web server's "HTTP/1.1 …" is no huge PDU)
    if (buf.length && (buf[0] < 1 || buf[0] > 7)) { const w = waiter; waiter = null; w.reject(new Error('unexpected answer (no DICOM?)')); return; }
    if (buf.length < 6) return;
    const len = buf.readUInt32BE(2);
    if (len > 65536) { const w = waiter; waiter = null; w.reject(new Error('answer too long')); return; }
    if (buf.length < 6 + len) return;
    const p = { type: buf[0], body: buf.subarray(6, 6 + len) };
    buf = buf.subarray(6 + len);
    const w = waiter; waiter = null; w.resolve(p);
  };
  sock.on('data', (d) => { buf = Buffer.concat([buf, d]); if (buf.length > 200000) failed = new Error('answer too long'); feed(); });
  const closed = () => { failed ||= Object.assign(new Error('connection closed'), { code: 'EPIPE' }); feed(); };
  sock.on('end', closed); sock.on('close', closed); sock.on('error', (e) => { failed ||= e; feed(); });
  return () => new Promise((resolve, reject) => { waiter = { resolve, reject }; feed(); });
}
export async function dicomCheck(host, port = 104, { calledAe = 'ANY-SCP', callingAe = 'WHATSONMYNET', lookup } = {}, timeoutS = 10) {
  const t0 = Date.now();
  const timeoutMs = timeoutS * 1000;
  let sock;
  try {
    return await withDeadline((async () => {
      sock = await connect(host, port || 104, { implicitTls: false, timeoutMs, lookup });
      const next = pduReader(sock);
      sock.write(associateRq(calledAe, callingAe));
      const a = await next();
      if (a.type === 0x03) {
        const [, result, source, reason] = a.body;
        const why = RJ_REASON[source]?.[reason] || `reason ${source}/${reason}`;
        return { ok: false, ms: null, message: `association rejected${result === 2 ? ' (for now)' : ''}: ${why}` };
      }
      if (a.type === 0x07) return { ok: false, ms: null, message: 'association aborted by the device' };
      if (a.type !== 0x02) return { ok: false, ms: null, message: 'unexpected answer (no DICOM?)' };
      // the presentation context: accepted (0) or why not; the name of the implementation of the other side
      let accepted = null; let ctxId = 1; let impl = '';
      for (let i = 68; i + 4 <= a.body.length;) {
        const type = a.body[i]; const len = a.body.readUInt16BE(i + 2); const v = a.body.subarray(i + 4, i + 4 + len);
        if (type === 0x21 && v.length >= 4) { ctxId = v[0]; accepted = v[2]; }
        if (type === 0x50) {
          for (let j = 0; j + 4 <= v.length;) {
            const st = v[j]; const sl = v.readUInt16BE(j + 2);
            if (st === 0x55) impl = clip(v.subarray(j + 4, j + 4 + sl).toString('latin1'), 16);
            j += 4 + sl;
          }
        }
        i += 4 + len;
      }
      if (accepted === null) return { ok: false, ms: null, message: 'unexpected answer (no DICOM?)' };
      if (accepted !== 0) return { ok: false, ms: null, message: `Verification refused: ${PC_RESULT[accepted] || `result ${accepted}`}` };
      sock.write(echoRq(ctxId));
      const d = await next();
      if (d.type === 0x07) return { ok: false, ms: null, message: 'association aborted by the device' };
      if (d.type !== 0x04 || d.body.length < 6) return { ok: false, ms: null, message: 'unexpected answer to C-ECHO' };
      const cmd = commandOf(d.body.subarray(6, 4 + d.body.readUInt32BE(0)));
      const field = cmd[0x0100]?.length === 2 ? cmd[0x0100].readUInt16LE() : null;
      const status = cmd[0x0900]?.length === 2 ? cmd[0x0900].readUInt16LE() : null;
      if (field !== 0x8030 || status === null) return { ok: false, ms: null, message: 'unexpected answer to C-ECHO' };
      const ms = Date.now() - t0;
      // polite end: A-RELEASE-RQ, the answer is not waited for long
      sock.write(pdu(0x05, Buffer.alloc(4)));
      await Promise.race([next().catch(() => null), new Promise((r) => setTimeout(r, 500).unref())]);
      if (status !== 0) return { ok: false, ms: null, message: `C-ECHO status 0x${status.toString(16).padStart(4, '0')}` };
      return { ok: true, ms, message: `C-ECHO ok · ${clip(calledAe, 16)}${impl ? ` · ${impl}` : ''}` };
    })(), timeoutMs + 2000);
  } catch (e) {
    return { ok: false, ms: null, message: netMessage(e) };
  } finally { try { sock?.destroy(); } catch { /* closed */ } }
}
