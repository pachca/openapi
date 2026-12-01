#!/usr/bin/env node
//
// Writes a release number into the packages of apps: `version` and every
// `workspace:*` dependency (npm does not rewrite it), so app-react and the
// apps create-app makes take the SDK of their own release. apps.yml runs it
// before packing, the platform (pachca-ai-workspace, scripts/sdk.mjs) on its
// copies of app-sdk and app-react: both ship the same package.json.
//
// Usage: node scripts/apps-version.mjs <version> [<package-dir>...]
//   <version>      the release number; `--declared` takes the top `apps` entry of
//                  releases.json, 0.0.0 when there is none (a task branch)
//   <package-dir>  app-sdk, app-react and create-app of this checkout by default
// Prints the version.

import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { declaredVersion } from './lib/declarations.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const [arg, ...dirs] = process.argv.slice(2);
if (!arg) {
  console.error('Usage: node scripts/apps-version.mjs <version|--declared> [<package-dir>...]');
  process.exit(2);
}
const version = arg === '--declared' ? (declaredVersion('apps') ?? '0.0.0') : arg;
const packages = dirs.length ? dirs : ['app-sdk', 'app-react', 'create-app'].map((p) => path.join(root, 'packages', p));

for (const dir of packages) {
  const file = path.join(dir, 'package.json');
  const pkg = JSON.parse(readFileSync(file, 'utf8'));
  pkg.version = version;
  for (const deps of [pkg.dependencies, pkg.peerDependencies]) {
    for (const name of Object.keys(deps ?? {})) if (deps[name].startsWith('workspace:')) deps[name] = version;
  }
  writeFileSync(file, `${JSON.stringify(pkg, null, 2)}\n`);
}
console.log(version);
