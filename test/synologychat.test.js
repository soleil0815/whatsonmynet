// Synology Chat as a channel: the form field, errors behind "200 OK", messages one after the other, the certificate.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { startApp, tmp } from './helpers.js';
import { WEBHOOK_URL, tidyUrl, chatText } from '../src/monitor/synologychat.js';

const ssl = (...a) => execFileSync('openssl', a, { stdio: 'ignore', cwd: tmp });
const read = (f) => fs.readFileSync(path.join(tmp, f));
function selfSigned(name, ip = '') {
  ssl('req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', `${name}.key`, '-out', `${name}.crt`, '-days', '30', '-subj', `/CN=${name}`, ...(ip ? ['-addext', `subjectAltName=IP:${ip}`] : []));
  return { key: read(`${name}.key`), cert: read(`${name}.crt`) };
}
/** A certificate of an own CA for 127.0.0.1, sent with the CA */
function ofCa(ca, name) {
  ssl('req', '-newkey', 'rsa:2048', '-nodes', '-keyout', `${name}.key`, '-out', `${name}.csr`, '-subj', `/CN=${name}`);
  fs.writeFileSync(path.join(tmp, `${name}.ext`), 'subjectAltName=IP:127.0.0.1\n');
  ssl('x509', '-req', '-in', `${name}.csr`, '-CA', `${ca}.crt`, '-CAkey', `${ca}.key`, '-CAcreateserial', '-days', '30', '-extfile', `${name}.ext`, '-out', `${name}.crt`);
  return { key: read(`${name}.key`), cert: Buffer.concat([read(`${name}.crt`), read(`${ca}.crt`)]) };
}
const chat = { got: [], answers: [] };
const handler = (req, res) => {
  let b = '';
  req.on('data', (c) => { b += c; });
  req.on('end', () => {
    chat.got.push({ url: req.url, type: req.headers['content-type'], body: b, at: Date.now() });
    res.end(chat.answers.shift() ?? '{"success":true}');
  });
};
const listen = async (cert, port = 0) => { const s = cert ? https.createServer(cert, handler) : http.createServer(handler); await new Promise((r) => s.listen(port, '127.0.0.1', r)); return s; };
const servers = [];
const start = async (cert, port) => { const s = await listen(cert, port); servers.push(s); return s; };
const stop = (s) => new Promise((r) => { s.closeAllConnections?.(); s.close(r); });
const address = (s, scheme = 'https') => `${scheme}://127.0.0.1:${s.address().port}/webapi/entry.cgi?api=SYNO.Chat.External&method=incoming&version=2&token="AbCdEf123456"`;

const app = await startApp();
const { call, ctx } = app;
test.after(async () => { for (const s of servers) if (s.listening) await stop(s); app.close(); });
assert.equal((await call('POST', '/api/setup', { username: 'testadmin', password: 'Sicher-Passwort-1', code: 'setup-123' })).status, 200);
const add = (url, more = {}) => call('POST', '/api/channels', { name: 'Chat', type: 'synologychat', is_default: false, config: { url }, ...more });
const send = (id) => call('POST', `/api/channels/${id}/test`);
const payload = (g) => JSON.parse(new URLSearchParams(g.body).get('payload'));

test('the address: incoming webhooks only; quotes around the token as Chat shows them', () => {
  const ok = 'https://nas.firma.local/webapi/entry.cgi?api=SYNO.Chat.External&method=incoming&version=2&token="AbCdEf123456"';
  assert.ok(WEBHOOK_URL.test(tidyUrl(ok)));
  assert.equal(tidyUrl(ok).includes('"'), false);
  for (const bad of ['https://nas.firma.local/', ok.replace('incoming', 'chatbot'), ok.replace(/token=.*/, ''), ok.replace('https://', 'https://a:b@'), ok.replace('SYNO.Chat.External', 'SYNO.API.Auth'), 'ftp://x']) assert.equal(WEBHOOK_URL.test(tidyUrl(bad)), false, bad);
});

test('the message: a form field with JSON; no links out of an alarm text', async () => {
  const s = await start(null);
  const r = await add(address(s, 'http'));
  assert.equal(r.status, 201, JSON.stringify(r.data));
  assert.deepEqual(r.data.config, { url: { set: true } });
  assert.equal((await send(r.data.id)).status, 200);
  assert.equal(chat.got[0].type, 'application/x-www-form-urlencoded');
  assert.match(payload(chat.got[0]).text, /WhatsOnMyNet/);
  chat.got.length = 0;
  await ctx.channels.notifyIds([r.data.id], { kind: 'down', monitor: { id: 1, name: 'A&B = 100 % + ä', target: 'x' }, message: 'x <https://boese.example|hier>', at: new Date().toISOString() });
  const { text } = payload(chat.got[0]);
  assert.ok(text.includes('A&B = 100 % + ä'));
  assert.equal(/[<>]/.test(text), false);
  assert.equal(chatText('x'.repeat(9000)).length, 4000);
});

