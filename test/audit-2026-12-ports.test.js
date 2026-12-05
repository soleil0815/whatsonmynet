// Code audit 2026-12, port load: ports kept over one missed poll of a NAS must neither read 0 % nor make the next poll
// show twice the real load (their counters are one interval older than their time stamp).
import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.js';
import { portRates } from '../src/snmpdevices.js';

const GB = 1e9 / 8;
const port = (inOctets, extra = {}) => ({ ifIndex: 1, name: 'eth0', status: 'up', speed: 1000, inOctets, outOctets: 0, inErrors: 0, ...extra });
// a steady 500 Mbit/s for 15 minutes between polls
const per15 = 0.5 * GB * 900;

test('a kept port gives no value, and the poll after it does not count two intervals as one', () => {
  const t = (m) => new Date(Date.UTC(2026, 11, 1, 10, m)).toISOString();
  const p0 = { uptime: 1000, ports: [port(0)] };
  const p1 = { uptime: 91000, ports: [port(per15)] };
  portRates(p0, t(0), p1, t(15));
  assert.equal(p1.ports[0].loadPct, 50, 'normal poll');
  // the ports did not answer at 10:30: the last ones are kept (as snmpdevices.js does it)
  const p2 = { uptime: 181000, ports: p1.ports.map((x) => ({ ...x, kept: true, inBps: undefined, outBps: undefined, inPct: undefined, outPct: undefined, loadPct: undefined, newErrors: undefined })) };
  portRates(p1, t(15), p2, t(30));
  assert.equal(p2.ports[0].loadPct, undefined, 'kept port: no value instead of 0 %');
  // 10:45: counters have moved for two intervals since the kept copy's values
  const p3 = { uptime: 271000, ports: [port(per15 * 3)] };
  portRates(p2, t(30), p3, t(45));
  assert.notEqual(p3.ports[0].loadPct, 100, 'not twice the real load');
  assert.equal(p3.ports[0].loadPct, undefined, 'no value against a kept base');
});
