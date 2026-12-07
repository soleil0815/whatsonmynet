// Certificate for the built-in HTTPS server.
//
// * First start: a self-signed certificate is generated (OpenSSL), so the connection is encrypted right away.
//   Names: host name, localhost, the address in WOMN_BASE_URL and all IPv4 addresses of the host.
//   It is renewed automatically 30 days before it expires (and when WOMN_BASE_URL names a new host).
// * The admin can upload an own certificate (PEM with chain + key, or a PKCS#12/.pfx file) in the web interface.
//   It is checked before it is used (key matches, not expired, usable by Node) and applied without restart.
// * Files in <data>/tls: cert.pem, key.pem (0600), meta.json (names, time of installing).
// * Self-signed or uploaded is read from the certificate itself (the generated one carries the mark
//   "O=WhatsOnMyNet (self-signed)"), never from meta.json alone: a missing or stale meta.json (crash, restored folder)
//   must never let an uploaded certificate be replaced. Anything not provably generated here counts as uploaded.
// * ensure, installCustom and resetToSelfSigned run one after the other (the daily ensure() waits for OpenSSL for up
//   to 30 s - an upload finishing meanwhile must not be overwritten).
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import tls from 'node:tls';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { paths, config } from './config.js';
import { localInterfaces, isIPv4 } from './lib/net.js';
import { HttpError } from './lib/http.js';
import { log } from './lib/log.js';

const run = promisify(execFile);
const RENEW_DAYS = 30;
const SELF_SIGNED_DAYS = 825;
const AUTO_ORG = 'O=WhatsOnMyNet (self-signed)';
const DNS_NAME = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/i;

