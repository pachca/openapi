#!/usr/bin/env node
/**
 * Build gate: every published package must change its code and its changelog
 * together. Run in `turbo check` / CI.
 *
 * For each package, compared against the merge-base with origin/main:
 *   - code changed  = any file under the package dir changed, EXCEPT its
 *     changelog files (so editing the changelog isn't counted as "code").
 *   - changelog written = the package's entry in apps/docs/data/releases.json
 *     changed, OR a SOURCE changelog of the package changed. Generated
 *     changelogs (e.g. CLI's `CHANGELOG.md`, which is produced from
 *     `changelog.json` by patch-manifest.js on every build) don't count —
 *     a change there alone is a sync-fix, not a new release declaration.
 *
 * Fails if code changed without a changelog entry, OR a changelog entry was
 * added without code changes. This forbids silent, unannounced releases:
 * anything that lands in main and would trigger a publish must carry a
 * changelog the users will see.
 *
 * A package marked `selfVersioned` is released outside the portal: it has no
 * entry in releases.json, its own CHANGELOG.md declares a release and its
 * package.json carries the version. For it:
 *   - code changed = a file under the package dir changed, except the
 *     CHANGELOG and a package.json whose only change is `version`;
 *   - changelog written = the top `## X.Y.Z` heading of the CHANGELOG names a
 *     version the baseline CHANGELOG does not have (fixing the text of an
 *     entry that already shipped declares nothing);
 *   - a code change with the top version unchanged passes while that version
 *     is not on npm yet: the release is still pending, and the change goes out
 *     with it (npm is asked; when it cannot be asked, the gate fails closed);
 *   - the top CHANGELOG version must equal package.json `version`, and
 *     releases.json must have no entry for the product.
 *
 * Override the baseline with CHANGELOG_SYNC_BASE (default: origin/main).
 * Fails when the baseline ref is unavailable (e.g. shallow clone with no
 * origin/main) — CI must fetch origin/main for the check to run. Set
 * CHANGELOG_SYNC_SKIP=1 to bypass deliberately.
 */

import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import {
  RELEASES,
  changelogVersions,
  contentChangedBeyondDate,
  declaresRelease,
  npmHasVersion,
  releasesForProduct,
  showFile,
} from './lib/declarations.mjs';
import { PACKAGES } from './lib/products.mjs';

const BASE_REF = process.env.CHANGELOG_SYNC_BASE || 'origin/main';

/** Latest version declared in releases.json for a product. */
function releasesVersion(product) {
  try {
    const r = JSON.parse(readFileSync(RELEASES, 'utf-8')).find((x) => x.product === product);
    return r ? r.version : null;
  } catch {
    return null;
  }
}

