// Record of processing activities (Art. 30 GDPR) for WhatsOnMyNet itself: what the program knows by itself - which
// personal data it keeps, how long, who gets it, how it is protected - worked out from the settings of today; the rest
// (controller, data protection officer, purpose …) is typed once and kept. The page puts both together for printing.
// No legal advice: a draft for the person responsible.
import { config } from './config.js';
import { line } from './lib/http.js';
import { parseEventIds, parseDenyList } from './eventrules.js';
import { KEEP_CHECKS_DAYS, KEEP_HOURLY_DAYS } from './monitor/index.js';
import { KEEP_DAYS as LOG_DAYS } from './diagnostics.js';
import { SESSION_MAX_AGE_MS } from './auth/session.js';
import { SIGHTINGS_DAYS } from './scan/nightly.js';

const KEY = 'privacy.record';
const LONG = ['controller', 'dpo', 'purpose', 'legalBasis', 'subjects', 'recipients', 'thirdCountry', 'measures', 'notes'];
const SHORT = ['contact', 'councilDate', 'reviewed'];
const COUNCIL = ['', 'none', 'open', 'agreed'];
// services of an outside provider: a message leaves the house (with the others it depends on whose server is entered)
const OUTSIDE = new Set(['telegram', 'discord', 'slack', 'teams', 'googlechat', 'whatsapp', 'pushover', 'pushbullet']);

const text = (v) => String(v ?? '').replace(/\r\n?/g, '\n').replace(/[\x00-\x09\x0b-\x1f\x7f]/g, ' ').trim().slice(0, 2000);

export function createPrivacy({ db, settings, failover = null }) {
  const count = (sql) => db.prepare(sql).pluck().get() || 0;

  /** Is a Windows event with this number kept with the settings of today? */
  function takes(id) {
    const within = (list) => list.some(([a, b]) => id >= a && id <= b);
    const allow = parseEventIds(String(settings.get('events.winAllow') || '')) || [];
    const deny = parseDenyList(String(settings.get('events.winDeny') || ''));
    return (!allow.length || within(allow)) && !within(deny?.ranges || []);
  }

  function facts() {
    const syslog = ['events.syslog', 'events.syslogTcp', 'events.syslogTls'].some((k) => !!settings.get(k));
    const traps = !!settings.get('events.traps');
    return {
      version: config.version,
      users: { local: count("SELECT COUNT(*) FROM users WHERE source='local'"), ad: count("SELECT COUNT(*) FROM users WHERE source<>'local'"), adOn: !!settings.get('ad.enabled') },
      devices: { total: count('SELECT COUNT(*) FROM devices'), withOwner: count("SELECT COUNT(*) FROM devices WHERE owner<>''") },
      events: { on: syslog || traps, syslog, traps, keepDays: Number(settings.get('events.keepDays')) || 30, maxGb: Number(settings.get('events.maxGb')) || 2,
        failedLogons: syslog && takes(4625), logons: syslog && takes(4624), stored: count('SELECT EXISTS(SELECT 1 FROM events_in)') === 1 },
      channels: db.prepare('SELECT type, COUNT(*) n FROM channels WHERE enabled=1 GROUP BY type ORDER BY type').all().map((c) => ({ ...c, outside: OUTSIDE.has(c.type) })),
      reports: count('SELECT COUNT(*) FROM reports WHERE enabled=1'),
      openPages: count("SELECT COUNT(*) FROM status_pages WHERE enabled=1"),
      agents: count('SELECT COUNT(*) FROM agents WHERE enabled=1'),
      standby: !!failover && (failover.peers?.() || []).length > 0,
      require2faAdmins: !!settings.get('security.require2faAdmins'),
      keep: { checksDays: KEEP_CHECKS_DAYS, hourlyDays: KEEP_HOURLY_DAYS, logDays: LOG_DAYS, sessionDays: SESSION_MAX_AGE_MS / 86400000, sightingsDays: SIGHTINGS_DAYS,
        scans: Number(settings.get('scan.keepScans')) || 20, backups: Number(settings.get('backup.keep')) || 10 },
    };
  }

  function record() {
    const r = settings.get(KEY);
    const o = r && typeof r === 'object' ? r : {};
    return Object.fromEntries([...LONG, ...SHORT, 'council'].map((k) => [k, typeof o[k] === 'string' ? o[k] : '']));
  }

  return {
    get: () => ({ record: record(), facts: facts() }),
    save(input) {
      const old = record(); const b = input || {};
      const out = { ...old };
      for (const k of LONG) if (typeof b[k] === 'string') out[k] = text(b[k]);
      for (const k of SHORT) if (typeof b[k] === 'string') out[k] = line(b[k], 200);
      for (const k of ['councilDate', 'reviewed']) if (!/^\d{4}-\d\d-\d\d$/.test(out[k])) out[k] = '';
      if (COUNCIL.includes(b.council)) out.council = b.council;
      settings.set(KEY, out);
      return { record: out, facts: facts() };
    },
  };
}
