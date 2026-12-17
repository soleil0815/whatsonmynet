// A release builds on the newest base image of its Node line, as the security update does - with the digest of the
// Dockerfile 0.66.1 got the old busybox (1.37.0-r32) while 0.66.0-s1 already had the fixed one, and the scan stopped it.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const ci = fs.readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8');
const job = (name) => { const m = new RegExp(`\\n  ${name}:\\n([\\s\\S]*?)(?=\\n  [a-z-]+:\\n|$)`).exec(ci); assert.ok(m, name); return m[1]; };

test('release: the newest digest of the same Node line, read once, set before the build of both architectures', () => {
  const check = job('release-check');
  assert.match(check, /base: \$\{\{ steps\.base\.outputs\.base \}\}/);
  assert.match(check, /id: base[\s\S]*docker buildx imagetools inspect "\$ref"/);
  // the line of the Dockerfile (never a new Node version)
  assert.match(check, /s\/\^FROM \\\(node:\[\^@ \]\*\\\)@sha256/);
  const build = job('release-build');
  const set = build.indexOf('needs.release-check.outputs.base');
  const run = build.indexOf('name: Build and push candidate');
  assert.ok(set > 0 && set < run, 'set before the build');
  assert.match(build, /sed -i "s#\$ref@sha256:\[0-9a-f\]\*#\$BASE#g" Dockerfile/);
  assert.match(build, /grep -q "\$BASE" Dockerfile \|\| \{ echo "::error::Base image not set"; exit 1; \}/);
});