export function createTls(dir = paths.tlsDir) {
  const certFile = path.join(dir, 'cert.pem');
  const keyFile = path.join(dir, 'key.pem');
  const metaFile = path.join(dir, 'meta.json');

  const readMeta = () => { try { return JSON.parse(fs.readFileSync(metaFile, 'utf8')); } catch { return {}; } };
  let cached;            // describe() result; undefined = read again
  let queue = Promise.resolve();
  /** Runs fn after everything that changes the certificate before it has finished */
  const serial = (fn) => { const p = queue.then(fn, fn); queue = p.catch(() => {}); return p; };

  function writeFiles(certPem, keyPem, meta) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    // Write everything next to the files first (flushed to disk), then rename: never a half-written certificate, and
    // the window in which key and certificate do not fit together is as short as it gets. A crash inside that window
    // is finished by finishPendingWrite() at the next start.
    const files = [[keyFile, keyPem, 0o600], [certFile, certPem, 0o644], [metaFile, JSON.stringify(meta, null, 2), 0o644]];
    try {
      for (const [file, data, mode] of files) {
        const fd = fs.openSync(`${file}.tmp`, 'w', mode);
        try { fs.writeFileSync(fd, data); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
      }
      for (const [file] of files) fs.renameSync(`${file}.tmp`, file);
      try { const d = fs.openSync(dir, 'r'); try { fs.fsyncSync(d); } finally { fs.closeSync(d); } } catch { /* not on every platform */ }
    } finally { cached = undefined; }
  }

  /**
   * Keeps the current files (and leftovers of an interrupted write) as *.<time>.bak - an uploaded certificate is never
   * just thrown away. Each file on its own: a missing key must not stop the certificate from being kept.
   */
  function backup() {
    let stamp = new Date().toISOString().replace(/[:T]/g, '-').replace(/\..*$/, '');
    // two changes within one second: the earlier copy is not overwritten
    for (let i = 1; fs.existsSync(`${certFile}.${stamp}.bak`) || fs.existsSync(`${keyFile}.${stamp}.bak`); i++) stamp = `${stamp.replace(/_\d+$/, '')}_${i}`;
    for (const file of [certFile, keyFile, `${certFile}.tmp`, `${keyFile}.tmp`]) {
      try {
        fs.copyFileSync(file, `${file}.${stamp}.bak`);
        if (file.startsWith(keyFile)) fs.chmodSync(`${file}.${stamp}.bak`, 0o600);
      } catch { /* missing - or unreadable, which ensure() refuses before it gets here */ }
    }
    return stamp;
  }

  /** File content, null if it does not exist; a file that exists but cannot be read is an error (never replaced) */
  function readIfThere(file) {
    try { return fs.readFileSync(file, 'utf8'); } catch (e) {
      if (e.code === 'ENOENT') return null;
      throw new Error(`${file} exists but cannot be read (${e.code || e.message}) - the certificate is not replaced; fix the file (permissions) and start again`);
    }
  }

  /**
   * Throws unless cert is a certificate and key its private key. createSecureContext alone is not enough: it skips
   * an empty cert or key without a word (a file cut short by a crash or a partial restore would pass).
   */
  function checkPair(cert, key) {
    const leaf = splitPem(cert)[0];
    if (!leaf) throw new Error('no certificate in cert.pem');
    if (!String(key || '').trim()) throw new Error('key.pem is empty');
    if (!new crypto.X509Certificate(leaf).checkPrivateKey(crypto.createPrivateKey(key))) throw new Error('the key does not fit the certificate');
    tls.createSecureContext({ cert, key });
  }
  const fits = (cert, key) => {
    try { checkPair(cert, key); return true; } catch { return false; }
  };

  /** A crash between the renames of writeFiles(): finish it when the new certificate and key fit together */
  function finishPendingWrite() {
    const certTmp = readIfThere(`${certFile}.tmp`);
    const keyTmp = readIfThere(`${keyFile}.tmp`);
    if (certTmp === null && keyTmp === null) return;
    const cert = certTmp ?? readIfThere(certFile);
    const key = keyTmp ?? readIfThere(keyFile);
    if (cert === null || key === null || !fits(cert, key)) {
      log.warn('Unfinished certificate files (*.tmp) found that do not form a usable pair - left as they are');
      return;
    }
    for (const file of [keyFile, certFile, metaFile]) if (fs.existsSync(`${file}.tmp`)) fs.renameSync(`${file}.tmp`, file);
    cached = undefined;
    log.warn('An interrupted certificate change was finished');
  }

  /** Names for the self-signed certificate */
  function wantedNames() {
    const dns = new Set(['localhost']);
    const host = os.hostname();
    if (DNS_NAME.test(host)) dns.add(host.toLowerCase());
    const ips = new Set(['127.0.0.1']);
    if (config.baseUrl) {
      const h = new URL(config.baseUrl).hostname.toLowerCase();
      if (isIPv4(h)) ips.add(h); else if (DNS_NAME.test(h)) dns.add(h);
    }
    for (const i of localInterfaces()) if (!i.virtual) ips.add(i.address);
    return { dns: [...dns], ips: [...ips] };
  }

  async function generateSelfSigned(keepKey = null, write = writeFiles) {
    const { dns, ips } = wantedNames();
    const san = [...dns.map((d) => `DNS:${d}`), ...ips.map((i) => `IP:${i}`)].join(',');
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'womn-tls-'));
    try {
      const k = path.join(tmp, 'key.pem');
      const c = path.join(tmp, 'cert.pem');
      // Renewing: the same key again - the host scripts and scan agents pin the key, so they go on working
      if (keepKey) fs.writeFileSync(k, keepKey, { mode: 0o600 });
      const keyArgs = keepKey ? ['-key', k] : ['-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:prime256v1', '-keyout', k];
      await run('openssl', ['req', '-x509', ...keyArgs, '-nodes',
        '-out', c, '-days', String(SELF_SIGNED_DAYS),
        '-subj', `/CN=${(dns[1] || 'WhatsOnMyNet').slice(0, 60)}/O=WhatsOnMyNet (self-signed)`,
        '-addext', `subjectAltName=${san}`,
        '-addext', 'basicConstraints=critical,CA:FALSE',
        '-addext', 'keyUsage=critical,digitalSignature',
        '-addext', 'extendedKeyUsage=serverAuth'], { timeout: 30_000 });
      write(fs.readFileSync(c, 'utf8'), fs.readFileSync(k, 'utf8'), { source: 'self-signed', names: { dns, ips }, installedAt: new Date().toISOString() });
      log.info(`Self-signed certificate created for ${[...dns, ...ips].join(', ')}${write === writeFiles ? '' : ' (prepared, not in use yet)'}`);
    } catch (e) {
      if (e.code === 'ENOENT') throw new Error('OpenSSL is missing - it is needed to create the certificate.');
      throw new Error(`Could not create the certificate: ${e.stderr || e.message}`);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  }

  function current() {
    try {
      return { cert: fs.readFileSync(certFile, 'utf8'), key: fs.readFileSync(keyFile, 'utf8'), meta: readMeta() };
    } catch { return null; }
  }

  /** cert.pem exists and is not provably generated here (then it is kept as *.bak before it is replaced) */
  function certIsCustom() {
    try { return sourceOf(fs.readFileSync(certFile, 'utf8')) === 'custom'; } catch (e) { return e.code !== 'ENOENT'; }
  }

  /**
   * Creates or renews the self-signed certificate when needed. Returns true if it changed. A certificate or key file
   * that exists but cannot be read stops it (error) - it is never replaced.
   */
  const ensure = () => serial(async () => {
    cached = undefined; // the files may have been changed from outside (restore)
    let cert; let key;
    try {
      finishPendingWrite();
      cert = readIfThere(certFile);
      key = readIfThere(keyFile);
    } catch (e) { log.error(e.message); throw e; }
    if (cert !== null && key !== null) {
      const source = sourceOf(cert);
      try {
        const info = describePem(cert);
        checkPair(cert, key);
        const daysLeft = (Date.parse(info.validTo) - Date.now()) / 86400000;
        if (source === 'custom') {
          if (daysLeft < 0) log.warn('The uploaded certificate has expired - upload a new one under Settings → HTTPS.');
          return false;
        }
        // Self-signed: renew before it expires or when the base address names a host that is missing
        const want = wantedNames();
        const have = new Set(info.names);
        const missing = [...want.dns, ...want.ips].filter((n) => !have.has(n));
        if (daysLeft > RENEW_DAYS && !missing.length) return false;
        log.info(daysLeft <= RENEW_DAYS ? 'Self-signed certificate expires soon - renewing' : `Self-signed certificate is missing ${missing.join(', ')} - renewing`);
        try { await generateSelfSigned(key); return true; } catch (e) { log.warn(`Renewing with the same key failed (${e.message}) - a new key is made; host scripts and scan agents then need a new script / setting`); }
      } catch (e) {
        // Kept, not lost: an uploaded certificate that a newer OpenSSL refuses may still be wanted (or fixed), and a key
        // that does not fit the certificate may be the uploaded one
        const stamp = backup();
        log.error(`${source === 'custom' ? 'Uploaded certificate' : 'Certificate and key'} cannot be used (${e.message}) - falling back to a self-signed one; the old files are kept as *.${stamp}.bak`);
      }
    } else if (cert !== null || key !== null) {
      // Half a pair (partial restore): keep what is there unless it is provably a generated certificate
      const what = cert === null ? 'cert.pem is missing' : 'key.pem is missing';
      if (cert === null || sourceOf(cert) === 'custom') {
        const stamp = backup();
        log.error(`${what} - falling back to a self-signed certificate; the old files are kept as *.${stamp}.bak`);
      } else log.warn(`${what} - a new self-signed certificate is created`);
    }
    await generateSelfSigned();
    return true;
  });

  /**
   * Checks an uploaded certificate and installs it. Either PEM (certificate incl. chain + private key, key may be
   * encrypted with `passphrase`) or a PKCS#12 file (`pfx` as Buffer + `passphrase`).
   */
  const installCustom = (input) => serial(() => install(input));
  async function install(input) {
    const { chain, plainKey, leaf } = await parseUpload(input);
    // Replacing a certificate: keep it (the admin may want it back - a self-signed one too: scripts and agents set up
    // with its key only work with it)
    if (fs.existsSync(certFile)) backup();
    writeFiles(chain, plainKey, { source: 'custom', installedAt: new Date().toISOString() });
    log.info(`Own certificate installed: ${leaf.subject.replace(/\n/g, ', ')}`);
    return describe();
  }

  /**
   * Checks an upload like installCustom without installing it: does it keep the key of the current certificate? Host
   * scripts, scan agents and the standby trust that key - a new one means setting them up again (shown before the change).
   */
  async function checkCustom(input) {
    const { leaf } = await parseUpload(input);
    const cur = describe()?.x509;
    return { sameKey: !!cur && keyId(cur.publicKey) === keyId(leaf.publicKey) };
  }

  async function parseUpload({ certPem, keyPem, pfx, passphrase = '' }) {
    let cert = String(certPem || '');
    let key = String(keyPem || '');
    if (pfx && pfx.length) ({ cert, key } = await pfxToPem(pfx, passphrase));
    const certs = splitPem(cert);
    if (!certs.length) throw new HttpError(400, 'err.tlsNoCert');
    let privateKey;
    try {
      privateKey = crypto.createPrivateKey({ key, format: 'pem', passphrase: passphrase || undefined });
    } catch {
      throw new HttpError(400, 'err.tlsBadKey');
    }
    let parsed;
    try { parsed = certs.map((c) => new crypto.X509Certificate(c)); } catch { throw new HttpError(400, 'err.tlsNoCert'); }
    // The certificate that belongs to the key goes first, the chain after it (PKCS#12 files do not fix the order)
    const at = parsed.findIndex((c) => c.checkPrivateKey(privateKey));
    if (at < 0) throw new HttpError(400, 'err.tlsKeyMismatch');
    const leaf = parsed[at];
    if (Date.parse(leaf.validTo) < Date.now()) throw new HttpError(400, 'err.tlsExpired');
    const plainKey = privateKey.export({ type: 'pkcs8', format: 'pem' });
    const chain = [certs[at], ...certs.filter((_, i) => i !== at)].join('\n');
    try { tls.createSecureContext({ cert: chain, key: plainKey }); } catch (e) { throw new HttpError(400, 'err.tlsUnusable', e.message); }
    return { chain, plainKey, leaf };
  }

  const resetToSelfSigned = () => serial(async () => {
    // Replacing a certificate: keep it (the admin may want it back - a self-signed one too: scripts and agents set up
    // with its key only work with it)
    if (fs.existsSync(certFile)) backup();
    await generateSelfSigned();
    return describe();
  });

  /** What the certificate is; cached (HSTS asks on every request) and refreshed whenever the files are written */
  function describe() {
    if (cached !== undefined) return cached;
    const cur = current();
    if (!cur) return null; // not cached: the first ensure() creates the files
    try {
      cached = { ...describePem(cur.cert), source: sourceOf(cur.cert), installedAt: cur.meta.installedAt || null,
        chain: splitPem(cur.cert).length };
      // For the HSTS host check (https.js); not enumerable, so it never ends up in the JSON for the browser
      Object.defineProperty(cached, 'x509', { value: new crypto.X509Certificate(splitPem(cur.cert)[0]), enumerable: false });
    } catch { cached = { source: 'custom', error: true }; }
    return cached;
  }

  // ---- A prepared certificate (<dir>/next): its key is announced first to everything that trusts the current key
  // (machine scripts, Hyper-V/libvirt scripts, scan agents, the standby - they keep it as a second trusted key), then
  // it is switched to - nothing has to be set up again. Prepared, it is not used for HTTPS.
  const nextDir = path.join(dir, 'next');
  const nextCert = path.join(nextDir, 'cert.pem');
  const nextKey = path.join(nextDir, 'key.pem');
  const nextMeta = path.join(nextDir, 'meta.json');
  let stagedCache; // staged() result; undefined = read again

  function writeNext(certPem, keyPem, meta) {
    fs.mkdirSync(nextDir, { recursive: true, mode: 0o700 });
    for (const [file, data, mode] of [[nextKey, keyPem, 0o600], [nextCert, certPem, 0o644], [nextMeta, JSON.stringify({ ...meta, stagedAt: new Date().toISOString() }, null, 2), 0o644]]) {
      const fd = fs.openSync(`${file}.tmp`, 'w', mode);
      try { fs.writeFileSync(fd, data); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
      fs.renameSync(`${file}.tmp`, file);
    }
    stagedCache = undefined;
  }

  /** An uploaded certificate (checked like installCustom) or a new self-signed one ('self-signed') is prepared */
  const stage = (input) => serial(async () => {
    if (input === 'self-signed') await generateSelfSigned(null, writeNext);
    else {
      const { chain, plainKey, leaf } = await parseUpload(input);
      writeNext(chain, plainKey, { source: 'custom' });
      log.info(`Own certificate prepared (not in use yet): ${leaf.subject.replace(/\n/g, ', ')}`);
    }
    return staged();
  });

  /** The prepared certificate: what it is and its key (keyInfo), null if none */
  function staged() {
    if (stagedCache !== undefined) return stagedCache;
    let cert;
    try { cert = fs.readFileSync(nextCert, 'utf8'); } catch { stagedCache = null; return null; }
    try {
      let meta = {};
      try { meta = JSON.parse(fs.readFileSync(nextMeta, 'utf8')); } catch { /* without */ }
      const x = new crypto.X509Certificate(splitPem(cert)[0]);
      stagedCache = { ...describePem(cert), source: sourceOf(cert), stagedAt: meta.stagedAt || null, key: keyInfo(x.publicKey) };
    } catch { stagedCache = null; }
    return stagedCache;
  }

  /** Switch to the prepared certificate (checked again: key fits, not expired) */
  const commitStaged = () => serial(async () => {
    const cert = readIfThere(nextCert);
    const key = readIfThere(nextKey);
    if (cert === null || key === null) throw new HttpError(409, 'err.tlsNothingStaged');
    try { checkPair(cert, key); } catch (e) { throw new HttpError(400, 'err.tlsUnusable', e.message); }
    if (Date.parse(new crypto.X509Certificate(splitPem(cert)[0]).validTo) < Date.now()) throw new HttpError(400, 'err.tlsExpired');
    if (fs.existsSync(certFile)) backup();
    let meta = {};
    try { meta = JSON.parse(fs.readFileSync(nextMeta, 'utf8')); } catch { /* without */ }
    writeFiles(cert, key, { ...meta, stagedAt: undefined, installedAt: new Date().toISOString() });
    fs.rmSync(nextDir, { recursive: true, force: true });
    stagedCache = undefined;
    log.info('The prepared certificate is in use now');
    return describe();
  });

  const discardStaged = () => serial(async () => { fs.rmSync(nextDir, { recursive: true, force: true }); stagedCache = undefined; });

  /** The keys to trust: the one in use and, if there is one, the prepared one */
  function trustedKeys() {
    const out = [];
    const cur = describe()?.x509;
    if (cur) out.push(keyInfo(cur.publicKey));
    const next = staged();
    if (next && !out.some((k) => k.id === next.key.id)) out.push(next.key);
    return out;
  }

  return { ensure, current, installCustom, checkCustom, resetToSelfSigned, describe, stage, staged, commitStaged, discardStaged, trustedKeys };
}

