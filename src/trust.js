// Keys of the HTTPS certificate that the machine scripts, Hyper-V/libvirt scripts and scan agents trust besides the
// one they were set up with: WhatsOnMyNet names them in every answer (the key in use and a prepared one, see tls.js),
// they keep them and report back which they hold (header X-WOMN-Trust: short ids). So a new certificate is announced
// over the connection they already trust, and switching to it needs no new script.

/** The ids a script or agent reported ("<16 hex>,…"), '' when missing or malformed */
export function trustIds(header) {
  const h = String(header ?? '').trim().toLowerCase();
  return /^[0-9a-f]{16}(,[0-9a-f]{16}){0,3}$/.test(h) ? h : '';
}

/** For the answer: "id=<key>,…" - Windows compares the key itself (win), curl and the agents its SHA-256 (pin) */
export function trustAnswer(keys, form) {
  return (keys || []).map((k) => `${k.id}=${form === 'win' ? k.win : `sha256//${k.pin}`}`).join(',');
}

/** Does the reported list hold this id? */
export const knows = (ids, id) => !!id && String(ids || '').split(',').includes(id);

/**
 * The address a script or agent used to reach this server ("https://<Host header>", http:// for plain HTTP), '' when it is not a plain
 * host[:port] - it is named back to them as the first server to send to.
 */
export function originOf(req) {
  const h = String(req.get('host') || '').toLowerCase();
  return /^(\[[0-9a-f:]{2,45}\]|[a-z0-9.-]{1,253})(:\d{1,5})?$/.test(h) ? `${req.protocol === 'http' ? 'http' : 'https'}://${h}` : '';
}

/** Keys without doubles (by id), at most `max` */
export function uniqueKeys(keys, max = 4) {
  const seen = new Set();
  return keys.filter((k) => k?.id && !seen.has(k.id) && seen.add(k.id)).slice(0, max);
}
