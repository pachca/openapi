#!/usr/bin/env node
//
// Removes from a package's dist the declarations (.d.ts) that no entry point
// of its `exports` reaches. tsc writes one for every module, CLI and internals
// included, and their JSDoc is written for whoever edits the package: an author
// of an app and their agent read only what the public types lead to. The
// JavaScript stays, it is what runs.
//
// Run in the package folder after tsc: node ../../scripts/prune-declarations.mjs

import { existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const entries = Object.values(pkg.exports ?? {})
  .map((target) => (typeof target === 'object' ? target.types : undefined))
  .filter(Boolean)
  .map((file) => path.resolve(file));

// Relative imports of a declaration: `from "./x.js"`, `import "./x.js"`, `import("./x.js")`,
// `/// <reference path="./x.d.ts" />`.
const relative = /(?:\bfrom\s*|\bimport\s*\(?\s*|<reference\s+path=)["'](\.{1,2}\/[^"']+)["']/g;
const declarationOf = (from, spec) => {
  const target = path.resolve(path.dirname(from), spec);
  if (target.endsWith('.d.ts')) return target;
  return target.replace(/\.(js|mjs|cjs)$/, '') + '.d.ts';
};

const reached = new Set();
const queue = [...entries];
while (queue.length) {
  const file = queue.pop();
  if (reached.has(file)) continue;
  if (!existsSync(file)) throw new Error(`${path.relative('.', file)}: declaration of an entry point or its import is missing`);
  reached.add(file);
  // JSDoc may show an import in an example: only code counts.
  const code = readFileSync(file, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/(?!\/\s*<reference).*$/gm, '');
  for (const [, spec] of code.matchAll(relative)) queue.push(declarationOf(file, spec));
}

const removed = [];
const walk = (dir) => {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (entry.name.endsWith('.d.ts') && !reached.has(full)) {
      rmSync(full);
      removed.push(full);
    }
  }
};
walk(path.resolve('dist'));
console.log(`prune-declarations: ${reached.size} kept, ${removed.length} removed`);
