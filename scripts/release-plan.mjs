#!/usr/bin/env node
//
// Release plan, shadow mode: which published products a change touches,
// found by comparing two regenerated checkouts instead of the diff of
// committed generated files.
//
// Today scripts/check-changelog-sync.mjs is the gate. It sees a spec change only
// through the generated files committed with it (SDK, CLI commands, n8n node).
// Once those files leave git, that diff goes empty and a release would be
// skipped silently. This script answers the same question without relying on
// committed outputs:
//
//   1. Check out the base and the head commit in two temporary worktrees.
//   2. In each: `bun install --frozen-lockfile`, then regenerate every output
//      (scripts/lib/regenerate.mjs, without the docs site).
//   3. Per product (scripts/lib/products.mjs): hash its files after
//      regeneration ("build") and as committed ("git"), leaving out its
//      changelogs and version fields, which declare a release rather than
//      change the code.
//   4. Decide whether the change declares a release, by the same rules as the
//      gate (scripts/lib/declarations.mjs): backfilled entries and moved dates
//      do not count, a self-versioned package needs a changelog version its
//      base did not have, unless the top version is not on npm yet (pending).
//
// The report is a table: did the build change, did the committed files change
// (what check-changelog-sync looks at), was a release declared. It goes to
// stdout and, in GitHub Actions, to the job summary. Shadow mode never fails
// on a mismatch: run it next to check-changelog-sync and compare. `--strict`
// exits 1 on a mismatch.
//
// Usage: node scripts/release-plan.mjs [--base <ref>] [--head <ref>] [--strict]
//   --base  origin/main by default; the plan starts from the merge-base of it
//           and the head, as check-changelog-sync does
//   --head  defaults to HEAD

import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  changelogVersions,
  contentChangedBeyondDate,
  declaresRelease,
  npmHasVersion,
  releasesForProduct,
  showFile,
} from './lib/declarations.mjs';
import { PACKAGES } from './lib/products.mjs';
import { regenerate } from './lib/regenerate.mjs';

// Generated outputs that are not in git (gitignored), hashed as part of their
// product. Empty while every product output is committed: add a product's
// output paths here when they leave git, or its build changes go unseen.
const UNTRACKED_OUTPUTS = [];

function arg(name) {
  const i = process.argv.indexOf(name);
  return i === -1 ? undefined : process.argv[i + 1];
}

