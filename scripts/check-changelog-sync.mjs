#!/usr/bin/env node
/**
 * Release metadata check: the versions a release declares agree with each
 * other. Fast, reads committed hand-written files only. Run first in CI
 * (check.yml) and locally with `bun run check:changelog`.
 *
 * Whether a release is needed at all (a product's build changed ↔ a release is
 * declared) is decided by scripts/release-plan.mjs, which regenerates the base
 * and the head: generated outputs are not in git, so the committed diff cannot
 * tell. This script covers what release-plan does not:
 *
 *   - every product declares its version in apps/docs/data/releases.json,
 *     and each file of its `versionSource` repeats it: the top version of its
 *     own changelog (CLI, n8n, the MCP manifest) or the `version` field of a
 *     manifest (the plugin's four, which the docs build writes, and the MCP
 *     manifest's package.json and the root server.json, written by hand);
 *   - a package marked `stepFromBase` (no registry, so check-release never
 *     sees it: the plugin): a new latest entry in releases.json is exactly one
 *     semver step above the latest one at the baseline (patch, minor or
 *     major), so the version only grows and skips nothing.
 *
 * The baseline is the merge-base with CHANGELOG_SYNC_BASE (default:
 * origin/main). Fails when the baseline ref is unavailable (e.g. shallow clone
 * with no origin/main): CI must fetch origin/main for the check to run. Set
 * CHANGELOG_SYNC_SKIP=1 to bypass deliberately.
 */

import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { RELEASES, declaredVersion, releasesForProduct } from './lib/declarations.mjs';
import { PACKAGES } from './lib/products.mjs';

const BASE_REF = process.env.CHANGELOG_SYNC_BASE || 'origin/main';

/**
 * Latest version in one of the package's own files: the top entry of a JSON or
 * markdown changelog, or the `version` field of a manifest.
 */
function ownVersion(file, type) {
  try {
    const content = readFileSync(file, 'utf-8');
    if (type === 'json') return JSON.parse(content)[0]?.version ?? null;
    if (type === 'manifest') return JSON.parse(content).version ?? null;
    const m = content.match(/^##\s+(\d+\.\d+\.\d+|\d{4}\.\d{1,2}\.\d+)\b/m);
    return m ? m[1] : null;
  } catch {
    return null;
  }
}

const SEMVER = /^\d+\.\d+\.\d+$/;

/** The versions one semver step above `version`. */
function nextSteps(version) {
  const [major, minor, patch] = version.split('.').map(Number);
  return {
    patch: `${major}.${minor}.${patch + 1}`,
    minor: `${major}.${minor + 1}.0`,
    major: `${major + 1}.0.0`,
  };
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

/** The rule for a package with no registry (see `stepFromBase` in the header). */
function checkStepFromBase(pkg) {
  const top = declaredVersion(pkg.product);
  const before = releasesForProduct(base, pkg.product)[0]?.version ?? null;
  if (top === null) {
    errors.push(
      `${pkg.label}: ${RELEASES} has no entry with product "${pkg.product}", its version comes from there.`
    );
    return;
  }
  if (!SEMVER.test(top)) {
    errors.push(`${pkg.label}: ${RELEASES} declares "${top}" on top, not X.Y.Z.`);
    return;
  }
  if (before === null || top === before || !SEMVER.test(before)) return;
  const steps = nextSteps(before);
  if (!Object.values(steps).includes(top)) {
    errors.push(
      `${pkg.label}: ${RELEASES} declares ${top} on top, but the top entry at the baseline is ${before}.\n` +
        `      A new version is exactly one step above it: ${steps.patch} (patch), ${steps.minor} (minor) ` +
        `or ${steps.major} (major).`
    );
  }
}

for (const pkg of PACKAGES) {
  if (pkg.stepFromBase) checkStepFromBase(pkg);

  // Every file that repeats the version carries the one releases.json
  // declares, so the published version is unambiguous.
  const declared = declaredVersion(pkg.product);
  if (!declared) continue;
  for (const { file, files, type, stamped } of [pkg.versionSource ?? []].flat()) {
    for (const f of files ?? [file]) {
      const own = ownVersion(f, type);
      if (own === declared) continue;
      errors.push(
        `${pkg.label}: version mismatch — ${RELEASES} declares "${declared}" for product "${pkg.product}", ` +
          `but ${f} says ${own ? `"${own}"` : 'no version'}. ` +
          (stamped
            ? 'Run `npx turbo build`: the docs build writes the version there.'
            : `Make them agree: the version is declared in ${RELEASES}, and ${f} repeats it.`)
      );
    }
  }
}

if (errors.length > 0) {
  console.error('\n✗ changelog sync check failed:\n');
  for (const e of errors) console.error(`  • ${e}\n`);
  console.error(
    'A release names one version everywhere it is declared, and a version with no\n' +
      'registry to check it grows one step at a time. Whether a change needs a\n' +
      'release at all is checked by scripts/release-plan.mjs (see docs/releases.md).\n'
  );
  process.exit(1);
}

console.log(`✓ release versions agree (baseline ${BASE_REF})`);