/**
 * What a new machine script, Hyper-V or libvirt script trusts: always the key of the certificate in use (key: Windows,
 * spki: curl) - it stays when the self-signed certificate is renewed, and a new one is announced before (trust.js), so
 * no certificate authority has to be installed on the machines. The fingerprint (sha1) only for the self-signed one:
 * without it a Windows script also trusts what Windows trusts (an uploaded certificate of the company CA).
 */
export function scriptPin(t) {
  const pem = splitPem(t?.current()?.cert)[0];
  if (!pem) return {};
  const c = new crypto.X509Certificate(pem);
  const k = keyInfo(c.publicKey);
  return { ...(t.describe()?.source === 'custom' ? {} : { sha1: c.fingerprint.replace(/:/g, '') }), spki: k.pin, key: k.win };
}

/**
 * A public key in the forms the others compare: id (short, reported back), win (Windows scripts, keyPin), pin (curl
 * --pinnedpubkey, scan agents: SHA-256 of the SubjectPublicKeyInfo, base64), spki (failover: the same, base64url).
 */
export function keyInfo(publicKey) {
  const der = publicKey.export({ type: 'spki', format: 'der' });
  const h = crypto.createHash('sha256').update(der).digest();
  return { id: h.toString('hex').slice(0, 16), win: keyPin(publicKey), pin: h.toString('base64'), spki: h.toString('base64url') };
}

