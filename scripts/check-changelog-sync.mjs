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
 *   - a package with its own changelog (CLI, n8n, plugin): its latest version
 *     there equals its latest entry in apps/docs/data/releases.json;
 *   - a package marked `selfVersioned` (released outside the portal, the MCP
 *     manifest): the top `## X.Y.Z` of its CHANGELOG.md equals package.json
 *     `version`; a new top version (one the baseline CHANGELOG does not have)
 *     needs an entry of its `portalProduct` with the same version on top of
 *     releases.json; releases.json has no entry for the package itself.
 *
 * The baseline is the merge-base with CHANGELOG_SYNC_BASE (default:
 * origin/main). Fails when the baseline ref is unavailable (e.g. shallow clone
 * with no origin/main): CI must fetch origin/main for the check to run. Set
 * CHANGELOG_SYNC_SKIP=1 to bypass deliberately.
 */

import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { RELEASES, changelogVersions, showFile } from './lib/declarations.mjs';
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

/** The rules for a package released outside the portal (see the header). */
function checkSelfVersioned(pkg) {
  const { changelog, packageJson } = pkg.selfVersioned;
  const declared = changelogVersions(showFile('HEAD', changelog))[0] ?? null;
  const known = changelogVersions(showFile(base, changelog));
  const changelogWritten = declared !== null && !known.includes(declared);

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

  // releases.json must agree with the package's own changelog, so the
  // published version is unambiguous.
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
    'A release names one version everywhere it is declared. Whether a change needs a\n' +
      'release at all is checked by scripts/release-plan.mjs (see docs/releases.md).\n'
  );
  process.exit(1);
}

console.log(`✓ release versions agree (baseline ${BASE_REF})`);
