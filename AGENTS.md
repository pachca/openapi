# AGENTS.md

Guidance for AI coding agents working in this repository. (Using the Pachca
API instead of contributing here? See https://dev.pachca.com/skill.md,
https://dev.pachca.com/llms.txt, the MCP server https://mcp.pachca.com/mcp,
or the plugin in `plugins/pachca/` — not this file.)

## What this repo is

Monorepo (Turborepo + bun) for the Pachca API platform. TypeSpec is the
single source of truth; everything else is generated from it.

| Path | What |
|------|------|
| `packages/spec` | TypeSpec (`typespec.tsp`) → `openapi.yaml`; English overlay → `openapi.en.yaml`; MCP tool manifest (`mcp-manifest.json`), examples |
| `packages/cli` | oclif CLI `@pachca/cli`, generated from OpenAPI |
| `packages/generator` | Multi-language SDK generator |
| `packages/openapi-parser` | Shared OpenAPI parser |
| `packages/mcp-manifest` | npm package `@pachca/mcp-manifest`: the MCP tool manifest and its JSON Schema, copied from `packages/spec` by the build |
| `apps/docs` | Next.js 16 docs site (dev.pachca.com): `content/` MDX, `lib/`, `scripts/` generators, `public/` generated artifacts |
| `plugins/pachca` | The Pachca plugin for Claude Code, the Claude app, Codex, VS Code and GitHub Copilot, and Cursor: hand-written skills, MCP configs and one manifest per host |
| `integrations/n8n` | n8n community node |

## Build & check

```bash
npx turbo build      # compiles TypeSpec + builds all packages + regenerates generated files
npx turbo check      # lint + typecheck + knip + format:check + test — MUST pass before commit (CI runs this)
bun turbo dev        # docs dev server (Next.js 16)
```

Standard loop: edit source → `npx turbo build` → `npx turbo check` →
`bun run check:release-plan` (which products need a release; uncommitted changes count) → commit. Branch from `origin/main`; open a PR
(never push to `main`).

## Do NOT hand-edit generated files — edit the generator

