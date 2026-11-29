// What counts as declaring a release, between two git refs. Shared by
// scripts/check-changelog-sync.mjs (the gate) and scripts/release-plan.mjs, so
// both apply the same rules: backfilled entries do not count, a date moving on a
// version that was already there is not a release, a self-versioned package
// declares a release with a changelog version its base did not have.

import { execSync } from 'node:child_process';

export const RELEASES = 'apps/docs/data/releases.json';

function sh(cmd) {
  return execSync(cmd, { encoding: 'utf-8', stdio: ['pipe', 'pipe', 'pipe'] }).trim();
}

/** File content at a ref, or null when the file does not exist there. */
export function showFile(ref, file) {
  try {
    return sh(`git show ${ref}:${file}`);
  } catch {
    return null;
  }
}

// Compare-relevant entries for a product. Entries marked `backfill: true`
// are excluded — they document versions that were already published before
// (e.g., a release that happened before the changelog-sync gate existed).
// Backfilled entries appear on the public timeline but don't represent a new
// release declaration, so they don't count toward "the changelog changed".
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
 * Whether the release entries declare a release, rather than just fixing the
 * metadata of one that already shipped.
 *
 * A release slipping past midnight is normal: the entry is written on one day
 * and merged on the next, and the date then has to be corrected. That correction
 * touches no code, so without this the gate would demand a code change for a
 * pure date fix — and the only way to satisfy it would be to invent one.
 *
 * A release is declared when a version appears, disappears, or its list of
 * changes is edited. A date moving on a version that was already there is not.
 */
export function declaresRelease(before, after) {
  const byVersion = (list) => new Map(list.map((r) => [r.version, r]));
  const prev = byVersion(before);
  const next = byVersion(after);

  if (prev.size !== next.size) return true;

  for (const [version, entry] of next) {
    const old = prev.get(version);
    if (!old) return true;
    if (JSON.stringify(old.changes) !== JSON.stringify(entry.changes)) return true;
  }
  return false;
}

/**
 * Whether a package's own changelog changed in substance, or only in its dates.
 *
 * Same reason as `declaresRelease`: a release written on one day and merged on
 * the next needs its date corrected, and that correction is not a release.
 * Dates are blanked on both sides before comparing — in the CLI's JSON entries
 * and in the `## 2.0.18 (2026-08-07)` headings of the n8n changelog.
 */
export function contentChangedBeyondDate(base, head, file) {
  const withoutDates = (text) =>
    text.replace(/"date":\s*"[^"]*"/g, '"date":""').replace(/^(##\s+\S+)\s+\([^)]*\)/gm, '$1');

  try {
    return (
      withoutDates(sh(`git show ${base}:${file}`)) !== withoutDates(sh(`git show ${head}:${file}`))
    );
  } catch {
    // A file that is new or gone on either side is a real change.
    return true;
  }
}

/** Every `## X.Y.Z` heading of a markdown changelog, top first. */
export function changelogVersions(text) {
  if (!text) return [];
  return [...text.matchAll(/^##\s+(\d+\.\d+\.\d+|\d{4}\.\d{1,2}\.\d+)\b/gm)].map((m) => m[1]);
}

/**
 * Whether a version of a package is on npm: true or false, or null when npm
 * could not be asked. `npm view` fails with E404 both for a version the
 * package does not have and for a package that is not there at all; an older
 * npm printed nothing for a missing version instead.
 */
export function npmHasVersion(name, version) {
  try {
    return sh(`npm view ${name}@${version} version`).length > 0;
  } catch (error) {
    const output = `${error.stdout ?? ''}${error.stderr ?? ''}`;
    return /E404|404 Not Found/.test(output) ? false : null;
  }
}
