// The internet line of a FRITZ!Box on the device page: switch it on, see state, speed, traffic and public address.
import { h, mount, fmtDate, fmtAgo, toast, confirmDialog } from '../dom.js';
import { post, put } from '../api.js';
import { t, getLang } from '../i18n.js';
import { state, fail } from '../app.js';
import { btn } from './common.js';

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

export function internetLinePanel(device, reload) {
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

  function draw(l) {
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
          try { draw((await post(`${url}/poll`, {})).line); } catch (ex) { fail(ex); b.disabled = false; }
        } }, 'refresh') : null),
      !l.ok && l.at ? h('div', { class: 'note warn', style: { marginBottom: '10px' } }, t('line.noAnswer')) : null,
      x.status ? h('dl', { class: 'kv' },
        row('line.status', h('span', { class: `badge ${!l.ok ? '' : connected ? 'badge-ok' : 'badge-bad'}` }, t(`val.state.${x.status}`)), connected && x.uptime ? ` ${t('line.since', { time: since(x.uptime + (Date.now() - Date.parse(l.at)) / 1000) })}` : ''),
        x.down || x.up ? row('line.speed', both(x.down ? `${num(x.down)} Mbit/s` : '–', x.up ? `${num(x.up)} Mbit/s` : '–')) : null,
        connected && (x.inBps !== null || x.outBps !== null) ? row('line.traffic', both(`${rate(x.inBps)}${pct(x.inPct)}`, `${rate(x.outBps)}${pct(x.outPct)}`)) : null,
        connected ? row('line.ip', x.ip ? h('span', { class: 'mono' }, x.ip) : t('line.noIp4')) : null,
        connected && x.ip6 ? row('line.ip6', h('span', { class: 'mono' }, x.ip6)) : null,
        x.access ? row('line.access', x.access.replace(/^X_AVM-DE_/, '')) : null) : null,
      l.at ? h('p', { class: 'muted small', style: { margin: '12px 0 8px' } }, `${t('prn.checked')}: ${fmtDate(l.at, getLang())} (${fmtAgo(l.at, t)})`) : null,
      toggle());
  }
  draw(device.internetLine);
  return box;
}
