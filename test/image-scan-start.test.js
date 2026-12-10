// Daily image scan: a fixable HIGH/CRITICAL finding in latest starts the security update (owner's decision 2026-12-10)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const yml = fs.readFileSync(path.join(root, '.github/workflows/image-scan.yml'), 'utf8');

test('image scan: a fixable finding starts the security update from its own small job', () => {
  const i = yml.indexOf('\n  start-security-update:\n');
  assert.ok(i > 0, 'job start-security-update');
  const scan = yml.slice(yml.indexOf('\n  scan:\n'), i);
  const start = yml.slice(i);
  assert.match(scan, /fixable: \$\{\{ steps\.fixable\.outputs\.fixable \}\}/);
  assert.doesNotMatch(scan, /\n {6}actions: write/, 'the scanner cannot start workflows');
  assert.match(start, /if: needs\.scan\.outputs\.fixable == 'true' && github\.event_name == 'schedule' && github\.ref == 'refs\/heads\/main'/);
  assert.match(start, /permissions:\n {6}actions: write\n {4}steps:/, 'only actions: write');
  assert.match(start, /actions\/workflows\/security-update\.yml\/dispatches" -f ref=main/);
  assert.doesNotMatch(start, /checkout|trivy|docker/, 'no foreign code or data in the job that can start workflows');
  const scanScript = fs.readFileSync(path.join(root, '.github/scripts/trivy-scan.sh'), 'utf8');
  assert.match(scanScript, /--ignore-unfixed/, 'the reports only hold fixable findings');
});

let hasJq = true;
try { execFileSync('jq', ['--version']); } catch { hasJq = false; }

test('image scan: the fixable check counts both reports', { skip: !hasJq && 'jq missing' }, () => {
  const expr = yml.match(/jq -s '([^']+)' trivy-amd64\.json trivy-arm64\.json/)[1];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'womn-fix-'));
  const count = (a, b) => {
    fs.writeFileSync(path.join(dir, 'a.json'), JSON.stringify(a));
    fs.writeFileSync(path.join(dir, 'b.json'), JSON.stringify(b));
    return execFileSync('jq', ['-s', expr, path.join(dir, 'a.json'), path.join(dir, 'b.json')], { encoding: 'utf8' }).trim();
  };
  const v = { VulnerabilityID: 'CVE-9', PkgName: 'musl', InstalledVersion: '1.0', FixedVersion: '1.1', Severity: 'HIGH' };
  assert.equal(count({ Results: [{ Target: 'alpine' }] }, { Results: [] }), '0');
  assert.equal(count({ Results: [] }, { Results: [{ Target: 'alpine', Vulnerabilities: [v] }] }), '1');
  fs.rmSync(dir, { recursive: true, force: true });
});
