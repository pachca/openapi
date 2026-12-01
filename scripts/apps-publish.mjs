#!/usr/bin/env node
//
// Publishes the three packages of apps from their tarballs, app-react first and
// create-app last: `npm create @pachca/app@latest` and the update in pachca-app
// reach a release only once what it installs is out. A package already on npm
// is skipped, so a rerun finishes a release that stopped halfway.
//
// apps.yml runs it twice: with --dry-run in the build job of every pull request,
// on the tarballs it has just packed, and for real in the publish job. A publish
// command that fails then fails the release PR, not the release.
//
// Usage: node scripts/apps-publish.mjs <tarball-dir> <version> <dist-tag> [--dry-run]

import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const [dir, version, tag] = args.filter((a) => a !== "--dry-run");
if (!dir || !version || !tag) {
  console.error(
    "Usage: node scripts/apps-publish.mjs <tarball-dir> <version> <dist-tag> [--dry-run]",
  );
  process.exit(2);
}

const packages = ["app-react", "app-sdk", "create-app"];
// An absolute path: npm reads a relative `apps/x.tgz` as the GitHub repository apps/x.tgz.
const tarballs = packages.map((pkg) =>
  path.resolve(dir, `pachca-${pkg}-${version}.tgz`),
);
const missing = tarballs.filter((file) => !existsSync(file));
if (missing.length) {
  console.error(
    `No tarball ${missing.join(", ")}: the build packed another version`,
  );
  process.exit(1);
}

const published = (name) => {
  try {
    return (
      execFileSync("npm", ["view", `${name}@${version}`, "version"], {
        encoding: "utf8",
      }).trim() === version
    );
  } catch {
    return false;
  }
};

packages.forEach((pkg, i) => {
  const name = `@pachca/${pkg}`;
  // Also in a dry run: npm refuses one over a published version (0.0.0 of a task branch).
  if (published(name)) {
    console.log(`${name}@${version} already published, skipping`);
    return;
  }
  const flags = [
    "--access",
    "public",
    "--tag",
    tag,
    ...(dryRun ? ["--dry-run"] : []),
  ];
  execFileSync("npm", ["publish", tarballs[i], ...flags], { stdio: "inherit" });
});
