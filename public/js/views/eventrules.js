// Event rules: chosen messages (Windows events through NXLog, syslog, traps) to chosen recipients - a mailbox, a ticket
// system, a webhook - apart from the monitors. Ready-made rules for the usual Windows events; "Test" shows which of the
// stored messages a rule would have matched before it is saved.
import { h, mount, modal, toast, fmtDate, confirmDialog } from '../dom.js';
import { get, post, put, del } from '../api.js';
import { t, getLang } from '../i18n.js';
import { state, fail, navigate } from '../app.js';
import { pageHead, field, input, select, btn, formData, onOffSwitch } from './common.js';
import { lockForEditing, isReadOnly } from './failover.js';
import { sevLabel } from './events.js';
import { slug } from '../md.js';

// The two shapes of an access log line; the first group is the address of the visitor
//   203.0.113.9 - - [31/Dec/2026:12:00:00 +0100] "GET /x HTTP/1.1" 401 …
//   [31/Dec/2026:12:00:00 +0100] - 401 401 - GET https chat.firma.local "/x" [Client 203.0.113.9] …
const WEB = {
  status: (s) => `(?:^|\\s)([0-9a-f.:]+) \\S+ \\S+ \\[[^\\]]+\\] "[^"]*" ${s} |\\] [^"\\]]*${s} - [A-Z]+ https? \\S+ "[^"]*" \\[Client ([^\\]]+)\\]`,
  get any() { return this.status('\\d{3}'); },
  // refused: the page (without its query) is a second key. Whoever guesses a password asks for the same page again and
  // again; a scanner asks for hundreds of different ones once each - that is noise. The address stays the first group
  refused: '(?:^|\\s)([0-9a-f.:]+) \\S+ \\S+ \\[[^\\]]+\\] "[A-Z]+ (?<page>[^"? ]*)[^"]*" 40[13] |\\] [^"\\]]*40[13] - [A-Z]+ https? \\S+ (?="[^"]*" \\[Client ([^\\]]+)\\])"(?<page2>[^"?]*)',
  // handed out: a file with secrets was answered with 200. Not below the WebDAV addresses of Nextcloud and ownCloud, where
  // people keep such files of their own. The key is the site where the line names it, else the address
  get found() {
    const path = '(?!/remote\\.php/|/webdav)[^"? ]*/\\.(?:env|git/|aws/)';
    return `(?:^|\\s)([0-9a-f.:]+) \\S+ \\S+ \\[[^\\]]+\\] "(?:GET|POST) (?=${path})[^"]*" 20[06] |\\] [^"\\]]*20[06] - (?:GET|POST) https? (\\S+) "(?=${path})`;
  },
  // errors of the server: the key is the site, where the line names it
  site: '\\] "[^"]*" 5\\d\\d |\\] [^"\\]]*5\\d\\d - [A-Z]+ https? (\\S+) "',
  // signing in = POST to one of these addresses. Counted whatever the answer is: many programs answer a wrong password
  // with 200 or a redirect (WordPress, Nextcloud, Synology), others with 400 or 401. The addresses:
  //   …/login (Nextcloud, ownCloud, Gitea, Grafana, Immich, Paperless, UniFi, n8n …), wp-login.php and xmlrpc.php
  //   (WordPress), connect/token (Bitwarden, Vaultwarden), auths/signin (Open WebUI), auth/login_flow (Home Assistant),
  //   AuthenticateByName (Jellyfin, Emby), access/ticket (Proxmox), users/sign_in (GitLab), api/auth (Portainer),
  //   api/tokens (Nginx Proxy Manager), flows/executor (authentik), firstfactor (Authelia), login-actions/authenticate
  //   (Keycloak), logon (ownCloud Infinite Scale), SYNO.API.Auth (Synology), authLogin.cgi (QNAP), auth.owa (Exchange),
  //   login_sid.lua (FRITZ!Box), _task=login (Roundcube)
  get signIn() {
    const path = '[^ "]*(?:/(?:login|log_in|signin|sign_in|logon|authenticate|authenticatebyname|firstfactor|login_sid\\.lua|authlogin\\.cgi|(?:wp-)?login\\.php|xmlrpc\\.php|(?:auth|login)\\.cgi|auth\\.owa|access/ticket|connect/token|api/auth|api/tokens)/?(?=[ ?"])|/auth/login_flow/|/flows/executor/|api=SYNO\\.API\\.Auth(?![.\\w])|_task=login)';
    return `(?:^|\\s)([0-9a-f.:]+) \\S+ \\S+ \\[[^\\]]+\\] "POST (?=${path})| - POST https? \\S+ "(?=${path})[^"]*" \\[Client ([^\\]]+)\\]`;
  },
  // what only somebody asks for who looks for a hole; at most 20 words
  scan: ['/.env', '/.git/', '/.aws/', '/.ssh/', '/.svn/', 'wp-login.php', 'xmlrpc.php', 'wp-config', '/phpmyadmin', '/pma/', '/cgi-bin/', '/vendor/phpunit', '/actuator/', '/boaform/', '/etc/passwd', 'eval-stdin.php', '/.vscode/', '/server-status', '/HNAP1', '/solr/admin'],
};