test('"200 OK" with an error is an error - without the token in it; a page is none of Chat', async () => {
  const s = await start(null);
  const { id } = (await add(address(s, 'http'))).data;
  chat.answers = ['{"success":false,"error":{"code":404,"errors":"invalid token"}}'];
  let r = await send(id);
  assert.equal(r.status, 502);
  assert.match(JSON.stringify(r.data), /invalid token/);
  chat.answers = ['<html>Anmeldung</html>'];
  r = await send(id);
  assert.equal(r.status, 502);
  assert.equal(JSON.stringify(r.data).includes('AbCdEf123456'), false);
});

test('several at once: one after the other, a "too fast" is tried again', async () => {
  const s = await start(null);
  const { id } = (await add(address(s, 'http'))).data;
  chat.got.length = 0; chat.answers = ['{"success":true}', '{"success":false,"error":{"code":411,"errors":"create post too fast"}}'];
  const ev = (n) => ({ kind: 'up', monitor: { id: n, name: `M${n}`, target: 'x' }, message: 'ok' });
  const all = await Promise.all([1, 2, 3].map((n) => ctx.channels.notifyIds([id], ev(n))));
  assert.deepEqual(all, [['Chat'], ['Chat'], ['Chat']]);
  assert.deepEqual(chat.got.map((g) => payload(g).text.match(/M\d/g).join()), ['M1', 'M2,M3', 'M2,M3']);
  assert.ok(chat.got[1].at - chat.got[0].at >= 550);
});

test('a big outage: 200 alarms at once arrive completely within seconds; a dead NAS holds none of them up', async () => {
  const s = await start(null); const url = address(s, 'http');
  const { id } = (await add(url)).data;
  chat.got.length = 0;
  const burst = () => Promise.all(Array.from({ length: 200 }, (_, n) => ctx.channels.notifyIds([id], { kind: 'down', monitor: { id: n, name: `Dienst-${n};`, target: '10.0.10.1' }, message: 'timeout' })));
  let t = Date.now();
  assert.ok((await burst()).every((r) => r[0] === 'Chat'));
  assert.ok(Date.now() - t < 20000, `${Date.now() - t} ms`);
  const all = chat.got.map((g) => payload(g).text);
  assert.ok(all.every((x) => x.length <= 4000));
  assert.ok(all.length < 30, `${all.length} messages`);
  for (let n = 0; n < 200; n++) assert.ok(all.some((x) => x.includes(`Dienst-${n};`)), String(n));
  await stop(s); // accepts the connection, never answers
  const mute = http.createServer(() => {}); await new Promise((r) => mute.listen(Number(new URL(url).port), '127.0.0.1', r)); servers.push(mute);
  t = Date.now();
  assert.ok((await burst()).every((r) => r.length === 0));
  assert.ok(Date.now() - t < 30000, `${Date.now() - t} ms`);
});

test('a self-signed certificate: kept when entered, nothing goes to another one until the address is entered again', async () => {
  let s = await start(selfSigned('nas-a'));
  const { port } = s.address(); const url = address(s);
  const { id } = (await add(url)).data;
  assert.equal((await send(id)).status, 200);
  await stop(s); s = await start(selfSigned('nas-b'), port);
  chat.got.length = 0;
  const r = await send(id);
  assert.equal(r.status, 502);
  assert.match(JSON.stringify(r.data), /certificate/);
  assert.equal(chat.got.length, 0);
  // only the name changed: the kept certificate stays
  assert.equal((await call('PUT', `/api/channels/${id}`, { name: 'Chat 2', config: { url: '' } })).status, 200);
  assert.equal((await send(id)).status, 502);
  assert.equal((await call('PUT', `/api/channels/${id}`, { name: 'Chat 2', config: { url } })).status, 200);
  assert.equal((await send(id)).status, 200);
});

test('a certificate of an own CA: a renewed one of the same CA is fine, one of another CA is not', async () => {
  selfSigned('ca-1'); selfSigned('ca-2');
  let s = await start(ofCa('ca-1', 'nas-1'));
  const { port } = s.address();
  const { id } = (await add(address(s))).data;
  assert.equal((await send(id)).status, 200);
  await stop(s); s = await start(ofCa('ca-1', 'nas-1-neu'), port);
  assert.equal((await send(id)).status, 200, 'renewed');
  await stop(s); s = await start(ofCa('ca-2', 'nas-2'), port);
  assert.equal((await send(id)).status, 502);
});

test('refused when entered: wrong address, nobody there', async () => {
  let r = await add('https://nas.firma.local/');
  assert.equal(r.status, 400);
  assert.equal(r.data.error.field, 'url');
  const s = await start(null); const url = address(s); await stop(s);
  r = await add(url);
  assert.equal(r.status, 502);
  assert.equal(JSON.stringify(r.data).includes('AbCdEf123456'), false);
  assert.equal((await call('GET', '/api/channels')).data.some((c) => JSON.stringify(c).includes('AbCdEf')), false);
});
