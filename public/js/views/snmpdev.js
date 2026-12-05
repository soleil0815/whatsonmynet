// Switch and NAS panels on the device page, "plugged in at" line, NAS problems on the dashboard.
import { h, mount, fmtDate, fmtAgo, toast } from '../dom.js';
import { post, patch } from '../api.js';
import { t, getLang } from '../i18n.js';
import { icon } from '../icons.js';
import { state, fail } from '../app.js';

// the state of a port as the interface says it (a state without a text of ours: as the device reports it)
const portState = (st) => { const k = `port.${st}`; const x = t(k); return x === k ? st : x; };
import { btn } from './common.js';

const fmtBytes = (n) => {
  if (!n && n !== 0) return '–';
  const u = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
  let i = 0; let v = n;
  while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
  return `${v.toLocaleString(getLang() === 'en' ? 'en-GB' : 'de-DE', { maximumFractionDigits: v < 10 ? 1 : 0 })} ${u[i]}`;
};
export const stText = (v) => (t(`nas.st.${v}`) !== `nas.st.${v}` ? t(`nas.st.${v}`) : v);
const portLabel = (name) => (/^\d/.test(name) ? `${t('sw.port')} ${name}` : name);
const fmtSpeed = (mbit) => (!mbit ? '' : mbit >= 1000 ? `${mbit / 1000} G` : `${mbit} M`);
const fmtRate = (bps) => { const n = Number(bps) || 0; const [d, u] = n >= 1e9 ? [1e9, 'G'] : n >= 1e6 ? [1e6, 'M'] : n >= 1e3 ? [1e3, 'k'] : [1, '']; return `${(Math.round((n / d) * 10) / 10).toLocaleString(getLang() === 'en' ? 'en-GB' : 'de-DE')} ${u}bit/s`; };
const fmtPct = (v) => (v === null || v === undefined ? '–' : `${Number(v).toLocaleString(getLang() === 'en' ? 'en-GB' : 'de-DE')} %`);

function head(title, device, onData) {
  return h('div', { class: 'panel-head', style: { padding: 0, marginBottom: '10px' } },
    h('h2', { class: 'section-title', style: { margin: 0 } }, title),
    state.user.canEdit && device.ip ? btn(t('prn.refresh'), { class: 'btn btn-sm', onclick: async (e) => {
      const b = e.currentTarget; b.disabled = true;
      try { onData(await post(`/devices/${device.id}/snmp`, {})); } catch (ex) { fail(ex); b.disabled = false; }
    } }, 'refresh') : null);
}

const checked = (s) => h('p', { class: 'muted small', style: { margin: '12px 0 0' } }, `${t('prn.checked')}: ${fmtDate(s.at, getLang())} (${fmtAgo(s.at, t)})`);
// "Showing the last known state" only makes sense when there is an earlier state (hasData)
const errNote = (s, hasData = true) => (!s.ok ? h('div', { class: 'note warn', style: { marginBottom: '10px' } },
  t(`snmp.err.${(s.error || 'snmp') === 'snmp' && !hasData ? 'snmpNone' : s.error || 'snmp'}`)) : null);

// ------------------------------------------------------------------------------------------------- switch