// Ready-made rules. Source and log decide together with the id - an id alone is used by many sources.
export const RULE_PRESETS = [
  ['virus', { eventIds: '1116, 1117', source: 'Defender' }],
  ['srp', { eventIds: '865-868', source: 'SoftwareRestriction' }],
  ['applocker', { eventIds: '8004, 8007', source: 'AppLocker' }],
  // App Control for Business (formerly WDAC), the successor of AppLocker: 3077 = blocked by an enforced policy (CodeIntegrity/
  // Operational). Not 3033 - that one also comes without any policy (revoked signatures, Code Integrity Guard)
  ['appControl', { eventIds: '3077', source: 'CodeIntegrity' }],
  ['lockout', { eventIds: '4740', source: 'Security-Auditing' }],
  ['group', { eventIds: '4728, 4732, 4756', source: 'Security-Auditing' }],
  ['logCleared', { eventIds: '1102, 104', source: 'Eventlog' }],
  ['service', { eventIds: '7045', source: 'Service Control Manager' }],
  ['schedTask', { eventIds: '4698', source: 'Security-Auditing' }],
  ['userCreated', { eventIds: '4720', source: 'Security-Auditing' }],
  ['defenderOff', { eventIds: '5001', source: 'Defender' }],
  // PowerShell: scripts Windows rates as suspicious, and errors of commands - warnings only (the verbose 4104 of
  // every script stays out); with tools that are quiet themselves, what is left means something
  ['psSuspicious', { eventIds: '4104', source: 'PowerShell', maxSeverity: 4 }],
  ['psErrors', { eventIds: '4100', source: 'PowerShell', maxSeverity: 4 }],
  ['deviceErrors', { kind: 'syslog', maxSeverity: 3 }],
  // counting and open events
  ['sshFail', { source: 'sshd', regex: 'Failed password|Invalid user' }, { count: { n: 5, minutes: 10, perSender: true } }],
  // FRITZ!Box (its event log, boxlog.js): refused sign-ins at the box itself - not at the WiFi or of a phone number
  ['fritzLogin', { source: 'FRITZ!Box', maxSeverity: 4, words: ['Anmeldung', 'login', 'logon'], notWords: ['WLAN', 'Wi-Fi', 'rufnummer', 'phone number', 'telefon'] }],
  // failed sign-ins: not the computer's own service logons (type 5) and not "no logon server" (laptop at start-up before
  // its VPN is up) - what is left are wrong passwords and unknown users over the network, at the device, by RDP
  ['logonFail', { eventIds: '4625', source: 'Security-Auditing', notWords: 'Anmeldetyp: 5, Logon Type: 5, 0xc000005e' }, { count: { n: 10, minutes: 10, perSender: true } }],
  // Web servers and reverse proxies: the usual access log ("combined" of nginx and Apache, also Traefik) and the format of
  // the Nginx Proxy Manager. The sender is always the proxy, so it is counted per address of the visitor (the key)
  ['webLogin', { kind: 'syslog', words: ['401', '403'], regex: WEB.refused }, { count: { n: 20, minutes: 10, perKey: true }, state: { open: true, expireHours: 1 } }],
  ['webGuess', { kind: 'syslog', words: ['POST'], regex: WEB.signIn }, { count: { n: 10, minutes: 10, perKey: true }, state: { open: true, expireHours: 1 } }],
  ['webFound', { kind: 'syslog', words: ['/.env', '/.git/', '/.aws/'], regex: WEB.found }, { state: { open: true, expireHours: 24 } }],
  // (bots do this all day: collected once a day)
  ['webScan', { kind: 'syslog', words: WEB.scan, regex: WEB.any }, { count: { n: 3, minutes: 10, perKey: true }, state: { open: true, expireHours: 1 }, digestMin: 1440 }],
  ['webErrors', { kind: 'syslog', regex: WEB.site }, { count: { n: 20, minutes: 10, perKey: true }, state: { open: true, expireHours: 1 } }],
  // refused sign-ins at a NAS, from its own syslog: Synology, QNAP (QuLog), TrueNAS (audit), Unraid, openmediavault, and
  // PAM as many Linux systems have it. The key is the address it came from
  ['nasLogin', { kind: 'syslog', regex: '(?:User|Benutzer) \\[[^\\]]*\\][^\\[]{0,30}\\[([0-9a-f.:]+)\\].{0,200}(?:failed to|konnte|fehlgeschlagen|gescheitert)|Source IP: ([0-9a-f.:]+),.{0,400}Action: (?:Login Fail|Failed to log)|"addr": ?"([^"]+)".{0,900}"event": ?"AUTHENTICATION".{0,900}"success": ?false|Unsuccessful login user \\S+ from ([0-9a-f.:]+)|Unauthorized login attempt from ([0-9a-f.:]+)|authentication failure;.{0,200}rhost=([0-9a-f.:]+)' },
    { count: { n: 5, minutes: 10, perKey: true }, state: { open: true, expireHours: 1 } }],
  ['portDown', { regex: 'port\\s*(\\d+)\\D*down' }, { state: { open: true, closeRegex: 'port\\s*(\\d+)\\D*up', notifyClose: true } }],
  ['upsBattery', { words: ['on battery', 'auf Batterie'] }, { state: { open: true, closeWords: ['on line', 'online', 'on mains', 'Netzbetrieb'], notifyClose: true } }],
];

