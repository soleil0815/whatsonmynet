// SNMP access data: the fields of one SNMPv3 user (used by Settings → Scan and by a single device), and the dialog
// "SNMP access" of a device in the inventory. Stored passwords never come back - an empty field keeps them.
import { h, mount, modal, toast } from '../dom.js';
import { post, put } from '../api.js';
import { t } from '../i18n.js';
import { fail } from '../app.js';
import { btn, field } from './common.js';

const AUTH = [['sha', 'SHA-1'], ['sha256', 'SHA-256'], ['sha512', 'SHA-512'], ['sha224', 'SHA-224'], ['sha384', 'SHA-384'], ['md5', 'MD5']];
const PRIV = [['aes', 'AES-128'], ['aes256b', 'AES-256 (Blumenthal)'], ['aes256r', 'AES-256 (Reeder, Cisco)'], ['des', 'DES']];

/** The fields of one SNMPv3 user: { el, value() } */
export function v3Fields(u = {}, stored = false) {
  const sel = (name, opts, value, label) => h('label', { class: 'v3-field' }, h('span', { class: 'small muted' }, label),
    h('select', { 'data-k': name }, opts.map(([v, txt]) => h('option', { value: v, selected: v === value }, txt))));
  const pw = (name, has, label) => h('label', { class: 'v3-field' }, h('span', { class: 'small muted' }, label),
    h('input', { type: 'password', 'data-k': name, autocomplete: 'new-password', minlength: 8, maxlength: 128, placeholder: has ? t('v3.keepKey') : t('v3.key') }));
  const el = h('div', { class: 'v3-grid' },
    h('label', { class: 'v3-field' }, h('span', { class: 'small muted' }, t('v3.user')),
      h('input', { type: 'text', 'data-k': 'user', value: u.user || '', maxlength: 64, autocomplete: 'off', spellcheck: 'false', placeholder: 'womn-read' })),
    sel('level', [['authPriv', t('v3.authPriv')], ['authNoPriv', t('v3.authNoPriv')], ['noAuthNoPriv', t('v3.noAuthNoPriv')]], u.level || 'authPriv', t('v3.level')),
    sel('authProtocol', AUTH, u.authProtocol || 'sha', t('v3.authProto')), pw('authKey', stored && u.authProtocol, t('v3.authKey')),
    sel('privProtocol', PRIV, u.privProtocol || 'aes', t('v3.privProto')), pw('privKey', stored && u.privProtocol, t('v3.privKey')),
    h('label', { class: 'v3-field' }, h('span', { class: 'small muted' }, t('v3.context')), h('input', { type: 'text', 'data-k': 'context', value: u.context || '', maxlength: 64, autocomplete: 'off', placeholder: t('v3.contextHint') })));
  const show = () => {
    const lv = el.querySelector('[data-k=level]').value;
    for (const k of ['authProtocol', 'authKey']) el.querySelector(`[data-k=${k}]`).closest('.v3-field').hidden = lv === 'noAuthNoPriv';
    for (const k of ['privProtocol', 'privKey']) el.querySelector(`[data-k=${k}]`).closest('.v3-field').hidden = lv !== 'authPriv';
  };
  el.querySelector('[data-k=level]').addEventListener('change', show);
  show();
  return { el, value: () => Object.fromEntries([...el.querySelectorAll('[data-k]')].map((x) => [x.dataset.k, x.type === 'password' ? x.value : x.value.trim()])) };
}

/** What the test found, as a badge with the name of the device */
export const testResult = (r, none = t('v3.testNone')) => (r.ok
  ? h('span', {}, h('span', { class: 'badge badge-ok' }, r.access), ` ${r.name || ''}${r.descr ? ` · ${r.descr}` : ''}`)
  : h('span', { class: 'badge badge-bad' }, none));

/** The own SNMP access of a device: as in the settings (default), a community or an SNMPv3 user */
export function openDeviceSnmp(d, onSaved) {
  const cur = d.snmpAccess || { mode: 'list' };
  const mode = h('select', { name: 'mode' }, ['list', 'community', 'v3'].map((m) => h('option', { value: m, selected: m === cur.mode }, t(`dsnmp.mode.${m}`))));
  const community = h('input', { type: 'password', name: 'community', class: 'mono', maxlength: 64, autocomplete: 'new-password', spellcheck: 'false',
    placeholder: cur.mode === 'community' ? t('v3.keepKey') : '' });
  const v3 = v3Fields(cur.mode === 'v3' ? cur.v3 : {}, cur.mode === 'v3');
  const commBox = field(t('dsnmp.community'), community, t('dsnmp.communityHint'));
  const v3Box = h('div', { class: 'field v3' }, v3.el);
  const listBox = h('p', { class: 'muted small' }, t('dsnmp.listHint'));
  const out = h('div', { class: 'small', role: 'status' });
  const show = () => { commBox.hidden = mode.value !== 'community'; v3Box.hidden = mode.value !== 'v3'; listBox.hidden = mode.value !== 'list'; mount(out); };
  mode.addEventListener('change', show);
  const body = () => ({ mode: mode.value, ...(mode.value === 'community' ? { community: community.value } : {}), ...(mode.value === 'v3' ? { v3: v3.value() } : {}) });
  const test = btn(t('v3.testDo'), { disabled: !d.ip, onclick: async (e) => {
    const b = e.currentTarget; b.disabled = true;
    mount(out, h('span', { class: 'muted' }, t('v3.testing')));
    try { mount(out, testResult(await post(`/devices/${d.id}/snmp-access/test`, body()), mode.value === 'list' ? undefined : t('dsnmp.testNone'))); } catch (ex) { mount(out); fail(ex, dlg.form); }
    b.disabled = false;
  } });
  const dlg = modal(t('dsnmp.title', { name: d.name }), h('div', { class: 'stack' },
    h('p', { class: 'muted', style: { margin: 0 } }, t('dsnmp.lead')),
    field(t('dsnmp.mode'), mode), listBox, commBox, v3Box, out), {
    wide: true,
    actions: [test, btn(t('cancel'), { onclick: () => dlg.close() }), h('button', { class: 'btn btn-primary', type: 'submit' }, t('save'))],
    onSubmit: async () => {
      try {
        await put(`/devices/${d.id}/snmp-access`, body());
        dlg.close(); toast(t('saved')); onSaved?.();
      } catch (ex) { fail(ex, dlg.form); }
    },
  });
  show();
}