/**
 * 'self-signed' only for a certificate provably generated here (self-issued with the WhatsOnMyNet mark), 'custom' for
 * everything else - also for one that cannot be read (it is kept and backed up, never silently replaced).
 */
export function sourceOf(pem) {
  try {
    const c = new crypto.X509Certificate(splitPem(pem)[0] || pem);
    return c.subject === c.issuer && c.subject.split('\n').includes(AUTO_ORG) ? 'self-signed' : 'custom';
  } catch { return 'custom'; }
}

export function splitPem(text) {
  return String(text || '').match(/-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/g) || [];
}

export function describePem(pem) {
  const c = new crypto.X509Certificate(splitPem(pem)[0] || pem);
  const names = String(c.subjectAltName || '').split(',').map((s) => s.trim()).filter(Boolean)
    .map((s) => s.replace(/^DNS:/, '').replace(/^IP Address:/, ''));
  const cn = /CN=([^\n,]+)/.exec(c.subject)?.[1] || '';
  return {
    subject: cn || c.subject.replace(/\n/g, ', '),
    issuer: /CN=([^\n,]+)/.exec(c.issuer)?.[1] || c.issuer.replace(/\n/g, ', '),
    names,
    validFrom: new Date(c.validFrom).toISOString(),
    validTo: new Date(c.validTo).toISOString(),
    fingerprint: c.fingerprint256,
    selfSigned: c.subject === c.issuer,
  };
}