export function switchPanel(device) {
  const box = h('section', { class: 'panel panel-pad switch-panel' });
  const detail = h('div', { class: 'port-detail' });

  let rateSeconds = 0;
  function showPort(p) {
    mount(detail, h('div', { class: 'port-card' },
      h('div', { class: 'port-card-head' }, h('strong', {}, p.name), p.alias ? h('span', { class: 'muted' }, ` · ${p.alias}`) : null,
        h('span', { class: `badge ${p.status === 'up' ? 'badge-ok' : ''}`, style: { marginLeft: 'auto' } }, `${t(`port.${p.status}`) || p.status}${p.status === 'up' && p.speed ? ` · ${fmtSpeed(p.speed)}bit/s` : ''}`)),
      p.admin === 'down' ? h('p', { class: 'muted small' }, t('port.adminDown')) : null,
      p.inErrors ? h('p', { class: 'small', style: { color: 'var(--bad)' } }, t('port.errors', { n: p.inErrors.toLocaleString() })) : null,
      p.status === 'up' && p.inBps !== undefined ? h('p', { class: `small${p.loadPct >= 80 ? ' bad-text' : ''}` }, t('port.load', { inRate: fmtRate(p.inBps), outRate: fmtRate(p.outBps), inPct: fmtPct(p.inPct), outPct: fmtPct(p.outPct), min: Math.round((rateSeconds || 0) / 60) }))
        : p.status === 'up' && p.inOctets !== null && p.inOctets !== undefined ? h('p', { class: 'small muted' }, t('port.loadNone')) : null,
      p.macs.length ? h('ul', { class: 'port-macs' }, p.macs.slice(0, 40).map((m) => h('li', {},
        m.device ? h('a', { href: `/devices/${m.device.id}`, 'data-link': true }, h('span', { html: icon(m.device.type) }), m.device.name) : h('span', { class: 'muted' }, t('port.unknownDevice')),
        h('span', { class: 'mono small muted' }, m.mac), m.vlan ? h('span', { class: 'badge' }, `VLAN ${m.vlan}`) : null)),
      p.macs.length > 40 ? h('li', { class: 'muted small' }, `+ ${p.macs.length - 40}`) : null)
        : h('p', { class: 'muted small', style: { margin: '6px 0 0' } }, t('port.noMacs'))));
  }

  function draw(s) {
    if (!s) { mount(box, head(t('sw.panel'), device, draw), h('p', { class: 'muted', style: { margin: 0 } }, t('prn.none'))); return; }
    const ports = s.ports || [];
    rateSeconds = s.rateSeconds || 0;
    const up = ports.filter((p) => p.status === 'up').length;
    const grid = h('div', { class: 'ports-grid', role: 'list' }, ports.filter((p) => !p.lag).map((p) => h('button', {
      type: 'button', role: 'listitem', class: `port-sq ${p.status === 'up' ? 'up' : p.admin === 'down' ? 'off' : 'down'}${p.macs.length ? ' has' : ''}${p.loadPct >= 80 ? ' busy' : ''}`,
      title: `${p.name}${p.alias ? ` - ${p.alias}` : ''}: ${portState(p.status)}${p.macs.length ? ` · ${p.macs.length} MAC` : ''}${p.loadPct !== undefined && p.loadPct !== null ? ` · ${fmtPct(p.loadPct)}` : ''}`,
      'aria-label': `${p.name}: ${portState(p.status)}`,
      onclick: (e) => { box.querySelectorAll('.port-sq.sel').forEach((x) => x.classList.remove('sel')); e.currentTarget.classList.add('sel'); showPort(p); },
    }, h('span', { class: 'num' }, p.name.replace(/^.*?(\d+(?:\/\d+)*)$/, '$1').slice(-5)), p.macs.length ? h('i', {}, p.macs.length) : null)));
    const known = ports.length > 0 || !!(s.model || s.firmware || s.serial || s.descr);
    mount(box, head(t('sw.panel'), device, draw), errNote(s, known),
      ports.length ? h('p', { class: 'muted small', style: { margin: '0 0 10px' } }, t('sw.summary', { up, n: ports.length })) : null,
      grid, detail,
      (s.neighbours || []).length ? [h('h3', { class: 'sub-title' }, t('sw.neighbours')), h('ul', { class: 'port-macs' }, s.neighbours.map((n) => h('li', {},
        h('strong', {}, n.localPort), h('span', {}, `→ ${n.name || '?'}`), n.port ? h('span', { class: 'muted small' }, n.port) : null)))] : null,
      h('dl', { class: 'kv', style: { marginTop: '12px' } },
        s.model ? [h('dt', {}, t('f.model')), h('dd', {}, s.model)] : null,
        s.firmware ? [h('dt', {}, t('sw.firmware')), h('dd', { class: 'mono' }, s.firmware)] : null,
        s.serial ? [h('dt', {}, t('f.serial')), h('dd', { class: 'mono' }, s.serial)] : null,
        s.descr ? [h('dt', {}, t('sw.descr')), h('dd', { class: 'small' }, s.descr)] : null),
      checked(s));
  }
  draw(device.snmp);
  return box;
}

// ------------------------------------------------------------------------------------- ports of other devices

// Types whose network ports can be watched (switches always are); machines with the host script too
const PORT_TYPES = ['router', 'firewall', 'accesspoint', 'hypervisor', 'server', 'nas'];
export const portsPanelFor = (d) => d.type !== 'switch' && d.type !== 'printer' && d.type !== 'ups' && (PORT_TYPES.includes(d.type) || !!d.host);

