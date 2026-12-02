#!/usr/bin/env node
//
// Installs the packages of apps from the tarballs that go to npm, as an author
// gets them, and checks that a new app works: create-app from its tarball
// makes the app, its dependencies come from the app-sdk and app-react
// tarballs, then `pachca-app check` and `pachca-app build` pass. Then the same
// for an app from a ready example (`--from vacations`), which also passes
// `pachca-app preview --shots` with a browser on the machine: create-app ships
// dist/examples and app-sdk ships dist/preview. Neither app gets a browser
// package (playwright, puppeteer) in node_modules, and `--list` names every
// example of packages/create-app/examples.json in its order.
//
// The tests of the packages run in the workspace, where `workspace:*` links
// them to each other: a file left out of `files`, or a `workspace:*` that went
// to npm unchanged, passes them and breaks every install. apps.yml runs this
// between `npm pack` and `npm publish`, and a published version cannot be
// replaced.
//
// Usage: node scripts/apps-pack-test.mjs <dir with the three tarballs>

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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
const pachcaApp = (cwd, ...args) => {
  console.error(`apps-pack-test: ${path.basename(cwd)}: pachca-app ${args.join(' ')}`);
  execFileSync('npx', ['--no-install', 'pachca-app', ...args], { cwd, stdio: 'inherit' });
};

/** Browser packages must never reach an app: preview uses the browser already on the machine. */
const BROWSER_PACKAGES = ['playwright', 'playwright-core', 'puppeteer', 'puppeteer-core'];
function browserPackages(modules, found = []) {
  if (!existsSync(modules)) return found;
  for (const name of readdirSync(modules)) {
    const at = path.join(modules, name);
    if (name.startsWith('@')) {
      for (const scoped of readdirSync(at)) browserPackages(path.join(at, scoped, 'node_modules'), found);
      continue;
    }
    if (BROWSER_PACKAGES.includes(name)) found.push(at);
    browserPackages(path.join(at, 'node_modules'), found);
  }
  return found;
}

const examples = JSON.parse(
  readFileSync(new URL('../packages/create-app/examples.json', import.meta.url), 'utf8'),
).map((e) => e.name);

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
  const install = (d) => npm(d, 'install', tarball('app-sdk'), tarball('app-react'));
  const app = await create(path.join(work, 'app'), { name: 'Проверка установки', install });
  for (const cmd of ['check', 'build']) pachcaApp(app, cmd);
  console.error('apps-pack-test: the tarballs install, and a new app passes check and build');

  const vacations = await create(path.join(work, 'vacations'), { from: 'vacations', install });
  for (const cmd of ['check', 'build']) pachcaApp(vacations, cmd);
  pachcaApp(vacations, 'preview', '--shots', '--view', 'panel,phone');
  console.error('apps-pack-test: an app from the example vacations passes check, build and preview --shots');

  const browsers = [app, vacations].flatMap((d) => browserPackages(path.join(d, 'node_modules')));
  if (browsers.length) throw new Error(`a browser package was installed into a new app: ${browsers.join(', ')}`);

  const listed = execFileSync(process.execPath, [path.join(tool, 'node_modules/@pachca/create-app/dist/bin.js'), '--list'], {
    encoding: 'utf8',
  })
    .trim()
    .split('\n')
    .map((line) => line.split(/\s/)[0]);
  if (listed.join() !== examples.join()) {
    throw new Error(`create --list printed ${listed.join(', ')}, examples.json has ${examples.join(', ')}`);
  }
  console.error(`apps-pack-test: create --list names ${listed.join(', ')}`);
} finally {
  rmSync(work, { recursive: true, force: true });
}
