// Ready-made rules for websites behind a reverse proxy: lines as a real nginx sent them (combined, and the format of
// the Nginx Proxy Manager), counted per address of the visitor though the sender is always the proxy.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { memoryDb } from './helpers.js';
import { parseSyslog } from '../src/events.js';
import { createEventRules, ruleMatches, cleanMatch } from '../src/eventrules.js';
import { regexRun, checkRegexTime } from '../src/lib/saferegex.js';

// (the view needs a browser: only its table of rules is taken)
const src = fs.readFileSync(new URL('../public/js/views/eventrules.js', import.meta.url), 'utf8');
const part = src.slice(src.indexOf('const WEB = {'), src.indexOf('const list = '));
const { RULE_PRESETS } = await import(`data:text/javascript,${encodeURIComponent(part)}`);
const preset = (k) => RULE_PRESETS.find((p) => p[0] === k);

const npm = (ip, status, uri, host = 'chat.firma.local') => `<190>Dec 31 18:00:57 proxy npm: [31/Dec/2026:18:00:57 +0000] - ${status} ${status} - GET https ${host} "${uri}" [Client ${ip}] [Length 188] [Gzip -] [Sent-to 10.0.10.7] "Mozilla \\x22x\\x22 [y]" "-"`;
const combined = (ip, status, uri) => `<190>Dec 31 18:00:57 web nginx: ${ip} - - [31/Dec/2026:18:00:57 +0000] "GET ${uri} HTTP/1.1" ${status} 162 "-" "curl/8.5.0"`;
const row = (line) => { const p = parseSyslog(line); return { kind: 'syslog', severity: p.severity, source_ip: '10.0.10.8', host: p.host, app: p.app, text: p.text, event_id: null, channel: '', account: '' }; };
const key = (k, line) => { const m = cleanMatch(preset(k)[1]); const r = row(line); return ruleMatches(m, r) ? regexRun(m.regex, r.text, { group: true }).key : null; };

test('the rules read both formats: address of the visitor, site of an error', () => {
  for (const f of [npm, combined]) {
    assert.equal(key('webLogin', f('203.0.113.9', 401, '/api')), '203.0.113.9');
    assert.equal(key('webLogin', f('2001:db8::9', 403, '/')), '2001:db8::9');
    for (const [s, u] of [[200, '/'], [404, '/401'], [200, '/x?403=401'], [500, '/']]) assert.equal(key('webLogin', f('203.0.113.9', s, u)), null, `${s} ${u}`);
    assert.equal(key('webScan', f('203.0.113.9', 404, '/.env')), '203.0.113.9');
    assert.equal(key('webScan', f('203.0.113.9', 200, '/blog/wp-login.php?a=\\x22x\\x22')), '203.0.113.9');
    assert.equal(key('webScan', f('203.0.113.9', 404, '/favicon.ico')), null);
    assert.equal(key('webErrors', f('203.0.113.9', 404, '/500')), null);
  }
  assert.equal(key('webErrors', npm('203.0.113.9', 502, '/')), 'chat.firma.local');
  assert.equal(key('webErrors', combined('203.0.113.9', 502, '/')), '');
  // a server behind the proxy that failed, the next one answered: the proxy names both
  assert.equal(key('webErrors', npm('203.0.113.9', '502, 200 200', '/').replace('502, 200 200 502, 200 200', '502, 200 200')), null);
});

test('their expressions pass the check for speed', async () => {
  for (const k of ['webLogin', 'webScan', 'webErrors']) assert.ok(await checkRegexTime(preset(k)[1].regex) < 20, k);
});

test('counted per visitor, each reported once; a scan from many addresses goes out collected', async () => {
  const db = memoryDb(); const sent = []; let t = Date.parse('2026-12-31T18:00:00Z');
  db.prepare("INSERT INTO channels(name,type,config,language,is_default,enabled,created_at) VALUES('M','email','','de',0,1,'')").run();
  const rules = createEventRules({ db, now: () => new Date(t), channels: { notifyIds: async (ids, ev) => { sent.push(ev); return ['M']; } } });
  const p = preset('webLogin');
  const made = rules.create({ name: 'Web', match: p[1], channels: [1], count: { ...p[2].count, n: 5 }, state: p[2].state, max_per_hour: 3 });
  assert.equal(made.count.perKey, true);
  rules.start();
  const put = db.prepare("INSERT INTO events_in(at,kind,source_ip,severity,host,app,text) VALUES(?,'syslog','10.0.10.8',6,'proxy','npm',?)");
  const hit = (ip, n = 1) => { for (let i = 0; i < n; i++) { const r = row(npm(ip, 401, '/')); const at = new Date(t += 1000).toISOString(); rules.onEvent({ ...r, at, id: Number(put.run(at, r.text).lastInsertRowid), device_id: null }); } };
  for (let i = 1; i <= 12; i++) hit(`203.0.113.${i}`);
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(sent.length, 0, 'twelve visitors once each are nothing');
  hit('198.51.100.7', 50);
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(sent.length, 1, 'once, though it goes on');
  assert.deepEqual(sent[0].threshold, { n: 5, minutes: 10, who: '198.51.100.7' });
  assert.equal(rules.openEvents()[0].key, '198.51.100.7');
  for (let i = 1; i <= 6; i++) hit(`192.0.2.${i}`, 5);
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(sent.length, 3, 'the limit per hour');
  t += 16 * 60000; await rules.flush();
  assert.equal(sent.length, 4); assert.equal(sent[3].count, 20, 'the rest together');
  // quiet for an hour: closed, and news again after that
  t += 61 * 60000; await rules.flush();
  assert.equal(rules.openEvents().length, 0);
  hit('198.51.100.7', 5); await new Promise((r) => setTimeout(r, 20));
  assert.equal(sent.length, 5);
  rules.stop();
});