const STRICT = process.argv.includes('--strict');
const sh = (cmd, cwd) => execSync(cmd, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

const head = sh(`git rev-parse ${arg('--head') ?? 'HEAD'}`);
const baseRef = arg('--base') ?? 'origin/main';
const base = (() => {
  try {
    return sh(`git merge-base ${baseRef} ${head}`);
  } catch {
    // No common ancestor: compare with the ref itself, as check-changelog-sync does.
    return sh(`git rev-parse ${baseRef}`);
  }
})();

/** Product files in a checkout: tracked under its dirs, plus untracked outputs. */
function productFiles(dir, pkg) {
  const specs = pkg.dirs.map((d) => `'${d}'`).join(' ');
  const tracked = sh(`git ls-files -z -- ${specs}`, dir).split('\0').filter(Boolean);
  const own = UNTRACKED_OUTPUTS.filter((o) => pkg.dirs.some((d) => !d.startsWith(':') && o.startsWith(`${d}/`)));
  const untracked = own.length
    ? sh(`git ls-files -z --others --ignored --exclude-standard -- ${own.map((o) => `'${o}'`).join(' ')}`, dir)
        .split('\0')
        .filter(Boolean)
    : [];
  return [...new Set([...tracked, ...untracked])].sort();
}

/** Files that declare a release rather than change the code. */
function declarationFiles(pkg) {
  return new Set([...(pkg.ownChangelogs ?? []), ...(pkg.selfVersioned ? [pkg.selfVersioned.changelog] : [])]);
}

/** Content with version fields dropped where a version is written by hand or by the build. */
function normalized(file, content, pkg) {
  const dropVersion =
    file === pkg.selfVersioned?.packageJson ||
    (pkg.product === 'plugin' && path.basename(file) === 'plugin.json');
  if (!dropVersion) return content;
  try {
    const json = JSON.parse(content.toString('utf8'));
    delete json.version;
    return Buffer.from(JSON.stringify(json));
  } catch {
    return content;
  }
}

function productHash(dir, pkg) {
  const skip = declarationFiles(pkg);
  const hash = createHash('sha256');
  for (const file of productFiles(dir, pkg)) {
    if (skip.has(file)) continue;
    const abs = path.join(dir, file);
    if (!existsSync(abs)) continue;
    const content = normalized(file, readFileSync(abs), pkg);
    hash.update(`${file}\0${createHash('sha256').update(content).digest('hex')}\n`);
  }
  return hash.digest('hex');
}

/**
 * Whether the change from base to head declares a release of the product, by
 * the gate's rules. For a self-versioned package also whether its top version
 * is still unreleased (`pending`): the gate lets a code change go out with it.
 */
function declared(pkg, codeChanged) {
  if (pkg.selfVersioned) {
    const top = changelogVersions(showFile(head, pkg.selfVersioned.changelog))[0] ?? null;
    const known = changelogVersions(showFile(base, pkg.selfVersioned.changelog));
    const written = top !== null && !known.includes(top);
    let pending = false;
    if (codeChanged && !written && top !== null && top === known[0]) {
      const name = JSON.parse(showFile(head, pkg.selfVersioned.packageJson) ?? '{}').name;
      pending = name ? npmHasVersion(name, top) === false : false;
    }
    return { written, pending };
  }
  const own = (pkg.sourceChangelogs ?? []).some(
    (file) =>
      sh(`git diff --name-only ${base} ${head} -- '${file}'`) !== '' &&
      contentChangedBeyondDate(base, head, file),
  );
  const entries = declaresRelease(releasesForProduct(base, pkg.product), releasesForProduct(head, pkg.product));
  return { written: own || entries, pending: false };
}

/** Checks out `sha`, records the committed hashes, regenerates, records the build hashes. */
const active = new Set();

function removeWorktree(dir) {
  try {
    sh(`git worktree remove --force '${dir}'`);
  } catch {
    rmSync(dir, { recursive: true, force: true });
    sh('git worktree prune');
  }
  active.delete(dir);
}

// Ctrl-C or a cancelled CI job: remove the temporary worktrees before leaving.
for (const [signal, code] of [
  ['SIGINT', 130],
  ['SIGTERM', 143],
]) {
  process.on(signal, () => {
    for (const dir of [...active]) removeWorktree(dir);
    process.exit(code);
  });
}

function snapshot(sha, label) {
  const dir = mkdtempSync(path.join(tmpdir(), `release-plan-${label}-`));
  rmSync(dir, { recursive: true, force: true });
  sh(`git worktree add --detach '${dir}' ${sha}`);
  active.add(dir);
  try {
    const git = Object.fromEntries(PACKAGES.map((p) => [p.product, productHash(dir, p)]));
    console.error(`[release-plan] ${label} ${sha.slice(0, 8)}: installing and regenerating…`);
    execSync('bun install --frozen-lockfile', { cwd: dir, stdio: ['ignore', 'pipe', 'pipe'] });
    regenerate({ cwd: dir, docs: false, stdio: 'pipe' });
    const build = Object.fromEntries(PACKAGES.map((p) => [p.product, productHash(dir, p)]));
    return { git, build };
  } finally {
    removeWorktree(dir);
  }
}

let before;
let after;
try {
  before = snapshot(base, 'base');
  after = snapshot(head, 'head');
} catch (e) {
  const out = [e.stdout, e.stderr].filter(Boolean).map(String).join('\n').slice(-4000);
  console.error(`[release-plan] could not regenerate: ${e.message}\n${out}`);
  process.exit(1);
}

const yes = (b) => (b ? 'yes' : '—');
const rows = [];
let mismatches = 0;
for (const pkg of PACKAGES) {
  const p = pkg.product;
  const build = before.build[p] !== after.build[p];
  const git = before.git[p] !== after.git[p];
  const { written, pending } = declared(pkg, build || git);
  let verdict = 'ok';
  if (build !== git) verdict = 'build and git disagree';
  else if (build && !written && pending) verdict = 'ok, goes out with the unreleased top version';
  else if (build && !written) verdict = 'needs a release entry';
  else if (!build && written) verdict = 'release entry without a change';
  if (verdict.startsWith('ok') === false) mismatches++;
  rows.push(`| ${pkg.label} | ${yes(build)} | ${yes(git)} | ${yes(written)} | ${verdict} |`);
}

const report = [
  `### Release plan (shadow) ${base.slice(0, 8)}…${head.slice(0, 8)}`,
  '',
  '| Product | Build changed | Committed files changed | Release declared | Verdict |',
  '|---|---|---|---|---|',
  ...rows,
  '',
  'Build: the product regenerated from sources. Committed: what check-changelog-sync sees. Informational: check-changelog-sync is the gate.',
].join('\n');

console.log(report);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${report}\n`);
process.exit(STRICT && mismatches > 0 ? 1 : 0);
