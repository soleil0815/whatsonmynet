// Settings → Privacy: the record of processing activities (Art. 30 GDPR) for WhatsOnMyNet, ready to print. What the
// program knows (data, periods, recipients, protection) comes from its settings of today; the rest is typed once.
import { h, mount, toast, fmtDate } from '../dom.js';
import { get, put } from '../api.js';
import { t, getLang } from '../i18n.js';
import { fail } from '../app.js';
import { field, input, select, formData, btn } from './common.js';

const area = (name, value, rows = 3, attrs = {}) => { const el = h('textarea', { name, rows, maxlength: 2000, ...attrs }); el.value = value || ''; return el; };
const day = (v) => (v ? (getLang() === 'en' ? v : v.split('-').reverse().join('.')) : '');
const names = (list) => list.map((c) => `${t(`ch.type.${c.type}`)}${c.n > 1 ? ` (${c.n})` : ''}`).join(', ');
const lines = (v) => String(v || '').split('\n').map((x, i) => [i ? h('br') : null, x]);
/** Nothing typed yet: a line to fill in by hand */
const blank = (label) => h('span', { class: 'rec-blank' }, label ? h('span', {}, label) : null);

/** The rows "data - how long" from the facts */
export function dataRows(f) {
  const k = f.keep;
  return [
    ['accounts', t('priv.d.accounts', { local: f.users.local, ad: f.users.ad }), t('priv.k.accounts', { n: k.sessionDays })],
    ['audit', t('priv.d.audit'), t('priv.k.audit')],
    ['devices', t(f.devices.withOwner ? 'priv.d.devicesOwner' : 'priv.d.devices'), t('priv.k.devices', { n: k.sightingsDays, scans: k.scans })],
    f.events.on ? ['events', [t('priv.d.events'), f.events.logons ? t('priv.d.logons') : f.events.failedLogons ? t('priv.d.failed') : ''].filter(Boolean).join(' '), t('priv.k.events', { n: f.events.keepDays, gb: f.events.maxGb })]
      : f.events.stored ? ['events', t('priv.d.eventsOff'), t('priv.k.events', { n: f.events.keepDays, gb: f.events.maxGb })] : null,
    ['monitor', t('priv.d.monitor'), t('priv.k.monitor', { a: k.checksDays, b: k.hourlyDays })],
    ['log', t('priv.d.log'), t('priv.k.log', { n: k.logDays })],
    ['backup', t('priv.d.backup'), t('priv.k.backup', { n: k.backups })],
  ].filter(Boolean);
}

/** The document itself */
function documentOf(r, f) {
  const outside = f.channels.filter((c) => c.outside);
  // the server of the others (email, webhook, ntfy …) can stand anywhere: asked, not claimed
  const other = f.channels.filter((c) => !c.outside);
  if (f.reports && !other.some((c) => c.type === 'email')) other.push({ type: 'email', n: 1 });
  const row = (n, title, ...content) => h('section', { class: 'rec-row' }, h('h3', {}, `${n}. ${title}`), h('div', {}, content));
  const rowWide = (...x) => { const el = row(...x); el.classList.add('rec-wide'); return el; };
  const p = (...x) => h('p', {}, x);
  const typed = (v) => (v ? p(lines(v)) : p(blank()));
  const ul = (list) => h('ul', {}, list.filter(Boolean).map((x) => h('li', {}, x)));
  const sign = (label) => h('div', { class: 'rec-sign' }, h('span', { class: 'rec-line' }), h('span', {}, label));
  return h('article', { class: 'rec', id: 'privacy-record', lang: getLang() },
    h('header', {}, h('h2', {}, t('priv.doc.title')), h('p', {}, t('priv.doc.sub', { date: fmtDate(new Date().toISOString(), getLang(), false), version: f.version }))),
    row(1, t('priv.controller'), typed(r.controller), r.contact ? p(`${t('priv.contact')}: ${r.contact}`) : null),
    row(2, t('priv.dpo'), typed(r.dpo)),
    row(3, t('priv.purpose'), p(lines(r.purpose || t('priv.purposeDefault')))),
    row(4, t('priv.legal'), typed(r.legalBasis)),
    row(5, t('priv.subjects'), p(lines(r.subjects || t('priv.subjectsDefault')))),
    rowWide(6, t('priv.data'), h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, t('priv.dataCol')), h('th', {}, t('priv.keepCol')))),
      h('tbody', {}, dataRows(f).map(([, what, keep]) => h('tr', {}, h('td', {}, what), h('td', {}, keep))))),
      p(t('priv.special'))),
    row(7, t('priv.recipients'), ul([t('priv.r.admins'),
      f.channels.length ? t('priv.r.channels', { list: names(f.channels) }) : t('priv.r.noChannels'),
      f.reports ? t('priv.r.reports', { n: f.reports }) : null,
      f.standby ? t('priv.r.standby') : null,
      f.openPages ? t('priv.r.pages', { n: f.openPages }) : null,
      r.recipients ? lines(r.recipients) : null])),
    row(8, t('priv.third'), outside.length ? p(t('priv.outside', { list: names(outside) })) : null, other.length ? p(t('priv.where', { list: names(other) })) : null,
      r.thirdCountry ? p(lines(r.thirdCountry)) : outside.length || other.length ? p(blank()) : p(t('priv.thirdNone'))),
    row(9, t('priv.measures'), ul([t('priv.m.local'), t('priv.m.access'), t(f.require2faAdmins ? 'priv.m.2faMust' : 'priv.m.2fa'), t('priv.m.tls'), t('priv.m.crypt'), t('priv.m.audit'), t('priv.m.backup'),
      r.measures ? lines(r.measures) : null])),
    row(10, t('priv.council'), p(r.council ? t(`priv.council.${r.council}`) : blank(), r.council === 'agreed' && r.councilDate ? ` (${day(r.councilDate)})` : '')),
    r.notes ? row(11, t('priv.notes'), p(lines(r.notes))) : null,
    h('section', { class: 'rec-row rec-approve' }, h('h3', {}, t('priv.approve')), p(t('priv.approveText')),
      h('div', { class: 'rec-signs' }, sign(t('priv.sign.lead')), sign(t('priv.sign.dpo')), r.council === 'none' ? null : sign(t('priv.sign.council')))),
    h('footer', {}, r.reviewed ? `${t('priv.reviewed')}: ${day(r.reviewed)} · ` : '', t('priv.doc.foot')));
}

