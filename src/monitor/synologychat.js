// Synology Chat (a chat of one's own on a Synology NAS): an incoming webhook takes a form field "payload" with JSON in it.
//
// - The answer is always "200 OK"; whether it worked is in the JSON ({"success": true}). A sign-in page is no success either.
// - Several messages at once are refused ("create post too fast"): they go one after the other, waiting ones together, a refused one again.
// - "<…>" is a link in Chat: such characters from an alarm text (also from messages of foreign devices) are replaced.
// - The certificate: a NAS often has one it made itself, or one of the company's own CA. When the address is entered it is
//   looked at once: trusted anyway → nothing special; otherwise it is kept - the CA if the name in the certificate fits (so
//   a renewal goes unnoticed), else exactly this certificate - and from then on nothing is sent to any other.
import tls from 'node:tls';
import net from 'node:net';
import { X509Certificate } from 'node:crypto';
import { fetchTlsChain, toPem } from '../auth/dccert.js';

const GAP_MS = 600;
const RETRY_MS = [1000, 2000, 4000];
const MAX_TEXT = 4000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** The address as Chat shows it: the token stands in quotes there */
export const tidyUrl = (v) => String(v || '').trim().replace(/"/g, '%22');

/** The address of an incoming webhook (not of a bot or an outgoing one) */
export const WEBHOOK_URL = { test(v) {
  let u;
  try { u = new URL(v); } catch { return false; }
  const q = u.searchParams;
  return /^https?:$/.test(u.protocol) && !u.username && !u.password && !/[\s<>]/.test(v) && u.pathname.endsWith('/webapi/entry.cgi')
    && q.get('api') === 'SYNO.Chat.External' && q.get('method') === 'incoming' && String(q.get('token') || '').replace(/"/g, '').length >= 8;
} };

export const chatText = (s) => { const t = String(s).replace(/</g, '‹').replace(/>/g, '›'); return t.length > MAX_TEXT ? `${t.slice(0, MAX_TEXT - 1)}…` : t; };

const CERT_ERROR = /SELF_SIGNED|UNABLE_TO|^CERT_|ALTNAME|HOSTNAME_MISMATCH|INVALID_CA|PATH_LENGTH/;
export const isCertError = (e) => e?.pinned === true || CERT_ERROR.test(e?.code || '');

/** TLS options for a kept certificate: { ca } = the CA, the name is checked as usual; { leaf } = exactly this one */
export function tlsOptions(pin) {
  if (pin?.ca) return { ca: [pin.ca], allowPartialTrustChain: true };
  if (!pin?.leaf) return {};
  const want = new X509Certificate(pin.leaf).fingerprint256;
  return { ca: [pin.leaf], allowPartialTrustChain: true,
    checkServerIdentity: (_n, c) => (c?.fingerprint256 === want ? undefined : Object.assign(new Error('certificate changed'), { pinned: true })) };
}

/** Is the certificate accepted with these options? false = no; anything else that goes wrong is thrown */
function accepted(host, port, options = {}, timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    const s = tls.connect({ host, port, minVersion: 'TLSv1.2', ...(net.isIP(host) ? {} : { servername: host }), ...options });
    const timer = setTimeout(() => s.destroy(new Error('timeout')), timeoutMs);
    s.once('secureConnect', () => { clearTimeout(timer); s.destroy(); resolve(true); });
    s.once('error', (e) => { clearTimeout(timer); if (isCertError(e)) resolve(false); else reject(e); });
  });
}

/** Looks at the certificate behind a newly entered address → { pin: null | { ca } | { leaf } } */
export async function learnCertificate(url) {
  const u = new URL(url);
  if (u.protocol !== 'https:') return { pin: null };
  const host = u.hostname.replace(/^\[|\]$/g, ''); const port = Number(u.port) || 443;
  if (await accepted(host, port)) return { pin: null };
  const chain = await fetchTlsChain({ host, port });
  const top = chain.certs[chain.certs.length - 1];
  const tries = [chain.certs.length > 1 && chain.nameOk && top.ca ? { ca: toPem([top]) } : null, { leaf: toPem([chain.certs[0]]) }].filter(Boolean);
  for (const pin of tries) if (await accepted(host, port, tlsOptions(pin))) return { pin };
  throw Object.assign(new Error('certificate not usable (expired?)'), { certificate: true });
}

/** One message to Chat; "too fast" is tried again */
async function post(request, c, text) {
  const body = `payload=${encodeURIComponent(JSON.stringify({ text }))}`;
  for (let i = 0; ; i++) {
    let answer;
    try { answer = await request('POST', c.url, { body, headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, tls: tlsOptions(c.pin) }); } catch (e) {
      const why = isCertError(e) ? new Error('the certificate of the Synology is not the known one - if it was renewed, enter the webhook address again') : e;
      throw Object.assign(why, { unreachable: true });
    }
    let j = null;
    try { j = JSON.parse(answer); } catch { /* a page instead of an answer */ }
    if (j?.success === true) return;
    if (!j || typeof j !== 'object') throw new Error('no answer of Synology Chat - does the address lead to the NAS itself?');
    const why = typeof j.error?.errors === 'string' ? j.error.errors : typeof j.error?.errors?.reason === 'string' ? j.error.errors.reason : '';
    if ((/too fast/i.test(why) || j.error?.code === 411) && i < RETRY_MS.length) { await sleep(RETRY_MS[i]); continue; }
    throw new Error(`Synology Chat refuses the message${why ? `: ${why.slice(0, 160)}` : ''}${j.error?.code ? ` (code ${Number(j.error.code) || '?'})` : ''}`);
  }
}

// Per address one queue. What arrives while a message is on its way goes out together as the next one: a big outage with a
// hundred alarms is a handful of messages within seconds, and none of them runs into the time limit of the channel.
const lanes = new Map();
async function drain(key, lane) {
  while (lane.length) {
    const batch = [lane.shift()];
    let text = batch[0].text;
    while (lane.length && text.length + lane[0].text.length + 2 <= MAX_TEXT) { text += `\n\n${lane[0].text}`; batch.push(lane.shift()); }
    try {
      await post(batch[0].request, batch[0].c, text);
      for (const b of batch) b.resolve();
    } catch (e) {
      // not reachable: what waits behind it would only wait for the same timeout
      if (e.unreachable) batch.push(...lane.splice(0));
      for (const b of batch) b.reject(e);
    }
    await sleep(GAP_MS);
  }
  lanes.delete(key);
}

export function sendSynologyChat(request, c, m) {
  const key = `${c.url}\n${c.pin?.ca || c.pin?.leaf || ''}`;
  return new Promise((resolve, reject) => {
    const job = { request, c, text: chatText(m.full), resolve, reject };
    const lane = lanes.get(key);
    if (lane) { lane.push(job); return; }
    const fresh = [job];
    lanes.set(key, fresh);
    drain(key, fresh);
  });
}
