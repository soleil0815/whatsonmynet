// Finding one's way (0.61): one button "Add" for everything that can be added, tiles at the top of the inventory with
// what is there, and a short guide after a change of the layout that shows where things are now. Built after the
// rebuild "everything from the device" (0.60) - the program was tidier, but where things were had to be asked.
import { h, mount, modal } from './dom.js';
import { get, patch } from './api.js';
import { t } from './i18n.js';
import { icon } from './icons.js';
import { state, navigate } from './app.js';

// the groups of connections (the same as in settings.js: what used to be four pages of the menu)
// (one list for both: settings.js takes its VIRT, NET, HW and CLOUD from here)
export const CONN_GROUPS = {
  virt: ['pve', 'pbs', 'veeam', 'truenas', 'ceph', 'vmware', 'xcpng', 'hyperv', 'nutanix', 'ovirt', 'libvirt'],
  net: ['unifi', 'omada', 'mikrotik', 'opnsense', 'pfsense'],
  hw: ['redfish'],
  cloud: ['aws', 'azure', 'gcp', 'm365'],
};
const GROUP_ICON = { virt: 'hypervisor', net: 'accesspoint', hw: 'server', cloud: 'cloud' };

/**
 * "What would you like to add?" - every way in on one card, sorted by what it is (devices, watching, connections,
 * reports from computers). Each choice leads to its page and opens the dialog there - nothing is created here.
 * Only what this user may do is offered.
 */
export function openAddMenu() {
  const u = state.user;
  const item = (ico, title, text, href) => h('a', { class: 'pick', href, 'data-link': true, onclick: () => dlg.close() },
    h('span', { class: 'pick-ico', html: icon(ico) }), h('span', { class: 'pick-title' }, title), h('span', { class: 'pick-text' }, text));
  // one column per group, side by side: everything at one look, without scrolling
  const group = (label, items) => h('div', { class: 'add-group' }, h('h3', { class: 'section-title' }, label), h('div', { class: 'pick-grid' }, items));
  const body = h('div', { class: 'add-menu' },
    group(t('add.gDevices'), [
      item('radar', t('add.scan'), t('add.scanText'), '/scan'),
      item('plus', t('add.device'), t('add.deviceText'), '/inventory?add=device'),
    ]),
    group(t('add.gWatch'), [
      item('pulse', t('add.monitor'), t('add.monitorText'), '/monitoring?add=monitor'),
      item('gauge', t('add.sensor'), t('add.sensorText'), '/monitoring?add=sensor'),
    ]),
    u.isAdmin ? group(t('add.gConnect'), [
      item('hypervisor', t('conn.gVirt'), t('add.virtText'), '/inventory/connections?add=virt'),
      item('accesspoint', t('conn.gNet'), t('add.netText'), '/inventory/connections?add=net'),
      item('server', t('conn.gHw'), t('add.hwText'), '/inventory/connections?add=hw'),
      item('cloud', t('conn.gCloud'), t('add.cloudText'), '/inventory/connections?add=cloud'),
    ]) : null,
    u.isAdmin ? group(t('add.gReport'), [
      item('computer', t('add.hosts'), t('add.hostsText'), '/settings/hostscripts'),
      item('bell', t('add.events'), t('add.eventsText'), '/events'),
    ]) : null);
  body.classList.add(`add-${body.children.length}`);
  const dlg = modal(t('add.title'), body, { wide: true });
  return dlg;
}

/** The parameter "add" of a page: read once, then taken out of the address (a reload does not open it again) */
export function takeAdd() {
  const p = new URLSearchParams(location.search);
  const v = p.get('add');
  if (!v) return null;
  p.delete('add');
  history.replaceState({}, '', `${location.pathname}${p.size ? `?${p}` : ''}`);
  return v;
}

/**
 * Tiles at the top of the inventory: devices and the four kinds of connections, each with its number and a red mark
 * when something there does not answer. One click shows that list. (Before: two tabs "Devices" and "Connections".)
 */
