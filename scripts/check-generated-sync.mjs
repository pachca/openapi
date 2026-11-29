#!/usr/bin/env node
//
// Build gate: every file produced by a generator must be in sync with the
// source it was generated from. Run in CI (see `.github/workflows/check.yml`)
// and locally via `bun run check:generated`.
//
// Why this exists: the repo has several generator → output relationships
//   - packages/spec/typespec.tsp           → packages/spec/openapi.yaml
//   - packages/spec/mcp-manifest{,.schema}.json
//                                          → packages/mcp-manifest/ (npm copies)
//   - packages/spec/openapi.yaml           → sdk/*/generated, sdk/typescript/src/generated
//                                            (packages/generator), integrations/n8n nodes,
//                                            packages/cli/src/commands and data
//   - packages/cli/src/data/changelog.json → packages/cli/CHANGELOG.md
//   - plugins/pachca/** (by hand)          → the version in the plugin manifests
//   - apps/docs/scripts/skills/generate.ts → AGENTS.md (template-driven)
//
// The docs site artifacts (apps/docs/public: llms*.txt, page .md twins, the
// published skills) are not in git at all: `turbo build` writes them and the
// site image builds them itself. They are gitignored and not checked here.
//
// Other developers (and other PRs) inherit any drift in the committed outputs:
// a `turbo build` on someone else's branch suddenly produces unrelated diffs
// they then have to deal with. The SDK and the n8n node also ship from what is
// committed.
//
// This gate regenerates everything (scripts/lib/regenerate.mjs: `turbo build`,
// then the SDK and n8n generators) and fails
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
  // Spec
  'packages/spec/openapi.yaml',
  'packages/spec/openapi.en.yaml',
  'packages/spec/mcp-manifest.json',
  // MCP manifest package — the copies that ship to npm
  'packages/mcp-manifest/mcp-manifest.json',
  'packages/mcp-manifest/mcp-manifest.schema.json',
  // CLI
  'packages/cli/CHANGELOG.md',
  'packages/cli/oclif.manifest.json',
  'packages/cli/README.md',
  'packages/cli/src/commands/**',
  'packages/cli/src/data/**',
  // SDK (packages/generator) and the n8n node
  'sdk/*/generated/**',
  'sdk/typescript/src/generated/**',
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

console.error('[check-generated-sync] regenerating artefacts (turbo build, SDK and n8n generators)…');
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
    '  - bumped changelog.json without committing the regenerated CHANGELOG.md',
    '  - edited the spec or packages/generator without regenerating the SDK (sdk/*/generated)',
    '  - edited typespec.tsp without re-running `--filter=@pachca/spec --force`',
  ].join('\n'),
);
process.exit(1);