// Which system a ready-made rule is for - the order of the choice "New rule" and of the list. Every rule is in exactly one.
export const RULE_GROUPS = [
  ['windows', ['logonFail', 'lockout', 'userCreated', 'group', 'virus', 'defenderOff', 'srp', 'applocker', 'appControl', 'psSuspicious', 'psErrors', 'service', 'schedTask', 'logCleared']],
  ['linux', ['sshFail', 'nasLogin']],
  ['web', ['webGuess', 'webLogin', 'webFound', 'webScan', 'webErrors']],
  ['fritz', ['fritzLogin']],
  ['devices', ['portDown', 'upsBattery']],
  ['all', ['deviceErrors']],   // severity only: that is also what Windows sends
];

const list = (a) => (Array.isArray(a) ? a.join(', ') : a || '');

/** The ready-made rule this one was made from: as stored, or (made before that was kept) by its unchanged name */
const presetOf = (r) => RULE_PRESETS.find(([k]) => k === r.preset || (!r.preset && r.name === t(`er.p.${k}`)));

/** Asks and deletes; true when it is gone */
async function removeRule(r) {
  if (!await confirmDialog(t('delete'), t(presetOf(r) ? 'er.deletePreset' : 'er.deleteConfirm', { name: r.name }), t('delete'), t('cancel'), { danger: true })) return false;
  try { await del(`/event-rules/${r.id}`); toast(t('deleted')); return true; } catch (e) { fail(e); return false; }
}