export function inventoryTiles(active) {
  if (!state.user.serverPages) return null;
  const box = h('nav', { class: 'inv-tiles', 'aria-label': t('inv.tilesLabel') });
  const tile = (key, href, ico, label, n, bad) => h('a', { href, 'data-link': true, class: `inv-tile${active === key ? ' on' : ''}`, 'aria-current': active === key ? 'page' : null },
    h('span', { class: 'inv-tile-ico', html: icon(ico), 'aria-hidden': 'true' }),
    h('span', { class: 'inv-tile-text' }, h('span', { class: 'inv-tile-label' }, label),
      h('span', { class: 'inv-tile-n' }, n === null ? '…' : String(n), bad ? h('span', { class: 'inv-tile-bad' }, t('inv.tileBad', { n: bad })) : null)));
  // a problem of a connection: an administrator has its data and counts as its list does ("Problems": also full
  // storage, failed backups, alarms of the provider …); otherwise what the overview tells: the last reading failed
  let problem = (x) => x.last_at && !x.last_ok;
  const draw = (o) => mount(box,
    tile('devices', '/inventory', 'inventory', t('inv.tab.devices'), o ? o.devices : null, o ? o.devicesBad : 0),
    ...Object.keys(CONN_GROUPS).map((g) => {
      const list = o ? o.connections.filter((x) => CONN_GROUPS[g].includes(x.kind)) : null;
      return tile(g, `/inventory/connections?group=${g}`, GROUP_ICON[g], t(`conn.g${{ virt: 'Virt', net: 'Net', hw: 'Hw', cloud: 'Cloud' }[g]}`),
        list ? list.length : null, list ? list.filter(problem).length : 0);
    }));
  draw(null);
  (async () => {
    const o = await get('/inventory/overview');
    if (state.user.isAdmin) {
      try {
        // loaded when needed (settings.js takes CONN_GROUPS from here: no import at the top)
        const [{ connProblem }, full] = await Promise.all([import('./views/settings.js'), get('/proxmox')]);
        problem = connProblem;
        o.connections = full;
      } catch { /* the state of the last reading is still shown */ }
    }
    draw(o);
  })().catch(() => {});
  return box;
}

// ---------- the short guide after a change of the layout ----------

// Which guide this version brings: someone who has seen it (or skipped it) does not get it again
import { GUIDE } from './guideversion.js';
export { GUIDE };
const older = (a, b) => { const x = String(a || '0').split('.').map(Number); const y = b.split('.').map(Number); for (let k = 0; k < 3; k++) { if ((x[k] || 0) !== (y[k] || 0)) return (x[k] || 0) < (y[k] || 0); } return false; };

const STEPS = [
  { sel: '.side a[href="/monitoring"]', key: 'monitoring' },
  { sel: '.side a[href="/inventory"]', key: 'inventory' },
  { sel: '.side-add', key: 'add', when: () => state.user.canEdit },
  { sel: null, key: 'device' },
];

let open = null;

/** Shown once after the update - on a window wide enough for the menu (on a phone the menu is folded away) */
export function maybeGuide() {
  if (open || !state.user || !older(state.user.guide, GUIDE)) return;
  if (!window.matchMedia('(min-width: 821px)').matches) return;
  startGuide();
}

/** Also from the manual's page: "Show the guide again" */
export function startGuide() {
  if (open) open.end(false);
  const steps = STEPS.filter((s) => !s.when || s.when());
  let i = 0;
  const box = h('div', { class: 'guide', role: 'dialog', 'aria-modal': 'false', 'aria-labelledby': 'guide-title' });
  const shade = h('div', { class: 'guide-shade', 'aria-hidden': 'true' });
  let lit = null;
  const done = async (seen) => {
    end(true);
    if (!seen) return;
    state.user.guide = GUIDE;
    try { await patch('/me', { guide: GUIDE }); } catch { /* shown again next time - no harm */ }
  };
  function end(remove) {
    lit?.classList.remove('guide-lit');
    if (remove) { box.remove(); shade.remove(); document.body.classList.remove('guiding'); }
    document.removeEventListener('keydown', onKey, true);
    window.removeEventListener('resize', place);
    open = null;
  }
  function onKey(e) { if (e.key === 'Escape') { e.preventDefault(); done(true); } }
  function place() {
    const s = steps[i];
    const el = s.sel ? document.querySelector(s.sel) : null;
    lit?.classList.remove('guide-lit');
    lit = el;
    if (el) {
      el.classList.add('guide-lit');
      const r = el.getBoundingClientRect();
      box.classList.remove('guide-center');
      box.style.left = `${Math.round(r.right + 16)}px`;
      box.style.top = `${Math.round(Math.max(12, Math.min(window.innerHeight - box.offsetHeight - 12, r.top + r.height / 2 - 40)))}px`;
    } else {
      box.classList.add('guide-center');
      box.style.left = ''; box.style.top = '';
    }
  }
  function show() {
    const s = steps[i];
    const last = i === steps.length - 1;
    mount(box,
      h('div', { class: 'guide-step' }, t('guide.step', { n: i + 1, of: steps.length })),
      h('h2', { id: 'guide-title' }, t(`guide.${s.key}.title`)),
      h('p', {}, t(`guide.${s.key}.text`)),
      h('div', { class: 'guide-actions' },
        h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => done(true) }, t('guide.skip')),
        h('span', { class: 'grow' }),
        i ? h('button', { type: 'button', class: 'btn btn-sm', onclick: () => { i--; show(); } }, t('guide.back')) : null,
        h('button', { type: 'button', class: 'btn btn-primary btn-sm', onclick: () => (last ? done(true) : (i++, show())) }, t(last ? 'guide.done' : 'guide.next'))));
    place();
    box.querySelector('.btn-primary')?.focus();
  }
  document.body.append(shade, box);
  document.body.classList.add('guiding');
  document.addEventListener('keydown', onKey, true);
  window.addEventListener('resize', place);
  open = { end: () => done(false) };
  show();
}
