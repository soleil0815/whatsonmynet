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
