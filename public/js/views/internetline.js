// The internet line of a FRITZ!Box on the device page: switch it on, see state, speed, traffic and public address.
import { h, mount, modal, fmtDate, fmtAgo, toast, confirmDialog } from '../dom.js';
import { post, put, del } from '../api.js';
import { t, getLang } from '../i18n.js';
import { state, fail } from '../app.js';
import { btn, field, input } from './common.js';

/** Offered for a FRITZ!Box (by name, model or maker) - and wherever it is on already. Repeaters have no line of their own. */
export function internetLineFor(d) {
  if (d.internetLine) return true;
  const text = [d.name, d.model, d.vendor, d.hostname].filter(Boolean).join(' ');
  if (/repeater|powerline|fritz!?(fon|dect)/i.test(text)) return false;
  return /fritz[!. ]?box/i.test(text) || (/^(avm|fritz!?)\b/i.test(d.vendor || '') && ['router', 'unknown'].includes(d.type));
}

const num = (v) => Number(v).toLocaleString(getLang() === 'en' ? 'en-GB' : 'de-DE', { maximumFractionDigits: 1 });
const rate = (bps) => (bps === null || bps === undefined ? '–' : bps >= 1e6 ? `${num(bps / 1e6)} Mbit/s` : `${num(bps / 1e3)} kbit/s`);
const since = (sec) => fmtDate(new Date(Date.now() - sec * 1000).toISOString(), getLang());

export function internetLinePanel(device, reload, editAccess = () => {}) {
  const box = h('section', { class: 'panel panel-pad' });
  const url = `/devices/${device.id}/internet-line`;
  const edit = state.user.canEdit;

  async function set(cb) {
    const on = cb.checked;
    if (!on && !await confirmDialog(t('line.offTitle'), t('line.offConfirm', { name: device.name }), t('line.offTitle'), t('cancel'), { danger: true })) { cb.checked = true; return; }
    cb.disabled = true;
    try {
      const r = await put(url, { on });
      toast(on ? r.sensors > 0 ? t('line.onSensors', { n: r.sensors }) : t('line.on') : t('saved'));
      reload();
    } catch (e) { fail(e); cb.disabled = false; cb.checked = !on; }
  }
  const toggle = () => (edit ? h('label', { class: 'check' },
    h('input', { type: 'checkbox', checked: !!device.internetLine, disabled: !device.ip && !device.internetLine, onchange: (e) => set(e.currentTarget) }), h('span', {}, t('line.watch'))) : null);

  function draw(l, a) {
    if (!l) {
      mount(box, h('h2', { class: 'section-title' }, t('line.title')), toggle() || h('p', { class: 'muted', style: { margin: 0 } }, t('line.off')),
        h('p', { class: 'muted small', style: { margin: '4px 0 0' } }, t('line.hint')));
      return;
    }
    const x = l.data;
    const row = (k, ...v) => [h('dt', {}, t(k)), h('dd', {}, v)];
    const both = (a, b) => h('span', {}, `${t('line.down')} ${a} · ${t('line.up')} ${b}`);
    const pct = (v) => (v === null || v === undefined ? '' : ` (${num(v)} %)`);
    const connected = x.status === 'connected';
    mount(box,
      h('div', { class: 'panel-head', style: { padding: 0, marginBottom: '10px' } }, h('h2', { class: 'section-title', style: { margin: 0 } }, t('line.title')),
        edit ? btn(t('prn.refresh'), { class: 'btn btn-sm', onclick: async (e) => {
          const b = e.currentTarget; b.disabled = true;
          try { const r = await post(`${url}/poll`, {}); draw(r.line, r.access); } catch (ex) { fail(ex); b.disabled = false; }
        } }, 'refresh') : null),
      !l.ok && l.at ? h('div', { class: 'note warn', style: { marginBottom: '10px' } }, t('line.noAnswer')) : null,
      x.status ? h('dl', { class: 'kv' },
        row('line.status', h('span', { class: `badge ${!l.ok ? '' : connected ? 'badge-ok' : 'badge-bad'}` }, t(`val.state.${x.status}`)), connected && x.uptime ? ` ${t('line.since', { time: since(x.uptime + (Date.now() - Date.parse(l.at)) / 1000) })}` : ''),
        x.down || x.up ? row('line.speed', both(x.down ? `${num(x.down)} Mbit/s` : '–', x.up ? `${num(x.up)} Mbit/s` : '–')) : null,
        connected && (x.inBps !== null || x.outBps !== null) ? row('line.traffic', both(`${rate(x.inBps)}${pct(x.inPct)}`, `${rate(x.outBps)}${pct(x.outPct)}`)) : null,
        connected ? row('line.ip', x.ip ? h('span', { class: 'mono' }, x.ip) : t('line.noIp4')) : null,
        connected && x.ip6 ? row('line.ip6', h('span', { class: 'mono' }, x.ip6)) : null,
        x.access ? row('line.access', x.access.replace(/^X_AVM-DE_/, '')) : null,
        accessRows(a, row, both),
        a?.data?.remote ? row('line.remote', h('span', { class: `badge ${a.data.remote.on ? 'badge-warn' : 'badge-ok'}` }, a.data.remote.on ? t('line.remoteOn', { port: a.data.remote.port }) : t('line.remoteOff'))) : null) : null,
      a && !a.ok && a.at ? h('div', { class: 'note warn', style: { margin: '10px 0' } }, t(`line.acc.err.${['auth', 'rights', 'cert'].includes(a.error) ? a.error : 'other'}`)) : null,
      a?.ok && a.data.missing?.length ? h('div', { class: 'note warn', style: { margin: '10px 0' } }, t('line.missing', { list: a.data.missing.map((m) => t(`line.svc.${m}`)).join(', ') })) : null,
      !a && state.user.isAdmin ? h('div', { style: { marginTop: '12px' } }, btn(t('line.acc.add'), { class: 'btn btn-sm', onclick: () => editAccess() }, 'edit')) : null,
      l.at ? h('p', { class: 'muted small', style: { margin: '12px 0 8px' } }, `${t('prn.checked')}: ${fmtDate(l.at, getLang())} (${fmtAgo(l.at, t)})`) : null,
      toggle());
  }
  draw(device.internetLine, device.lineAccess);
  return box;
}

