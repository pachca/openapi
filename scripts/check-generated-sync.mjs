#!/usr/bin/env node
//
// Build gate: every file produced by a generator must be in sync with the
// source it was generated from. Run in CI (see `.github/workflows/check.yml`)
// and locally via `bun run check:generated`.
//
// Why this exists: the outputs that stay in git (scripts/lib/generated.mjs,
// the one list of generated paths, entries with `git: true`) must match their
// generators:
//   - packages/spec/openapi.yaml           → sdk/{go,kotlin,swift}/generated
//                                            (packages/generator)
//   - packages/spec/openapi.en.yaml        → the n8n node (generate-n8n.ts)
//   - apps/docs/data/releases.json         → the version in the plugin manifests
//     (the top entry with product plugin)
//   - apps/docs/scripts/skills/generate.ts → AGENTS.md (template-driven) and
//                                            the plugin eval tool schemas
//
// The outputs that are not in git (the spec, its English version, the MCP
// manifest and its package copies, the CLI outputs, the TypeScript, Python
// and C# SDK code, the docs site artifacts) have nothing
// committed to drift from: every job that needs them builds them, and
// scripts/release-plan.mjs hashes them. Their folders are still checked here:
// a new generated file that .gitignore misses shows up untracked. So are the
// hand-written files among the outputs (`except` in the list): a generator must
// not rewrite them. The generator test snapshots are compared by the
// generator's own tests and left out.
//
// Other developers (and other PRs) inherit any drift in the committed outputs:
// a `turbo build` on someone else's branch suddenly produces unrelated diffs
// they then have to deal with. The Go, Kotlin and Swift SDKs also ship from
// what is committed, and n8n's scanner lints the committed node.
//
// This gate regenerates everything (scripts/lib/regenerate.mjs: the SDK
// generators, then `turbo build`, then the n8n generator) and fails
// if any generator output ends up different from what is checked in
// (modified OR untracked). The error message lists the out-of-sync files and
// tells the author how to fix it.
//
// SKIP: when neither `CI` nor `--force` is set, the script no-ops with a
// note (a full rebuild is too slow for a default local `bun check`).

import { execSync } from 'node:child_process';
import { foldersOf, GENERATED, pathspec } from './lib/generated.mjs';
import { regenerate } from './lib/regenerate.mjs';

const FORCE = process.argv.includes('--force');
const IS_CI = !!process.env.CI;

if (!IS_CI && !FORCE) {
  console.error(
    '[check-generated-sync] skipped (set CI=1 or pass --force to run locally — it does a full `turbo build`)',
  );
  process.exit(0);
}

// Generated-file path specs, from the list: the committed outputs, the
// hand-written files among all outputs, and every output path and folder of
// the ones that are not in git. Anything matching these MUST equal what its
// generator would produce from the current sources.
const checked = GENERATED.filter((entry) => entry.checkedBy !== 'test');
const GENERATED_PATHS = [
  ...new Set([
    ...checked.flatMap((entry) => [...entry.files, ...(entry.except ?? [])]),
    ...foldersOf(checked.filter((entry) => !entry.git)).map((folder) => `${folder}/**`),
  ]),
];

function sh(cmd) {
  return execSync(cmd, { encoding: 'utf8' }).trim();
}

console.error('[check-generated-sync] regenerating artefacts (SDK generators, turbo build, n8n generator)…');
try {
  regenerate();
} catch {
  console.error('[check-generated-sync] regeneration failed — cannot verify sync');
  process.exit(1);
}

const pathSpec = GENERATED_PATHS.map((p) => `'${pathspec(p)}'`).join(' ');

// Files known to git but different from HEAD after the rebuild.
const modified = sh(`git diff HEAD --name-only -- ${pathSpec}`).split('\n').filter(Boolean);
// Files the rebuild produced that are neither tracked nor ignored: a new
// committed output, or a new output of an entry not in git that .gitignore misses.
const untracked = sh(`git ls-files --others --exclude-standard -- ${pathSpec}`)
  .split('\n')
  .filter(Boolean);

const drift = [...new Set([...modified, ...untracked])].sort();

if (drift.length === 0) {
  console.error('[check-generated-sync] ✓ all generated files match their sources');
  process.exit(0);
}

console.error('');
console.error(`[check-generated-sync] ✗ ${drift.length} generated file(s) out of sync:`);
console.error('');
for (const f of drift) console.error(`    ${f}`);
console.error('');
console.error(
  [
    'To fix this locally:',
    '',
    '  node scripts/check-generated-sync.mjs --force   # regenerate everything, as this check does',
    '  git add -A              # stage the regenerated files',
    '  git commit              # append/amend a commit',
    '',
    'Each generator output must always match the source it was produced from.',
    'Common culprits:',
    '  - edited the spec or packages/generator without regenerating the Go, Kotlin and Swift SDKs (sdk/{go,kotlin,swift}/generated)',
    '  - edited typespec.tsp without re-running `--filter=@pachca/spec --force`',
    '  - a generator writes a new file that is not meant for git: add it to its entry in',
    '    scripts/lib/generated.mjs and to .gitignore, then run `bun run check:generated-list`',
  ].join('\n'),
);
process.exit(1);
