#!/usr/bin/env node
//
// Installs the packages of apps from the tarballs that go to npm, as an author
// gets them, and checks that a new app works: create-app from its tarball
// makes the app, its dependencies come from the app-sdk and app-react
// tarballs, then `pachca-app check` and `pachca-app build` pass.
//
// The tests of the packages run in the workspace, where `workspace:*` links
// them to each other: a file left out of `files`, or a `workspace:*` that went
// to npm unchanged, passes them and breaks every install. apps.yml runs this
// between `npm pack` and `npm publish`, and a published version cannot be
// replaced.
//
// Usage: node scripts/apps-pack-test.mjs <dir with the three tarballs>

import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const dir = process.argv[2] && path.resolve(process.argv[2]);
if (!dir) {
  console.error('Usage: node scripts/apps-pack-test.mjs <dir with the three tarballs>');
  process.exit(2);
}
const tarball = (pkg) => {
  const found = readdirSync(dir).filter((f) => f.startsWith(`pachca-${pkg}-`) && f.endsWith('.tgz'));
  if (found.length !== 1) throw new Error(`${dir}: expected one pachca-${pkg}-*.tgz, found ${found.length}`);
  return path.join(dir, found[0]);
};
const npm = (cwd, ...args) =>
  execFileSync('npm', [...args, '--no-audit', '--no-fund', '--loglevel=error'], { cwd, stdio: 'inherit' });

const work = mkdtempSync(path.join(tmpdir(), 'apps-pack-'));
try {
  const tool = path.join(work, 'tool');
  mkdirSync(tool);
  writeFileSync(path.join(tool, 'package.json'), '{"private":true}\n');
  npm(tool, 'install', tarball('create-app'));
  const { create } = await import(
    pathToFileURL(path.join(tool, 'node_modules/@pachca/create-app/dist/create.js')).href
  );

  // create-app pins app-sdk and app-react to its own version; npm installs them
  // from the tarballs instead of the registry, which does not have them yet.
  const app = await create(path.join(work, 'app'), {
    name: 'Проверка установки',
    install: (d) => npm(d, 'install', tarball('app-sdk'), tarball('app-react')),
  });
  for (const cmd of ['check', 'build']) {
    console.error(`apps-pack-test: pachca-app ${cmd}`);
    execFileSync('npx', ['--no-install', 'pachca-app', cmd], { cwd: app, stdio: 'inherit' });
  }
  console.error('apps-pack-test: the tarballs install, and a new app passes check and build');
} finally {
  rmSync(work, { recursive: true, force: true });
}
