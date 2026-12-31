// Messages devices send by themselves: SNMP traps (v1, v2c, informs) and syslog (UDP, TCP and TLS; RFC 3164 and 5424). Switches,
// UPSs, firewalls and NAS report a problem the moment it happens - instead of waiting for the next poll.
//
// Off until switched on (Monitoring → Messages). The ports come from .env: WOMN_TRAP_PORT (default 1162),
// WOMN_SYSLOG_PORT (UDP, default 1514), WOMN_SYSLOG_TCP_PORT (default 1514) and WOMN_SYSLOG_TLS_PORT (default 6514,
// with the certificate of this server) - not 162/514, because WhatsOnMyNet runs without root rights; a port redirect on the
// host or the port set on the device does the rest (see the manual).
//
// Each installation keeps what it received itself, in a file of its own (data/events.sqlite, see db.js; a failover
// standby also takes the master's messages, twins once - see failover.js): kept 30 days, in at most 2 GB - and never
// so much that less than 10 % of the disk (at least 1 GB) is left.
// Whatever comes first: the oldest messages go.
// A flood (a device in a loop, or someone sending on purpose) is cut: at most 100 messages per second per sender over
// UDP (and traps) and 3000 in all (WOMN_MESSAGES_PER_SECOND) - what goes beyond is dropped. Over TCP and TLS nothing is dropped: up to 500 a second
// per sender are taken, the rest is held back - the connection pauses until the next second, the agent (NXLog, Fluent
// Bit) keeps the messages meanwhile. Messages are written in batches (all that came in during one turn of the event
// loop, in one transaction): a busy network costs a fraction of writing each message on its own. Text is cut to 4000 characters (a German failed sign-in 4625 is some 2000 - the reason is in its middle). UDP has no sender check - traps at least need a known community.
import dgram from 'node:dgram';
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import tls from 'node:tls';
import snmp from 'net-snmp';
import { log } from './lib/log.js';
import { config } from './config.js';
import { parseEventIds, parseDenyList, denies } from './eventrules.js';
import { eventAccount } from './lib/winlogon.js';

export const SEVERITIES = ['emerg', 'alert', 'crit', 'err', 'warning', 'notice', 'info', 'debug'];
const GB = 1024 ** 3;
export const MAX_GB_DEFAULT = 2;
const PRUNE_MS = 10 * 60 * 1000;
// messages removed at a time (each also leaves the search index and the counts)
// Old messages leave in pieces of this many, and each round of the cleanup stops after PRUNE_BUDGET_MS (the rest follows
// PRUNE_AGAIN_MS later): every message also leaves the search index and the counts - a full file of millions of
// messages cleaned in one go held the server up for many seconds (the pages said "not reachable")
// the messages not counted yet that a page counts itself, at most (the counts catch up in the background)
const NOT_COUNTED_MAX = 100000;
const PRUNE_PIECE = 500;
// a part of the search index holds at most this many messages (see "index in parts")
const PART_ROWS = 1_000_000;
const PRUNE_BUDGET_MS = 100;
const PRUNE_AGAIN_MS = 200;
// the log line about removed messages: at most once an hour - unless a cleanup removed this many at once
const PRUNE_LOG_MS = 3600_000;
const PRUNE_LOG_AT_ONCE = 100_000;
// the free pages given back to the disk in pieces of this many (4 KB each), as many pieces as fit in VACUUM_MS a round;
// the next round follows 200 ms later. (A fixed number did not fit every file: 2000 pages took up to 214 ms with 20
// million messages, 500 up to 414 ms with 50 million - the pages moved lie further apart the larger the file.)
const VACUUM_PAGES = 64;
const VACUUM_MS = 40;
// rows of the counts that went down to nothing removed at a time (see prune)
const TIDY_PIECE = 5000;
// later than any message (for an open end)
const FAR = '9999-12-31T23:59:59.999Z';
const STATS_MS = 60 * 1000;
const STATS_FRESH_MS = 15 * 1000;
// (in all: WOMN_MESSAGES_PER_SECOND, default 3000)
export const FLOOD = { perSender: 100, perSenderStream: 500, perSecond: config.messagesPerSecond, connectionsPerSender: 10 };
// written at once at most (more waiting: written right away, not at the end of the turn)
const BATCH_MAX = 2000;
export const TEXT_MAX = 4000;
const clip = (s, n) => String(s ?? '').replace(/[\x00-\x08\x0b-\x1f\x7f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);

// ---------------------------------------------------------------------------------------------- syslog
// Windows events (NXLog, im_msvistalog; Fluent Bit, winevtlog): the event id, log (channel), source and account are
// kept in fields of their own, so a rule can ask for "Defender, event 1116" instead of searching text. Understood:
//   JSON   - NXLog "Exec $Message = to_json(); to_syslog_ietf();" (or to_json() alone), Fluent Bit "Format json_lines":
//            all fields of the event
//   a line - NXLog without Exec: "2026-11-15 10:00:00 PC-01 WARNING 1116 Microsoft Defender Antivirus has detected …"
//   readable - the config of the manual: to_syslog_bsd() with the message "[1116] [Microsoft-Windows-Windows Defender/
//            Operational] Microsoft Defender Antivirus has detected …" (the source is the syslog tag)
const WIN_SEVERITY = { CRITICAL: 2, ERROR: 3, WARNING: 4, AUDIT_FAILURE: 4, INFO: 6, AUDIT_SUCCESS: 6, DEBUG: 7 };
// the level of an event as a number (Fluent Bit): 1 critical, 2 error, 3 warning, 4 information, 5 verbose (0 = always)
const WIN_LEVEL = { 0: 6, 1: 2, 2: 3, 3: 4, 4: 6, 5: 7 };
const NX_LINE = /^(\d{4}-\d\d-\d\d[ T]\d\d:\d\d:\d\d)\s+(\S+)\s+(INFO|WARNING|ERROR|CRITICAL|DEBUG|AUDIT_SUCCESS|AUDIT_FAILURE)\s+(\d{1,6})\s+([\s\S]*)$/;

// The time a sender gives for a message - for a Windows event the time of the event itself (NXLog writes it into the
// syslog head, Fluent Bit sends "TimeCreated"). With a zone ("2026-11-15T10:00:00+01:00", "2026-11-15 10:00:00 +0100",
// "…Z") it is a moment; without ("Nov 15 10:00:00" of RFC 3164, "2026-11-15 10:00:00") the clock of the sender, read
// as if it were UTC (local: false) - good to compare with other times of the same sender, not with ours.
const MONTHS = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11 };
/** A time stamp → { ms, zone } or null */
export function stampOf(v, now = Date.now()) {
  const s = String(v ?? '').trim();
  let m = /^(\d{4})-(\d\d)-(\d\d)[T ](\d\d):(\d\d):(\d\d)(\.\d+)?\s*(Z|[+-]\d\d:?\d\d)?$/i.exec(s);
  if (m) {
    const ms = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6], m[7] ? Math.round(Number(m[7]) * 1000) : 0);
    if (!Number.isFinite(ms) || +m[2] < 1 || +m[2] > 12) return null;
    if (!m[8]) return { ms, zone: false };
    if (/^z$/i.test(m[8])) return { ms, zone: true };
    const z = /^([+-])(\d\d):?(\d\d)$/.exec(m[8]);
    return { ms: ms - (z[1] === '-' ? -1 : 1) * (Number(z[2]) * 60 + Number(z[3])) * 60000, zone: true };
  }
  // RFC 3164: no year - the one that puts it closest before now (a day ahead allowed: clocks, zones)
  m = /^([A-Z][a-z]{2}) ([ \d]\d) (\d\d):(\d\d):(\d\d)$/.exec(s);
  if (m && MONTHS[m[1]] !== undefined) {
    let y = new Date(now).getUTCFullYear();
    const at = (yy) => Date.UTC(yy, MONTHS[m[1]], Number(m[2]), +m[3], +m[4], +m[5]);
    if (at(y) > now + 2 * 86400000) y--;
    return { ms: at(y), zone: false };
  }
  return null;
}

/** Windows fields of a message text, or null → { eventId, channel, account, app, host, severity, text } */
export function windowsFields(raw) {
  const s = String(raw ?? '').replace(/^\uFEFF/, '').trim();
  if (s.startsWith('{')) {
    let j;
    try { j = JSON.parse(s); } catch { return null; }
    if (!j || typeof j !== 'object' || Array.isArray(j)) return null;
    const id = Number(j.EventID ?? j.EventId ?? j.event_id);
    if (!Number.isInteger(id) || id < 0 || id > 999999) return null;
    // a failed audit (wrong password, access denied) is a warning even where the log calls it "INFO"
    const type = String(j.EventType || '').toUpperCase();
    // Fluent Bit (winevtlog) sends the level as a number and the audit result only in the keywords (bit 52 = failure)
    let failed = type === 'AUDIT_FAILURE';
    if (!failed && /^0x[0-9a-f]{1,16}$/i.test(String(j.Keywords || ''))) failed = (BigInt(j.Keywords) & 0x10000000000000n) !== 0n;
    const level = Number.isInteger(j.Level) ? WIN_LEVEL[j.Level] : undefined;
    const sev = failed ? 4 : WIN_SEVERITY[String(j.Severity || '').toUpperCase()] ?? WIN_SEVERITY[type] ?? level;
    const user = j.TargetUserName && /^(4740|4767|4625|4720|4722|4725|4726|4728|4732|4756)$/.test(String(id)) ? j.TargetUserName : j.AccountName;
    const dom = j.TargetUserName && user === j.TargetUserName ? j.TargetDomainName : j.Domain;
    return { eventId: id, channel: clip(j.Channel, 120), account: clip(user ? `${dom ? `${dom}\\` : ''}${user}` : '', 120),
      app: clip(j.SourceName || j.ProviderName, 60), host: clip(j.Hostname || j.Computer, 120), severity: sev ?? null,
      text: String(j.Message ?? '') || `event ${id}`, time: stampOf(j.TimeCreated ?? j.EventTime) };
  }
  const b = /^\[(\d{1,6})\] \[([^\]\r\n]{0,200})\] ?([\s\S]*)$/.exec(s);
  if (b) return { eventId: Number(b[1]), channel: clip(b[2], 120), account: '', app: '', host: '', severity: null, text: b[3] || `event ${b[1]}`, time: null };
  const m = NX_LINE.exec(s);
  if (m) return { eventId: Number(m[4]), channel: '', account: '', app: '', host: clip(m[2], 120), severity: WIN_SEVERITY[m[3]], text: m[5], time: stampOf(m[1]) };
  return null;
}

/** The message part of a syslog message → the fields; a Windows event fills its own fields */
/**
 * A line of the access log of Caddy: JSON, it knows no other form by itself. Written like the one of the Nginx Proxy
 * Manager, so it can be read and the ready-made rules fit. Caddy cannot leave out the normal requests: that is done
 * here (skip) - kept are errors, attempts to sign in and what looks for holes, as the other proxies send it. null = something else
 */