/**
 * Network ports of a NAS, router, firewall … (SNMP) or the network cards of a machine with the host script - only
 * when someone switches "Watch ports" on for the device. Warnings come from sensors (connected, speed, new errors, load).
 */
export function portsPanel(device) {
  const box = h('section', { class: 'panel panel-pad ports-panel' });
  const detail = h('div', { class: 'port-detail' });
  // a NAS keeps its ports from SNMP even with the host script (one source - the one its sensors use)
  const viaHost = !!device.host && device.type !== 'nas';
  const on = !!device.watch_ports;
  const toggle = state.user.canEdit ? h('label', { class: 'check' },
    h('input', { type: 'checkbox', checked: on, onchange: async (e) => {
      const cb = e.currentTarget; cb.disabled = true;
      try {
        await patch(`/devices/${device.id}`, { watch_ports: cb.checked });
        // SNMP: asked within the next minute (or at once with "Refresh"); the host script sends them with its next report
        toast(t('saved'));
        location.reload();
      } catch (ex) { fail(ex); cb.disabled = false; cb.checked = !cb.checked; }
    } }), h('span', {}, t('ports.watch'))) : null;
  const hint = h('p', { class: 'muted small', style: { margin: '4px 0 0' } }, t(viaHost ? 'ports.hintHost' : 'ports.hintSnmp'));
  if (!on) {
    mount(box, h('h2', { class: 'section-title' }, t('ports.panel')), toggle || h('p', { class: 'muted', style: { margin: 0 } }, t('ports.off')), hint);
    return box;
  }
  const s = viaHost ? null : device.snmp;
  const ports = viaHost ? (device.host.nics || []) : (s?.ports || []);
  const rateSeconds = viaHost ? device.host.nicsRateSeconds || 0 : s?.rateSeconds || 0;
  function showPort(p) {
    mount(detail, h('div', { class: 'port-card' },
      h('div', { class: 'port-card-head' }, h('strong', {}, p.name), p.alias ? h('span', { class: 'muted' }, ` · ${p.alias}`) : null,
        h('span', { class: `badge ${p.status === 'up' ? 'badge-ok' : ''}`, style: { marginLeft: 'auto' } }, `${t(`port.${p.status}`) || p.status}${p.status === 'up' && p.speed ? ` · ${fmtSpeed(p.speed)}bit/s` : ''}`)),
      p.inErrors || p.outErrors ? h('p', { class: 'small', style: { color: 'var(--bad)' } }, t('port.errorsInOut', { inN: (p.inErrors || 0).toLocaleString(), outN: (p.outErrors || 0).toLocaleString() })) : null,
      p.newErrors ? h('p', { class: 'small bad-text' }, t('port.newErrors', { n: p.newErrors.toLocaleString() })) : null,
      p.status === 'up' && p.inBps !== undefined ? h('p', { class: `small${p.loadPct >= 80 ? ' bad-text' : ''}` }, t('port.load', { inRate: fmtRate(p.inBps), outRate: fmtRate(p.outBps), inPct: fmtPct(p.inPct), outPct: fmtPct(p.outPct), min: Math.round(rateSeconds / 60) }))
        : p.status === 'up' ? h('p', { class: 'small muted' }, t('port.loadNone')) : null));
  }
  const grid = ports.length ? h('div', { class: 'ports-grid', role: 'list' }, ports.filter((p) => !p.lag).map((p) => h('button', {
    type: 'button', role: 'listitem', class: `port-sq wide ${p.status === 'up' ? 'up' : 'down'}${p.loadPct >= 80 || p.newErrors ? ' busy' : ''}`,
    title: `${p.name}: ${portState(p.status)}${p.speed ? ` · ${fmtSpeed(p.speed)}bit/s` : ''}`, 'aria-label': `${p.name}: ${portState(p.status)}`,
    onclick: (e) => { box.querySelectorAll('.port-sq.sel').forEach((x) => x.classList.remove('sel')); e.currentTarget.classList.add('sel'); showPort(p); },
  }, h('span', { class: 'num' }, p.name.slice(0, 14))))) : null;
  const why = viaHost ? (device.host.scriptOld ? 'ports.scriptOld' : 'ports.waitHost')
    : !device.ip ? 'ports.noIp' : !s ? 'ports.waitSnmp' : s.ok ? 'ports.noneSnmp' : '';
  const empty = !ports.length && why ? h('p', { class: 'muted small' }, t(why)) : null;
  mount(box, viaHost ? h('h2', { class: 'section-title' }, t('ports.panel')) : head(t('ports.panel'), device, () => location.reload()),
    toggle, s ? errNote(s, ports.length > 0) : null, empty,
    ports.length ? h('p', { class: 'muted small', style: { margin: '8px 0 10px' } }, t('sw.summary', { up: ports.filter((p) => p.status === 'up').length, n: ports.length })) : null,
    grid, detail, h('p', { class: 'muted small', style: { margin: '10px 0 0' } }, t('ports.sensorsHint')),
    s?.at ? checked(s) : viaHost && device.host.at ? checked({ at: device.host.at }) : null);
  return box;
}

