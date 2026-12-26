// The little XML a FRITZ!Box answers (UPnP, TR-064), read by name - no general parser: nothing in it is followed.
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

/** The text of the first element of this name (upper and lower case alike: the box writes some names either way) */
export function xmlText(xml, name) {
  const m = new RegExp(`<${name}(?:\\s[^>]{0,200})?>([^<]{0,500})</${name}>`, 'i').exec(xml);
  return m ? m[1].replace(/&(amp|lt|gt|quot|apos);/g, (_, e) => ENT[e]).trim() : '';
}

/** Where the box has its services: { service type: path } - from its description, else as given. Only paths on the box itself */
export function servicePaths(desc, defaults) {
  const out = { ...defaults };
  for (const m of desc.matchAll(/<service>([\s\S]{0,2000}?)<\/service>/gi)) {
    const type = xmlText(m[1], 'serviceType');
    if (!Object.hasOwn(defaults, type)) continue;
    const url = xmlText(m[1], 'controlURL');
    if (/^\/[A-Za-z0-9_./-]{1,200}$/.test(url) && !url.startsWith('//')) out[type] = url;
  }
  return out;
}