/** Latest version declared in the package's own changelog. */
function ownChangelogVersion(versionSource) {
  try {
    const content = readFileSync(versionSource.file, 'utf-8');
    if (versionSource.type === 'json') {
      return JSON.parse(content)[0]?.version ?? null;
    }
    if (versionSource.type === 'record') {
      return JSON.parse(content).version ?? null;
    }
    const m = content.match(/^##\s+(\d+\.\d+\.\d+|\d{4}\.\d{1,2}\.\d+)\b/m);
    return m ? m[1] : null;
  } catch {
    return null;
  }
}

function sh(cmd) {
  return execSync(cmd, { encoding: 'utf-8', stdio: ['pipe', 'pipe', 'pipe'] }).trim();
}

function resolveBase() {
  try {
    return sh(`git merge-base ${BASE_REF} HEAD`);
  } catch {
    try {
      // base ref exists but no common ancestor found — compare directly
      sh(`git rev-parse ${BASE_REF}`);
      return BASE_REF;
    } catch {
      return null;
    }
  }
}

function changedFiles(base, paths) {
  // Quoted: a pathspec such as `:(exclude)dir` would otherwise reach the shell.
  const out = sh(`git diff --name-only ${base} HEAD -- ${paths.map((p) => `'${p}'`).join(' ')}`);
  return out ? out.split('\n').filter(Boolean) : [];
}

const base = resolveBase();
if (!base) {
  // Fail closed. Skipping here turned the whole gate into a no-op whenever the
  // baseline could not be resolved, which is precisely when it is unverifiable.
  if (process.env.CHANGELOG_SYNC_SKIP === '1') {
    console.error(`[changelog-sync] baseline ${BASE_REF} unavailable — skipped (opt-in)`);
    process.exit(0);
  }
  console.error(
    `[changelog-sync] baseline ${BASE_REF} unavailable — cannot verify.\n` +
      `      Run \`git fetch --no-tags origin main\`, point CHANGELOG_SYNC_BASE at a\n` +
      `      reachable ref, or set CHANGELOG_SYNC_SKIP=1 to bypass deliberately.`
  );
  process.exit(1);
}

const errors = [];

/** Whether a package.json differs between base and HEAD in `version` alone. */
function onlyVersionChanged(base, file) {
  const before = showFile(base, file);
  const after = showFile('HEAD', file);
  if (before === null || after === null) return false;
  try {
    const strip = (text) => {
      const json = JSON.parse(text);
      delete json.version;
      return JSON.stringify(json);
    };
    return strip(before) === strip(after);
  } catch {
    return false;
  }
}

/** The gate for a package released outside the portal (see the header). */
function checkSelfVersioned(pkg) {
  const { changelog, packageJson } = pkg.selfVersioned;
  const code = changedFiles(base, pkg.dirs).filter(
    (f) => f !== changelog && !(f === packageJson && onlyVersionChanged(base, packageJson))
  );
  const codeChanged = code.length > 0;

  const declared = changelogVersions(showFile('HEAD', changelog))[0] ?? null;
  const known = changelogVersions(showFile(base, changelog));
  const changelogWritten = declared !== null && !known.includes(declared);

  // The version on top is still unreleased: the change goes out with it.
  let onNpm = null;
  if (codeChanged && !changelogWritten && declared !== null && declared === known[0]) {
    const name = JSON.parse(showFile('HEAD', packageJson) ?? '{}').name;
    onNpm = name ? npmHasVersion(name, declared) : null;
  }
  const pending = onNpm === false;

  if (codeChanged && !changelogWritten && !pending) {
    errors.push(
      `${pkg.label}: code changed (${code.length} file(s), e.g. ${code[0]}) but no new entry in ${changelog}.\n` +
        `      Add \`## X.Y.Z (date)\` on top of ${changelog} and the same version in ${packageJson},\n` +
        `      or revert the package change.` +
        (onNpm === null && declared === known[0]
          ? `\n      npm could not be asked whether ${declared} is out: a version not on npm yet takes the change.`
          : '')
    );
  }
  if (changelogWritten && !codeChanged) {
    errors.push(
      `${pkg.label}: ${changelog} declares ${declared} but no code change in ${pkg.dirs.join(', ')}.\n` +
        `      Remove the changelog entry, or make the corresponding code change.`
    );
  }

  let version = null;
  try {
    version = JSON.parse(showFile('HEAD', packageJson) ?? '{}').version ?? null;
  } catch {
    // reported below as a mismatch
  }
  if (declared !== version) {
    errors.push(
      `${pkg.label}: version mismatch — ${changelog} says "${declared}" but ` +
        `${packageJson} says "${version}". Make them agree.`
    );
  }

  if (changelogWritten && pkg.portalProduct) {
    const portalVersion = releasesVersion(pkg.portalProduct);
    if (portalVersion !== declared) {
      errors.push(
        `${pkg.label}: ${changelog} declares ${declared} but ${RELEASES} has ` +
          `"${portalVersion}" for product "${pkg.portalProduct}".\n` +
          `      Add a release entry with product "${pkg.portalProduct}" and version ${declared}.`
      );
    }
  }

  if (releasesVersion(pkg.product)) {
    errors.push(
      `${pkg.label}: ${RELEASES} has an entry for product "${pkg.product}", but this package\n` +
        `      is released outside the portal. Remove the entry and keep the history in ${changelog}.`
    );
  }
}

for (const pkg of PACKAGES) {
  if (pkg.selfVersioned) {
    checkSelfVersioned(pkg);
    continue;
  }

  const all = changedFiles(base, pkg.dirs);
  const code = all.filter((f) => !pkg.ownChangelogs.includes(f));
  const codeChanged = code.length > 0;

  // Use SOURCE changelogs (not all ownChangelogs) for the "written" signal.
  // Editing a generated changelog alone is sync-fixing, not declaring a
  // release — see the comment on `sourceChangelogs` in the PACKAGES table.
  const ownChanged =
    pkg.sourceChangelogs.length > 0 &&
    changedFiles(base, pkg.sourceChangelogs).some((file) => contentChangedBeyondDate(base, 'HEAD', file));
  const releasesChanged = declaresRelease(
    releasesForProduct(base, pkg.product),
    releasesForProduct('HEAD', pkg.product)
  );
  const changelogWritten = ownChanged || releasesChanged;

  const changelogTargets = [`${RELEASES} (product "${pkg.product}")`, ...pkg.ownChangelogs].join(
    ' and/or '
  );

  if (codeChanged && !changelogWritten) {
    errors.push(
      `${pkg.label}: code changed (${code.length} file(s), e.g. ${code[0]}) but no changelog entry.\n` +
        `      Add a release entry in ${changelogTargets}, or revert the package change.`
    );
  }
  if (changelogWritten && !codeChanged) {
    errors.push(
      `${pkg.label}: changelog updated but no code change in ${pkg.dirs.join(', ')}.\n` +
        `      Remove the changelog entry, or make the corresponding code change.`
    );
  }

  // Version consistency: releases.json must agree with the package's own
  // changelog (so the published version is unambiguous, not "any number").
  if (pkg.versionSource) {
    const relV = releasesVersion(pkg.product);
    const ownV = ownChangelogVersion(pkg.versionSource);
    if (relV && ownV && relV !== ownV) {
      errors.push(
        `${pkg.label}: version mismatch — releases.json says "${relV}" but ` +
          `${pkg.versionSource.file} says "${ownV}". Make them agree.`
      );
    }
  }
}

if (errors.length > 0) {
  console.error('\n✗ changelog sync check failed:\n');
  for (const e of errors) console.error(`  • ${e}\n`);
  console.error(
    'Every change to a published package must ship with a changelog entry the\n' +
      'users will see (and vice versa). This blocks silent, unannounced releases.\n'
  );
  process.exit(1);
}

console.log(`✓ changelog sync OK (baseline ${BASE_REF})`);