/** Long lists and expressions only begin here - all of it is in the form */
const brief = (a) => (Array.isArray(a) && a.length > 6 ? `${a.slice(0, 5).join(', ')}, … (+${a.length - 5})` : list(a));

/** A rule in one line: what it picks */
function summary(m, preset = null) {
  const parts = [];
  if (m.eventIds) parts.push(t('er.sum.ids', { ids: m.eventIds }));
  if (m.source) parts.push(t('er.sum.source', { v: m.source }));
  if (m.channel) parts.push(t('er.sum.log', { v: m.channel }));
  if (m.from?.length) parts.push(t('er.sum.from', { v: list(m.from) }));
  if (m.words?.length) parts.push(t('er.sum.words', { v: brief(m.words) }));
  if (m.notWords?.length) parts.push(t('er.sum.not', { v: list(m.notWords) }));
  if (m.kind) parts.push(m.kind === 'trap' ? 'Traps' : 'Syslog');
  if ((m.maxSeverity ?? 7) < 7) parts.push(t('er.sum.sev', { v: sevLabel(m.maxSeverity) }));
  // (the expression of a ready-made rule says nothing its name does not)
  if (m.regex && !(preset && preset[1].regex === m.regex)) parts.push(t('er.sum.regex', { v: m.regex.length > 50 ? `${m.regex.slice(0, 40)}…` : m.regex }));
  return parts.join(' · ');
}
/** What the key of a ready-made rule is, in plain words (its expression unchanged) */
const KEY_TEXT = { webLogin: 'er.sum.countPage', webGuess: 'er.sum.countAddr', webScan: 'er.sum.countAddr', nasLogin: 'er.sum.countAddr', webErrors: 'er.sum.countSite' };
/** From when a rule notifies, as it is set now - that is why no name of a ready-made rule carries a number */
function extras(r, preset = null) {
  const parts = [];
  const key = preset && preset[1].regex === r.match?.regex ? KEY_TEXT[preset[0]] : null;
  if (r.count?.n > 1) parts.push(t(r.count.perKey ? key || 'er.sum.countKey' : r.count.perSender ? 'er.sum.countSender' : 'er.sum.count', { n: r.count.n, min: r.count.minutes }));
  else parts.push(t(r.state?.open ? 'er.sum.first' : 'er.sum.each'));
  if (r.state?.open) parts.push(t('er.sum.open'));
  return parts.join(' · ');
}