/** Rows that need the user of the box: DSL quality, FRITZ!OS */
function accessRows(a, row, both) {
  const d = a?.data;
  if (!d) return null;
  const pair = (k, x, y, unit) => (x || y ? row(k, both(x ? `${num(x)} ${unit}` : '–', y ? `${num(y)} ${unit}` : '–')) : null);
  return [
    d.dsl ? [pair('line.margin', d.dsl.marginDown, d.dsl.marginUp, 'dB'), pair('line.att', d.dsl.attDown, d.dsl.attUp, 'dB'), pair('line.max', d.dsl.maxDown, d.dsl.maxUp, 'Mbit/s')] : null,
    d.os ? row('line.os', d.os.replace(/^FRITZ!OS /, ''), ' ', d.update === true ? h('span', { class: 'badge badge-new' }, `${t('line.osUpdate')}${d.updateVersion ? ` · ${d.updateVersion}` : ''}`)
      : d.update === false ? h('span', { class: 'muted small' }, t('line.osOk')) : null) : null];
}

/** The user of the box, from "Edit" of the device: what to do there, user and password, checked when saving */
export function openAccess(device, a, reload) {
  const user = input('user', a?.user || '', { maxlength: 64, autocomplete: 'off', spellcheck: 'false', required: true });
  const password = h('input', { type: 'password', name: 'password', maxlength: 256, autocomplete: 'new-password', placeholder: a ? t('line.acc.keep') : '', required: !a });
  const log = h('input', { type: 'checkbox', name: 'log', checked: a ? a.log : true });
  const url = `/devices/${device.id}/line-access`;
  const remove = a ? btn(t('line.acc.remove'), { class: 'btn btn-danger', onclick: async () => {
    if (!await confirmDialog(t('line.acc.remove'), t('line.acc.removeConfirm', { name: device.name }), t('line.acc.remove'), t('cancel'), { danger: true })) return;
    try { await del(url); dlg.close(); toast(t('deleted')); reload(); } catch (e) { fail(e, dlg.form); }
  } }) : null;
  const dlg = modal(t('line.acc.title', { name: device.name }), h('div', { class: 'stack' },
    h('p', { style: { margin: 0 } }, t('line.acc.lead')),
    h('ol', { class: 'small', style: { margin: 0, paddingLeft: '20px' } }, [1, 2, 3].map((n) => h('li', { style: { marginBottom: '4px' } }, t(`line.acc.step${n}`)))),
    field(t('line.acc.user'), user), field(t('line.acc.password'), password, t('line.acc.stored')),
    field(t('line.acc.log'), log, t('line.acc.logHint'))), {
    wide: true,
    actions: [remove, btn(t('cancel'), { onclick: () => dlg.close() }), h('button', { class: 'btn btn-primary', type: 'submit' }, t('line.acc.save'))].filter(Boolean),
    onSubmit: async () => {
      try {
        // the values of the line are the base of all this
        if (!device.internetLine) await put(`/devices/${device.id}/internet-line`, { on: true });
        const r = await put(url, { user: user.value.trim(), password: password.value, log: log.checked });
        dlg.close(); toast(r.sensors > 0 ? t('line.acc.savedSensors', { n: r.sensors }) : t('line.acc.saved')); reload();
      } catch (e) { fail(e, dlg.form); }
    },
  });
}

