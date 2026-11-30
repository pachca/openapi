#!/usr/bin/env node
//
// Commit R of an SDK release: the released commit M (HEAD) plus the SDK code
// generated from it, which is not in git on the branches. Go modules, SwiftPM
// and JitPack install the Go, Swift and Kotlin SDKs from the repository by the
// version tag, so the tags v<X> and sdk/go/generated/v<X> point at R. R is on
// no branch: the tags keep it, and the tags ruleset keeps the tags.
//
// R holds exactly what the generators wrote: the files of the `sdk` entries in
// scripts/lib/generated.mjs that git does not track, without the build output
// the jobs left next to them (scripts/lib/generated.mjs, isNoise), plus the
// spec the code was generated from. It is made with a temporary index and
// `git commit-tree`, so HEAD, the branch and the working tree stay as they are.
//
// When a tag of the version exists already (a rerun, or a release finished in
// part), its commit is R: the missing tag goes on it, and nothing new is
// committed. A new R would have another SHA and so move the version.
//
// Prints `r=<sha>`, `created=<true|false>` and `tags=<the tags to push>` as
// GITHUB_OUTPUT lines. Warns when the SDK, the spec or the generator changed
// after an existing tag: that change ships with the next version.
//
// Usage: node scripts/release-commit.mjs --version <X> >> "$GITHUB_OUTPUT"

import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { GENERATED, isNoise, pathsOf, writes } from './lib/generated.mjs';

const i = process.argv.indexOf('--version');
const version = i === -1 ? null : process.argv[i + 1];
if (!version) {
  console.error('[release-commit] --version <X> is required');
  process.exit(1);
}

const git = (args, env) => execFileSync('git', args, { encoding: 'utf-8', env: env ?? process.env }).trim();
const tryGit = (args) => spawnSync('git', args, { encoding: 'utf-8' });
const TAGS = [`v${version}`, `sdk/go/generated/v${version}`];
const commitOf = (tag) => {
  const r = tryGit(['rev-parse', '--verify', '--quiet', `refs/tags/${tag}^{commit}`]);
  return r.status === 0 ? r.stdout.trim() : null;
};

const existing = TAGS.map((tag) => [tag, commitOf(tag)]).filter(([, sha]) => sha);
let r;
let created = false;

if (existing.length) {
  const shas = [...new Set(existing.map(([, sha]) => sha))];
  if (shas.length > 1) {
    console.error(`[release-commit] the tags of ${version} point at different commits: ${existing.join(', ')}`);
    process.exit(1);
  }
  r = shas[0];
  // A tag made before commit R existed points at the released commit itself,
  // on main; a tag on R points at a commit whose parent is the released one.
  const onMain = tryGit(['merge-base', '--is-ancestor', r, 'origin/main']).status === 0;
  const released = onMain ? r : git(['rev-parse', `${r}^`]);
  const changed = tryGit([
    'diff',
    '--quiet',
    released,
    'HEAD',
    '--',
    'sdk',
    'Package.swift',
    'jitpack.yml',
    'LICENSE',
    'packages/spec/typespec.tsp',
    'packages/spec/tspconfig.yaml',
    'packages/generator',
    'packages/openapi-parser',
  ]).status;
  if (changed === 1) {
    console.error(
      `::warning::the tags of ${version} stay on ${r.slice(0, 12)}: the SDK changes merged after it ship only with the next version`,
    );
  }
  console.error(`[release-commit] ${version}: reusing ${r.slice(0, 12)} from ${existing.map(([t]) => t).join(', ')}`);
} else {
  const entries = GENERATED.filter((entry) => entry.product === 'sdk' && !entry.git);
  const files = git(['ls-files', '-z', '--others', '--ignored', '--exclude-standard', '--', ...pathsOf(entries)])
    .split('\0')
    .filter(Boolean)
    .filter((file) => !isNoise(file) && entries.some((entry) => writes(entry, file)));
  files.push('packages/spec/openapi.yaml');
  // The client of every language, not just any file: an R with only go.mod
  // and examples.json would still `go build ./...` (no packages) and compile
  // Kotlin (no sources), and a pushed tag never moves.
  const clients = [
    'sdk/typescript/src/generated/client.ts',
    'sdk/python/generated/pachca/client.py',
    'sdk/csharp/generated/Client.cs',
    'sdk/go/generated/client.go',
    'sdk/kotlin/generated/src/main/kotlin/com/pachca/Client.kt',
    'sdk/swift/generated/Sources/Pachca/GeneratedSources/Client.swift',
  ];
  const missing = clients.filter((client) => !files.includes(client));
  if (missing.length) {
    console.error(`[release-commit] not generated: ${missing.join(', ')}. Generate the SDKs first`);
    process.exit(1);
  }

  const tmp = mkdtempSync(path.join(tmpdir(), 'release-commit-'));
  const env = {
    ...process.env,
    GIT_INDEX_FILE: path.join(tmp, 'index'),
    // File names, not patterns.
    GIT_LITERAL_PATHSPECS: '1',
    GIT_AUTHOR_NAME: 'github-actions[bot]',
    GIT_AUTHOR_EMAIL: '41898282+github-actions[bot]@users.noreply.github.com',
    GIT_COMMITTER_NAME: 'github-actions[bot]',
    GIT_COMMITTER_EMAIL: '41898282+github-actions[bot]@users.noreply.github.com',
  };
  try {
    git(['read-tree', 'HEAD'], env);
    const list = path.join(tmp, 'files');
    writeFileSync(list, files.join('\0'));
    git(['add', '-f', '--pathspec-from-file', list, '--pathspec-file-nul'], env);
    const tree = git(['write-tree'], env);
    r = git(['commit-tree', tree, '-p', 'HEAD', '-m', `SDK ${version}: сгенерированный код выпуска`], env);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
  created = true;
  console.error(`[release-commit] ${version}: commit R ${r.slice(0, 12)} with ${files.length} generated files`);
}

const toPush = TAGS.filter((tag) => !commitOf(tag));
for (const tag of toPush) git(['tag', tag, r]);

console.log(`r=${r}`);
console.log(`created=${created}`);
console.log(`tags=${toPush.join(' ')}`);