export async function renderEventRules(main) {
  if (!state.user.serverPages) { navigate('/', { replace: true }); return; }
  const body = h('div', { class: 'stack' });
  mount(main, h('div', { class: 'page' }, body));
  const box = h('div');
  let chans = [];
  async function load() {
    let rules = [];
    try { [rules, chans] = await Promise.all([get('/event-rules'), get('/channels').catch(() => [])]); } catch (e) { fail(e); return; }
    if (!body.isConnected) return;
    const chanName = (id) => chans.find((c) => c.id === id)?.name || '?';
    // ready-made ones under the system they are for, own ones last; headings only where there is more than one kind
    const groupOf = (r) => RULE_GROUPS.find(([, l]) => l.includes(presetOf(r)?.[0]))?.[0] || 'own';
    const groups = [...RULE_GROUPS.map(([g]) => g), 'own'].map((g) => [g, rules.filter((r) => groupOf(r) === g)]).filter(([, l]) => l.length);
    const head = (g) => (groups.length > 1 ? [h('tr', { class: 'group' }, h('td', { colspan: 6 }, t(`er.g.${g}`)))] : []);
    mount(box, rules.length ? h('div', { class: 'panel' }, h('div', { class: 'table-wrap' }, h('table', { class: 'data' },
      h('thead', {}, h('tr', {}, h('th', { class: 'min' }, t('switch.head')), h('th', {}, t('er.name')), h('th', {}, t('er.to')), h('th', {}, t('er.sending')), h('th', {}, t('er.hits')), h('th', {}))),
      h('tbody', {}, groups.flatMap(([g, l]) => [...head(g), ...l.map((r) => h('tr', { class: r.enabled ? '' : 'muted' },
        h('td', { class: 'min nowrap' }, onOffSwitch({ on: r.enabled, label: r.name, disabled: isReadOnly(), onChange: async (on) => {
          await post(`/event-rules/${r.id}/enabled`, { enabled: on });
          toast(t(on ? 'switch.onDone' : 'switch.offDone', { name: r.name })); load();
        } })),
        h('td', {}, h('span', { class: 'name' }, r.name),
          h('div', { class: 'small' }, extras(r, presetOf(r))),
          h('div', { class: 'sub' }, summary(r.match, presetOf(r))),
          r.disabled_reason ? h('div', { class: 'sub bad-text' }, t('er.slowOff')) : null,
          r.blocked?.length ? h('div', { class: 'sub bad-text' }, t('er.blocked', { ids: r.blocked.join(', ') })) : null),
        h('td', { class: 'small' }, r.channels.map(chanName).join(', ')),
        h('td', { class: 'small' }, r.mode === 'digest' ? t('er.digestEvery', { n: r.digest_min }) : t('er.eachMax', { n: r.max_per_hour })),
        h('td', { class: 'small' }, t('er.hits24', { n: r.hits24h }),
          r.lastHit ? h('div', { class: 'sub' }, t('er.last', { at: fmtDate(r.lastHit, getLang()) })) : null,
          r.open ? h('div', { class: 'sub' }, t(r.open === 1 ? 'er.open1' : 'er.open', { n: r.open })) : null,
          r.counting ? h('div', { class: 'sub' }, t(r.counting === 1 ? 'er.counting1' : 'er.counting', { n: r.counting })) : null,
          r.openEvents ? h('div', {}, h('a', { class: 'badge badge-warn', href: '/events?view=open', 'data-link': true }, t('er.openEvents', { n: r.openEvents }))) : null,
          r.failed24h ? h('div', { class: 'sub bad-text' }, t('er.failed', { n: r.failed24h })) : null),
        h('td', { class: 'min nowrap' }, isReadOnly() ? null : [
          btn(t('edit'), { class: 'btn btn-sm btn-ghost', onclick: () => openRuleForm(r, load) }, 'edit'),
          // a ready-made one is switched off here; deleting it is in its form, not next to "Edit"
          presetOf(r) ? h('div', { class: 'sub' }, t('er.isPreset')) : btn(t('delete'), { class: 'btn btn-sm btn-ghost', onclick: async () => { if (await removeRule(r)) load(); } }, 'trash')])))])))))
      : h('div', { class: 'panel panel-pad' }, h('p', { class: 'muted', style: { margin: '0 0 10px' } }, t('er.none')),
        isReadOnly() ? null : btn(t('er.new'), { class: 'btn btn-primary btn-sm', onclick: () => openRuleForm(null, load) }, 'plus')));
    lockForEditing(body);
  }
  mount(body, pageHead(t('er.title'), t('er.lead'),
    btn(t('er.back'), { class: 'btn', onclick: () => navigate('/events') }, 'bell'),
    isReadOnly() ? null : btn(t('er.new'), { class: 'btn btn-primary', onclick: () => openRuleForm(null, load) }, 'plus')), box);
  await load();
}