export async function privacySettings(body) {
  const data = await get('/privacy');
  const r = data.record;
  const doc = h('div');
  const values = () => { const d = formData(form); return Object.fromEntries(Object.keys(r).map((k) => [k, typeof d[k] === 'string' ? d[k].trim() : ''])); };
  const draw = () => mount(doc, documentOf(values(), data.facts));
  const save = async () => { const x = await put('/privacy', values()); data.facts = x.facts; draw(); };
  const council = select('council', [['', t('priv.council.unset')], ['none', t('priv.council.none')], ['open', t('priv.council.open')], ['agreed', t('priv.council.agreed')]], r.council);
  const form = h('form', { class: 'form', onsubmit: async (e) => { e.preventDefault(); try { await save(); toast(t('saved')); } catch (ex) { fail(ex, form); } } },
    h('div', { class: 'form-grid' },
      field(t('priv.controller'), area('controller', r.controller, 4, { placeholder: t('priv.controllerPh') }), t('priv.controllerHint')),
      field(t('priv.dpo'), area('dpo', r.dpo, 4, { placeholder: t('priv.dpoPh') }), t('priv.dpoHint')),
      field(t('priv.contact'), input('contact', r.contact, { maxlength: 200, placeholder: t('priv.contactPh') })),
      field(t('priv.legal'), area('legalBasis', r.legalBasis, 2), t('priv.legalHint')),
      h('div', { class: 'full' }, field(t('priv.purpose'), area('purpose', r.purpose, 4, { placeholder: t('priv.purposeDefault') }), t('priv.emptyDefault'))),
      field(t('priv.council'), council, t('priv.councilHint')),
      field(t('priv.councilDate'), input('councilDate', r.councilDate, { type: 'date' }))),
    h('details', { class: 'more-fields' }, h('summary', {}, t('priv.more')), h('div', { class: 'form-grid', style: { marginTop: '12px' } },
      field(t('priv.subjects'), area('subjects', r.subjects, 3, { placeholder: t('priv.subjectsDefault') }), t('priv.emptyDefault')),
      field(t('priv.recipientsMore'), area('recipients', r.recipients, 3), t('priv.recipientsHint')),
      field(t('priv.third'), area('thirdCountry', r.thirdCountry, 3), t('priv.thirdHint')),
      field(t('priv.measuresMore'), area('measures', r.measures, 3), t('priv.measuresHint')),
      field(t('priv.notes'), area('notes', r.notes, 3)),
      field(t('priv.reviewed'), input('reviewed', r.reviewed, { type: 'date' })))),
    h('div', { class: 'actions' }, h('button', { class: 'btn btn-primary', type: 'submit' }, t('save'))));
  form.addEventListener('input', draw);
  form.addEventListener('change', draw);
  mount(body,
    h('section', { class: 'panel panel-pad' }, h('h2', { class: 'section-title' }, t('priv.form')), h('p', { class: 'note', style: { marginTop: 0 } }, t('priv.noAdvice')), form),
    h('section', { class: 'panel panel-pad rec-panel' },
      h('div', { class: 'panel-head', style: { padding: 0, marginBottom: '14px' } }, h('h2', { class: 'section-title', style: { margin: 0 } }, t('priv.preview')),
        h('span', { 'data-keep': '' }, btn(t('priv.print'), { class: 'btn', onclick: () => window.print() }))),
      doc));
  draw();
}