// ---------------------------------------------------------------------------------------------------- NAS

export function nasPanel(device) {
  const box = h('section', { class: 'panel panel-pad nas-panel' });
  const threshold = state.meta?.nasThreshold || 90;
  const okBadge = (v) => (v ? h('span', { class: `badge ${v === 'normal' ? 'badge-ok' : 'badge-bad'}` }, stText(v)) : null);

  function draw(s) {
    if (!s) { mount(box, head(t('nas.panel'), device, draw), h('p', { class: 'muted', style: { margin: 0 } }, t('prn.none'))); return; }
    const known = !!((s.volumes || []).length || (s.disks || []).length || s.model || s.version || s.serial);
    mount(box, head(t('nas.panel'), device, draw), errNote(s, known),
      (s.volumes || []).length ? h('div', { class: 'supplies' }, s.volumes.map((v) => h('div', { class: `supply${v.pct >= threshold ? ' low' : ''}`, 'data-color': 'other' },
        h('div', { class: 'supply-head' }, h('span', { class: 'supply-name mono' }, v.name), h('span', { class: 'supply-val mono' }, `${fmtBytes(v.used)} / ${fmtBytes(v.size)} · ${v.pct} %`)),
        h('div', { class: 'supply-track', role: 'meter', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': v.pct, 'aria-label': v.name },
          h('i', { style: { width: `${v.pct}%` } }))))) : null,
      (s.raids || []).length ? [h('h3', { class: 'sub-title' }, t('nas.raids')), h('ul', { class: 'port-macs' }, s.raids.map((r) => h('li', {},
        h('strong', {}, r.name), okBadge(r.status === 'normal' ? 'normal' : r.status),
        r.total ? h('span', { class: 'muted small' }, t('nas.free', { free: fmtBytes(r.free), total: fmtBytes(r.total) })) : null)))] : null,
      (s.disks || []).length ? [h('h3', { class: 'sub-title' }, t('nas.disks')), h('ul', { class: 'port-macs' }, s.disks.map((d) => h('li', {},
        h('strong', {}, d.name), okBadge(d.bad ? d.status : 'normal'), h('span', { class: 'muted small' }, [d.model, d.temp ? `${d.temp} °C` : ''].filter(Boolean).join(' · ')))))] : null,
      h('dl', { class: 'kv', style: { marginTop: '12px' } },
        s.model ? [h('dt', {}, t('f.model')), h('dd', {}, s.model)] : null,
        s.version ? [h('dt', {}, t('nas.version')), h('dd', {}, s.version, s.upgrade ? h('span', { class: 'badge badge-new', style: { marginLeft: '8px' } }, t('nas.upgrade')) : null)] : null,
        s.temp ? [h('dt', {}, t('nas.temp')), h('dd', {}, `${s.temp} °C`)] : null,
        s.system ? [h('dt', {}, t('nas.system')), h('dd', {}, okBadge(s.system))] : null,
        s.power ? [h('dt', {}, t('nas.power')), h('dd', {}, okBadge(s.power))] : null,
        s.fan ? [h('dt', {}, t('nas.fan')), h('dd', {}, okBadge(s.fan))] : null,
        s.serial ? [h('dt', {}, t('f.serial')), h('dd', { class: 'mono' }, s.serial)] : null),
      s.ups ? [h('h3', { class: 'sub-title' }, t('ups.title')), upsBlock(s.ups)] : null,
      checked(s));
  }
  draw(device.snmp);
  return box;
}

/** The values of a UPS: on mains or battery, charge, how long it lasts, load - the same on NAS, UPS card and machine */
export function upsBlock(u) {
  const st = u.status === 'battery' ? ['badge-bad', t('ups.battery')] : u.status === 'online' ? ['badge-ok', t('ups.mains')] : ['', t('ups.unknown')];
  const mins = u.runtime !== null && u.runtime !== undefined ? Math.round(u.runtime / 60) : null;
  return h('div', { class: 'ups-block' },
    h('p', { class: 'ups-state' }, h('span', { class: `badge ${st[0]}` }, st[1]),
      u.low ? h('span', { class: 'badge badge-bad' }, t('ups.low')) : null,
      u.replace ? h('span', { class: 'badge badge-new' }, t('ups.replace')) : null,
      [u.vendor, u.model].filter(Boolean).length ? h('span', { class: 'muted small' }, [u.vendor, u.model].filter(Boolean).join(' ')) : null),
    h('div', { class: 'supplies' },
      u.charge !== null && u.charge !== undefined ? upsMeter(t('ups.charge'), u.charge, `${u.charge} %`, u.charge <= 30) : null,
      u.load !== null && u.load !== undefined ? upsMeter(t('ups.load'), u.load, `${u.load} %`, u.load >= 80) : null),
    mins !== null ? h('dl', { class: 'kv', style: { marginTop: '8px' } }, h('dt', {}, t('ups.runtime')), h('dd', {}, t('ups.minutes', { n: mins }))) : null);
}
function upsMeter(name, pct, label, warn) {
  return h('div', { class: `supply${warn ? ' low' : ''}`, 'data-color': 'other' },
    h('div', { class: 'supply-head' }, h('span', { class: 'supply-name' }, name), h('span', { class: 'supply-val mono' }, label)),
    h('div', { class: 'supply-track', role: 'meter', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': pct, 'aria-label': name }, h('i', { style: { width: `${pct}%` } })));
}

/** Device of type UPS with its own network card: the values over SNMP */
export function upsPanel(device) {
  const box = h('section', { class: 'panel panel-pad' });
  function draw(s) {
    if (!s) { mount(box, head(t('ups.title'), device, draw), h('p', { class: 'muted', style: { margin: 0 } }, t('ups.none'))); return; }
    mount(box, head(t('ups.title'), device, draw), errNote(s),
      s.ups ? upsBlock(s.ups) : null,
      h('dl', { class: 'kv', style: { marginTop: '12px' } },
        s.firmware ? [h('dt', {}, t('nas.version')), h('dd', {}, s.firmware)] : null,
        s.serial ? [h('dt', {}, t('f.serial')), h('dd', { class: 'mono' }, s.serial)] : null),
      checked(s));
  }
  draw(device.snmp);
  return box;
}

/** "Plugged in at switch X, port Y" for the detection panel */
export function pluggedLine(p) {
  if (!p) return null;
  return [h('dt', {}, t('sw.plugged')), h('dd', {},
    h('a', { href: `/devices/${p.switchId}`, 'data-link': true }, p.switchName), ` · ${portLabel(p.port)}`, p.vlan && p.vlan !== 1 ? ` · VLAN ${p.vlan}` : '',
    p.macsOnPort > 3 ? h('span', { class: 'muted small', style: { display: 'block' } }, t('sw.pluggedUplink', { n: p.macsOnPort })) : null)];
}

export function nasProblemsPanel(list) {
  if (!list?.length) return null;
  return h('section', { class: 'panel' },
    h('h2', {}, t('nas.problems')),
    h('ul', { class: 'feed' }, list.map((p) => h('li', {},
      h('a', { href: `/devices/${p.deviceId}`, 'data-link': true }, p.device),
      h('span', { class: 'badge badge-bad', style: { justifySelf: 'end' } }, t(`nas.k.${p.kind}`)),
      h('span', { class: 'what' }, p.kind === 'volume' ? t('nas.volumeFull', { name: p.name, pct: p.pct }) : [p.name, p.status ? stText(p.status) : ''].filter(Boolean).join(': '))))));
}
