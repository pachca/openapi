#!/usr/bin/env node
//
// Betas of the packages of apps from develop: every push there that changes
// what npm gets goes out as `<next release>-beta.N` under the `next` dist-tag,
// with no entry in releases.json. `latest` moves only by a release. apps.yml
// runs both commands.
//
// Usage:
//   node scripts/apps-beta.mjs version
//     Prints the version of the next beta: the step after `latest` (the same
//     rule as check-release.mjs) and the first N no package has on npm. Prints
//     nothing when the top `apps` entry of releases.json is not on npm yet: the
//     release that carries these changes is on its way.
//   node scripts/apps-beta.mjs changed <tarball-dir> <version>
//     Prints true when the packed packages differ from the newest published
//     ones (`next` or `latest`), false when only their version does.

import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { declaredVersion } from './lib/declarations.mjs';

const PACKAGES = ['app-react', 'app-sdk', 'create-app'];
const BETA = /^(\d+\.\d+\.\d+)-beta\.(\d+)$/;

const numbers = (version) => version.split(/[.-]/).filter((p) => p !== 'beta').map(Number);

/** Order of X.Y.Z and X.Y.Z-beta.N: a release comes after its betas. */
export function compare(a, b) {
  const x = numbers(a);
  const y = numbers(b);
  for (let i = 0; i < 4; i++) {
    const d = (x[i] ?? Infinity) - (y[i] ?? Infinity);
    if (d) return d; // two releases of one core give NaN here: equal
  }
  return 0;
}

/** The release after `latest`: the next number of the month, or .0 of a new month. */
export function nextRelease(latest, now) {
  const [year, month, patch] = numbers(latest);
  const [y, m] = [now.getUTCFullYear(), now.getUTCMonth() + 1];
  return y > year || (y === year && m > month) ? `${y}.${m}.0` : `${year}.${month}.${patch + 1}`;
}

/** The next beta, or null while the declared release is not on npm. `versions`: every version of every package. */
export function nextBeta({ latest, versions, declared, now }) {
  if (declared && !versions.includes(declared)) return null;
  const core = nextRelease(latest, now);
  const taken = versions.map((v) => BETA.exec(v)).filter((m) => m?.[1] === core);
  return `${core}-beta.${Math.max(0, ...taken.map((m) => Number(m[2]))) + 1}`;
}

/** The files of an unpacked package, with the compared versions cut out. */
export function contents(dir, versions) {
  const files = new Map();
  // The longest first: -beta.1 is also the start of -beta.10.
  const order = [...versions].sort((a, b) => b.length - a.length);
  for (const entry of readdirSync(dir, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const file = path.join(entry.parentPath ?? entry.path, entry.name);
    const text = order.reduce((t, v) => t.replaceAll(v, '<version>'), readFileSync(file, 'latin1'));
    files.set(path.relative(dir, file), text);
  }
  return files;
}

/** The files that differ between two packages. */
export function differing(a, b) {
  return [...new Set([...a.keys(), ...b.keys()])].filter((name) => a.get(name) !== b.get(name)).sort();
}

// No answer from npm throws: a beta must not go out on a guess.
const npm = (...args) => execFileSync('npm', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const view = (pkg, field) => JSON.parse(npm('view', `@pachca/${pkg}`, field, '--json'));

function unpack(tarball, dir) {
  mkdirSync(dir, { recursive: true });
  execFileSync('tar', ['-xzf', tarball, '-C', dir]);
  return path.join(dir, 'package');
}

function changed(dir, version) {
  const tmp = mkdtempSync(path.join(tmpdir(), 'apps-beta-'));
  try {
    let any = false;
    for (const pkg of PACKAGES) {
      const tags = view(pkg, 'dist-tags');
      const base = [tags.latest, tags.next].filter(Boolean).sort(compare).at(-1);
      const out = path.join(tmp, pkg, 'npm');
      mkdirSync(out, { recursive: true });
      npm('pack', `@pachca/${pkg}@${base}`, '--pack-destination', out, '--silent');
      const published = unpack(path.join(out, `pachca-${pkg}-${base}.tgz`), out);
      const packed = unpack(path.resolve(dir, `pachca-${pkg}-${version}.tgz`), path.join(tmp, pkg, 'new'));
      const files = differing(contents(published, [base, version]), contents(packed, [base, version]));
      console.error(`@pachca/${pkg}: ${files.length} files differ from ${base}${files.length ? `: ${files.slice(0, 20).join(', ')}` : ''}`);
      any ||= files.length > 0;
    }
    return any;
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [command, dir, version] = process.argv.slice(2);
  if (command === 'version') {
    const declared = declaredVersion('apps');
    const beta = nextBeta({
      latest: view('app-sdk', 'dist-tags').latest,
      versions: PACKAGES.flatMap((pkg) => view(pkg, 'versions')),
      declared,
      now: new Date(),
    });
    if (beta) console.log(beta);
    else console.error(`apps ${declared} is declared and not on npm yet: no beta until it is out`);
  } else if (command === 'changed' && dir && version) {
    console.log(changed(dir, version));
  } else {
    console.error('Usage: node scripts/apps-beta.mjs version | changed <tarball-dir> <version>');
    process.exit(2);
  }
}
