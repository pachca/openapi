// Regenerate every generator output of the repository from its sources, in a
// given checkout. Shared by scripts/check-generated-sync.mjs (are the committed
// outputs in sync?) and scripts/release-plan.mjs (which products did a change
// touch, comparing two regenerated checkouts).
//
// What runs:
//   1. The SDK generators (`generate` in each sdk/*), never their builds:
//      compiling C#, Go, Kotlin, Python or Swift needs toolchains that have
//      nothing to do with the generated code. They come first: the docs build
//      reads the examples of every SDK, and none of them is in git. The generator imports the built parser, and a base
//      checkout's turbo.json may lack the `generate` → parser build
//      dependency, so the parser is built before them.
//   2. `turbo build --force` of the packages whose build writes outputs: the spec
//      (openapi.yaml, overlay, MCP manifest), the MCP manifest package copies, the
//      CLI (commands, data, README, oclif manifest, CHANGELOG.md) and, with
//      `docs`, the docs site (AGENTS.md, the plugin version, apps/docs/public).
//   3. The n8n node generator, called directly rather than through turbo: a
//      base checkout from before the node left git has a package script that
//      ends with `|| true`, which would swallow a failing generator. The raw
//      output is what CI builds and lints (`eslint .`, no --fix).
//
// --force everywhere: several outputs (AGENTS.md, packages/cli/CHANGELOG.md) live
// outside any task's declared `outputs`, and a warm turbo cache would skip
// regenerating them.

import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';

// Package name → folder. A checkout without a package (an older base) skips it.
const BUILD_PACKAGES = {
  '@pachca/spec': 'packages/spec',
  '@pachca/mcp-manifest': 'packages/mcp-manifest',
  '@pachca/cli': 'packages/cli',
};
const DOCS_PACKAGE = { '@pachca/docs': 'apps/docs' };
const SDK_PACKAGES = {
  '@pachca/sdk': 'sdk/typescript',
  '@pachca/python': 'sdk/python',
  '@pachca/go': 'sdk/go',
  '@pachca/kotlin': 'sdk/kotlin',
  '@pachca/swift': 'sdk/swift',
  '@pachca/csharp': 'sdk/csharp',
  '@pachca/app-sdk': 'packages/app-sdk',
};
const N8N_GENERATOR = 'integrations/n8n/scripts/generate-n8n.ts';

/**
 * Regenerates the outputs in `cwd` (the repository root of a checkout).
 * Throws when a step fails. `docs` adds the docs site build.
 */
export function regenerate({ cwd = process.cwd(), docs = true, stdio = 'inherit' } = {}) {
  const run = (cmd) => execSync(cmd, { cwd, stdio: ['ignore', stdio, stdio] });
  const present = (packages) =>
    Object.entries(packages)
      .filter(([, dir]) => existsSync(path.join(cwd, dir, 'package.json')))
      .map(([name]) => `--filter=${name}`)
      .join(' ');
  run('bun turbo build --filter=@pachca/openapi-parser');
  run(`bun turbo run generate --force ${present(SDK_PACKAGES)}`);
  run(`bun turbo build --force ${present(docs ? { ...BUILD_PACKAGES, ...DOCS_PACKAGE } : BUILD_PACKAGES)}`);
  if (existsSync(path.join(cwd, N8N_GENERATOR))) run(`bun run ${N8N_GENERATOR}`);
}