/** The form of a rule (new, edit, or from a message: preset = { name, match }) */
export async function openRuleForm(rule, done, preset = null) {
  let chans = [];
  try { chans = await get('/channels'); } catch { /* list stays empty */ }
  const v = rule || { name: preset?.name || '', enabled: true, match: { maxSeverity: 7, ...(preset?.match || {}) }, channels: [], mode: 'each', digest_min: 15, max_per_hour: 20,
    count: { n: 1, minutes: 10, perSender: false, perKey: false }, state: { open: false, closeWords: [], closeIds: '', closeRegex: '', expireHours: 0, notifyClose: false } };
  const m0 = v.match || {};
  const c0 = v.count || {}; const s0 = v.state || {};
  const f = {
    eventIds: input('eventIds', m0.eventIds || '', { placeholder: '1116, 1117, 865-868', autocomplete: 'off', class: 'mono' }),
    source: input('source', m0.source || '', { placeholder: 'Defender', autocomplete: 'off' }),
    channel: input('channel', m0.channel || '', { placeholder: 'Security', autocomplete: 'off' }),
    from: input('from', list(m0.from), { placeholder: t('er.f.fromPh'), autocomplete: 'off' }),
    words: input('words', list(m0.words), { autocomplete: 'off' }),
    notWords: input('notWords', list(m0.notWords), { autocomplete: 'off' }),
    kind: select('kind', [['', t('er.f.kindAll')], ['syslog', 'Syslog'], ['trap', 'SNMP-Traps']], m0.kind || ''),
    maxSeverity: select('maxSeverity', [['7', t('ev.f.all')], ['4', t('ev.f.warning')], ['3', t('ev.f.err')], ['2', t('ev.f.crit')]], String(m0.maxSeverity ?? 7)),
    regex: input('regex', m0.regex || '', { placeholder: 'Port (\\d+) link down', autocomplete: 'off', spellcheck: 'false', class: 'mono', maxlength: 1000 }),
  };
  // counting and open events
  const o = {
    count_n: input('count_n', c0.n ?? 1, { type: 'number', min: 1, max: 1000 }),
    count_minutes: input('count_minutes', c0.minutes ?? 10, { type: 'number', min: 1, max: 1440 }),
    perSender: h('input', { type: 'checkbox', name: 'perSender', checked: !!c0.perSender }),
    perKey: h('input', { type: 'checkbox', name: 'perKey', checked: !!c0.perKey }),
    open: h('input', { type: 'checkbox', name: 'open', checked: !!s0.open }),
    closeWords: input('closeWords', list(s0.closeWords), { autocomplete: 'off' }),
    closeIds: input('closeIds', s0.closeIds || '', { autocomplete: 'off', class: 'mono' }),
    closeRegex: input('closeRegex', s0.closeRegex || '', { placeholder: 'Port (\\d+) link up', autocomplete: 'off', spellcheck: 'false', class: 'mono', maxlength: 1000 }),
    expireHours: input('expireHours', s0.expireHours ?? 0, { type: 'number', min: 0, max: 720 }),
    notifyClose: h('input', { type: 'checkbox', name: 'notifyClose', checked: !!s0.notifyClose }),
  };
  const stateBox = h('div', { class: 'full form-grid' },
    field(t('er.f.closeWords'), o.closeWords, t('er.f.closeWordsHint')),
    field(t('er.f.closeIds'), o.closeIds),
    field(t('er.f.closeRegex'), o.closeRegex, t('er.f.closeRegexHint')),
    field(t('er.f.expireHours'), o.expireHours, t('er.f.expireHoursHint')),
    h('div', { class: 'full' }, field(t('er.f.notifyClose'), o.notifyClose)));
  const syncState = () => { stateBox.hidden = !o.open.checked; };
  o.open.addEventListener('change', syncState); syncState();
  const name = input('name', v.name, { required: true, maxlength: 120 });
  const presetSel = rule ? null : h('select', { name: 'preset' }, h('option', { value: '' }, t('er.f.presetNone')),
    RULE_GROUPS.map(([g, l]) => h('optgroup', { label: t(`er.g.${g}`) }, l.map((k) => h('option', { value: k }, t(`er.p.${k}`))))));
  // rules for websites need the log of the reverse proxy: how to get it here is in the manual, per system
  const webHint = h('div', { class: 'full note', hidden: true }, h('div', {}, t('er.f.webHint'), ' ',
    h('a', { href: `/help#${slug(t('er.f.webHelp'))}`, target: '_blank', rel: 'noopener' }, t('er.f.webLink'))),
    h('div', { class: 'small', style: { marginTop: '6px' } }));
  const foundHint = webHint.lastChild;
  const own = rule ? presetOf(rule) : null;
  const showWebHint = (k) => { webHint.hidden = !k?.startsWith('web'); foundHint.hidden = k !== 'webFound'; foundHint.textContent = t('er.f.foundHint'); };
  showWebHint(own?.[0]);
  function fillFrom(p) {
    const m = { eventIds: '', source: '', channel: '', from: '', words: '', notWords: '', kind: '', maxSeverity: '7', regex: '', ...p[1] };
    for (const [k, el] of Object.entries(f)) el.value = list(m[k] ?? '');
    const x = p[2] || {};
    o.count_n.value = String(x.count?.n ?? 1); o.count_minutes.value = String(x.count?.minutes ?? 10); o.perSender.checked = !!x.count?.perSender; o.perKey.checked = !!x.count?.perKey;
    o.open.checked = !!x.state?.open; o.closeWords.value = list(x.state?.closeWords); o.closeIds.value = x.state?.closeIds || '';
    o.closeRegex.value = x.state?.closeRegex || ''; o.expireHours.value = String(x.state?.expireHours ?? 0); o.notifyClose.checked = !!x.state?.notifyClose;
    syncState();
  }
  presetSel?.addEventListener('change', () => {
    const p = RULE_PRESETS.find(([k]) => k === presetSel.value);
    showWebHint(presetSel.value);
    if (!p) return;
    fillFrom(p);
    mode.value = p[2]?.digestMin ? 'digest' : 'each'; digestMin.value = String(p[2]?.digestMin || 15); sync();
    if (!name.value.trim() || RULE_PRESETS.some(([k]) => name.value === t(`er.p.${k}`))) name.value = t(`er.p.${p[0]}`);
  });
  const selected = new Set(v.channels || []);
  const chanBox = chans.length ? h('div', { class: 'full field' }, t('er.f.to'),
    h('div', { class: 'chips' }, chans.map((c) => h('label', { class: 'check', style: { marginRight: '14px' } },
      h('input', { type: 'checkbox', name: `ch_${c.id}`, checked: selected.has(c.id) }), `${c.name}${c.enabled ? '' : ` (${t('er.off')})`}`))),
    h('span', { class: 'hint' }, t('er.f.toHint')))
    : h('p', { class: 'full muted small' }, state.user.isAdmin ? t('mon.f.noChannelsAdmin') : t('mon.f.noChannels'));
  const mode = select('mode', [['each', t('er.f.each')], ['digest', t('er.f.digest')]], v.mode);
  const maxBox = field(t('er.f.perHour'), input('max_per_hour', v.max_per_hour, { type: 'number', min: 1, max: 500 }), t('er.f.perHourHint'));
  const digestMin = input('digest_min', v.digest_min, { type: 'number', min: 1, max: 1440 });
  const digestBox = field(t('er.f.digestMin'), digestMin, t('er.f.digestHint'));
  const sync = () => { maxBox.hidden = mode.value !== 'each'; };
  mode.addEventListener('change', sync); sync();
  const testOut = h('div', { class: 'full', 'aria-live': 'polite' });
  const readMatch = () => {
    const d = formData(form);
    return { eventIds: d.eventIds, source: d.source, channel: d.channel, from: d.from, words: d.words, notWords: d.notWords, kind: d.kind, maxSeverity: Number(d.maxSeverity), regex: d.regex };
  };
  async function runTest() {
    try {
      const r = await post('/event-rules/test', { match: readMatch() });
      mount(testOut, h('div', { class: 'note', style: { margin: 0 } }, h('div', { style: { minWidth: 0 } },
        h('strong', {}, r.count ? t('er.test.found', { n: r.count }) : t('er.test.none')), h('span', { class: 'muted small' }, ` ${t('er.test.of', { n: r.checked })}`),
        r.list.length ? h('ul', { class: 'small', style: { margin: '6px 0 0', paddingLeft: '18px' } }, r.list.slice(0, 5).map((e) => h('li', {},
          `${fmtDate(e.at, getLang())} · ${e.device_name || e.host || e.source_ip} · ${e.event_id !== null ? `${e.event_id} · ` : ''}${String(e.text).slice(0, 140)}`))) : null)));
    } catch (e) { fail(e); }
  }
  const form = h('form', { class: 'form-grid' },
    presetSel ? h('div', { class: 'full' }, field(t('er.f.preset'), presetSel, t('er.f.presetHint'))) : null,
    own ? h('div', { class: 'full note' }, h('div', {}, t('er.f.fromPreset'), ' ', h('button', { type: 'button', class: 'btn-link', onclick: () => { fillFrom(own); toast(t('er.f.restored')); } }, t('er.f.restore')))) : null,
    webHint,
    h('div', { class: 'full' }, field(t('er.name'), name)),
    h('h3', { class: 'full section-title', style: { margin: '6px 0 0' } }, t('er.f.which')),
    field(t('er.f.eventIds'), f.eventIds, t('er.f.eventIdsHint')),
    field(t('er.f.source'), f.source, t('er.f.sourceHint')),
    field(t('er.f.channel'), f.channel, t('er.f.channelHint')),
    field(t('er.f.from'), f.from, t('er.f.fromHint')),
    field(t('er.f.words'), f.words, t('er.f.wordsHint')),
    field(t('er.f.notWords'), f.notWords, t('er.f.notWordsHint')),
    field(t('er.f.kind'), f.kind),
    field(t('ev.severity'), f.maxSeverity),
    h('div', { class: 'full' }, field(t('er.f.regex'), f.regex, t('er.f.regexHint'))),
    h('div', { class: 'full actions', style: { justifyContent: 'flex-start' } }, btn(t('er.test'), { class: 'btn btn-sm', onclick: runTest }, 'search')),
    testOut,
    h('h3', { class: 'full section-title', style: { margin: '6px 0 0' } }, t('er.f.when')),
    field(t('er.f.countN'), o.count_n, t('er.f.countNHint')),
    field(t('er.f.countMinutes'), o.count_minutes),
    h('div', { class: 'full' }, field(t('er.f.perSender'), o.perSender, t('er.f.perSenderHint'))),
    h('div', { class: 'full' }, field(t('er.f.perKey'), o.perKey, t('er.f.perKeyHint'))),
    h('div', { class: 'full' }, field(t('er.f.open'), o.open, t('er.f.openHint'))),
    stateBox,
    h('h3', { class: 'full section-title', style: { margin: '6px 0 0' } }, t('er.f.where')),
    chanBox,
    field(t('er.f.mode'), mode),
    maxBox,
    digestBox,
    h('div', { class: 'full' }, field(t('er.f.enabled'), h('input', { type: 'checkbox', name: 'enabled', checked: v.enabled }))));
  const m = modal(rule ? t('er.edit') : t('er.new'), form, { wide: true, onSubmit: async () => {
    const d = formData(form);
    const payload = { name: d.name, preset: rule ? own?.[0] || '' : presetSel.value, enabled: d.enabled, match: readMatch(), channels: chans.filter((c) => d[`ch_${c.id}`]).map((c) => c.id),
      mode: d.mode, digest_min: Number(d.digest_min), max_per_hour: Number(d.max_per_hour),
      count: { n: Number(d.count_n), minutes: Number(d.count_minutes), perSender: d.perSender, perKey: d.perKey },
      state: { open: d.open, closeWords: d.closeWords, closeIds: d.closeIds, closeRegex: d.closeRegex, expireHours: Number(d.expireHours), notifyClose: d.notifyClose } };
    try {
      if (rule) await put(`/event-rules/${rule.id}`, payload); else await post('/event-rules', payload);
      m.close(); toast(t('saved')); done?.();
    } catch (ex) { fail(ex); }
  }, actions: [own ? btn(t('delete'), { class: 'btn btn-danger', onclick: async () => { if (await removeRule(rule)) { m.close(); done?.(); } } }) : null,
    btn(t('cancel'), { onclick: () => m.close() }), h('button', { class: 'btn btn-primary', type: 'submit' }, t('save'))].filter(Boolean) });
}
