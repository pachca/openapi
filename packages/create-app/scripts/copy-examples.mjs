#!/usr/bin/env node
//
// Copies the ready apps of examples.json from packages/app-tests/apps into
// dist/examples/<name>, which `npm create @pachca/app -- --from <name>` takes
// whole, and writes dist/examples/index.json: the name, the <title> of its
// index.html and the description of its manifest.ts, for `--list`. The titles
// and descriptions live only in the apps, so the list never repeats them.
//
// Every edit to one of these apps changes what @pachca/create-app ships: the
// apps product in scripts/lib/products.mjs and the inputs of
// @pachca/create-app#build in turbo.json take their folders from the same list.
//
// Usage (the package build runs it after tsc): node scripts/copy-examples.mjs

import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const pkg = fileURLToPath(new URL('..', import.meta.url));
const repo = path.join(pkg, '..', '..');
const apps = path.join(pkg, '..', 'app-tests', 'apps');
const out = path.join(pkg, 'dist', 'examples');

/** What an app folder holds besides its code: generated, built, shot or installed. */
const SKIP = new Set(['_generated', 'dist', '.preview', 'node_modules']);
/** Files the new app gets from create and the template, never from the example. */
const REFUSED = new Set(['package.json', 'AGENTS.md', '.gitignore']);
const REQUIRED = ['index.html', 'manifest.ts', 'schema.ts', 'preview.ts'];

const list = JSON.parse(readFileSync(path.join(pkg, 'examples.json'), 'utf8'));
const problems = [];
const fail = (msg) => problems.push(msg);

/** Files of an example relative to its folder, without the SKIP folders and dotfiles; refused names are reported. */
function files(dir, rel = '') {
  const found = [];
  for (const f of readdirSync(path.join(dir, rel)).sort()) {
    const p = rel ? `${rel}/${f}` : f;
    const at = path.relative(repo, path.join(dir, p));
    if (REFUSED.has(f)) fail(`${at}: a new app gets ${f} from create and the template, not from the example`);
    if (f.startsWith('.env')) fail(`${at}: an example ships without .env files, they stay with their author`);
    if (SKIP.has(f) || f.startsWith('.')) continue;
    if (statSync(path.join(dir, p)).isDirectory()) found.push(...files(dir, p));
    else found.push(p);
  }
  return found;
}

const decodeHtml = (s) =>
  s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&(lt|gt|quot|apos|amp);/g, (_, e) => ({ lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' })[e]);

const seen = new Set();
const index = [];
const copies = [];
for (const { name, dir } of list) {
  if (typeof name !== 'string' || !/^[a-z][a-z0-9-]*$/.test(name)) {
    fail(`examples.json: name ${JSON.stringify(name)} is not [a-z][a-z0-9-]*`);
    continue;
  }
  if (seen.has(name)) fail(`examples.json: ${name} is listed twice`);
  seen.add(name);
  const src = path.join(apps, String(dir));
  if (typeof dir !== 'string' || !existsSync(src) || !statSync(src).isDirectory()) {
    fail(`examples.json: ${name}: no folder packages/app-tests/apps/${dir}`);
    continue;
  }
  const at = `packages/app-tests/apps/${dir}`;
  const all = files(src);
  for (const f of REQUIRED) if (!all.includes(f)) fail(`${at}: no ${f}, every example needs it`);
  const title = existsSync(path.join(src, 'index.html'))
    ? readFileSync(path.join(src, 'index.html'), 'utf8').match(/<title>([^<]*)<\/title>/i)?.[1]?.trim()
    : undefined;
  const raw = existsSync(path.join(src, 'manifest.ts'))
    ? readFileSync(path.join(src, 'manifest.ts'), 'utf8').match(/description:\s*"((?:[^"\\]|\\.)*)"/)?.[1]
    : undefined;
  if (!title) fail(`${at}/index.html: no <title>, --list shows it`);
  if (raw === undefined) fail(`${at}/manifest.ts: no description: "…", --list shows it`);
  index.push({ name, title: title && decodeHtml(title), description: raw === undefined ? undefined : JSON.parse(`"${raw}"`) });
  copies.push({ src, dst: path.join(out, name), all });
}

if (problems.length) {
  console.error(`copy-examples: the examples cannot ship in @pachca/create-app:\n${problems.map((p) => `  ${p}`).join('\n')}`);
  process.exit(1);
}

rmSync(out, { recursive: true, force: true });
for (const { src, dst, all } of copies) {
  for (const f of all) {
    mkdirSync(path.dirname(path.join(dst, f)), { recursive: true });
    copyFileSync(path.join(src, f), path.join(dst, f));
  }
}
writeFileSync(path.join(out, 'index.json'), `${JSON.stringify(index, null, 2)}\n`);
console.error(`copy-examples: ${index.map((e) => e.name).join(', ')} → dist/examples`);