/** PKCS#12 → PEM with OpenSSL (also older files with legacy encryption). The password goes via the environment. */
async function pfxToPem(pfx, passphrase) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'womn-pfx-'));
  const file = path.join(tmp, 'upload.pfx');
  fs.writeFileSync(file, pfx, { mode: 0o600 });
  const env = { ...process.env, WOMN_PFX_PASS: String(passphrase || '') };
  const opts = { env, timeout: 30_000, maxBuffer: 4 * 1024 * 1024 };
  const conv = async (what, legacy) => {
    const args = ['pkcs12', '-in', file, '-passin', 'env:WOMN_PFX_PASS', ...(what === 'cert' ? ['-nokeys'] : ['-nocerts', '-nodes'])];
    if (legacy) args.push('-legacy');
    return (await run('openssl', args, opts)).stdout;
  };
  try {
    let cert; let key;
    try { cert = await conv('cert'); key = await conv('key'); } catch {
      cert = await conv('cert', true); key = await conv('key', true);
    }
    // Leaf first: OpenSSL lists the certificate with the key ("localKeyID") - the order is kept as delivered
    return { cert: splitPem(cert).join('\n'), key: (key.match(/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]+?-----END [A-Z ]*PRIVATE KEY-----/) || [''])[0] };
  } catch {
    throw new HttpError(400, 'err.tlsBadPfx');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

/** The public key (SubjectPublicKeyInfo) as text - to tell whether two certificates share their key */
const keyId = (publicKey) => publicKey.export({ type: 'spki', format: 'der' }).toString('base64');

/**
 * A public key as Windows reads it (X509Certificate.GetPublicKeyString(): for EC the point 04|x|y, for RSA the
 * PKCS#1 key), in hex. The Windows scripts compare it as it is - no hash, so they need no cryptography class of their
 * own - and it stays the same when the self-signed certificate is renewed with the same key.
 */
export function keyPin(publicKey) {
  let raw;
  if (publicKey.asymmetricKeyType === 'ec') {
    const j = publicKey.export({ format: 'jwk' });
    raw = Buffer.concat([Buffer.from([4]), Buffer.from(j.x, 'base64url'), Buffer.from(j.y, 'base64url')]);
  } else if (publicKey.asymmetricKeyType === 'rsa') {
    raw = publicKey.export({ type: 'pkcs1', format: 'der' });
  } else return '';
  return raw.toString('hex').toUpperCase();
}
