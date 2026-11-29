#!/usr/bin/env node
//
// Build gate: every file produced by a generator must be in sync with the
// source it was generated from. Run in CI (see `.github/workflows/check.yml`)
// and locally via `bun run check:generated`.
//
// Why this exists: the repo has several generator → output relationships
//   - packages/spec/openapi.yaml           → sdk/{go,kotlin,swift}/generated
//                                            (packages/generator)
//   - plugins/pachca/** (by hand)          → the version in the plugin manifests
//   - apps/docs/scripts/skills/generate.ts → AGENTS.md (template-driven)
//
// The docs site artifacts (apps/docs/public: llms*.txt, page .md twins, the
// published skills) are not in git at all: `turbo build` writes them and the
// site image builds them itself. They are gitignored and not checked here.
// The same goes for packages/spec/openapi.yaml, openapi.en.yaml and
// mcp-manifest.json (made from typespec.tsp, the overlay and mcp-*.ts) and the
// manifest copies in packages/mcp-manifest: every job that needs them builds
// them, and scripts/release-plan.mjs sees a changed manifest as a changed
// build of the package. Likewise the CLI outputs (the generated commands,
// src/data/*.json except changelog.json, README.md, oclif.manifest.json and
// CHANGELOG.md): the CLI build writes them, release-plan hashes them, and
// packages/cli/scripts/check-hand-written.mjs keeps the hand-written commands
// in the same folders in git. And the n8n node (nodes/Pachca/V2, SharedRouter.ts,
// Pachca.node.ts, PachcaTrigger.node.ts, the codex *.node.json files and
// credentials/PachcaApi.credentials.ts): CI generates it before every build and
// publish, and release-plan hashes it. The integrations/n8n entries below stay:
// they catch a new generated file missing from .gitignore (it shows up as
// untracked) and a generator that rewrites the hand-written GenericFunctions.ts,
// V1/** or the icons.
// The TypeScript, Python and C# SDK code is not in git either
// (sdk/typescript/src/generated, sdk/python/generated/pachca except py.typed,
// the *.cs files and examples.json in sdk/csharp/generated): every task and
// publish job that needs it runs `generate` first, and release-plan hashes
// it. `sdk/*/generated/**` below still catches a generator that rewrites the
// hand-written pyproject.toml, py.typed, README.md or Pachca.csproj there.
//
// Other developers (and other PRs) inherit any drift in the committed outputs:
// a `turbo build` on someone else's branch suddenly produces unrelated diffs
// they then have to deal with. The Go, Kotlin and Swift SDKs also ship from
// what is committed.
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
import { regenerate } from './lib/regenerate.mjs';

const FORCE = process.argv.includes('--force');
const IS_CI = !!process.env.CI;

if (!IS_CI && !FORCE) {
  console.error(
    '[check-generated-sync] skipped (set CI=1 or pass --force to run locally — it does a full `turbo build`)',
  );
  process.exit(0);
}

// Generated-file path specs. Anything matching these MUST equal what its
// generator would produce from the current sources. Add new entries here
// when introducing a new generator output.
const GENERATED_PATHS = [
  // SDK (packages/generator) and the n8n node
  'sdk/*/generated/**',
  'integrations/n8n/nodes/**',
  'integrations/n8n/credentials/**',
  // Root agent instructions and the plugin
  'AGENTS.md',
  'plugins/pachca/evals/mocks/pachca/_tools.json',
  // The version field of the plugin manifests (the rest of each file is hand-written)
  // and the record of the plugin content it was given for
  'plugins/pachca/plugin.json',
  'plugins/pachca/.claude-plugin/plugin.json',
  'plugins/pachca/.codex-plugin/plugin.json',
  'plugins/pachca/.cursor-plugin/plugin.json',
  'apps/docs/scripts/skills/plugin-version.json',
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

const pathSpec = GENERATED_PATHS.map((p) => `'${p}'`).join(' ');

// Files known to git but different from HEAD after the rebuild.
const modified = sh(`git diff HEAD --name-only -- ${pathSpec}`).split('\n').filter(Boolean);
// Files the rebuild produced that aren't tracked yet (new MD twins, etc).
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
  ].join('\n'),
);
process.exit(1);
