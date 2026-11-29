#!/usr/bin/env node
//
// Checks what `npm publish` would upload from a package folder: the tarball
// that `npm pack --dry-run` lists must hold every file named here, none of
// them empty, and carry the expected version.
//
// npm packs without complaint when a file named in `files` is not on disk, and
// generated files are not in git: a publish job that skipped the build would
// put a package without them on npm, and a published version cannot be
// replaced. Run it right before `npm publish`, in the same folder state.
//
// Scripts are not run (`--ignore-scripts`), as in the publish jobs.
//
// Usage: node scripts/check-npm-pack.mjs <package-dir> [--version <x.y.z>] <file>...
//   <file>     a path inside the package that the tarball must contain
//   --version  the version the tarball must carry

import { execFileSync } from 'node:child_process';
import path from 'node:path';

const args = process.argv.slice(2);
const versionAt = args.indexOf('--version');
const version = versionAt === -1 ? null : args[versionAt + 1];
if (versionAt !== -1) args.splice(versionAt, 2);
const [dir, ...required] = args;

if (!dir || required.length === 0 || (versionAt !== -1 && !version)) {
  console.error('Usage: node scripts/check-npm-pack.mjs <package-dir> [--version <x.y.z>] <file>...');
  process.exit(2);
}

const out = execFileSync('npm', ['pack', '--dry-run', '--json', '--ignore-scripts'], {
  cwd: path.resolve(dir),
  encoding: 'utf8',
  stdio: ['ignore', 'pipe', 'inherit'],
});
const [pack] = JSON.parse(out);
const files = new Map(pack.files.map((f) => [f.path, f.size]));

const problems = [];
for (const file of required) {
  if (!files.has(file)) problems.push(`${file} is not in the tarball (is it built?)`);
  else if (files.get(file) === 0) problems.push(`${file} is empty`);
}
if (version && pack.version !== version) {
  problems.push(`the tarball carries version ${pack.version}, expected ${version}`);
}

if (problems.length) {
  console.error(`✗ ${pack.name}@${pack.version} from ${dir}:`);
  for (const p of problems) console.error(`  • ${p}`);
  console.error(`  The tarball holds: ${[...files.keys()].sort().join(', ')}`);
  process.exit(1);
}

console.log(`✓ ${pack.name}@${pack.version}: ${required.join(', ')} in the tarball (${pack.entryCount} files)`);
