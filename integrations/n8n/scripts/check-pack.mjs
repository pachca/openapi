#!/usr/bin/env node
// Checks what `npm publish` would ship, after the node is generated and built.
//
// The generated node (nodes/Pachca/V2/**, SharedRouter.ts, Pachca.node.ts,
// PachcaTrigger.node.ts, the codex *.node.json files and
// credentials/PachcaApi.credentials.ts) is not in git: CI writes it from the
// spec right before the build, and the package is built from that output. No
// committed copy is left to compare it with, so this script checks the package
// itself: the generated entry points exist, every node and credentials source
// file has its compiled file in the package, every codex file and icon is
// copied, and the paths package.json gives n8n are all there.
//
// Usage (from integrations/n8n, after the build): node scripts/check-pack.mjs

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Written by scripts/generate-n8n.ts. Missing ones mean the generator did not run
// or stopped early.
const GENERATED = [
  'nodes/Pachca/Pachca.node.ts',
  'nodes/Pachca/PachcaTrigger.node.ts',
  'nodes/Pachca/SharedRouter.ts',
  'nodes/Pachca/Pachca.node.json',
  'nodes/Pachca/PachcaTrigger.node.json',
  'nodes/Pachca/V2/PachcaV2.node.ts',
  'credentials/PachcaApi.credentials.ts',
];

function walk(dir) {
  const abs = path.join(ROOT, dir);
  if (!fs.existsSync(abs)) return [];
  return fs.readdirSync(abs, { withFileTypes: true }).flatMap((e) => {
    const rel = `${dir}/${e.name}`;
    return e.isDirectory() ? walk(rel) : [rel];
  });
}

const errors = [];

for (const f of GENERATED) {
  if (!fs.existsSync(path.join(ROOT, f))) errors.push(`${f} is missing: run the generator first`);
}
const descriptions = walk('nodes/Pachca/V2').filter((f) => f.endsWith('Description.ts'));
if (descriptions.length === 0)
  errors.push('nodes/Pachca/V2 has no *Description.ts: run the generator first');

const out = execFileSync('npm', ['pack', '--dry-run', '--json', '--ignore-scripts'], {
  cwd: ROOT,
  encoding: 'utf8',
  stdio: ['ignore', 'pipe', 'inherit'],
});
const [pack] = JSON.parse(out);
const files = new Set(pack.files.map((f) => f.path));

const expected = new Set();
const sources = [...walk('nodes'), ...walk('credentials'), ...walk('icons')];
for (const f of sources) {
  if (f.endsWith('.ts') && !f.endsWith('.d.ts')) expected.add(`dist/${f.replace(/\.ts$/, '.js')}`);
  else if (/\.(node\.json|svg|png)$/.test(f)) expected.add(`dist/${f}`);
}
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
for (const f of [...pkg.n8n.nodes, ...pkg.n8n.credentials]) expected.add(f);

const missing = [...expected].filter((f) => !files.has(f)).sort();
if (missing.length) {
  errors.push(
    `the package lacks ${missing.length} file(s) of the build:\n` +
      missing.map((f) => `  ${f}`).join('\n') +
      '\n  Build the node first (bun run tsc and the icon copy, or `npx turbo build --filter=n8n-nodes-pachca`).'
  );
}

if (errors.length) {
  console.error(`✗ ${pack.name}@${pack.version}:\n- ${errors.join('\n- ')}`);
  process.exit(1);
}
console.log(
  `✓ ${pack.name}@${pack.version}: ${pack.entryCount} files, ${descriptions.length} V2 resources, ` +
    `every node, credentials, codex and icon file of the build is in the package`
);