const PROBE = /\/\.(?:env|git|aws|ssh|svn|vscode)|wp-login\.php|wp-config|xmlrpc\.php|phpmyadmin|\/cgi-bin\/|\/etc\/passwd|\/vendor\/phpunit/i;
const SIGN_IN = /log_?in|logon|sign_?in|auth|\/ticket|\/token|xmlrpc|firstfactor/i;
export function caddyAccess(text) {
  if (!text.startsWith('{') || !text.includes('"http.log.access')) return null;
  let j; try { j = JSON.parse(text); } catch { return null; }
  const r = j?.request;
  if (!r || !String(j.logger).startsWith('http.log.access') || !Number.isInteger(j.status)) return null;
  const word = (s, n) => String(s ?? '').replace(/[\s"\[\]\u0000-\u001f\u007f]/g, (c) => encodeURIComponent(c)).slice(0, n) || '-';
  const uri = word(r.uri, 1500);
  const at = Number.isFinite(j.ts) && j.ts > 0 && j.ts < 1e11 ? new Date(j.ts * 1000).toISOString().slice(0, 19).replace('T', ' ') + ' UTC' : '-';
  return { app: 'caddy', severity: 6, skip: j.status < 400 && !PROBE.test(uri) && !(r.method === 'POST' && SIGN_IN.test(uri)),
    text: `[${at}] ${j.status} - ${/^[A-Z]{1,20}$/.test(r.method) ? r.method : 'OTHER'} ${r.tls ? 'https' : 'http'} ${word(r.host, 255)} "${uri}" [Client ${word(r.client_ip || r.remote_ip, 60)}]` };
}

function finish(out, rest) {
  const c = caddyAccess(rest);
  if (c) { delete out.stamp; return { ...out, ...c }; }
  // a source with a space ("Microsoft-Windows-Windows Defender") is no syslog tag to the parser above - in front of
  // "[id] [log]" it still is the source
  // (NXLog adds the process id: "Microsoft-Windows-Windows Defender[3120]: [1116] [...]")
  const tag = !out.app && /^([^:[\]\r\n]{1,80})(\[\d+\])?: (?=\[\d{1,6}\] \[)/.exec(rest);
  if (tag) { out.app = clip(tag[1], 60); rest = rest.slice(tag[0].length); }
  const w = windowsFields(rest);
  if (w) {
    // the account from the text where the sender does not send it as a field (Fluent Bit, NXLog's readable form)
    out.eventId = w.eventId; out.channel = w.channel; out.account = w.account || clip(eventAccount(w.eventId, w.text), 120);
    if (w.app) out.app = w.app;
    if (w.host) out.host = w.host;
    if (w.severity !== null && w.severity !== undefined) out.severity = w.severity;
    // the time of the event: its own field, else the syslog head (see stampOf; "nachgeschickt" in accept)
    const st = w.time || out.stamp;
    if (st) { out.sentAt = st.ms; out.sentZone = st.zone; }
    rest = w.text;
  }
  delete out.stamp;
  out.text = clip(rest, TEXT_MAX);
  return out;
}

// Text of a message: UTF-8 - and where a byte is no UTF-8, Windows-1252. NXLog and older devices send umlauts in the code
// page of Windows, sometimes mixed with UTF-8 in the same line ("NT-AUTORITÄT" from the account, "für" from the text):
// each valid UTF-8 sequence is read as UTF-8, every other byte as Windows-1252.
const UTF8 = new TextDecoder('utf-8', { fatal: true });
// 0x80-0x9F of Windows-1252 (the rest of 0xA0-0xFF is Latin-1)
const CP1252_HIGH = '\u20ac\ufffd\u201a\u0192\u201e\u2026\u2020\u2021\u02c6\u2030\u0160\u2039\u0152\ufffd\u017d\ufffd\ufffd\u2018\u2019\u201c\u201d\u2022\u2013\u2014\u02dc\u2122\u0161\u203a\u0153\ufffd\u017e\u0178';
const cp1252 = (b) => (b >= 0x80 && b < 0xa0 ? CP1252_HIGH[b - 0x80] : String.fromCharCode(b));
/** Length of a valid UTF-8 sequence starting at i (2-4), or 0 */
function utf8Seq(buf, i) {
  const b = buf[i];
  const cont = (j) => j < buf.length && (buf[j] & 0xc0) === 0x80;
  if (b >= 0xc2 && b <= 0xdf) return cont(i + 1) ? 2 : 0;
  if (b >= 0xe0 && b <= 0xef) {
    if (!cont(i + 1) || !cont(i + 2)) return 0;
    if (b === 0xe0 && buf[i + 1] < 0xa0) return 0;           // overlong
    if (b === 0xed && buf[i + 1] >= 0xa0) return 0;          // surrogates
    return 3;
  }
  if (b >= 0xf0 && b <= 0xf4) {
    if (!cont(i + 1) || !cont(i + 2) || !cont(i + 3)) return 0;
    if (b === 0xf0 && buf[i + 1] < 0x90) return 0;
    if (b === 0xf4 && buf[i + 1] >= 0x90) return 0;
    return 4;
  }
  return 0;
}
export function decodeText(buf) {
  if (!Buffer.isBuffer(buf)) return String(buf ?? '');
  try { return UTF8.decode(buf); } catch { /* not all UTF-8: byte by byte below */ }
  let out = ''; let start = 0;
  for (let i = 0; i < buf.length;) {
    if (buf[i] < 0x80) { i++; continue; }
    const n = utf8Seq(buf, i);
    if (n) { i += n; continue; }
    out += buf.toString('utf8', start, i) + cp1252(buf[i]);
    i++; start = i;
  }
  return out + buf.toString('utf8', start);
}

/** One syslog datagram → { severity, facility, host, app, text, eventId?, channel?, account? } */
export function parseSyslog(raw) {
  let s = decodeText(raw);
  s = s.replace(/^\uFEFF/, '').slice(0, 8192);
  const m = /^<(\d{1,3})>([\s\S]*)$/.exec(s.trimStart());
  if (!m || Number(m[1]) > 191) return finish({ severity: 5, facility: 1, host: '', app: '', text: '' }, s);
  const pri = Number(m[1]);
  const out = { severity: pri % 8, facility: pri >> 3, host: '', app: '', text: '' };
  let rest = m[2];
  // RFC 5424: <PRI>1 TIMESTAMP HOST APP PROCID MSGID [SD] MSG
  const r5 = /^1 (\S+) (\S+) (\S+) (\S+) (\S+) /.exec(rest);
  if (r5) {
    out.stamp = r5[1] === '-' ? null : stampOf(r5[1]);
    out.host = r5[2] === '-' ? '' : clip(r5[2], 120);
    out.app = r5[3] === '-' ? '' : clip(r5[3], 60);
    rest = rest.slice(r5[0].length);
    if (rest.startsWith('-')) rest = rest.slice(1);
    else while (rest.startsWith('[')) { const end = /^\[(?:[^\]\\]|\\.)*\]/.exec(rest); if (!end) break; rest = rest.slice(end[0].length); }
    return finish(out, rest.replace(/^ ?\uFEFF?/, ''));
  }
  // RFC 3164: <PRI>Mmm dd hh:mm:ss HOST TAG[pid]: MSG (many devices leave out the time or the host)
  const ts = /^([A-Z][a-z]{2} [ \d]\d \d\d:\d\d:\d\d|\d{4}-\d\d-\d\dT\S+) /.exec(rest);
  if (ts) {
    out.stamp = stampOf(ts[1]);
    rest = rest.slice(ts[0].length);
    const host = /^([\w.:-]+) (?=\S)/.exec(rest);
    if (host && !/:$/.test(host[1])) { out.host = clip(host[1], 120); rest = rest.slice(host[0].length); }
  }
  // no time, but a host in front of the tag: "fs01 smartd[512]: …"
  if (!ts) {
    const hostTag = /^([\w.-]{1,120}) (?=[^\s:[\]]{1,48}(\[\d+\])?: )/.exec(rest);
    if (hostTag) { out.host = clip(hostTag[1], 120); rest = rest.slice(hostTag[0].length); }
  }
  // RFC 3164 allows 32 characters for the tag; Windows sources are longer
  // ("Microsoft-Windows-TerminalServices-LocalSessionManager" has 54)
  const tag = /^([^\s:[\]]{1,80})(\[\d+\])?: ?/.exec(rest);
  if (tag) { out.app = clip(tag[1], 60); rest = rest.slice(tag[0].length); }
  return finish(out, rest);
}

// ---------------------------------------------------------------------------------------------- syslog over a stream
// TCP (RFC 6587) and TLS (RFC 5425) carry several messages on one connection. Two kinds of framing:
//   octet counting  "123 <34>1 2026-…"   (length first - RFC 5425 requires it)
//   line by line    "<34>Oct 11 …\n"     (most devices over plain TCP)
// The first byte of each message decides. A message longer than MAX_FRAME is skipped (that one only - the connection
// stays: NXLog sends a long Windows event now and then); nonsense lengths or a line without end beyond 1 MB end it.
export const MAX_FRAME = 8192;
const MAX_SKIP_LINE = 1024 * 1024;
export function syslogFramer(onMessage, onSkipped = () => {}) {
  let buf = Buffer.alloc(0);
  let skipBytes = 0;     // octet counting: what is left of a message that is too long
  let skipLine = -1;     // line by line: bytes skipped of a line that is too long (-1: not skipping)
  return (chunk) => {
    buf = buf.length ? Buffer.concat([buf, chunk]) : chunk;
    for (;;) {
      if (skipBytes) {
        const n = Math.min(skipBytes, buf.length);
        skipBytes -= n; buf = buf.subarray(n);
        if (skipBytes) return true;
        onSkipped();
      }
      if (skipLine >= 0) {
        const nl = buf.indexOf(0x0a);
        if (nl < 0) { skipLine += buf.length; buf = Buffer.alloc(0); return skipLine <= MAX_SKIP_LINE; }
        buf = buf.subarray(nl + 1); skipLine = -1;
        onSkipped();
      }
      // skip line ends between messages
      let i = 0;
      while (i < buf.length && (buf[i] === 0x0a || buf[i] === 0x0d || buf[i] === 0x00)) i++;
      if (i) buf = buf.subarray(i);
      if (!buf.length) return true;
      // Octet counting only for "LENGTH <PRI>…" (RFC 5425/6587); a line that merely starts with a digit - NXLog's own
      // format "2026-11-15 10:00:00 PC-01 INFO 4624 …", a device without <PRI> - is a line, not a length.
      if (buf[0] >= 0x31 && buf[0] <= 0x39) {
        const head = buf.subarray(0, 16).toString('latin1');
        const m = /^(\d{1,12}) (<|$)/.exec(head);
        if (m && !m[2] && buf.length < 16) return true; // "16 " - the rest is still on the way
        if (m && m[2]) {
          if (m[1].length > 6) return false;
          const len = Number(m[1]);
          const sp = m[1].length;
          if (len > MAX_FRAME) { skipBytes = len; buf = buf.subarray(sp + 1); continue; }
          if (buf.length < sp + 1 + len) return true;
          onMessage(buf.subarray(sp + 1, sp + 1 + len));
          buf = buf.subarray(sp + 1 + len);
          continue;
        }
        if (/^\d{1,12}$/.test(head) && buf.length < 16) return true; // only digits so far - wait for more
      }
      const nl = buf.indexOf(0x0a);
      if (nl < 0) {
        if (buf.length <= MAX_FRAME) return true;
        skipLine = buf.length; buf = Buffer.alloc(0); return true;
      }
      if (nl > MAX_FRAME) { buf = buf.subarray(nl + 1); onSkipped(); continue; }
      onMessage(buf.subarray(0, nl));
      buf = buf.subarray(nl + 1);
    }
  };
}

// ---------------------------------------------------------------------------------------------- traps
const TRAP_OID = '1.3.6.1.6.3.1.1.4.1.0';
const UPTIME_OID = '1.3.6.1.2.1.1.3.0';
// Well-known traps: [name, severity, words]
export const KNOWN_TRAPS = {
  '1.3.6.1.6.3.1.1.5.1': ['coldStart', 5, 'device started'],
  '1.3.6.1.6.3.1.1.5.2': ['warmStart', 5, 'device restarted'],
  '1.3.6.1.6.3.1.1.5.3': ['linkDown', 4, 'port down'],
  '1.3.6.1.6.3.1.1.5.4': ['linkUp', 6, 'port up'],
  '1.3.6.1.6.3.1.1.5.5': ['authenticationFailure', 4, 'SNMP request with a wrong community'],
  '1.3.6.1.2.1.33.2.0.1': ['upsTrapOnBattery', 2, 'UPS on battery'],
  '1.3.6.1.2.1.33.2.0.2': ['upsTrapTestCompleted', 6, 'UPS self-test completed'],
  '1.3.6.1.2.1.33.2.0.3': ['upsTrapAlarmEntryAdded', 3, 'UPS alarm'],
  '1.3.6.1.2.1.33.2.0.4': ['upsTrapAlarmEntryRemoved', 6, 'UPS alarm cleared'],
  '1.3.6.1.4.1.318.0.5': ['apcOnBattery', 2, 'APC UPS on battery'],
  '1.3.6.1.4.1.318.0.9': ['apcReturnFromBattery', 6, 'APC UPS back on mains'],
  '1.3.6.1.4.1.318.0.7': ['apcLowBattery', 1, 'APC UPS battery low'],
  '1.3.6.1.4.1.318.0.3': ['apcCommunicationLost', 3, 'APC: communication with the UPS lost'],
};
// Port name of linkDown/linkUp: ifDescr, ifName, ifAlias
const PORT_NAME = [/^1\.3\.6\.1\.2\.1\.31\.1\.1\.1\.1\.\d+$/, /^1\.3\.6\.1\.2\.1\.2\.2\.1\.2\.\d+$/, /^1\.3\.6\.1\.2\.1\.31\.1\.1\.1\.18\.\d+$/];

function vbText(vb) {
  const v = vb.value;
  if (v === null || v === undefined) return '';
  if (Buffer.isBuffer(v)) {
    if (vb.type === snmp.ObjectType.Counter64) return String(BigInt(`0x${v.toString('hex') || '0'}`));
    const printable = v.every((b) => b === 9 || b === 10 || b === 13 || (b >= 32 && b < 127) || b >= 0xc0 || (b >= 0x80 && b < 0xc0));
    return printable ? clip(v.toString('utf8'), 200) : v.toString('hex').slice(0, 64);
  }
  return clip(v, 200);
}

/** A notification of net-snmp → { oid, severity, text } */
export function describeTrap(pdu) {
  const vbs = (pdu.varbinds || []).filter((vb) => vb && typeof vb.oid === 'string');
  let oid;
  if (pdu.type === snmp.PduType.Trap) {
    const g = Number(pdu.generic);
    oid = g >= 0 && g < 6 ? `1.3.6.1.6.3.1.1.5.${g + 1}` : `${String(pdu.enterprise || '').replace(/^\./, '')}.0.${Number(pdu.specific) || 0}`;
  } else {
    oid = vbText(vbs.find((vb) => vb.oid === TRAP_OID) || {}) || 'unknown';
  }
  const known = KNOWN_TRAPS[oid];
  const rest = vbs.filter((vb) => vb.oid !== TRAP_OID && vb.oid !== UPTIME_OID);
  let text;
  if (known && /^link(Up|Down)$/.test(known[0])) {
    const name = PORT_NAME.map((re) => rest.find((vb) => re.test(vb.oid))).find(Boolean);
    const idx = rest.find((vb) => /^1\.3\.6\.1\.2\.1\.2\.2\.1\.1\.\d+$/.test(vb.oid));
    text = `${known[2]}: ${name ? vbText(name) : idx ? `ifIndex ${vbText(idx)}` : '?'}`;
  } else {
    const values = rest.slice(0, 6).map((vb) => `${vb.oid}=${vbText(vb)}`).join(' · ');
    text = known ? `${known[2]}${values ? ` (${values})` : ''}` : `trap ${oid}${values ? `: ${values}` : ''}`;
  }
  return { oid, severity: known ? known[1] : 5, name: known ? known[0] : '', text: clip(text, 1000) };
}

// ---------------------------------------------------------------------------------------------- the service
/** UDP of the address to listen on: an IPv6 one (WOMN_BIND=::1, or :: - IPv6 and IPv4 together) needs an IPv6 socket */
export const udpType = (addr) => (String(addr || '').includes(':') ? 'udp6' : 'udp4');
const MAX_CONNECTIONS = 200;
const IDLE_MS = 60 * 60 * 1000;   // a device keeps its connection open; one silent for an hour is closed
const FIRST_FRAME_MS = 60 * 1000; // ... once it has sent a message - until then a connection gets one minute
const HANDSHAKE_MS = 10 * 1000;   // TLS: the handshake must be done in 10 s (Node's default: 120 s)
const DROPPED_MAX = 10000;        // senders remembered with the number of their messages not kept

export function createEvents({ db, settings, tls: tlsSource = null, onEvent = () => {}, limits: floodOwn = {}, ports = {}, bind = config.bind, pruneBudgetMs = PRUNE_BUDGET_MS, indexPartRows = PART_ROWS }) {
  // limits and ports of their own: only for the tests and the load test (womn-admin loadtest)
  const flood = { ...FLOOD, ...floodOwn };
  const port = { traps: ports.traps ?? config.trapPort, syslog: ports.syslog ?? config.syslogPort, syslogTcp: ports.syslogTcp ?? config.syslogTcpPort, syslogTls: ports.syslogTls ?? config.syslogTlsPort };
  const status = { traps: { on: false, port: port.traps, error: '' }, syslog: { on: false, port: port.syslog, error: '' },
    syslogTcp: { on: false, port: port.syslogTcp, error: '', connections: 0 }, syslogTls: { on: false, port: port.syslogTls, error: '', connections: 0 } };
  let trapRx = null; let sysSock = null; let tcpServer = null; let tlsServer = null;
  const conns = new Set();
  let skipped = 0;
  // Windows events by number: only these are taken (empty = all) / these never - against the flood of a busy network
  // (group policy every 90 minutes, logons …). Other messages (switches, NAS, traps) are not touched.
  let idFilter = null; let filtered = 0;
  const ranges = (k) => parseEventIds(String(settings.get(k) || '')) || [];
  const inRanges = (list, id) => list.some(([a, b]) => id >= a && id <= b);
  // Severity: per sender (Messages → by sender → Filter), else for all (Receiving settings). -1 = muted.
  let sevFilter = null; let sevAt = 0;
  // address → messages not kept since the start (the page shows it at the sender). At most DROPPED_MAX addresses, the
  // one not heard from longest goes first: UDP senders can be forged, one per address would grow without end.
  const droppedBy = new Map();
  const countDropped = (addr) => {
    const n = (droppedBy.get(addr) || 0) + 1;
    droppedBy.delete(addr);
    if (droppedBy.size >= DROPPED_MAX) droppedBy.delete(droppedBy.keys().next().value);
    droppedBy.set(addr, n);
  };
  // messages that came in but are not kept (filters): the sender is not silent all the same (silentsenders.js)
  const heard = new Map();
  const hear = (addr) => { heard.delete(addr); if (heard.size >= DROPPED_MAX) heard.delete(heard.keys().next().value); heard.set(addr, Date.now()); };
  function sevWanted(ip, severity) {
    if (!sevFilter || Date.now() - sevAt > 60000) {
      sevFilter = new Map(db.prepare('SELECT source_ip, min_severity FROM event_source_filters').all().map((r) => [r.source_ip, r.min_severity]));
      sevAt = Date.now();
    }
    const own = sevFilter.get(ip);
    const min = own ?? Math.max(0, Math.min(7, Number(settings.get('events.minSeverity') ?? 7)));
    return severity <= min;
  }
  function idWanted(id, app) {
    if (!Number.isInteger(id)) return true;
    if (!idFilter) idFilter = { allow: ranges('events.winAllow'), deny: parseDenyList(String(settings.get('events.winDeny') || '')) || { ranges: [], pairs: [] } };
    if (idFilter.allow.length && !inRanges(idFilter.allow, id)) return false;
    return !denies(idFilter.deny, id, app);
  }
  let stats = null; let statsAt = 0; let receivedSince = 0; // the space figures for the page (see storage)
  // Work that can wait (cleanup, index) pauses while this says so: the log of the database is far ahead of its files
  // (eventworker.js, createCheckpointer)
  let writeBrake = () => false;
  // one row per sender: the newest message, the computer name it gave (a name only fills in, never empties it)
  // and how it sends: the way of the newest message, when it last came over UDP
  const senderUp = db.prepare(`INSERT INTO event_senders(source_ip, device_id, host, first_at, last_at, last_id, transport, udp_at) VALUES(?,?,?,?,?,?,?,?)
    ON CONFLICT(source_ip) DO UPDATE SET device_id=excluded.device_id, host=CASE WHEN excluded.host <> '' THEN excluded.host ELSE event_senders.host END,
    last_at=excluded.last_at, last_id=excluded.last_id, transport=CASE WHEN excluded.transport <> '' THEN excluded.transport ELSE event_senders.transport END,
    udp_at=COALESCE(excluded.udp_at, event_senders.udp_at)`);
  const insert = db.prepare('INSERT INTO events_in(at, kind, source_ip, device_id, severity, facility, host, app, oid, text, event_id, channel, account, sent_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
  let index = null; let indexAt = 0;
  // ip → inventory device (refreshed every minute; a new device is matched soon after the scan took it)
  const deviceOf = (ip) => {
    if (!index || Date.now() - indexAt > 60000) {
      index = new Map(db.prepare("SELECT id, ip FROM devices WHERE ip IS NOT NULL AND ip<>''").all().map((d) => [d.ip, d.id]));
      indexAt = Date.now();
    }
    return index.get(ip) ?? null;
  };
  const counts = new Map(); let second = 0; let inSecond = 0; let dropped = 0;
  // since the start: dropped by the flood protection (UDP, traps) / held back a moment (TCP, TLS - none lost)
  let flooded = 0; let heldBack = 0; let lastFloodLog = 0;
  /** May a message of this sender go in this second? stream: a TCP/TLS connection - it waits instead of being dropped */
  const allowed = (ip, stream = false) => {
    const s = Math.floor(Date.now() / 1000);
    if (s !== second) {
      // said at most once a minute (a flood would fill the log too)
      if (dropped && Date.now() - lastFloodLog > 60000) { log.warn(`Messages: ${dropped} dropped in one second (flood protection)`); lastFloodLog = Date.now(); }
      second = s; inSecond = 0; dropped = 0; counts.clear();
    }
    const n = counts.get(ip) || 0;
    if (n >= (stream ? flood.perSenderStream : flood.perSender) || inSecond >= flood.perSecond) {
      if (stream) heldBack++; else { dropped++; flooded++; }
      return false;
    }
    counts.set(ip, n + 1); inSecond++;
    return true;
  };

  // "Nachgeschickt": a Windows event the sender sends again. NXLog CE keeps its place in the event log only when its
  // service stops cleanly (configcache.dat) - after a crash or a computer switched off it sends again what it had sent
  // since; for syslog the time of a message is the time it came in, so days old failed logons looked new and set off
  // rules ("10 in 10 minutes"). Such an event is older than the newest one the same computer sent before (by more
  // than LATE_MS; without a zone LATE_LOCAL_MS - the clock may go back an hour in autumn); with nothing seen yet since
  // the start, older than LATE_FIRST_MS (more than any time zone). It is kept and shown with its own time, but starts
  // no rule and no monitor. Only Windows events: their clocks follow the domain; a switch whose clock goes back to 1970
  // after a power cut must not lose its alarms.
  const LATE_MS = 15 * 60000; const LATE_LOCAL_MS = 90 * 60000; const LATE_FIRST_MS = 15 * 3600000;
  const newestSent = new Map(); // "ip host zone" → the newest time of an event the computer sent
  const NEWEST_MAX = 20000;
  let lateCount = 0; const lateLogged = new Map();
  /** The time of the event when the message is "nachgeschickt" (ISO, or the clock of the sender without a zone), else '' */
  function lateOf(addr, ev, at) {
    if (!Number.isInteger(ev.eventId) || !Number.isFinite(ev.sentAt)) return '';
    const key = `${addr} ${String(ev.host || '').toLowerCase()} ${ev.sentZone ? 'z' : 'l'}`;
    const newest = newestSent.get(key);
    const late = newest !== undefined ? ev.sentAt < newest - (ev.sentZone ? LATE_MS : LATE_LOCAL_MS) : at.getTime() - ev.sentAt > LATE_FIRST_MS;
    if (newest === undefined || ev.sentAt > newest) {
      newestSent.delete(key); newestSent.set(key, ev.sentAt);
      if (newestSent.size > NEWEST_MAX) newestSent.delete(newestSent.keys().next().value);
    }
    if (!late) return '';
    const iso = new Date(ev.sentAt).toISOString();
    return ev.sentZone ? iso : iso.slice(0, 19);
  }

  /** The checks of one message → the row to write, or null (not taken). rated: the flood check was done already */
  function accept(kind, ip, ev, at, rated = false, transport = '') {
    const addr = String(ip || '').replace(/^::ffff:/, '');
    if (!rated && !allowed(addr)) return null;
    const device = deviceOf(addr);
    if (settings.get('events.onlyKnown') && !device) return null;
    // a normal request in the log of Caddy (see caddyAccess)
    if (ev.skip) { hear(addr); return null; }
    if (!idWanted(ev.eventId, ev.app)) { filtered++; hear(addr); return null; }
    const sev = Math.max(0, Math.min(7, Number(ev.severity) || 0));
    if (!sevWanted(addr, sev)) { filtered++; countDropped(addr); hear(addr); return null; }
    const row = { at: at.toISOString(), kind, source_ip: addr, device_id: device, severity: Math.max(0, Math.min(7, Number(ev.severity) || 0)), facility: ev.facility ?? null,
      host: clip(ev.host, 120), app: clip(ev.app, 60), oid: clip(ev.oid, 200), text: clip(ev.text, TEXT_MAX) || '(empty)',
      event_id: Number.isInteger(ev.eventId) ? ev.eventId : null, channel: clip(ev.channel, 120), account: clip(ev.account, 120),
      transport: ['udp', 'tcp', 'tls', 'trap', 'box'].includes(transport) ? transport : '', sent_at: lateOf(addr, ev, at) || null };
    return row;
  }
  /** Rows into the file in one transaction (one row per sender in the overview), then the rules and monitors */
  const writeRows = db.transaction((rows) => {
    const last = new Map();
    for (const r of rows) {
      r.id = insert.run(r.at, r.kind, r.source_ip, r.device_id, r.severity, r.facility, r.host, r.app, r.oid, r.text, r.event_id, r.channel, r.account, r.sent_at ?? null).lastInsertRowid;
      const l = last.get(r.source_ip);
      // the first message of the batch for a new sender, the newest one for the rest; a name only fills in
      last.set(r.source_ip, { first: l?.first ?? r.at, row: r, host: r.host || l?.host || '', transport: r.transport || l?.transport || '',
        udpAt: r.transport === 'udp' ? r.at : l?.udpAt ?? null });
    }
    for (const [ip, l] of last) senderUp.run(ip, l.row.device_id, l.host, l.first, l.row.at, l.row.id, l.transport, l.udpAt);
  });
  function write(rows) {
    writeRows(rows);
    receivedSince += rows.length;
    for (const r of rows) {
      // sent again (see lateOf): no rule, no monitor - said in the log at most once an hour per sender
      if (r.sent_at) {
        lateCount++;
        if (Date.now() - (lateLogged.get(r.source_ip) || 0) > 3600000) {
          lateLogged.set(r.source_ip, Date.now());
          if (lateLogged.size > 1000) lateLogged.delete(lateLogged.keys().next().value);
          log.info(`Messages: ${r.source_ip} sends Windows events again it had sent before (event of ${r.sent_at.replace('T', ' ')}) - kept, marked, no rules`);
        }
        continue;
      }
      try { onEvent(r); } catch (e) { log.warn(`Messages: ${e.message}`); }
    }
  }
  // Waiting to be written: what came in during this turn of the event loop
  let pending = []; let flushing = null; let writeFailedAt = 0;
  function flush() {
    if (flushing) { clearImmediate(flushing); flushing = null; }
    if (!pending.length) return;
    const rows = pending; pending = [];
    try { write(rows); } catch (e) {
      // the disk is full or the file is locked: these are lost - said once a minute, the receivers go on
      if (Date.now() - writeFailedAt > 60000) { log.warn(`Messages: ${rows.length} could not be stored: ${e.message}`); writeFailedAt = Date.now(); }
    }
  }
  /** A message of a receiver: checked now, written with the others of this turn */
  function queue(kind, ip, ev, rated = false, transport = '') {
    const row = accept(kind, ip, ev, new Date(), rated, transport);
    if (!row) return;
    pending.push(row);
    if (pending.length >= BATCH_MAX) flush();
    else if (!flushing) flushing = setImmediate(flush);
  }

  // ---------------------------------------------------------------------------------------- failover copies
  // A standby knows what the master knows: it takes the master's messages (and the master those the standby got while
  // it had taken over). A row already here - the same sender, the same text within 10 s, because the sender sends to
  // both - is not taken twice. Copies start no rules and no event monitors: the active installation did that.
  const COPY_COLS = 'id, at, kind, source_ip, severity, facility, host, app, oid, text, event_id, channel, account, sent_at';
  /** The messages after this id, oldest first: [[id, at, kind, ip, severity, facility, host, app, oid, text, eventId, channel, account, sentAt]] */
  function exportSince(afterId, limit = 5000, until = null) {
    const n = Math.max(1, Math.min(until ? 500000 : 10000, Number(limit) || 5000));
    const rows = until
      ? db.prepare(`SELECT ${COPY_COLS} FROM events_in WHERE id > ? AND at >= ? ORDER BY at LIMIT ?`).raw().all(Number(afterId) || 0, until, n)
      : db.prepare(`SELECT ${COPY_COLS} FROM events_in WHERE id > ? ORDER BY id LIMIT ?`).raw().all(Number(afterId) || 0, n);
    return { rows, maxId: db.prepare('SELECT MAX(id) FROM events_in').pluck().get() || 0 };
  }
  // Twins are looked up per time slice of at most 5 minutes with ONE pass over the messages of that slice (index on
  // "at") - not one query per message: with many messages per second that cost a whole pass per row and kept the CPU
  // of a standby busy while it caught up.
  const inWindow = db.prepare('SELECT at, source_ip, text FROM events_in WHERE at >= ? AND at <= ?');
  const TWIN_MS = 10000; const SLICE_MS = 5 * 60000;
  /** Copies from the other installation → how many were new here */
  function importCopies(list) {
    const cand = [];
    for (const r of Array.isArray(list) ? list.slice(0, 20000) : []) {
      if (!Array.isArray(r)) continue;
      const t = new Date(String(r[1] ?? '')).getTime();
      if (!Number.isFinite(t)) continue;
      const ip = clip(String(r[3] ?? '').replace(/^::ffff:/, ''), 64);
      if (!ip || !/^[a-z]{2,12}$/.test(String(r[2]))) continue;
      cand.push({ t, r, ip, text: clip(r[9], TEXT_MAX) || '(empty)' });
    }
    cand.sort((x, y) => x.t - y.t);
    const rows = [];
    for (let i = 0; i < cand.length;) {
      // one slice: the candidates of up to 5 minutes, and what is here from 10 s before to 10 s after them
      const start = cand[i].t; let j = i;
      while (j < cand.length && cand[j].t - start <= SLICE_MS) j++;
      const here = new Map();
      for (const x of inWindow.iterate(new Date(start - TWIN_MS).toISOString(), new Date(cand[j - 1].t + TWIN_MS).toISOString())) {
        const k = `${x.source_ip}\u0000${x.text}`;
        const list2 = here.get(k); const at = Date.parse(x.at);
        if (list2) list2.push(at); else here.set(k, [at]);
      }
      for (; i < j; i++) {
        const { t, r, ip, text } = cand[i];
        const k = `${ip}\u0000${text}`;
        const seen = here.get(k);
        if (seen && seen.some((at) => Math.abs(at - t) <= TWIN_MS)) continue;
        // a twin within the same page counts too
        if (seen) seen.push(t); else here.set(k, [t]);
        rows.push({ at: new Date(t).toISOString(), kind: String(r[2]), source_ip: ip, device_id: deviceOf(ip), severity: Math.max(0, Math.min(7, Number(r[4]) || 0)),
          facility: Number.isInteger(r[5]) ? r[5] : null, host: clip(r[6], 120), app: clip(r[7], 60), oid: clip(r[8], 200), text,
          event_id: Number.isInteger(r[10]) ? r[10] : null, channel: clip(r[11], 120), account: clip(r[12], 120), transport: '',
          // (an installation before 0.66 sends no 14th field)
          sent_at: typeof r[13] === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d{3}Z)?$/.test(r[13]) ? r[13] : null });
      }
    }
    if (rows.length) writeRows(rows);
    return rows.length;
  }

  /** Stores one message right away (also used by the tests) → the stored row or null (dropped) */
  function receive(kind, ip, ev, at = new Date(), transport = '') {
    flush();
    const row = accept(kind, ip, ev, at, false, transport);
    if (!row) return null;
    write([row]);
    return row;
  }

  function communities() {
    const own = String(settings.get('events.communities') || '').split(/[\n,]/).map((s) => s.trim()).filter(Boolean).slice(0, 10);
    if (own.length) return own;
    const scan = String(settings.get('scan.snmpCommunities') || '').split(/[\n,]/).map((s) => s.trim()).filter(Boolean).slice(0, 10);
    return scan.length ? scan : ['public'];
  }

  function startTraps() {
    status.traps.error = '';
    try {
      trapRx = snmp.createReceiver({ port: port.traps, address: bind || null, transport: udpType(bind), includeAuthentication: true }, (err, n) => {
        if (err) {
          // a port that cannot be opened, or a trap with an unknown community (ignored)
          if (/EACCES|EADDRINUSE|EADDRNOTAVAIL/.test(`${err.code} ${err.message}`)) {
            status.traps.on = false;
            status.traps.error = err.code === 'EADDRINUSE' ? `port ${port.traps} is in use` : err.code === 'EACCES' ? `port ${port.traps} not allowed without root - use 1162 and a redirect` : err.message;
            log.warn(`SNMP traps: ${status.traps.error}`);
          } else log.debug(`SNMP trap refused: ${err.message}`);
          return;
        }
        const d = describeTrap(n.pdu);
        queue('trap', n.rinfo?.address, { severity: d.severity, oid: d.oid, app: d.name, text: d.text }, false, 'trap');
      });
      for (const c of communities()) trapRx.getAuthorizer().addCommunity(c);
      status.traps.on = true;
      log.info(`SNMP traps: listening on UDP ${port.traps}`);
    } catch (e) { status.traps.error = e.message; log.warn(`SNMP traps: ${e.message}`); }
  }
  function startSyslog() {
    status.syslog.error = '';
    sysSock = dgram.createSocket(udpType(bind));
    sysSock.on('error', (e) => {
      status.syslog.on = false;
      status.syslog.error = e.code === 'EADDRINUSE' ? `port ${port.syslog} is in use` : e.code === 'EACCES' ? `port ${port.syslog} not allowed without root - use 1514 and a redirect` : e.message;
      log.warn(`Syslog: ${status.syslog.error}`);
      try { sysSock.close(); } catch { /* closed */ }
      sysSock = null;
    });
    sysSock.on('message', (buf, rinfo) => {
      // the flood check first: a flood is not even parsed
      if (!allowed(String(rinfo.address || '').replace(/^::ffff:/, ''))) return;
      queue('syslog', rinfo.address, parseSyslog(buf), true, 'udp');
    });
    sysSock.bind(port.syslog, bind || undefined, () => { status.syslog.on = true; status.syslog.port = sysSock.address().port; log.info(`Syslog: listening on UDP ${status.syslog.port}`); });
  }
  /** One TCP or TLS listener for syslog: framing, limits per sender and in all, idle timeout */
  function streamServer(kind, server) {
    const st = status[kind];
    server.maxConnections = MAX_CONNECTIONS;
    server.on('error', (e) => {
      st.on = false;
      st.error = e.code === 'EADDRINUSE' ? `port ${st.port} is in use` : e.code === 'EACCES' ? `port ${st.port} not allowed without root` : e.message;
      log.warn(`Syslog ${kind === 'syslogTls' ? 'TLS' : 'TCP'}: ${st.error}`);
    });
    // TLS: a failed handshake (wrong version, client gave up, too slow) is not an error of the server
    server.on('tlsClientError', (e, s) => { log.debug(`Syslog TLS: handshake ${e.code || e.message}`); s?.destroy(); });
    const isTls = kind === 'syslogTls';
    // Counted per address as soon as the connection is there - for TLS before the handshake too: else one host could
    // hold all slots (maxConnections counts plain connections) with connections that never say hello
    server.on('connection', (raw) => {
      const ip = String(raw.remoteAddress || '').replace(/^::ffff:/, '');
      const same = [...conns].filter((c) => c.ip === ip).length;
      if (same >= flood.connectionsPerSender) { raw.destroy(); return; }
      const c = { ip, sock: raw, kind };
      conns.add(c); st.connections++;
      raw.on('error', () => {});
      raw.on('close', () => { conns.delete(c); st.connections--; });
      if (!isTls) serve(raw, ip);
    });
    if (isTls) server.on('secureConnection', (sock) => serve(sock, String(sock.remoteAddress || '').replace(/^::ffff:/, '')));
    const serve = (sock, ip) => {
      // silent until the first whole message: closed after a minute; a sender that has sent keeps it open for an hour
      let framed = false;
      sock.setTimeout(FIRST_FRAME_MS, () => sock.destroy());
      // Above the limit a message waits (in order) and the connection pauses until the next second: the agent keeps
      // the rest meanwhile - TCP loses nothing, it only comes a little later
      const held = []; let waiting = null;
      const take = (frame) => queue('syslog', ip, parseSyslog(frame), true, isTls ? 'tls' : 'tcp');
      const pass = (frame) => {
        if (!framed) { framed = true; sock.setTimeout(IDLE_MS); }
        if (held.length || !allowed(ip, true)) held.push(frame); else take(frame);
      };
      const wait = () => { if (!waiting && !sock.destroyed) { sock.pause(); waiting = setTimeout(drain, 1005 - (Date.now() % 1000)); } };
      const drain = () => {
        waiting = null;
        while (held.length && allowed(ip, true)) take(held.shift());
        if (held.length) wait(); else if (!sock.destroyed) sock.resume();
      };
      const feed = syslogFramer(pass, () => { skipped++; log.debug(`Syslog: a message from ${ip} longer than ${MAX_FRAME} bytes was skipped`); });
      sock.on('data', (d) => {
        if (!feed(d)) { sock.destroy(); return; }
        if (held.length) wait();
      });
      sock.on('error', () => {});
      sock.on('close', () => { clearTimeout(waiting); held.length = 0; });
    };
    server.listen(st.port, bind || undefined, () => { st.on = true; st.port = server.address().port; log.info(`Syslog ${kind === 'syslogTls' ? 'TLS' : 'TCP'}: listening on ${st.port}`); });
    return server;
  }
  function tlsOptions() {
    const cur = tlsSource?.current?.();
    if (!cur?.cert || !cur?.key) return null;
    return { cert: cur.cert, key: cur.key, minVersion: 'TLSv1.2', handshakeTimeout: HANDSHAKE_MS };
  }
  function startStreams() {
    status.syslogTcp.error = ''; status.syslogTls.error = '';
    if (settings.get('events.syslogTcp')) tcpServer = streamServer('syslogTcp', net.createServer());
    if (settings.get('events.syslogTls')) {
      const o = tlsOptions();
      if (!o) { status.syslogTls.error = 'no certificate of this server yet'; log.warn('Syslog TLS: no certificate'); }
      else tlsServer = streamServer('syslogTls', tls.createServer(o));
    }
  }
  /** The certificate of the server changed (renewed, uploaded): new connections get the new one */
  function reloadTls() {
    const o = tlsOptions();
    if (tlsServer && o) { try { tlsServer.setSecureContext(o); } catch (e) { log.warn(`Syslog TLS: ${e.message}`); } }
  }

  function stopAll() {
    flush();
    if (trapRx) { try { trapRx.close(); } catch { /* closed */ } trapRx = null; }
    if (sysSock) { try { sysSock.close(); } catch { /* closed */ } sysSock = null; }
    for (const srv of [tcpServer, tlsServer]) if (srv) { try { srv.close(); } catch { /* closed */ } }
    for (const c of conns) c.sock.destroy();
    tcpServer = null; tlsServer = null;
    status.traps.on = false; status.syslog.on = false; status.syslogTcp.on = false; status.syslogTls.on = false;
  }
  /** (Re)opens the receivers as the settings say */
  const RECEIVER_KEYS = ['events.traps', 'events.syslog', 'events.syslogTcp', 'events.syslogTls'];
  let applied = '';
  const receiverState = () => JSON.stringify(RECEIVER_KEYS.map((k) => !!settings.get(k)));
  function apply() {
    idFilter = null; sevFilter = null;
    stopAll();
    applied = receiverState();
    if (settings.get('events.traps')) startTraps();
    if (settings.get('events.syslog')) startSyslog();
    startStreams();
  }
  /**
   * The settings changed under the receivers (a standby took the master's data): filters (event ids, severity, only
   * known senders) count anew at once; the receivers open or close only when one of them was switched - an open UDP
   * port is not closed for nothing.
   */
  function refresh() {
    idFilter = null; sevFilter = null;
    if (!applied) return; // the receivers were never opened (start or the settings do that)
    if (receiverState() !== applied) { log.info('Messages: receivers set anew after the copy of the master'); apply(); }
  }

  // A time as the database keeps it (ISO in UTC), or null; anything that is not a date is refused by the route first
  const iso = (v) => { if (v === null || v === undefined || v === '') return null; const d = new Date(v); return Number.isFinite(d.getTime()) ? d.toISOString() : null; };

  // The same filters for the list and for the timeline above it
  // ---------------------------------------------------------------------------------------- full-text index
  // Search over many gigabytes (see db.js, schema 4): the index knows words and beginnings of words. New messages are
  // written without waiting for it and go into it in batches, every few seconds; a file from before the update is
  // indexed bit by bit in the background (a few seconds per million messages), the search works all the time.
  const FTS_BATCH = 5000;
  const FTS_MS = 3000;
  const ftsDoneQ = db.prepare("SELECT v FROM events_fts_state WHERE k = 'done'").pluck();
  const ftsDone = () => ftsDoneQ.get() ?? 0;
  const ftsTop = db.prepare('SELECT MAX(id) FROM events_in').pluck();
  // ------------------------------------------------------------------------------------------ index in parts
  // The index is kept in parts (db.js, schema 8): one per day (UTC), a new one also after PART_ROWS messages. A message
  // that goes no longer takes its words out of the index - its part goes as a whole once none of its messages is left
  // (with one large index the words went piece by piece, and the index then merged what was left: with 20 million
  // messages steps of several seconds in which the server stood still). Until then the words of messages already gone
  // stay in their part; the search only ever takes what it finds together with the messages themselves.
  // A part covers the numbers lo..top; never above "done" (if the newest messages go, their numbers are given again -
  // the words of the old ones must not find the new ones). Parts are contentless (the texts are in the messages).
  // a part that is no longer searched is removed this long after (a search that started before still reads it; the
  // longest search ends after 2 minutes - eventworker.js)
  const PART_GRACE_MS = 5 * 60 * 1000;
  const PART_NAME = /^events_fts(?:_p\d+)?$/;
  const partsQ = db.prepare('SELECT n, name, lo, top, day, closed, merged FROM events_fts_parts WHERE gone_at IS NULL ORDER BY n');
  /** The parts searched now (an older file without them: none - the index is not there yet) */
  function parts() {
    try { return partsQ.all().filter((p) => PART_NAME.test(p.name)); } catch { return []; }
  }
  const partStmts = new Map();
  /** A statement on one part, made once (the name is checked: only names this file gave) */
  function onPart(name, key, sql) {
    if (!PART_NAME.test(name)) throw new Error(`not an index part: ${name}`);
    const k = `${name}\u0000${key}`;
    // (parts that went leave theirs behind - now and then all made anew)
    if (partStmts.size > 200) partStmts.clear();
    let st = partStmts.get(k);
    if (!st) { st = db.prepare(sql.replaceAll('$P', `"${name}"`)); partStmts.set(k, st); }
    return st;
  }
  const today = () => Math.floor(Date.now() / 86400000);
  const partOpen = db.prepare('SELECT n, name, lo, top, day FROM events_fts_parts WHERE gone_at IS NULL AND closed = 0 ORDER BY n DESC LIMIT 1');
  const partNext = db.prepare('SELECT COALESCE(MAX(n), 0) + 1 FROM events_fts_parts').pluck();
  const partNew = db.prepare('INSERT INTO events_fts_parts(n, name, lo, top, day) VALUES(?, ?, ?, ?, ?)');
  const partTop = db.prepare('UPDATE events_fts_parts SET top = ? WHERE n = ?');
  const partClose = db.prepare('UPDATE events_fts_parts SET closed = 1 WHERE n = ?');
  // the newest messages went (their numbers come again): no part reaches above "done" any more, and it gets no more
  const partsClamp = db.prepare('UPDATE events_fts_parts SET top = ?, closed = 1 WHERE top > ? AND gone_at IS NULL');
  /** A new part for the numbers from lo on */
  function newPart(lo) {
    const n = partNext.get();
    const name = `events_fts_p${n}`;
    db.exec(`CREATE VIRTUAL TABLE IF NOT EXISTS ev."${name}" USING fts5(text, app, host, channel, account, source_ip, content='', tokenize='unicode61 remove_diacritics 2')`);
    // merged in small steps of its own (mergeStep), never inside an insert
    db.prepare(`INSERT INTO "${name}"("${name}", rank) VALUES('automerge', 0)`).run();
    partNew.run(n, name, lo, lo - 1, today());
    return { n, name, lo, top: lo - 1, day: today() };
  }
  /**
   * The ids of the messages in the index that match: one SELECT over the parts that meet lo..hi-1 (with the numbers of
   * each part and never above "done") and its arguments; none: a SELECT that finds nothing.
   */
  function ftsSql(match, lo, hi) {
    const done = ftsDone();
    const sql = []; const args = [];
    for (const p of parts()) {
      const a = Math.max(lo, p.lo); const b = Math.min(hi, Math.min(p.top, done) + 1);
      if (a >= b) continue;
      sql.push(`SELECT rowid FROM "${p.name}" WHERE "${p.name}" MATCH ? AND rowid >= ? AND rowid < ?`);
      args.push(match, a, b);
    }
    return sql.length ? { sql: sql.join(' UNION ALL '), args } : { sql: 'SELECT NULL WHERE 0', args: [] };
  }
  /** How many messages the index finds - more than "most" only as far as needed to say so */
  function ftsCountOf(match, lo, hi, most) {
    const done = ftsDone(); let n = 0;
    for (const p of parts()) {
      const a = Math.max(lo, p.lo); const b = Math.min(hi, Math.min(p.top, done) + 1);
      if (a >= b) continue;
      n += onPart(p.name, 'count', `SELECT COUNT(*) FROM (SELECT 1 FROM $P WHERE $P MATCH ? AND rowid >= ? AND rowid < ? LIMIT ${most + 1})`).pluck().get(match, a, b) || 0;
      if (n > most) break;
    }
    return n;
  }
  const ftsSet = db.prepare("UPDATE events_fts_state SET v = ? WHERE k = 'done'");
  /** One batch into the index; how many ids are left above it */
  function indexBatch(max = FTS_BATCH) {
    const done = ftsDone(); const top = ftsTop.get() || 0;
    if (top <= done) return 0;
    const to = Math.min(top, done + max);
    db.transaction(() => {
      partsClamp.run(done, done);
      let p = partOpen.get();
      // a new part each day and after PART_ROWS messages (a part with nothing in it yet is kept)
      if (p && p.top >= p.lo && (p.day !== today() || p.top - p.lo + 1 >= indexPartRows)) { partClose.run(p.n); p = null; }
      if (!p) p = newPart(done + 1);
      onPart(p.name, 'add', `INSERT INTO $P(rowid, text, app, host, channel, account, source_ip)
        SELECT id, text, app, host, channel, account, source_ip FROM events_in WHERE id > ? AND id <= ? ORDER BY id`).run(done, to);
      partTop.run(to, p.n);
      ftsSet.run(to);
    })();
    return top - to;
  }
  // Counts per minute (sender, kind, severity) and per hour (Windows event id): see db.js, schema 5. Filled like the
  // index; whatever is above "counted" is counted from the messages themselves.
  const COUNT_BATCH = 20000;
  const countedQ = db.prepare("SELECT v FROM events_fts_state WHERE k = 'counted'").pluck();
  const counted = () => countedQ.get() ?? 0;
  const countAddMin = db.prepare(`INSERT INTO events_minute(minute, source_ip, kind, severity, n)
    SELECT CAST(strftime('%s', at) AS INTEGER) / 60, source_ip, kind, severity, COUNT(*) FROM events_in WHERE id > ? AND id <= ? GROUP BY 1, 2, 3, 4
    ON CONFLICT(minute, source_ip, kind, severity) DO UPDATE SET n = n + excluded.n`);
  const countAddHours = db.prepare(`INSERT INTO events_hour(hour, source_ip, kind, severity, n)
    SELECT CAST(strftime('%s', at) AS INTEGER) / 3600, source_ip, kind, severity, COUNT(*) FROM events_in WHERE id > ? AND id <= ? GROUP BY 1, 2, 3, 4
    ON CONFLICT(hour, source_ip, kind, severity) DO UPDATE SET n = n + excluded.n`);
  const countAddHour = db.prepare(`INSERT INTO events_hour_id(hour, event_id, n)
    SELECT CAST(strftime('%s', at) AS INTEGER) / 3600, event_id, COUNT(*) FROM events_in WHERE id > ? AND id <= ? AND event_id IS NOT NULL GROUP BY 1, 2
    ON CONFLICT(hour, event_id) DO UPDATE SET n = n + excluded.n`);
  const countAddDay = db.prepare(`INSERT OR IGNORE INTO events_day_src(event_id, app, day, source_ip)
    SELECT DISTINCT event_id, app, CAST(strftime('%s', at) AS INTEGER) / 86400, source_ip FROM events_in WHERE id > ? AND id <= ? AND event_id IS NOT NULL`);
  const countSet = db.prepare("UPDATE events_fts_state SET v = ? WHERE k = 'counted'");
  /** One batch into the counts; how many ids are left above them */
  function countBatch(max = COUNT_BATCH) {
    const done = counted(); const top = ftsTop.get() || 0;
    if (top <= done) return 0;
    const to = Math.min(top, done + max);
    db.transaction(() => { countAddMin.run(done, to); countAddHours.run(done, to); countAddHour.run(done, to); countAddDay.run(done, to); countSet.run(to); })();
    return top - to;
  }
  // The index merges its pieces itself (FTS5 "automerge") - inside the insert that happens to trigger it, as large as
  // the pieces have grown: with millions of messages some of these took over a second, the server stood still. So it is
  // switched off for every part, and the merging is done in small steps of its own between the batches (at most
  // MERGE_PAGES of work each); the receivers and the pages get their turn in between. A part no longer filled is merged
  // to the end once and then left alone. (A part has at most PART_ROWS messages: measured, a step then takes at most
  // some 60 ms - with one index of 20 million it was up to 3.5 s.)
  const MERGE_PAGES = 200;
  const totalChanges = db.prepare('SELECT total_changes()').pluck();
  const partMerged = db.prepare('UPDATE events_fts_parts SET merged = 1 WHERE n = ?');
  /** One small merging step; true when it did some work (then there may be more) */
  function mergeStep() {
    for (const p of parts()) {
      if (p.merged) continue;
      const before = totalChanges.get();
      onPart(p.name, 'merge', "INSERT INTO $P($P, rank) VALUES('merge', ?)").run(MERGE_PAGES);
      // a merge with nothing to do still counts as one change - work done shows as two or more (FTS5 documentation);
      // "any change" kept the pump going for ever and one processor core busy
      if (totalChanges.get() - before >= 2) return true;
      // done: a closed part stays so (the open one gets new pieces with every batch)
      if (p.closed) partMerged.run(p.n);
    }
    return false;
  }
  const partHasRows = db.prepare('SELECT 1 FROM events_in WHERE id >= ? AND id <= ? LIMIT 1').pluck();
  const partGone = db.prepare('UPDATE events_fts_parts SET gone_at = ? WHERE n = ?');
  const partsGone = db.prepare('SELECT n, name, gone_at FROM events_fts_parts WHERE gone_at IS NOT NULL ORDER BY n');
  const partDel = db.prepare('DELETE FROM events_fts_parts WHERE n = ?');
  // The tables in which FTS5 keeps a part, with what identifies a row (the index blocks, the word list, the length of
  // each message, the texts - a part from before the parts has no texts, the others neither)
  const PART_TABLES = [['_data', 'rowid'], ['_idx', 'segid, term'], ['_docsize', 'rowid'], ['_content', 'rowid']];
  const PART_PIECE = 200;
  const tableThere = db.prepare("SELECT 1 FROM ev.sqlite_master WHERE type = 'table' AND name = ?").pluck();
  /**
   * Empties the tables of a part that went, a piece at a time, at most budgetMs; true when they are all empty. (A part
   * dropped at once took 0.1 s from a file in memory, but 1.1-1.5 s with 50 million messages - SQLite reads every page
   * of it from the disk to free it; the index from before the parts is many times as large.) The tables of FTS5 are
   * guarded against writing; only here, piece by piece, the guard is lifted (better-sqlite3 "unsafe mode": the guard
   * SQLITE_DBCONFIG_DEFENSIVE) and set again at once.
   */
  function partEmpty(name, budgetMs) {
    const until = performance.now() + budgetMs;
    for (const [suffix, key] of PART_TABLES) {
      const t = `${name}${suffix}`;
      if (!tableThere.get(t)) continue;
      for (;;) {
        let n;
        // (made anew each time: SQLite checks the guard when a statement is made)
        db.unsafeMode(true);
        try { n = db.prepare(`DELETE FROM ev."${t}" WHERE (${key}) IN (SELECT ${key} FROM ev."${t}" LIMIT ${PART_PIECE})`).run().changes; } finally { db.unsafeMode(false); }
        if (n < PART_PIECE) break;
        if (performance.now() >= until) return false;
      }
    }
    return true;
  }
  /**
   * Parts whose messages are all gone are no longer searched; PART_GRACE_MS later (a search that started before may
   * still read them) the oldest of them is emptied a piece at a time (partEmpty, PART_EMPTY_MS a round) and then dropped.
   * True when there is more of it to do - the next round follows soon.
   */
  const PART_EMPTY_MS = 50;
  function partsTidy() {
    const open = partOpen.get()?.n;
    for (const p of parts()) {
      if (p.n === open) continue;
      if (!partHasRows.get(p.lo, p.top)) partGone.run(Date.now(), p.n);
    }
    const gone = partsGone.all();
    const due = gone.find((p) => Date.now() - p.gone_at >= PART_GRACE_MS && PART_NAME.test(p.name));
    if (!due) return false;
    if (!partEmpty(due.name, PART_EMPTY_MS)) return true;
    // (only small tables left: dropped at once)
    db.transaction(() => { db.exec(`DROP TABLE IF EXISTS ev."${due.name}"`); partDel.run(due.n); })();
    for (const k of partStmts.keys()) if (k.startsWith(`${due.name}\u0000`)) partStmts.delete(k);
    // (the index from before the parts: once - worth a line)
    if (due.n === 0) log.info('Messages: the search index from before the parts is removed');
    return gone.some((p) => p !== due && Date.now() - p.gone_at >= PART_GRACE_MS);
  }
  let ftsTimer = null; let ftsRunning = false; let ftsStart = null;
  // Size of a batch: as many messages as take some 30 ms (the receivers and the web pages wait that long at most). A
  // fixed 5 000 took up to a quarter of a second each - catching up after an update, every click waited that long.
  const STEP_MS = 30;
  let stepRows = 1000;
  /** Batches until the index has caught up - between them the receivers get their turn */
  function indexPump() {
    if (ftsRunning) return;
    ftsRunning = true;
    const step = () => {
      let left = 0; let counts = 0;
      // the files lag far behind the log: the next tick of the timer goes on (see setWriteBrake)
      if (writeBrake()) { ftsRunning = false; return; }
      const t0 = performance.now();
      try { left = indexBatch(Math.min(FTS_BATCH, stepRows)); } catch (e) { log.warn(`Messages: search index: ${e.message}`); left = 0; }
      try { counts = countBatch(Math.min(COUNT_BATCH, stepRows * 4)); } catch (e) { log.warn(`Messages: counts: ${e.message}`); }
      let merged = false;
      try { merged = mergeStep(); } catch (e) { log.debug(`Messages: index merge: ${e.message}`); }
      const took = performance.now() - t0;
      // only a step with a full batch says how fast it goes (an idle round would let it grow back to the long stall)
      const worked = (left > 0 || counts > 0);
      if (worked) stepRows = Math.max(500, Math.min(FTS_BATCH, Math.round(stepRows * (took > STEP_MS * 1.5 ? 0.6 : took < STEP_MS / 2 ? 1.5 : 1))));
      if (left > 0 || counts > 0 || merged) { if (left > 50000 && !ftsStart) { ftsStart = { at: Date.now(), done: ftsDone() }; log.info('Messages: building the search index in the background'); } setImmediate(step); return; }
      if (ftsStart) { log.info(`Messages: search index ready (${Math.round((Date.now() - ftsStart.at) / 1000)} s)`); ftsStart = null; }
      ftsRunning = false;
    };
    step();
  }
  /** How far the counts are: messages not in them yet (normally a few seconds' worth) */
  const countStatus = () => ({ behind: Math.max(0, (ftsTop.get() || 0) - counted()) });
  /** How far the index is: share of the messages in it (by id) */
  function indexStatus() {
    const done = ftsDone(); const top = ftsTop.get() || 0;
    const low = db.prepare('SELECT MIN(id) FROM events_in').pluck().get() || 0;
    const behind = Math.max(0, top - done);
    // a few seconds behind is normal (batches); "building" is the first round after an update
    return { building: behind > 50000, share: top > low ? Math.max(0, Math.min(1, (done - low + 1) / (top - low + 1))) : 1, behind };
  }
  /**
   * A search as typed: words separated by spaces must all be there, in any order and any field ("pc001 4104
   * svc-pocketknife"); "in quotes" is one phrase - these words one after the other; -word leaves out what has it.
   * Each term: { raw, not, match } - match is the term for the index ('"svc pocketknife"*': these words in this
   * order, the last one may go on), '' when it has no word in it.
   */
  // "Ereignis 1002", "Event 1002", "ID 1002", "id:1002": only the Windows event with that id (not the number in texts)
  const EVENT_WORD = /^(?:id|event|events|eventid|event-id|ereignis|ereignisse|ereignis-id)$/i;
  const EVENT_ID = /^(?:id|event|eventid|event-id|ereignis|ereignis-id)[:=](\d{1,6})$/i;
  function searchTerms(text) {
    const tokens = [];
    for (const m of String(text).matchAll(/(-?)"([^"]*)"?|(-?)(\S+)/g)) {
      const raw = (m[2] ?? m[4] ?? '').trim();
      if (raw) tokens.push({ raw, not: (m[1] || m[3]) === '-', quoted: m[2] !== undefined });
    }
    const out = [];
    for (let i = 0; i < tokens.length && out.length < 10; i++) {
      const { raw, not, quoted } = tokens[i];
      const own = !quoted && EVENT_ID.exec(raw);
      const next = tokens[i + 1];
      if (own || (!quoted && EVENT_WORD.test(raw) && next && !next.quoted && !next.not && /^\d{1,6}$/.test(next.raw))) {
        const id = Number(own ? own[1] : next.raw);
        if (!own) i++;
        out.push({ raw: String(id), not, match: '', eventOnly: id });
        continue;
      }
      const words = raw.match(/[\p{L}\p{N}]+/gu);
      out.push({ raw: raw.slice(0, 100), not, match: words ? `"${words.slice(0, 16).join(' ')}"*` : '' });
    }
    return out;
  }

  // A time range as a range of ids for the word index. Ids grow with the time of arrival - mostly: a standby stores the
  // master's older messages (failover copies) with new, higher ids. So the bounds are the smallest id at or after
  // "from" and the largest before "to", not the id of the first message at that time. Each is found the cheaper way:
  // through the index on the time when few messages are on that side, else along the ids (it stops at the first that
  // fits - right away when the ids are in time order).
  const firstIdAt = db.prepare('SELECT id FROM events_in WHERE at >= ? ORDER BY at LIMIT 1').pluck();
  const maxIdNow = db.prepare('SELECT MAX(id) FROM events_in').pluck();
  const minIdFrom = { byAt: db.prepare('SELECT MIN(id) FROM events_in INDEXED BY events_in_at WHERE at >= ?').pluck(),
    byId: db.prepare('SELECT MIN(id) FROM events_in NOT INDEXED WHERE at >= ?').pluck() };
  const maxIdBefore = { byAt: db.prepare('SELECT MAX(id) FROM events_in INDEXED BY events_in_at WHERE at < ?').pluck(),
    byId: db.prepare('SELECT MAX(id) FROM events_in NOT INDEXED WHERE at < ?').pluck() };
  /** Smallest id of a message at or after t (NONE: there is none) */
  function idFrom(t) {
    const f = firstIdAt.get(t);
    if (f === undefined) return NONE;
    const max = maxIdNow.get() || 0;
    return (max - f < f ? minIdFrom.byAt : minIdFrom.byId).get(t) ?? NONE;
  }
  /** One past the largest id of a message before t (0: there is none) */
  function idBefore(t) {
    const f = firstIdAt.get(t);
    const max = maxIdNow.get() || 0;
    const v = (f !== undefined && f < max - f ? maxIdBefore.byAt : maxIdBefore.byId).get(t);
    return v === null || v === undefined ? 0 : v + 1;
  }
  const NONE = Number.MAX_SAFE_INTEGER;
  const MANY = 20000;
  const eventCount = db.prepare(`SELECT COUNT(*) FROM (SELECT 1 FROM events_in WHERE event_id = ? AND id >= ? AND id < ? LIMIT ${MANY + 1})`).pluck();
  /**
   * The same filters for the list and for the timeline above it. A search goes by words (the index: whole words and
   * beginnings of words, in this order); part = true searches parts of words too - every message in the range is read.
   * With words the time range is turned into a range of ids for the index and checked exactly on what it finds, so
   * SQLite starts from the few messages with the words - not from the millions in the time range.
   */
  function filterSql({ q = '', kind = '', maxSeverity = 7, device = null, source = '', from = null, to = null, part = false } = {}) {
    const where = ['severity <= ?']; const args = [Math.max(0, Math.min(7, Number(maxSeverity)))];
    if (kind === 'trap' || kind === 'syslog') { where.push('kind = ?'); args.push(kind); }
    if (device) { where.push('e.device_id = ?'); args.push(Number(device)); }
    if (source) { where.push('e.source_ip = ?'); args.push(String(source).slice(0, 64)); }
    const terms = searchTerms(String(q || '').trim().slice(0, 200));
    // the index leads when at least one term is wanted (not only left out) and has a word in it
    const words = !part && terms.some((t) => !t.not && (t.match || t.eventOnly !== undefined));
    // from is inclusive, to is not: two ranges side by side never count a message twice ("+": no index for the time
    // when the words lead)
    const at = words ? '+e.at' : 'e.at';
    let lo = 0; let hi = NONE; let many = false;
    if (iso(from)) { where.push(`${at} >= ?`); args.push(iso(from)); if (words) lo = idFrom(iso(from)); }
    if (iso(to)) { where.push(`${at} < ?`); args.push(iso(to)); if (words) hi = idBefore(iso(to)); }
    const likeCols = "(e.text LIKE ? ESCAPE '\\' OR e.app LIKE ? ESCAPE '\\' OR e.source_ip LIKE ? ESCAPE '\\' OR e.host LIKE ? ESCAPE '\\' OR e.channel LIKE ? ESCAPE '\\' OR e.account LIKE ? ESCAPE '\\')";
    const devName = "e.device_id IN (SELECT id FROM devices WHERE name LIKE ? ESCAPE '\\')";
    const tail = Math.max(ftsDone(), lo - 1);
    let fewest = Infinity;
    for (const t of terms) {
      // a number also finds the Windows event with that id; a device by its name in the inventory
      const n = /^\d{1,6}$/.test(t.raw) ? Number(t.raw) : -1;
      const like = `%${t.raw.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
      let cond; let a;
      if (t.eventOnly !== undefined) {
        // the event id alone - by its own index
        cond = words ? '(e.event_id = ? AND e.id >= ? AND e.id < ?)' : 'e.event_id = ?';
        a = words ? [t.eventOnly, lo, hi] : [t.eventOnly];
        if (!t.not && words) fewest = Math.min(fewest, eventCount.get(t.eventOnly, lo, hi) || 0);
      } else if (!part && t.match) {
        // the index up to "done"; what came in since its last round (a few seconds) the slow way
        const fts = ftsSql(t.match, lo, hi);
        cond = `(e.id IN (${fts.sql}) OR (e.id > ? AND ${likeCols}) OR ${devName} OR (e.event_id = ? AND e.id >= ? AND e.id < ?))`;
        a = [...fts.args, tail, like, like, like, like, like, like, like, n, lo, hi];
        if (!t.not) fewest = Math.min(fewest, ftsCountOf(t.match, lo, hi, MANY) + (n >= 0 ? eventCount.get(n, lo, hi) || 0 : 0));
      } else {
        // parts of words (asked for), or a term without a word in it ("::1"): every message is read
        cond = `(${likeCols} OR ${devName} OR e.event_id = ?)`;
        a = [like, like, like, like, like, like, like, n];
      }
      // (a message without a device or event id makes parts of it NULL - left out means: not there)
      where.push(t.not ? `NOT COALESCE(${cond}, 0)` : cond);
      args.push(...a);
    }
    // many hits (common words): the newest come quickly when walking back from the newest message
    many = words && fewest > MANY;
    return { where: where.join(' AND '), args, words, many };
  }

  /**
   * A search for an event id found nothing - why? Per id: not kept (left out in the settings, or not in the list of
   * wanted ids), never came in, or came in last at … (outside the time range, or of a severity filtered out).
   */
  const lastHourOf = db.prepare('SELECT MAX(hour) FROM events_hour_id WHERE event_id = ? AND n > 0').pluck();
  function whyNone(q) {
    const out = [];
    for (const t of searchTerms(String(q || '').trim().slice(0, 200))) {
      if (t.not) continue;
      const id = t.eventOnly ?? (/^\d{1,6}$/.test(t.raw) ? Number(t.raw) : null);
      if (id === null || out.some((x) => x.id === id)) continue;
      const allow = ranges('events.winAllow');
      const deny = parseDenyList(String(settings.get('events.winDeny') || '')) || { ranges: [], pairs: [] };
      const notKept = allow.length && !inRanges(allow, id) ? 'allow' : deny.ranges.some(([a, b]) => id >= a && id <= b) ? 'deny'
        : deny.pairs.some((x) => x.id === id) ? 'denySource' : null;
      const hour = lastHourOf.get(id);
      out.push({ id, notKept, last: hour ? new Date(hour * 3600000).toISOString() : null, eventOnly: t.eventOnly !== undefined });
      if (out.length >= 3) break;
    }
    return out;
  }

  // A list walks back through the messages in windows of this many numbers, at most LIST_MS long: a filter that only a
  // few match ("errors only" when there are few) otherwise read millions of messages in one go. Stopped early, the list
  // says where it stopped (olderFrom) - the page offers "more" and goes on from there.
  const LIST_WINDOW = 100000;
  const LIST_MS = 150;
  function list({ limit = 200, before = null, ...filter } = {}) {
    const { where, args, words, many } = filterSql(filter);
    const max = Math.max(1, Math.min(1000, Number(limit) || 200));
    // with a rare word: what the index found, newest first ("+": not by walking through all messages until 200 match)
    if (words && !many) {
      const w = before ? `${where} AND e.id < ?` : where;
      return db.prepare(`SELECT e.*, d.name device_name FROM events_in e LEFT JOIN devices d ON d.id=e.device_id WHERE ${w} ORDER BY +e.id DESC LIMIT ?`)
        .all(...args, ...(before ? [Number(before)] : []), max);
    }
    const low = db.prepare('SELECT MIN(id) FROM events_in').pluck().get() ?? 0;
    let hi = before ? Number(before) : (ftsTop.get() ?? 0) + 1;
    const q = db.prepare(`SELECT e.*, d.name device_name FROM events_in e LEFT JOIN devices d ON d.id=e.device_id WHERE ${where} AND e.id < ? AND e.id >= ? ORDER BY e.id DESC LIMIT ?`);
    const out = [];
    const until = performance.now() + LIST_MS;
    while (out.length < max && hi > low) {
      const lo = Math.max(low, hi - LIST_WINDOW);
      out.push(...q.all(...args, hi, lo, max - out.length));
      hi = lo;
      if (out.length < max && hi > low && performance.now() > until) { Object.defineProperty(out, 'olderFrom', { value: hi }); break; }
    }
    return out;
  }

  /**
   * The timeline above the list (as in Splunk or Wazuh): how many messages with the same filters came in per step of
   * time, split into errors (0-3), warnings (4) and the rest. The step follows the span (a minute for the last hour, a
   * day for a month), at most about 60 bars. Without a start the span begins with the oldest message that matches.
   */
  const STEPS = [60, 300, 900, 1800, 3600, 3 * 3600, 6 * 3600, 12 * 3600, 86400, 2 * 86400, 7 * 86400];
  function histogram(filter = {}) {
    const end = iso(filter.to) ? new Date(iso(filter.to)).getTime() : Date.now();
    let start = iso(filter.from) ? new Date(iso(filter.from)).getTime() : null;
    if (start === null) {
      const { where, args, words } = filterSql({ ...filter, from: null });
      const first = words
        ? db.prepare(`SELECT e.at a FROM events_in e LEFT JOIN devices d ON d.id=e.device_id WHERE ${where} ORDER BY +e.id LIMIT 1`).get(...args)?.a
        : db.prepare(`SELECT MIN(e.at) a FROM events_in e LEFT JOIN devices d ON d.id=e.device_id WHERE ${where}`).get(...args)?.a;
      start = first ? new Date(first).getTime() : end - 3600000;
    }
    if (!(end > start)) return { from: new Date(start).toISOString(), to: new Date(end).toISOString(), step: 60, total: 0, buckets: [] };
    const span = (end - start) / 1000;
    const step = STEPS.find((s) => span / s <= 60) || Math.ceil(span / 60 / 86400) * 86400;
    // bars start on a round time (local midnight does not matter here: the browser labels them in its own time)
    const t0 = Math.floor(start / 1000 / step) * step;
    const n = Math.ceil((end / 1000 - t0) / step);
    const range = { from: new Date(start).toISOString(), to: new Date(end).toISOString() };
    let rows;
    if (!String(filter.q || '').trim() && !filter.device) {
      // without a search: the minutes from the counts, only the cut minutes at both ends and what is newer than the
      // counts from the messages - the same numbers, without reading millions of them
      const lo = Math.ceil(start / 60000); const hi = Math.floor(end / 60000);
      const w = ['severity <= ?']; const a = [Math.max(0, Math.min(7, Number(filter.maxSeverity ?? 7)))];
      if (filter.kind === 'trap' || filter.kind === 'syslog') { w.push('kind = ?'); a.push(filter.kind); }
      if (filter.source) { w.push('source_ip = ?'); a.push(String(filter.source).slice(0, 64)); }
      const counts = (table, col, secs, from, to) => (to > from ? db.prepare(`SELECT CAST((${col} * ${secs} - ?) / ? AS INTEGER) b,
        SUM(CASE WHEN severity <= 3 THEN n ELSE 0 END) err, SUM(CASE WHEN severity = 4 THEN n ELSE 0 END) warn, SUM(n) n
        FROM ${table} WHERE ${col} >= ? AND ${col} < ? AND ${w.join(' AND ')} GROUP BY b`).all(t0, step, from, to, ...a) : []);
      // bars of whole hours (or days, weeks): whole hours from the hour counts, the minutes around them
      const loH = Math.ceil(lo / 60); const hiH = Math.floor(hi / 60);
      if (step % 3600 === 0 && hiH > loH) rows = [...counts('events_hour', 'hour', 3600, loH, hiH), ...counts('events_minute', 'minute', 60, lo, loH * 60), ...counts('events_minute', 'minute', 60, hiH * 60, hi)];
      else rows = counts('events_minute', 'minute', 60, lo, hi);
      // each part below has its own time range (a second one would keep the time index from using the narrow one)
      const { where, args } = filterSql({ ...filter, from: null, to: null });
      if (hi > lo) {
        for (const p of notCounted(range.from, new Date(lo * 60000).toISOString(), new Date(hi * 60000).toISOString(), range.to)) {
          rows.push(...db.prepare(`SELECT CAST((CAST(strftime('%s', e.at) AS INTEGER) - ?) / ? AS INTEGER) b, SUM(e.severity <= 3) err, SUM(e.severity = 4) warn, COUNT(*) n
            FROM ${p.src} WHERE ${where} AND ${p.sql} GROUP BY b`).all(t0, step, ...args, ...p.args));
        }
      } else {
        // all within one minute: from the messages
        rows.push(...db.prepare(`SELECT CAST((CAST(strftime('%s', e.at) AS INTEGER) - ?) / ? AS INTEGER) b, SUM(e.severity <= 3) err, SUM(e.severity = 4) warn, COUNT(*) n
          FROM events_in e WHERE ${where} AND e.at >= ? AND e.at < ? GROUP BY b`).all(t0, step, ...args, range.from, range.to));
      }
    } else {
      const { where, args } = filterSql({ ...filter, ...range });
      rows = db.prepare(`SELECT CAST((CAST(strftime('%s', e.at) AS INTEGER) - ?) / ? AS INTEGER) b, SUM(e.severity <= 3) err, SUM(e.severity = 4) warn, COUNT(*) n
        FROM events_in e LEFT JOIN devices d ON d.id=e.device_id WHERE ${where} GROUP BY b`).all(t0, step, ...args);
    }
    const buckets = Array.from({ length: n }, (_, i) => ({ at: new Date((t0 + i * step) * 1000).toISOString(), err: 0, warn: 0, other: 0 }));
    let total = 0;
    for (const r of rows) {
      const b = buckets[r.b]; if (!b) continue;
      b.err += r.err; b.warn += r.warn; b.other += r.n - r.err - r.warn; total += r.n;
    }
    return { from: new Date(start).toISOString(), to: new Date(end).toISOString(), step, total, buckets };
  }

  /**
   * The overview by sender: one row per address with its device or computer name, the newest message and what came in
   * the last 24 hours (how many, how many warnings and errors). The newest first; q filters names and addresses.
   */
  /** The messages the counts do not cover yet within [from, to), plus the cut pieces [from, lo) and [hi, to) at the
   * edges: one condition each, so that each part is found through its own index (id or time), never by reading a day */
  function notCounted(fromIso, loIso, hiIso, toIso) {
    // the newest by their id (no index: the time index would read the whole range), the edges by their time; at most
    // the newest NOT_COUNTED_MAX - right after an update millions may not be counted yet, read one by one on every
    // visit of the page that held the server up for seconds (until the counts caught up, the numbers are a little low)
    const from = Math.max(counted(), (ftsTop.get() || 0) - NOT_COUNTED_MAX);
    const parts = [{ src: 'events_in e NOT INDEXED', sql: 'e.id > ? AND e.at >= ? AND e.at < ?', args: [from, loIso, hiIso] }];
    if (fromIso < loIso) parts.push({ src: 'events_in e INDEXED BY events_in_at', sql: 'e.at >= ? AND e.at < ?', args: [fromIso, loIso] });
    if (hiIso < toIso) parts.push({ src: 'events_in e INDEXED BY events_in_at', sql: 'e.at >= ? AND e.at < ?', args: [hiIso, toIso] });
    return parts;
  }
  /** Messages since a time per sender (n, warnings, errors) - whole hours from the hour counts (a minute row per sender
   * and minute would be millions with thousands of senders), the minutes up to the first whole hour, the cut minute
   * and the newest from the messages */
  function countSince(sinceMs) {
    const m = Math.ceil(sinceMs / 60000);
    const h = Math.ceil(m / 60);
    const out = new Map();
    const add = (r) => { const x = out.get(r.source_ip) || { source_ip: r.source_ip, n: 0, warn: 0, err: 0 }; x.n += r.n; x.warn += r.warn; x.err += r.err; out.set(r.source_ip, x); };
    const sums = 'source_ip, SUM(n) n, SUM(CASE WHEN severity <= 4 THEN n ELSE 0 END) warn, SUM(CASE WHEN severity <= 3 THEN n ELSE 0 END) err';
    db.prepare(`SELECT ${sums} FROM events_hour WHERE hour >= ? GROUP BY source_ip`).all(h).forEach(add);
    db.prepare(`SELECT ${sums} FROM events_minute WHERE minute >= ? AND minute < ? GROUP BY source_ip`).all(m, h * 60).forEach(add);
    for (const p of notCounted(new Date(sinceMs).toISOString(), new Date(m * 60000).toISOString(), FAR, FAR)) {
      db.prepare(`SELECT source_ip, COUNT(*) n, SUM(severity <= 4) warn, SUM(severity <= 3) err FROM ${p.src} WHERE ${p.sql} GROUP BY source_ip`).all(...p.args).forEach(add);
    }
    return out;
  }
  // One row per sender - without the text of its newest message (thousands of senders: only the page shown gets it)
  let sendersCache = null; let sendersAt = 0;
  function senderRows(fresh = false) {
    // counted again at most every 5 seconds while messages come in (the 24 hours are not free on a busy network)
    if (fresh || !sendersCache || Date.now() - sendersAt > (receivedSince ? 5000 : STATS_MS)) {
      const day = countSince(Date.now() - 86400000);
      const list = db.prepare(`SELECT s.source_ip, s.device_id, s.host, s.first_at, s.last_at, s.last_id, s.transport, s.udp_at, d.name device_name, d.type device_type
        FROM event_senders s LEFT JOIN devices d ON d.id = s.device_id ORDER BY s.last_at DESC`).all()
        .map((r) => { const x = day.get(r.source_ip) || {}; return { ...r, day: x.n || 0, warn: x.warn || 0, err: x.err || 0 }; });
      // a muted sender has nothing stored - it stays in the list all the same, or it could never be unmuted
      const have = new Set(list.map((r) => r.source_ip));
      for (const f of db.prepare('SELECT f.source_ip, d.id device_id, d.name device_name, d.type device_type FROM event_source_filters f LEFT JOIN devices d ON d.ip = f.source_ip').all()) {
        if (!have.has(f.source_ip)) list.push({ source_ip: f.source_ip, device_id: f.device_id, host: '', first_at: null, last_at: null, last_id: null, transport: '', udp_at: null, device_name: f.device_name, device_type: f.device_type, day: 0, warn: 0, err: 0 });
      }
      sendersCache = list; sendersAt = Date.now();
    }
    const filters = new Map(db.prepare('SELECT source_ip, min_severity FROM event_source_filters').all().map((r) => [r.source_ip, r.min_severity]));
    return sendersCache.map((r) => ({ ...r, filter: filters.has(r.source_ip) ? filters.get(r.source_ip) : null, dropped: droppedBy.get(r.source_ip) || 0 }));
  }
  /** The newest message of each of these senders (severity, source, id, text) */
  function withLast(rows) {
    const ids = rows.map((r) => r.last_id).filter((x) => x !== null && x !== undefined);
    const last = new Map();
    for (let i = 0; i < ids.length; i += 500) {
      const part = ids.slice(i, i + 500);
      for (const e of db.prepare(`SELECT id, severity, app, event_id, text FROM events_in WHERE id IN (${part.map(() => '?').join(',')})`).all(...part)) last.set(e.id, e);
    }
    return rows.map((r) => { const e = last.get(r.last_id) || {}; return { ...r, last_severity: e.severity ?? null, last_app: e.app ?? null, last_event_id: e.event_id ?? null, last_text: e.text ?? null }; });
  }
  const matchesQ = (r, n) => !n || [r.source_ip, r.host, r.device_name].some((v) => String(v || '').toLowerCase().includes(n));
  // quick filters of the overview: errors / warnings in the last 24 hours, silent for 24 hours, with a filter of its own
  const SHOW = {
    err: (r) => r.err > 0,
    warn: (r) => r.warn - r.err > 0,
    silent: (r) => r.day === 0,
    // still sends over UDP (in the last 24 hours): a device that could go over to TCP
    udp: (r) => !!r.udp_at && Date.parse(r.udp_at) > Date.now() - 86400000,
    filter: (r) => r.filter !== null && r.filter !== undefined,
  };
  const SORT = {
    last: (a, b) => String(b.last_at || '').localeCompare(String(a.last_at || '')),
    day: (a, b) => b.day - a.day || String(b.last_at || '').localeCompare(String(a.last_at || '')),
    name: (a, b) => String(a.device_name || a.host || a.source_ip).localeCompare(String(b.device_name || b.host || b.source_ip), undefined, { numeric: true, sensitivity: 'base' }),
  };
  /** All senders (q filters names and addresses), each with its newest message - for few senders and the tests */
  function senders({ q = '', fresh = false } = {}) {
    const n = String(q || '').trim().toLowerCase().slice(0, 100);
    return withLast(senderRows(fresh).filter((r) => matchesQ(r, n)));
  }
  /**
   * The overview by sender, a page at a time (10 000 computers are no list to scroll through): q, a quick filter
   * (show), the type of device ('-' = not in the inventory), the order; how many there are for each quick filter and type.
   */
  function senderPage({ q = '', show = '', type = '', sort = 'last', offset = 0, limit = 100, fresh = false } = {}) {
    const n = String(q || '').trim().toLowerCase().slice(0, 100);
    const all = senderRows(fresh);
    const found = all.filter((r) => matchesQ(r, n));
    const counts = { all: found.length };
    for (const [k, f] of Object.entries(SHOW)) counts[k] = found.filter(f).length;
    const byType = new Map();
    for (const r of found) { const k = r.device_type || '-'; byType.set(k, (byType.get(k) || 0) + 1); }
    let list = SHOW[show] ? found.filter(SHOW[show]) : found;
    if (type) list = list.filter((r) => (r.device_type || '-') === String(type));
    list = [...list].sort(SORT[sort] || SORT.last);
    const from = Math.max(0, Math.floor(Number(offset) || 0));
    const size = Math.max(1, Math.min(500, Math.floor(Number(limit) || 100)));
    return { senders: withLast(list.slice(from, from + size)), total: list.length, all: all.length, offset: from, counts,
      types: [...byType].map(([k, c]) => ({ type: k, n: c })).sort((a, b) => b.n - a.n) };
  }

  // ------------------------------------------------------------------------------------------- space and age
  const evFile = () => db.pragma('database_list').find((d) => d.name === 'ev')?.file || '';
  /** Bytes the messages take in their file (without the free pages SQLite keeps for reuse) */
  const usedBytes = () => (db.pragma('ev.page_count', { simple: true }) - db.pragma('ev.freelist_count', { simple: true })) * db.pragma('ev.page_size', { simple: true });
  /** The limit: as set (GB) - lower when the disk gets short (at least 10 % of it, and 1 GB, stay free) */
  function limits(used = usedBytes()) {
    const want = Math.round(Math.max(0.001, Math.min(1000, Number(settings.get('events.maxGb')) || MAX_GB_DEFAULT)) * GB);
    let cap = want; let diskFree = null;
    const file = evFile();
    if (file) {
      try {
        const st = fs.statfsSync(path.dirname(file));
        diskFree = st.bavail * st.bsize;
        const reserve = Math.max(GB, st.blocks * st.bsize * 0.1);
        cap = Math.min(want, Math.max(50 * 1024 * 1024, used + diskFree - reserve));
      } catch { /* not known - the setting alone */ }
    }
    return { want, cap, diskShort: cap < want, diskFree };
  }

  /**
   * Old messages out: older than the days set, then the oldest until the file fits its limit. Returns rows deleted.
   * A round works at most pruneBudgetMs (at least one piece) and hands the server back; what is left follows in the next
   * round PRUNE_AGAIN_MS later - the receivers and the web pages get their turn in between.
   */
  function prune({ budgetMs = pruneBudgetMs } = {}) {
    const until = performance.now() + budgetMs;
    const time = () => performance.now() < until;
    let deleted = 0; let more = false;
    const days = Math.max(1, Math.min(365, Number(settings.get('events.keepDays')) || 30));
    const old = new Date(Date.now() - days * 86400000).toISOString();
    // the oldest by time, along the index on the time (ORDER BY id fetched all old ones through that index and sorted
    // them for every piece - with a backlog of millions most of a second each)
    const gone = db.prepare('DELETE FROM events_in WHERE id IN (SELECT id FROM events_in INDEXED BY events_in_at WHERE at < ? ORDER BY at LIMIT ?)');
    for (;;) {
      // the files lag far behind the log: the next round goes on (see setWriteBrake)
      if (writeBrake()) { more = true; break; }
      const c = gone.run(old, PRUNE_PIECE).changes; deleted += c;
      if (c < PRUNE_PIECE) break;
      if (!time()) { more = true; break; }
    }
    // the oldest until the file fits (down to 95 % of the limit, so that it does not run for every new message)
    const oldest = db.prepare('DELETE FROM events_in WHERE id IN (SELECT id FROM events_in ORDER BY id LIMIT ?)');
    // (how many there are from the first and the last number - COUNT(*) read the whole file for it; MIN and MAX each on
    // their own: in one expression SQLite reads every row for them)
    const span = db.prepare('SELECT (SELECT MAX(id) FROM events_in) - (SELECT MIN(id) FROM events_in) + 1').pluck();
    let left = null;
    while (!more) {
      const used = usedBytes();
      const { cap } = limits(used);
      // once over the limit: down to 95 % of it, so that it does not run again for every few new messages (the target
      // holds over the rounds of a series)
      if (pruneTarget === null) { if (used <= cap) break; pruneTarget = cap * 0.95; }
      const target = Math.min(pruneTarget, cap);
      if (used <= target) { pruneTarget = null; break; }
      if (deleted && !time()) { more = true; break; }
      if (writeBrake()) { more = true; break; }
      if (left === null || left <= 0) {
        const n = span.get() || 0;
        if (!n) break;
        left = Math.min(20000, Math.max(100, Math.ceil(((used - target) / used) * n)));
      }
      const c = oldest.run(Math.min(PRUNE_PIECE, left)).changes;
      deleted += c; left -= c;
      if (!c) break;
    }
    if (deleted) { statsAt = 0; pruneTidy = true; pruneRemoved += deleted; pruneSince ||= new Date().toISOString(); }
    // at the end of a series: the counts that went down to nothing, the senders that are gone (once, not every round -
    // also when the last round only gave pages back)
    if (pruneTidy && !more) {
      pruneTidy = false;
      // counts that went down to nothing (before the oldest message left) - in pieces: after a day of 20 million
      // messages the counts per minute alone took 0.2 s at once; what is left follows in the next round
      const first = db.prepare('SELECT at FROM events_in ORDER BY id LIMIT 1').pluck().get();
      const firstMs = first ? Date.parse(first) : Date.now();
      const piece = (table, key, col, before) => db.prepare(`DELETE FROM ${table} WHERE (${key}) IN (SELECT ${key} FROM ${table} WHERE ${col} < ? AND n <= 0 LIMIT ${TIDY_PIECE})`).run(before).changes;
      for (;;) {
        const full = [
          piece('events_minute', 'minute, source_ip, kind, severity', 'minute', Math.floor(firstMs / 60000) + 1),
          piece('events_hour', 'hour, source_ip, kind, severity', 'hour', Math.floor(firstMs / 3600000) + 1),
          piece('events_hour_id', 'hour, event_id', 'hour', Math.floor(firstMs / 3600000) + 1),
        ].some((n) => n === TIDY_PIECE);
        if (!full) break;
        if (!time()) { pruneTidy = true; more = true; break; }
      }
      // who sent what: the days before the oldest message
      db.prepare('DELETE FROM events_day_src WHERE day < ?').run(Math.floor(firstMs / 86400000));
      // a sender whose messages are all gone leaves the overview too
      db.prepare('DELETE FROM event_senders WHERE last_id < COALESCE((SELECT MIN(id) FROM events_in), 9e18)').run();
    }
    // index parts whose messages are all gone (see partsTidy)
    let partsDue = false;
    if (!writeBrake()) { try { partsDue = partsTidy(); } catch (e) { log.warn(`Messages: search index parts: ${e.message}`); } }
    // the free pages back to the disk - a piece at a time (all at once moved gigabytes inside the file); the next round
    // goes on with them (the counts above do not wait for it)
    let pages = false;
    try {
      if (writeBrake()) pages = db.pragma('ev.freelist_count', { simple: true }) > 0;
      else if (db.pragma('ev.freelist_count', { simple: true }) > 0) {
        const until = performance.now() + VACUUM_MS;
        do { db.pragma(`ev.incremental_vacuum(${VACUUM_PAGES})`); pages = db.pragma('ev.freelist_count', { simple: true }) > 0; } while (pages && performance.now() < until && db.pragma('ev.auto_vacuum', { simple: true }) === 2);
        pages = pages && db.pragma('ev.auto_vacuum', { simple: true }) === 2;
      }
    } catch { /* an older file without auto-vacuum keeps its pages for reuse */ }
    // In the log at most once an hour, with what came together since, and only when no round follows: messages older
    // than the days kept leave every few minutes, and while the free pages went back to the disk every round found a few
    // new ones (reported with a diagnostic package: a line every second for two minutes, 144 lines a day besides).
    // A large cleanup (a shorter time to keep, a smaller limit) is told at once.
    if (pruneRemoved && !more && !pages && (Date.now() - pruneLoggedAt >= PRUNE_LOG_MS || pruneRemoved >= PRUNE_LOG_AT_ONCE)) {
      log.info(`Messages: ${pruneRemoved} old message(s) removed since ${pruneSince}`);
      pruneRemoved = 0; pruneSince = null; pruneLoggedAt = Date.now();
    }
    if ((more || pages || partsDue) && !pruneSoon) { pruneSoon = setTimeout(() => { pruneSoon = null; try { prune(); } catch (e) { log.warn(`Messages cleanup failed: ${e.message}`); } }, PRUNE_AGAIN_MS); pruneSoon.unref?.(); }
    return deleted;
  }

  /**
   * What fills the file (Messages → What takes the space?): Windows event ids and senders over the last days, each with
   * its share, how much a day and roughly how much space over the days kept - to find what need not be collected at all.
   * From the counts; an example and the senders of an event from its newest messages (through the event index).
   */
  function noise({ days = 7, top = 30, denied = () => false } = {}) {
    const d = [1, 7, 30].includes(Number(days)) ? Number(days) : 7;
    const sinceMs = Date.now() - d * 86400000;
    const perSender = [...countSince(sinceMs).values()];
    const total = perSender.reduce((a, r) => a + r.n, 0);
    const hour = Math.ceil(sinceMs / 3600000);
    const ids = new Map(db.prepare('SELECT event_id, SUM(n) n FROM events_hour_id WHERE hour >= ? GROUP BY event_id').all(hour).map((r) => [r.event_id, r.n]));
    for (const p of notCounted(new Date(sinceMs).toISOString(), new Date(hour * 3600000).toISOString(), FAR, FAR)) {
      for (const r of db.prepare(`SELECT event_id, COUNT(*) n FROM ${p.src} WHERE ${p.sql} AND event_id IS NOT NULL GROUP BY event_id`).all(...p.args)) ids.set(r.event_id, (ids.get(r.event_id) || 0) + r.n);
    }
    // space: what a message takes on average, weighted by how long its text is (a 4625 is ten times a switch line)
    const st = storage();
    const perRow = st.total ? st.used / st.total : 0;
    const LEN = "length(COALESCE(text,'')) + length(COALESCE(app,'')) + length(COALESCE(channel,'')) + length(COALESCE(account,'')) + 200";
    const avgAll = db.prepare(`SELECT AVG(${LEN}) FROM (SELECT * FROM events_in ORDER BY id DESC LIMIT 2000)`).pluck().get() || 1;
    const keepDays = st.keepDays;
    const names = new Map(db.prepare('SELECT source_ip, host FROM event_senders').all().map((r) => [r.source_ip, r.host]));
    const newest = db.prepare(`SELECT at, source_ip, host, app, channel, severity, text, ${LEN} len FROM events_in WHERE event_id = ? ORDER BY id DESC LIMIT 500`);
    // One number can come from several sources (1 of Ntfs, 1 of Sysmon): such a number is split by source - counted
    // exactly when it is not too many messages (EXACT), else in the share of its newest 500 (marked as estimated)
    // (at most the newest EXACT of the number are read: the counts may be low right after an update, and "exactly" then
    // read hundreds of thousands per number; 20 000 still took some 45 ms each, for a dozen numbers 0.7 s)
    const EXACT = 5000;
    const bySource = db.prepare(`SELECT COALESCE(app, '') app, COUNT(*) n FROM (SELECT app, id FROM events_in WHERE event_id = ? AND at >= ? ORDER BY id DESC LIMIT ${EXACT + 1}) GROUP BY 1`);
    const entries = [];
    // (more than "top": events left out already go to a list of their own and must not crowd out the others)
    for (const [id, n] of [...ids].filter(([, x]) => x > 0).sort((a, b) => b[1] - a[1]).slice(0, top + 15)) {
      const rows = newest.all(id);
      const apps = new Map();
      for (const r of rows) { const k = r.app || ''; if (!apps.has(k)) apps.set(k, []); apps.get(k).push(r); }
      if (apps.size <= 1) { entries.push({ id, app: rows[0]?.app || '', n, rows, estimated: false }); continue; }
      let split; let estimated = false;
      // (exact up to EXACT: counting each of hundreds of thousands, for a dozen numbers, held the server up for seconds)
      const exact = n <= EXACT ? bySource.all(id, new Date(sinceMs).toISOString()) : null;
      if (exact && exact.reduce((a, r) => a + r.n, 0) <= EXACT) split = new Map(exact.map((r) => [r.app, r.n]));
      else { estimated = true; split = new Map([...apps].map(([k, list]) => [k, Math.round((n * list.length) / rows.length)])); }
      // a source of the period that is not among the newest 500 has no example: it goes with the rest
      for (const [app, m] of split) if (m > 0) entries.push({ id, app, n: m, rows: apps.get(app) || [], estimated });
    }
    // how many computers sent it in the period: exact, from the day table (whole days - the first day of the period
    // counts whole) and what is newer than the counts
    const day0 = Math.floor(sinceMs / 86400000);
    const dayIps = db.prepare('SELECT DISTINCT source_ip FROM events_day_src WHERE event_id = ? AND day >= ?').pluck();
    const dayIpsApp = db.prepare('SELECT DISTINCT source_ip FROM events_day_src WHERE event_id = ? AND app = ? AND day >= ?').pluck();
    // the messages not counted yet: read once for all numbers (at most the newest NOT_COUNTED_MAX - see notCounted),
    // not again for each of them (thirty numbers right after an update: a second and more)
    const fresh = new Map();
    {
      const from = Math.max(counted(), (ftsTop.get() || 0) - NOT_COUNTED_MAX);
      for (const r of db.prepare('SELECT DISTINCT event_id, COALESCE(app, \'\') app, source_ip FROM events_in NOT INDEXED WHERE id > ? AND event_id IS NOT NULL').all(from)) {
        for (const k of [`${r.event_id}`, `${r.event_id}\0${r.app}`]) { if (!fresh.has(k)) fresh.set(k, new Set()); fresh.get(k).add(r.source_ip); }
      }
    }
    const computersOf = (id, app, split) => {
      const ips = new Set(split ? dayIpsApp.all(id, app, day0) : dayIps.all(id, day0));
      for (const ip of fresh.get(split ? `${id}\0${app}` : `${id}`) || []) ips.add(ip);
      return ips.size;
    };
    const splitIds = new Set(entries.map((e) => e.id).filter((id, i, all) => all.indexOf(id) !== i));
    // Left out already (the list "never take"): only older messages, gone after the days kept - at the end, apart
    for (const e of entries) e.denied = !!denied(e.id, e.app);
    const chosen = [...entries.filter((e) => !e.denied).sort((a, b) => b.n - a.n).slice(0, top), ...entries.filter((e) => e.denied).sort((a, b) => b.n - a.n).slice(0, 10)];
    const events = chosen.map(({ id, app, n, rows, estimated, denied: off }) => {
      const ex = rows[0] || {};
      const who = new Map();
      for (const r of rows) { const k = r.host || names.get(r.source_ip) || r.source_ip; who.set(k, (who.get(k) || 0) + 1); }
      const computers = Math.max(who.size, computersOf(id, app, splitIds.has(id)));
      const avg = rows.length ? rows.reduce((a, r) => a + r.len, 0) / rows.length : avgAll;
      const perDay = n / d;
      return { id, app, n, estimated, perDay: Math.round(perDay), share: total ? Math.round((n / total) * 1000) / 10 : 0,
        bytes: Math.round(perDay * keepDays * perRow * (avg / avgAll)),
        worst: rows.length ? Math.min(...rows.map((r) => r.severity)) : null,
        senders: [...who].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([name]) => name), moreSenders: Math.max(0, computers - Math.min(3, who.size)), computers,
        example: { host: ex.host || names.get(ex.source_ip) || ex.source_ip || '', app: ex.app || app || '', channel: ex.channel || '', text: String(ex.text || '').slice(0, 300) },
        // left out: the newest stored one leaves after the days kept (or earlier, when the space runs short)
        denied: off, goneBy: off && rows.length ? new Date(Math.max(...rows.map((r) => Date.parse(r.at))) + keepDays * 86400000).toISOString() : null };
    });
    const filters = new Map(db.prepare('SELECT source_ip, min_severity FROM event_source_filters').all().map((r) => [r.source_ip, r.min_severity]));
    const busy = perSender.filter((r) => r.n > 0).sort((a, b) => b.n - a.n);
    const senders = busy.slice(0, 15).map((r) => ({
      source_ip: r.source_ip, name: names.get(r.source_ip) || '', filter: filters.has(r.source_ip) ? filters.get(r.source_ip) : null, n: r.n, perDay: Math.round(r.n / d),
      share: total ? Math.round((r.n / total) * 1000) / 10 : 0, info: r.n ? Math.round(((r.n - r.warn) / r.n) * 100) : 0,
      bytes: Math.round((r.n / d) * keepDays * perRow) }));
    // the senders below the 15 together - with thousands of computers most of the space can be there
    const restList = busy.slice(15); const restN = restList.reduce((a, r) => a + r.n, 0);
    const rest = restList.length ? { senders: restList.length, n: restN, perDay: Math.round(restN / d), share: total ? Math.round((restN / total) * 1000) / 10 : 0,
      bytes: Math.round((restN / d) * keepDays * perRow) } : null;
    // by type of device (from the inventory): are it the clients, the servers or a NAS?
    const typeOf = new Map(db.prepare('SELECT s.source_ip, d.type FROM event_senders s LEFT JOIN devices d ON d.id = s.device_id').all().map((r) => [r.source_ip, r.type || '']));
    const g = new Map();
    for (const r of busy) { const k = typeOf.get(r.source_ip) || '-'; const x = g.get(k) || { type: k, senders: 0, n: 0 }; x.senders++; x.n += r.n; g.set(k, x); }
    const groups = [...g.values()].sort((a, b) => b.n - a.n).map((x) => ({ ...x, perDay: Math.round(x.n / d), share: total ? Math.round((x.n / total) * 1000) / 10 : 0,
      bytes: Math.round((x.n / d) * keepDays * perRow) }));
    // what of the period comes from events left out already (stored before they were): goes by itself
    const deniedN = entries.filter((e) => e.denied).reduce((x, e) => x + e.n, 0);
    return { days: d, total, perDay: Math.round(total / d), deniedPerDay: Math.round(deniedN / d), keepDays, used: st.used, events, senders, senderCount: busy.length, rest, groups };
  }

  // How the space goes: for the page (cached a minute - counting a few million rows is not free; once new messages
  // came in, after 15 seconds - the page must not say "0 stored" next to a list of them)
  // With millions of messages working them out takes a while (measured: 163 ms with 20 million) - with a thread for it
  // (setStorageWorker) the page gets the last figures at once and the new ones are worked out there; without (tests,
  // the very first figures) here as before.
  let storageWorker = null; let storageBusy = false;
  function storage() {
    // the very first messages show at once
    const maxAge = receivedSince ? (stats?.total === 0 ? 0 : STATS_FRESH_MS) : STATS_MS;
    if (stats && Date.now() - statsAt < maxAge) return stats;
    if (stats && storageWorker && stats.total !== 0) {
      if (!storageBusy) {
        storageBusy = true;
        const since = receivedSince;
        storageWorker().then((s) => { stats = s; statsAt = Date.now(); if (receivedSince === since) receivedSince = 0; })
          .catch((e) => log.debug(`Messages: figures in the thread: ${e.message}`)).finally(() => { storageBusy = false; });
      }
      return stats;
    }
    receivedSince = 0;
    stats = storageNow();
    statsAt = Date.now();
    return stats;
  }
  /** The space figures worked out now (no cache) - in the thread or here */
  function storageNow() {
    const used = usedBytes();
    const lim = limits(used);
    const done = counted();
    // (the ones not counted yet from the numbers: they follow each other - counting them one by one took long right
    // after an update, when millions are not counted yet)
    const total = (db.prepare('SELECT SUM(n) FROM events_hour').pluck().get() || 0) + Math.max(0, (ftsTop.get() || 0) - Math.max(done, (db.prepare('SELECT MIN(id) FROM events_in').pluck().get() || 1) - 1));
    const sinceMs = Date.now() - 86400000;
    const perSender = [...countSince(sinceMs).values()];
    const day = perSender.reduce((a, r) => a + r.n, 0);
    const oldest = db.prepare('SELECT at FROM events_in ORDER BY id LIMIT 1').get()?.at || null;
    const perRow = total ? used / total : 900;
    const perDay = day * perRow;
    const keepDays = Math.max(1, Math.min(365, Number(settings.get('events.keepDays')) || 30));
    const daysFit = perDay > 0 ? Math.floor(lim.cap / perDay) : null;
    // who fills it: the biggest senders and Windows events of the last day (with their share)
    const share = (list) => (day ? list.sort((a, b) => b.n - a.n).slice(0, 3).map((r) => ({ name: String(r.name ?? ''), share: Math.round((r.n / day) * 100) })).filter((r) => r.share >= 10) : []);
    // senders by their computer name (as the messages give it); event ids by the hour, the cut hour from the messages
    const names = new Map(db.prepare("SELECT source_ip, host FROM event_senders").all().map((r) => [r.source_ip, r.host]));
    const bySender = new Map();
    for (const r of perSender) { const name = names.get(r.source_ip) || r.source_ip; bySender.set(name, (bySender.get(name) || 0) + r.n); }
    const hour = Math.ceil(sinceMs / 3600000);
    const ids = new Map(db.prepare('SELECT event_id, SUM(n) n FROM events_hour_id WHERE hour >= ? GROUP BY event_id').all(hour).map((r) => [r.event_id, r.n]));
    for (const p of notCounted(new Date(sinceMs).toISOString(), new Date(hour * 3600000).toISOString(), FAR, FAR)) {
      for (const r of db.prepare(`SELECT event_id, COUNT(*) n FROM ${p.src} WHERE ${p.sql} AND event_id IS NOT NULL GROUP BY event_id`).all(...p.args)) ids.set(r.event_id, (ids.get(r.event_id) || 0) + r.n);
    }
    return { used, limit: lim.want, cap: lim.cap, diskShort: lim.diskShort, total, perDay: day, oldest, keepDays, daysFit, short: daysFit !== null && daysFit < keepDays,
      topSenders: share([...bySender].map(([name, n]) => ({ name, n }))),
      topEvents: share([...ids].map(([name, n]) => ({ name, n }))) };
  }
  let pruneTimer = null; let pruneSoon = null;
  // a series of cleanup rounds removed messages: the counts are tidied once it is over
  let pruneTidy = false; let pruneRemoved = 0; let pruneSince = null; let pruneLoggedAt = 0;
  // where a series of rounds that started over the limit stops (95 % of it)
  let pruneTarget = null;

  return {
    heardAt: (ip) => heard.get(ip) || 0,
    receive, queue, flush, list, whyNone, histogram, senders, senderPage, prune, apply, communities,
    storageNow, setStorageWorker: (fn) => { storageWorker = fn; }, setWriteBrake: (fn) => { writeBrake = fn; },
    /** What is kept of one sender: min severity 0-7, -1 muted, null = as for all */
    setSenderFilter(ip, min, by = '') {
      const a = String(ip || '').trim().slice(0, 64);
      if (!a) return;
      if (min === null || min === undefined || min === '') db.prepare('DELETE FROM event_source_filters WHERE source_ip=?').run(a);
      else db.prepare('INSERT INTO event_source_filters(source_ip, min_severity, updated_at, updated_by) VALUES(?,?,?,?) ON CONFLICT(source_ip) DO UPDATE SET min_severity=excluded.min_severity, updated_at=excluded.updated_at, updated_by=excluded.updated_by')
        .run(a, Math.max(-1, Math.min(7, Number(min))), new Date().toISOString(), String(by).slice(0, 120));
      sevFilter = null; sendersCache = null;
    },
    reloadTls, refresh, exportSince, importCopies, indexBatch, countBatch, indexPump, indexStatus, noise,
    status: () => ({ searchIndex: indexStatus(), counts: countStatus(), traps: { ...status.traps }, syslog: { ...status.syslog }, syslogTcp: { ...status.syslogTcp }, syslogTls: { ...status.syslogTls }, skipped, filtered, flooded, heldBack, late: lateCount, perSecond: flood.perSecond, total: storage().total,
      last: db.prepare('SELECT at FROM events_in ORDER BY id DESC LIMIT 1').get()?.at || null, storage: storage() }),
    storage,
    /** Receivers as set, and the cleanup every 10 minutes (the limit holds between the daily rounds too) */
    start() {
      apply();
      if (!pruneTimer) { pruneTimer = setInterval(() => { try { prune(); } catch (e) { log.warn(`Messages cleanup failed: ${e.message}`); } }, PRUNE_MS); pruneTimer.unref(); }
      if (!ftsTimer) { ftsTimer = setInterval(indexPump, FTS_MS); ftsTimer.unref(); setImmediate(indexPump); }
    },
    stop() { applied = ''; clearInterval(pruneTimer); pruneTimer = null; clearTimeout(pruneSoon); pruneSoon = null; clearInterval(ftsTimer); ftsTimer = null; stopAll(); },
  };
}

/** Does a message match the filter of an event monitor? options: { source, maxSeverity, match }, deviceId */
export function eventMatches(row, o, deviceId) {
  if (o.source && o.source !== 'any' && row.kind !== o.source) return false;
  if (deviceId && row.device_id !== deviceId) return false;
  if (row.severity > (Number.isInteger(o.maxSeverity) ? o.maxSeverity : 4)) return false;
  if (o.match && !`${row.app} ${row.text}`.toLowerCase().includes(String(o.match).toLowerCase())) return false;
  return true;
}

// lower() of SQLite folds only A-Z: "LÜFTER" stays "lÜfter". The check uses the same lower case as eventMatches (JS).
const withLower = new WeakSet();
function unicodeLower(db) {
  if (withLower.has(db)) return;
  db.function('womn_lower', { deterministic: true }, (v) => (v === null || v === undefined ? null : String(v).toLowerCase()));
  withLower.add(db);
}

/** The check of an event monitor: down while a matching message is younger than `holdMin` minutes */
export function eventCheck(db, m) {
  let o = {};
  try { o = JSON.parse(m.options || '{}'); } catch { o = {}; }
  const hold = Math.max(1, Math.min(1440, Number(o.holdMin) || 15));
  const since = new Date(Date.now() - hold * 60000).toISOString();
  const where = ['at >= ?', 'severity <= ?']; const args = [since, Number.isInteger(o.maxSeverity) ? o.maxSeverity : 4];
  if (o.source === 'trap' || o.source === 'syslog') { where.push('kind = ?'); args.push(o.source); }
  if (m.device_id) { where.push('device_id = ?'); args.push(m.device_id); }
  if (o.match) { unicodeLower(db); where.push("instr(womn_lower(app || ' ' || text), ?) > 0"); args.push(String(o.match).toLowerCase()); }
  const rows = db.prepare(`SELECT * FROM events_in WHERE ${where.join(' AND ')} ORDER BY id DESC LIMIT 50`).all(...args);
  if (!rows.length) return { ok: true, ms: null, message: `no matching message in the last ${hold} min` };
  const r = rows[0];
  const more = rows.length > 1 ? ` (+${rows.length - 1} more)` : '';
  return { ok: false, ms: null, message: `${r.kind === 'trap' ? 'trap' : 'syslog'} ${SEVERITIES[r.severity]} from ${r.source_ip}: ${r.app ? `${r.app}: ` : ''}${r.text}`.slice(0, 480) + more,
    data: { eventId: r.id, count: rows.length } };
}