/** The port forwards: what is reachable from the internet, and a message when one is added */
export function forwardsPanel(device) {
  const f = device.lineAccess.forwards;
  const target = (x) => [x.device ? h('a', { href: `/devices/${x.device.id}`, 'data-link': true }, x.device.name) : x.name || null,
    h('span', { class: `mono small${x.device || x.name ? ' muted' : ''}`, style: { display: 'block' } }, `${x.client}:${x.inner || '*'}`)];
  const notify = h('input', { type: 'checkbox', checked: f.notify, disabled: !state.user.isAdmin, onchange: async (e) => {
    const cb = e.currentTarget; cb.disabled = true;
    try { await put(`/devices/${device.id}/line-access/forwards`, { notify: cb.checked }); toast(t('saved')); } catch (ex) { cb.checked = !cb.checked; fail(ex); }
    cb.disabled = false;
  } });
  return h('section', { class: 'panel panel-pad' },
    h('div', { class: 'panel-head', style: { padding: 0, marginBottom: '8px' } }, h('h2', { class: 'section-title', style: { margin: 0 } }, t('line.fwd.title')),
      h('span', { class: 'muted small' }, t('line.fwd.count', { n: f.list.filter((x) => x.open).length }))),
    f.list.length ? h('div', { class: 'table-wrap' }, h('table', { class: 'data' },
      h('thead', {}, h('tr', {}, ['line.fwd.port', 'line.fwd.target', 'line.fwd.since'].map((k) => h('th', {}, t(k))))),
      h('tbody', {}, f.list.map((x) => h('tr', { class: x.open ? '' : 'muted' },
        h('td', {}, h('span', { class: 'mono' }, `${x.proto} ${x.port || t('line.fwd.all')}`), x.open ? null : h('span', { class: 'badge', style: { marginLeft: '6px' } }, t('line.fwd.off')),
          x.descr ? h('span', { class: 'small muted', style: { display: 'block', overflowWrap: 'anywhere' } }, x.descr === '@remote' ? t('line.fwd.remote') : x.descr) : null,
          x.remote ? h('span', { class: 'small muted', style: { display: 'block' } }, t('line.fwd.only', { ip: x.remote })) : null),
        h('td', {}, target(x)), h('td', {}, fmtDate(x.since, getLang()))))))) : h('p', { class: 'muted', style: { margin: 0 } }, t('line.fwd.none')),
    h('p', { class: 'muted small', style: { margin: '10px 0 8px' } }, t('line.fwd.limits')),
    h('label', { class: 'check' }, notify, h('span', {}, t('line.fwd.notify'))));
}

/** The devices signed in to the box, with their place in the inventory */
export function boxDevicesPanel(device) {
  const box = h('section', { class: 'panel panel-pad' });
  const hosts = device.lineAccess.hosts;
  const ipKey = (ip) => String(ip || '').split('.').map((x) => x.padStart(3, '0')).join('.');
  const sorted = [...hosts].sort((x, y) => Number(y.active) - Number(x.active) || ipKey(x.ip).localeCompare(ipKey(y.ip)));
  const active = sorted.filter((x) => x.active);
  let all = !active.length;
  function draw() {
    const list = all ? sorted : active;
    mount(box,
      h('div', { class: 'panel-head', style: { padding: 0, marginBottom: '8px' } }, h('h2', { class: 'section-title', style: { margin: 0 } }, t('line.dev.title')),
        h('span', { class: 'muted small' }, t('line.dev.count', { n: active.length }))),
      h('div', { class: 'table-wrap' }, h('table', { class: 'data' },
        h('thead', {}, h('tr', {}, ['line.dev.name', 'f.ip', 'line.dev.link', 'line.dev.inv'].map((k) => h('th', {}, t(k))))),
        h('tbody', {}, list.map((x) => h('tr', { class: x.active ? '' : 'muted' },
          h('td', {}, h('span', { class: `dot ${x.active ? 'dot-ok' : ''}`, 'aria-hidden': 'true' }), ' ', x.name || '–', h('span', { class: 'mono small muted', style: { display: 'block' } }, x.mac || '')),
          h('td', { class: 'mono' }, x.ip || '–'),
          h('td', {}, x.link ? t(`line.dev.${x.link}`) : '–', x.guest ? h('span', { class: 'badge', style: { marginLeft: '6px' } }, t('line.dev.guest')) : null),
          h('td', {}, x.device ? h('a', { href: `/devices/${x.device.id}`, 'data-link': true }, x.device.name) : h('span', { class: 'muted' }, t(x.known ? 'line.dev.other' : 'line.dev.unknown')),
            // the inventory knows it by another MAC address: of the same device, or only the same address
            x.device?.mac && x.how === 'more' ? h('span', { class: 'small muted', style: { display: 'block' }, title: t('line.dev.moreHint', { mac: x.device.mac }) }, t('line.dev.more')) : null,
            x.device && x.how === 'ipOther' ? h('span', { class: 'small', style: { display: 'block' }, title: t('line.dev.ipOtherHint', { mac: x.device.mac }) }, t('line.dev.ipOther')) : null)))))),
      sorted.length > active.length && active.length ? h('button', { type: 'button', class: 'btn btn-sm btn-ghost', style: { marginTop: '8px' }, onclick: () => { all = !all; draw(); } },
        all ? t('line.dev.less') : t('line.dev.all', { n: sorted.length - active.length })) : null);
  }
  draw();
  return box;
}
