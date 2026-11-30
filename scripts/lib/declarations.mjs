// Which version a product declares, the release entries at a git ref, and
// whether npm has a version. Shared by scripts/check-changelog-sync.mjs,
// scripts/release-plan.mjs, scripts/check-release.mjs and
// scripts/check-mcp-manifest.mjs, so all of them read the same entries:
// backfilled ones do not count. What declares a release is decided in
// release-plan: a top version the base does not have, or the base's top version
// while npm does not have it yet.

import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const RELEASES = 'apps/docs/data/releases.json';

// releases.json grows by every release: no 1 MiB default buffer, whose
// overflow the callers below would read as "no entries".
function sh(cmd) {
  return execSync(cmd, { encoding: 'utf-8', stdio: ['pipe', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 }).trim();
}

/**
 * The version a product declares: its top entry in releases.json on disk,
 * backfilled ones aside, or null when it has none. Every product's version is
 * declared there, and the publish gate, the checks and the docs build (for the
 * plugin) all read this entry. A missing or broken releases.json throws: no
 * check may pass for want of the file.
 */
export function declaredVersion(product) {
  const file = fileURLToPath(new URL(`../../${RELEASES}`, import.meta.url));
  const entry = JSON.parse(readFileSync(file, 'utf-8')).find(
    (r) => r.product === product && !r.backfill
  );
  return entry?.version ?? null;
}

// A product's entries at a git ref, newest first. Entries marked
// `backfill: true` are excluded: they document versions that were already
// published before (e.g., a release that happened before the changelog-sync
// gate existed). They appear on the public timeline but declare nothing.
export function releasesForProduct(ref, product) {
  try {
    return JSON.parse(sh(`git show ${ref}:${RELEASES}`))
      .filter((r) => r.product === product)
      .filter((r) => !r.backfill);
  } catch {
    return [];
  }
}

/**
 * Whether npm has `name@version`: true or false, or null when npm did not
 * answer (only a real E404 means the version is not there).
 */
export function npmHasVersion(name, version) {
  try {
    return sh(`npm view ${name}@${version} version`).length > 0;
  } catch (error) {
    const output = `${error.stdout ?? ''}${error.stderr ?? ''}`;
    return /E404|404 Not Found/.test(output) ? false : null;
  }
}
