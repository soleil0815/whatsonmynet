// The event log of a FRITZ!Box (System → Events), read with its user (tr064.js) every 15 minutes: new entries go to the
// messages like syslog - searchable, with rules and monitors.
//
// - New = not in the reading before. Not by time: the clock of the box goes back in autumn, and after a restart the log
//   begins anew. The first reading only learns what is there.
// - The box also writes down every sign-in of WhatsOnMyNet itself. Those are left out - but only from the address they
//   always come from: the same user from somewhere else is news.
import crypto from 'node:crypto';
import { xmlText } from './lib/upnpxml.js';

const MAX_ENTRIES = 2000;
const MAX_NEW = 300;
const APP_LOGIN = 506;
const hash = (e) => crypto.createHash('sha256').update([e.id, e.when, e.text].join('|')).digest('base64url').slice(0, 10);
const ADDRESS = /(?:\d{1,3}\.){3}\d{1,3}|\b[0-9a-f]{0,4}(?::[0-9a-f]{0,4}){2,7}\b/i;

/** The list of the box → [{ id, group, when, text }] in the order given; null when it is no such list */
export function parseBoxLog(xml) {
  if (!/<DeviceLog\b/i.test(xml)) return null;
  const out = [];
  for (const m of xml.matchAll(/<Event>([\s\S]{0,4000}?)<\/Event>/gi)) {
    if (out.length >= MAX_ENTRIES) break;
    const f = (k) => xmlText(m[1], k);
    const text = f('msg').replace(/[\u0000-\u001f\u007f]+/g, ' ').trim();
    if (text) out.push({ id: /^\d{1,6}$/.test(f('id')) ? Number(f('id')) : null, group: f('group').toLowerCase().slice(0, 10), when: `${f('date')} ${f('time')}`.trim().slice(0, 20), text });
  }
  return out;
}

/** A refused sign-in at the box is a warning; one at the WiFi happens with every mistyped password */
export function severityOf(e) {
  const refused = /(anmeld|login|log ?on|sign).{0,200}(gescheitert|fehlgeschlagen|falsch|ungültig|nicht erfolgreich|abgewiesen|abgelehnt|failed|unsuccessful|incorrect|invalid|denied|rejected)/i.test(e.text);
  if (refused) return e.group === 'wlan' ? 5 : 4;
  return 6;
}

/**
 * What is new since the reading before. state: { seen: [hash], self: address } or null (first reading)
 * → { state, news } - news oldest first
 */
export function newEntries(list, state, user) {
  const seen = new Set(state?.seen || []);
  let self = state?.self || '';
  // the box names the newest first; the time decides where it can be read
  const key = (e) => { const m = /^(\d{2})\.(\d{2})\.(\d{2}) (.+)$/.exec(e.when); return m ? `${m[3]}${m[2]}${m[1]} ${m[4]}` : ''; };
  const news = [];
  for (const e of [...list].reverse()) {
    e.hash = hash(e);
    if (e.id === APP_LOGIN && user && e.text.includes(`"${user}"`) && severityOf(e) === 6) {
      const from = ADDRESS.exec(e.text)?.[0] || '';
      // (WhatsOnMyNet moved to another address: said once, then this is the usual one)
      if (!self || from === self) { self ||= from; continue; }
      if (!seen.has(e.hash)) self = from;
    }
    if (state && !seen.has(e.hash)) news.push(e);
  }
  news.sort((a, b) => key(a).localeCompare(key(b)));
  return { state: { seen: list.map((e) => e.hash), self }, news: news.slice(-MAX_NEW) };
}

/** An entry as a message - with the time of the box in front: it is read up to 15 minutes later */
export const asMessage = (e, host) => ({ severity: severityOf(e), facility: null, host, app: 'FRITZ!Box', text: `${e.when ? `[${e.when}] ` : ''}${e.text}` });