| Generated | Source of truth |
|-----------|-----------------|
| `packages/spec/openapi.yaml` (not in git, like the next three rows: `npx turbo build` writes them, and every CI job that needs them builds them) | `packages/spec/typespec.tsp` (then `npx turbo build --filter=@pachca/spec --force`) |
| `packages/spec/openapi.en.yaml` | `packages/spec/overlay.en.yaml` + `scripts/apply-overlay.ts` (a changed Russian text also needs `bun run overlay:fingerprints` in `packages/spec`, which applies the overlay first) |
| `packages/spec/mcp-manifest.json` | the spec + `packages/spec/mcp-core.ts`, `mcp-tools.ts`, `scripts/generate-mcp-manifest.ts` (then `npx turbo run generate-mcp --filter=@pachca/spec`: through turbo, so the spec it reads is rebuilt first) |
| `packages/mcp-manifest/mcp-manifest.json`, `mcp-manifest.schema.json` | copies of `packages/spec/mcp-manifest.json` and `mcp-manifest.schema.json` (not in git: `npx turbo build --filter=@pachca/mcp-manifest` writes them); a changed manifest needs a new version on top of `packages/mcp-manifest/CHANGELOG.md` and in its `package.json`, and a release entry with product `mcp` and that version in `apps/docs/data/releases.json` (the package itself is not there) |
| `apps/docs/public/llms*.txt`, `public/**/*.md`, Postman collection (not in git: `npx turbo build` writes them, the site image builds them itself) | `apps/docs/scripts/generate-llms.ts` |
| `apps/docs/public/skill.md`, `public/.well-known/**`, `public/skills/*.zip` (not in git, like the rows above), `plugins/pachca/evals/mocks/pachca/_tools.json`, and the `version` in `plugins/pachca/plugin.json`, `.codex-plugin/plugin.json`, `.claude-plugin/plugin.json`, `.cursor-plugin/plugin.json` (recorded in `apps/docs/scripts/skills/plugin-version.json`) | the hand-written plugin in `plugins/pachca/`, checked and published by `apps/docs/scripts/skills/generate.ts` (links, MCP tool and CLI command names, size, manifests in step; the version is one patch above the one in `main` once the plugin files change) |
| `packages/cli/src/commands/*/*.ts` (except the hand-written `auth/`, `config/` and `bots/listen-events.ts`; the top-level `src/commands/*.ts` are hand-written too), `src/data/*.json` (except `changelog.json`), `README.md`, `oclif.manifest.json`, `CHANGELOG.md` (not in git: `npx turbo build` writes them, and every CI job that needs them builds them) | `packages/cli/scripts/generate-cli.ts` from the spec, then the CLI build (`CHANGELOG.md` from `src/data/changelog.json`) |
| `sdk/go/generated/**`, `sdk/kotlin/generated/**`, `sdk/swift/generated/**` (except the hand-written `go.mod` and Gradle files) | `packages/generator` from `packages/spec/openapi.yaml` (`npx turbo run generate`) |
| `sdk/typescript/src/generated/**`, `sdk/python/generated/pachca/**` (except the hand-written `py.typed`), `sdk/csharp/generated/*.cs` and `examples.json` (not in git: `npx turbo run generate` writes them, the SDK build and typecheck and the docs site depend on it, and the publish jobs generate them from the version tag; `sdk/typescript/src/index.ts`, `pyproject.toml`, `Pachca.csproj`, `README.md` and `.gitignore` there are hand-written) | `packages/generator` from `packages/spec/openapi.yaml` (`npx turbo run generate --filter=@pachca/sdk`, likewise `@pachca/python` and `@pachca/csharp`: through turbo, so the parser and the spec it reads are built first) |
| `integrations/n8n/nodes/Pachca/V2/**`, `nodes/Pachca/SharedRouter.ts`, `Pachca.node.ts`, `PachcaTrigger.node.ts`, `Pachca.node.json`, `PachcaTrigger.node.json`, `credentials/PachcaApi.credentials.ts` (not in git: `npx turbo build` writes them, and every CI job that needs them generates them; `nodes/Pachca/GenericFunctions.ts`, `nodes/Pachca/V1/**` and the svg icons are hand-written) | `integrations/n8n/scripts/generate-n8n.ts` from `packages/spec/openapi.en.yaml` (then `npx turbo run generate-n8n --filter=n8n-nodes-pachca`: through turbo, so the parser and the spec it reads are rebuilt first) |
| `AGENTS.md` (this file) | `apps/docs/scripts/skills/generate.ts` (`generateAgentsMd()`) |

CI enforces this: `scripts/check-generated-sync.mjs` runs the SDK generators,
`bun turbo build` and the n8n generator, and fails the PR if any committed generated
path drifts from its source. `.gitattributes` marks the committed ones
`linguist-generated`, so GitHub collapses them in PR diffs. Files that are
not in git have no diff: read them on disk after the build, and the release
plan in the CI job summary lists what changed in the API and the MCP tools.
`scripts/release-plan.mjs --strict` (`bun run check:release-plan`) regenerates
the base and the head and fails when a product's build changed without a
release entry, or a release entry comes without a build change; its table and
the changed build files are in the CI job summary. `scripts/check-changelog-sync.mjs`
checks that a hand-written release names one version everywhere it is declared.

## Repo-specific gotchas

- A new MDX component must be registered in **three** places: `apps/docs/components/mdx/mdx-components.tsx`, `apps/docs/components/api/markdown-content.tsx`, and a handler in `apps/docs/lib/mdx-expander.ts` (else raw tags leak into generated `.md`/`llms-full.txt`).
- Next.js middleware lives in `apps/docs/proxy.ts` (Next 16 renamed `middleware.ts` → `proxy.ts`; both present fails the build).
- After changing `typespec.tsp`, always `npx turbo build --filter=@pachca/spec --force` — otherwise `openapi.yaml` stays stale. It is not in git, so switching branches leaves the last build on disk too: run scripts that read the spec or the manifest through turbo (`bun turbo dev`, `npx turbo run <task> --filter=...`), not straight from a package folder.
- Snapshot regeneration for `packages/generator` is a bulk snapshot rewrite. Use `cd packages/generator && npm run regen-snapshots` (backed by top-level `scripts/regen-generator-snapshots.ts`) instead of ad-hoc `bun -e` one-offs or the old `bin/` / `tests/` helpers.
- Restart the docs dev server after changing component registrations or new TS/TSX files (Turbopack HMR misses them).
- Hand-written files must stay out of a turbo task's `outputs` globs. On a cache **hit** turbo restores every declared output over the working tree, silently reverting hand edits — the package script alone keeps them, so it looks intermittent. `generate-n8n` declares `nodes/**/*.ts` and `nodes/Pachca/*.node.json`, so `nodes/Pachca/GenericFunctions.ts` and `nodes/Pachca/V1/**` are excluded by negation in `turbo.json`; keep new hand-written node files excluded too. Likewise the `generate` outputs of `@pachca/sdk`, `@pachca/python` and `@pachca/csharp` name only generated paths, so `pyproject.toml`, `py.typed`, `Pachca.csproj` and the READMEs next to them stay out.
- A new file the n8n generator writes needs an anchored line in the n8n block of `.gitignore` and an entry in the `generate-n8n` outputs in `turbo.json` (`check-generated-sync` reports it as untracked until then). The package scripts `lint`, `typecheck`, `test`, `build` and `dev:n8n` in `integrations/n8n` need the generated node on disk: generate it first (`npx turbo run generate-n8n --filter=n8n-nodes-pachca`) or run them through turbo.
- A hand-written CLI command inside a generated section of `packages/cli/src/commands` (like `bots/listen-events.ts`) needs a `!` line in `.gitignore` (the generated commands are ignored file by file) and a `!` entry in the `generate-cli` outputs in `turbo.json`. `packages/cli/scripts/check-hand-written.mjs` (part of `turbo check`) fails until both are there. The package scripts `test`, `typecheck` and `dev` in `packages/cli` need the generated commands on disk: build first (`npx turbo build --filter=@pachca/cli`) or run them through turbo.
- The TypeScript, Python and C# SDK code is generated on the fly, so a branch switch leaves the last generation on disk. The package scripts in `sdk/typescript` (`build`, `typecheck`, `test:node`, `verify`), the Python checks and `dotnet build` in `sdk/csharp/generated` need it there: generate it first (`npx turbo run generate --filter=@pachca/sdk --filter=@pachca/python --filter=@pachca/csharp`) or run them through turbo.
- Never type the plugin `version`: once `plugins/pachca` (all but `evals/`) differs from the plugin in `main`, the docs build sets it one patch above the version in `main` and writes it into the four plugin manifests and `apps/docs/scripts/skills/plugin-version.json`. Rebuilding or a second commit does not raise it further. After changing the plugin, run `npx turbo build` and commit those files with the change. If the version did not change after you changed the plugin, rerun with `--force`.

## Deep-dive docs (read before the relevant task)

- `CONTRIBUTING.md` — full layout, generation pipeline, build/check, workflow.
- `docs/api-audit.md` — **canonical** API-audit & backend-sync process (run on "проверь API"): scope, what to check, version/changelog bumps, backend sync checkpoint.
- `docs/updates-format.md` — rules for the per-date entry files in `apps/docs/content/updates/<date>.md` and the package release entries in `apps/docs/data/releases.json` (breaking the parser rules breaks the updates page).
- `docs/docs-conventions.md` — MDX 3-place registration, Turbopack/TypeSpec gotchas, headings & design-system rules.
- `docs/releases.md` — **canonical** package publishing & versioning: how CLI/n8n/generator/SDK/MCP manifest reach the registries, the `release-plan` build gate (a product's build changed ↔ a release entry), the `check-changelog-sync` version check and the `check-release` publish gate, version rules (CalVer/semver, exact next step), and how to cut a release.
