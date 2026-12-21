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
| `packages/app-sdk` | SDK of Pachca apps `@pachca/app-sdk`: types, function builders, the build, the `pachca-app` commands and the template of a new app; `src/generated` is generated from OpenAPI |
| `packages/app-react`, `packages/create-app` | React hooks of apps `@pachca/app-react` and `npm create @pachca/app`; both go out with `@pachca/app-sdk` under one number |
| `packages/app-tests` | Private: tests of the app SDK on real apps. `apps/docs-*` are the examples the docs pages show, compiled by the tests |
| `packages/mcp-manifest` | npm package `@pachca/mcp-manifest`: the MCP tool manifest and its JSON Schema, copied from `packages/spec` by the build, and the knowledge skills of `plugins/pachca/skills` for a server that serves them |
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
`bun run check:release-plan` (it picks the rule by the branch; uncommitted changes count) → commit. Branch from `origin/develop` and open
the PR into `develop` (never push to `develop` or `main`).

## Branches and releases

- `develop` is where every task lands. A task PR changes no versions and adds no entry to `apps/docs/data/releases.json` or to the updates feed `apps/docs/content/updates/`: `bun run check:release-plan` and CI fail if it does. What changed for users goes into the PR description, in a few sentences for a reader of the feed: what is new and what for, methods by the titles of their pages, or that users see nothing. The release's feed entry is written from it. A task may still fix an entry already there (a typo, a link, a method name), but never removes or renames one or adds paragraphs or items to it. Keep unfinished work in your branch: whatever is in `develop` can be released at any moment.
- `main` is the released state: the site, the plugin hosts and the registries read it. It moves only by promote, when a release PR merges, or by a hotfix PR. CI rejects any other PR into `main` («PR route»): retarget it with `gh pr edit <n> --base develop`, then close and reopen it so the checks run again.
- A release is a PR from `release/<date>` (branched from `origin/develop`) into `develop` with the release entries, the changelogs and the other files that repeat a version. `bun run release:plan` on it lists every product whose build differs from `main`; declare exactly those. It also writes the one entry of the updates feed for everything since the last release, `apps/docs/content/updates/<date>.md` dated the day the release PR merges, like its release entries (if the merge slips to another day, move both), from the plan's «Для записи в ленту» section and the descriptions of the merged PRs, by `docs/updates-format.md`; `bun run check:updates` checks it. Merging the release PR moves `main` (`.github/workflows/promote.yml`). Details: `docs/releases.md`, «Как выпустить релиз».
- A hotfix is for a fix that must ship now: the user says «hotfix», «в обход релиза», «срочно в прод» or asks to release a fix right away. Branch `hotfix/<name>` from `origin/main`, PR into `main`, with the release entries of the products it changes and its updates entry when users get something to read about, as a release PR has (on the day of a release, it adds to that day's entry). A docs-only change that should reach the site now while `develop` holds unreleased product changes is a hotfix too. After it merges, `back-merge.yml` opens a `back-merge/*` PR into `develop`: it is merged only with «Create a merge commit», never squashed.
- Site-only promote: changes that alter no product's build (the site text and code, README, `docs/`, workflows) go out without a release entry when a person decides to. First `git fetch origin && bun run release:plan -- --head origin/develop` (about a minute): if no product's build changed, `gh workflow run promote.yml --ref develop` fast-forwards `main` and deploys the site; it reruns the same plan and fails before any push otherwise. Run promote only when the user asks. If the plan shows a changed product, either release `develop` as a whole or cherry-pick the change into a hotfix. Details: `docs/releases.md`, «Выкладка без выпуска пакетов».
- Work started from `develop` that turns out to be a hotfix: move only your commits with `git rebase --onto origin/main origin/develop <branch>` and rename the branch to `hotfix/<name>` (`git branch -m`), so the checks treat it as a hotfix and `bun run check:release-plan` asks for its release entries; «PR route» also rejects a hotfix branch that still carries commits of `develop`; what is already merged into `develop` goes into a hotfix branch from `main` by cherry-pick (the back-merge brings the same change back together). Never cherry-pick from `main` into `develop` instead of the back-merge. First check that the fix builds and passes the tests on `main` without unreleased code from `develop`; if it does not, tell the user and offer to adapt it or to release `develop` as a whole.

## Do NOT hand-edit generated files — edit the generator

| Generated | Source of truth |
|-----------|-----------------|
| `packages/spec/openapi.yaml` (not in git, like the next three rows: `npx turbo build` writes them, and every CI job that needs them builds them) | `packages/spec/typespec.tsp` (then `npx turbo build --filter=@pachca/spec --force`) |
| `packages/spec/openapi.en.yaml` | `packages/spec/overlay.en.yaml` + `scripts/apply-overlay.ts` (a changed Russian text also needs `bun run overlay:fingerprints` in `packages/spec`, which applies the overlay first) |
| `packages/spec/mcp-manifest.json` | the spec + `packages/spec/mcp-core.ts`, `mcp-tools.ts`, `scripts/generate-mcp-manifest.ts` (then `npx turbo run generate-mcp --filter=@pachca/spec`: through turbo, so the spec it reads is rebuilt first) |
| `packages/mcp-manifest/mcp-manifest.json`, `mcp-manifest.schema.json`, `skills/**` | copies of `packages/spec/mcp-manifest.json` and `mcp-manifest.schema.json`, and the knowledge skills of `plugins/pachca/skills` with the Markdown files their `SKILL.md` links (not in git: `npx turbo build --filter=@pachca/mcp-manifest` writes them); a changed manifest is a release, declared in the release PR or a hotfix: a new entry with product `mcp` on top of `apps/docs/data/releases.json` declares the version, as for every product, and the same version goes on top of `packages/mcp-manifest/CHANGELOG.md`, into its `package.json` and into the root `server.json`. A changed knowledge skill changes the package too, so it ships with an `mcp` release as well (a patch step: texts) |
| `apps/docs/public/llms*.txt`, `public/**/*.md`, Postman collection (not in git: `npx turbo build` writes them, the site image builds them itself) | `apps/docs/scripts/generate-llms.ts` |
| `apps/docs/public/skill.md`, `public/.well-known/**`, `public/skills/*.zip` (not in git, like the rows above), `plugins/pachca/evals/mocks/pachca/_tools.json`, and the `version` in `plugins/pachca/plugin.json`, `.codex-plugin/plugin.json`, `.claude-plugin/plugin.json`, `.cursor-plugin/plugin.json` | the hand-written plugin in `plugins/pachca/`, checked and published by `apps/docs/scripts/skills/generate.ts` (links, MCP tool and CLI command names, size, manifests in step); the version is the top entry with product `plugin` in `apps/docs/data/releases.json`, declared by hand |
| `packages/cli/src/commands/*/*.ts` (except the hand-written `auth/`, `config/`, `bots/listen-events.ts` and `messages/watch.ts`; the top-level `src/commands/*.ts` are hand-written too), `src/data/*.json` (except `changelog.json`), `README.md`, `oclif.manifest.json`, `CHANGELOG.md` (not in git: `npx turbo build` writes them, and every CI job that needs them builds them) | `packages/cli/scripts/generate-cli.ts` from the spec, then the CLI build (`CHANGELOG.md` from `src/data/changelog.json`) |
| `sdk/go/generated/**`, `sdk/kotlin/generated/**`, `sdk/swift/generated/**` (not in git: `npx turbo run generate` writes them; an SDK release commits them on commit R, which the version tags point at, so Go modules, SwiftPM and JitPack install by the tag and not from a branch; the hand-written `go.mod` and Gradle files stay in git) | `packages/generator` from `packages/spec/openapi.yaml` (`npx turbo run generate`) |
| `sdk/typescript/src/generated/**`, `sdk/python/generated/pachca/**` (except the hand-written `py.typed`), `sdk/csharp/generated/*.cs` and `examples.json` (not in git: `npx turbo run generate` writes them, the SDK build and typecheck and the docs site depend on it, and the publish jobs generate them from the version tag; `sdk/typescript/src/index.ts`, `pyproject.toml`, `Pachca.csproj`, `README.md` and `.gitignore` there are hand-written) | `packages/generator` from `packages/spec/openapi.yaml` (`npx turbo run generate --filter=@pachca/sdk`, likewise `@pachca/python` and `@pachca/csharp`: through turbo, so the parser and the spec it reads are built first) |
| `integrations/n8n/nodes/Pachca/V2/**`, `nodes/Pachca/SharedRouter.ts`, `Pachca.node.ts`, `PachcaTrigger.node.ts`, `Pachca.node.json`, `PachcaTrigger.node.json`, `credentials/PachcaApi.credentials.ts` (in git: n8n's community package scanner lints the source of the release commit from GitHub; `nodes/Pachca/GenericFunctions.ts`, `nodes/Pachca/V1/**` and the svg icons are hand-written) | `integrations/n8n/scripts/generate-n8n.ts` from `packages/spec/openapi.en.yaml` (then `npx turbo run generate-n8n --filter=n8n-nodes-pachca`: through turbo, so the parser and the spec it reads are rebuilt first) |
| `apps/docs/data/apps-reference.json` (not in git: the docs build writes it) | the code of `packages/app-sdk` and `packages/app-react`, the examples `packages/app-tests/apps/docs-*` and the texts in `apps/docs/data/apps-reference.yaml`, by `apps/docs/scripts/generate-apps-reference.ts` (`npx turbo run generate-apps-reference --filter=@pachca/docs`). A changed command, flag, field, hook or code of the app SDK needs its line in the YAML: the generator names it |
| `packages/app-sdk/src/generated/**` (not in git, like the SDKs) | `packages/generator` (`--lang apps`) from `packages/spec/openapi.yaml` (`npx turbo run generate --filter=@pachca/app-sdk`) |
| `AGENTS.md` (this file) | `apps/docs/scripts/skills/generate.ts` (`generateAgentsMd()`) |

The table is for reading. The scripts read one list, `scripts/lib/generated.mjs`:
for every output its files, whether it is in git, its product, the turbo task
that writes it and the hand-written files among them (`except`).
`scripts/lib/products.mjs` and `check-generated-sync` take their paths from it.
`scripts/check-generated-list.mjs` (`bun run check:generated-list` after
`npx turbo build`, in CI after `check-generated-sync`) fails when `.gitignore`,
`.gitattributes`, `.dockerignore` or the turbo `outputs` disagree with it on the
files on disk. A new output, or a new hand-written file among outputs, goes into
the list first, and the check names every file that still needs a line.

CI enforces this: `scripts/check-generated-sync.mjs` runs the SDK generators,
`bun turbo build` and the n8n generator, and fails the PR if any committed generated
path drifts from its source. `.gitattributes` marks the committed ones
`linguist-generated`, so GitHub collapses them in PR diffs. Files that are
not in git have no diff: read them on disk after the build, and the release
plan in the CI job summary lists what users get from them: the API and the
MCP tools, the CLI commands, the TypeScript SDK, the n8n operations and the
docs pages whose source changed.
`scripts/release-plan.mjs` (`bun run check:release-plan`) regenerates
the base and the head and compares each product's build. On a task (a PR into
`develop`, against `origin/develop`) builds may change and no release may be
declared. On a release PR or a hotfix (against `origin/main`) it fails when a
product's build changed without a release entry, or a release entry comes
without a build change. Its table and the changed build files are in the CI
job summary. A release entry is a top
version the base does not have: a line added to an entry already in `main`
counts only for a package whose top version npm does not have yet (the plan
asks npm, and fails when npm does not answer). `scripts/check-changelog-sync.mjs`
checks that a hand-written release names one version everywhere it is declared,
and that a new plugin version is one semver step above the one in `main`.

## Repo-specific gotchas

- A new MDX component must be registered in **three** places: `apps/docs/components/mdx/mdx-components.tsx`, `apps/docs/components/api/markdown-content.tsx`, and a handler in `apps/docs/lib/mdx-expander.ts` (else raw tags leak into generated `.md`/`llms-full.txt`).
- Next.js middleware lives in `apps/docs/proxy.ts` (Next 16 renamed `middleware.ts` → `proxy.ts`; both present fails the build).
- After changing `typespec.tsp`, always `npx turbo build --filter=@pachca/spec --force` — otherwise `openapi.yaml` stays stale. It is not in git, so switching branches leaves the last build on disk too: run scripts that read the spec or the manifest through turbo (`bun turbo dev`, `npx turbo run <task> --filter=...`), not straight from a package folder.
- Snapshot regeneration for `packages/generator` is a bulk snapshot rewrite. Use `cd packages/generator && npm run regen-snapshots` (backed by top-level `scripts/regen-generator-snapshots.ts`) instead of ad-hoc `bun -e` one-offs or the old `bin/` / `tests/` helpers.
- Restart the docs dev server after changing component registrations or new TS/TSX files (Turbopack HMR misses them).
- Hand-written files must stay out of a turbo task's `outputs` globs, and every file the task generates inside its package folder must be in them. On a cache **hit** turbo restores every declared output over the working tree, silently reverting hand edits — the package script alone keeps them, so it looks intermittent — and leaves an undeclared output missing. `generate-n8n` declares `nodes/**/*.ts` and `nodes/Pachca/*.node.json`, so `nodes/Pachca/GenericFunctions.ts` and `nodes/Pachca/V1/**` are excluded by negation in `turbo.json`; keep new hand-written node files excluded too. Likewise the `generate` outputs of `@pachca/sdk`, `@pachca/python` and `@pachca/csharp` name only generated paths, so `pyproject.toml`, `py.typed`, `Pachca.csproj` and the READMEs next to them stay out, and the shared `build` task declares only build folders: the CLI's `oclif.manifest.json`, `src/data/commands.json` and `CHANGELOG.md` are outputs of `@pachca/cli#build`, so the hand-written `CHANGELOG.md` of n8n is none. `bun run check:generated-list` checks both directions on the files on disk.
- A new file the n8n generator writes is already in the `n8n node` entry of `scripts/lib/generated.mjs` (it takes `nodes/**` and `credentials/**`). It needs a `linguist-generated` line in the n8n block of `.gitattributes` and an entry in the `generate-n8n` outputs in `turbo.json`, and it is committed with the change: `bun run check:generated-list` names what is missing, `check-generated-sync` reports it as untracked, and `lint:scan`, which lints only what git tracks, as n8n's scanner does, fails without it. A new hand-written file there goes into the entry's `except`. The package scripts `lint`, `typecheck`, `test`, `build` and `dev:n8n` in `integrations/n8n` need the generated node on disk: generate it first (`npx turbo run generate-n8n --filter=n8n-nodes-pachca`) or run them through turbo.
- A hand-written CLI command inside a generated section of `packages/cli/src/commands` (like `bots/listen-events.ts`) needs a `!` line in `.gitignore` (the generated commands are ignored file by file) and a `!` entry in the `generate-cli` outputs in `turbo.json`. `packages/cli/scripts/check-hand-written.mjs` (part of `turbo check`) fails until both are there. It also goes into `except` of the `CLI commands` entry in `scripts/lib/generated.mjs` and gets a `!` line in `.dockerignore` (`bun run check:generated-list`). The package scripts `test`, `typecheck` and `dev` in `packages/cli` need the generated commands on disk: build first (`npx turbo build --filter=@pachca/cli`) or run them through turbo.
- The SDK code of all six languages is generated on the fly, so a branch switch leaves the last generation on disk. The package scripts in `sdk/typescript` (`build`, `typecheck`, `test:node`, `verify`), the Python checks, `dotnet build` in `sdk/csharp/generated`, and the Go, Kotlin and Swift builds, examples and tests (`sdk/go/examples`, `sdk/go/tests`, `sdk/kotlin/generated`, `sdk/swift/examples`, `sdk/swift/tests`, the root `Package.swift`) need it there: generate it first (`npx turbo run generate`, or `bun run sdk:build`, which generates and builds every SDK) or run them through turbo.
- The plugin `version` is declared like every product's: a plugin release is a new entry with product `plugin` on top of `apps/docs/data/releases.json`, exactly one semver step above the top `plugin` entry in `main` (patch, minor or major). The docs build writes that version into the four plugin manifests, so never type it there. A task that changes `plugins/pachca` (all but `evals/`) adds no entry: the release PR declares the version for everything merged since `main`, and a hotfix declares it in its own PR. With the entry in place, run `npx turbo build` and commit the manifests with it. Hosts take the plugin from `main`, so every plugin version there is out: `scripts/release-plan.mjs` fails on a changed plugin without a new top entry (a line added to an entry already in `main` does not count), and `scripts/check-changelog-sync.mjs` on a version that skips a step or goes down, or a manifest that does not carry it. The step is a patch for edits and new skills, a minor when a skill is split or merged, a major when one is removed or renamed (`docs/releases.md`, «Какой шаг выбирать»). If a manifest still shows the old version after the build, rerun with `--force`.
- The ten ready apps of `packages/create-app/examples.json` (`packages/app-tests/apps/docs-purchases`, `docs-tasks`, `docs-crm`, `docs-vacations`, `docs-duty`, `docs-rooms`, `docs-poll`, `docs-whiteboard`, `docs-requests`, `docs-onboarding`) ship inside `@pachca/create-app`: its build copies them into `dist/examples` (`packages/create-app/scripts/copy-examples.mjs`), and `npm create @pachca/app@latest <folder> -- --from <name>` gives an author one of them whole. So editing one of them is an `apps` build change (`scripts/lib/products.mjs` lists their folders under `apps`, without the `_generated/` and `.preview/` that `check` and `preview` leave there): a task PR into `develop` adds no entry, and the next release PR declares `apps`. Each of them needs a `preview.ts` (the copy script fails without it), and `npx pachca-app check` type-checks it against the functions, so a changed function or result shape means updating its samples too.
- The screen blocks `packages/app-tests/apps/docs-components/src/blocks/*.tsx` ship inside `@pachca/app-react`: its build copies them into `dist/blocks` with a `README.md` that lists them (`packages/app-react/scripts/copy-blocks.mjs`), an agent that builds an app reads them there, and the «Блоки экрана» page of the docs shows the same files. So editing one of them is an `apps` build change too, declared by the next release PR. A block is one file with one exported function of the same name, a `/** comment */` right above it and a line in `BLOCKS` of `index.ts` there; from its app it imports only `_generated/api`. The copy script fails on anything else.

## Deep-dive docs (read before the relevant task)

- `CONTRIBUTING.md` — full layout, generation pipeline, build/check, workflow.
- `docs/api-audit.md` — **canonical** API-audit & backend-sync process (run on "проверь API"): scope, what to check, version/changelog bumps, backend sync checkpoint.
- `docs/updates-format.md` — rules for the updates feed entries `apps/docs/content/updates/<date>.md`, one per release, written by the release PR or a hotfix (samples at the top; `bun run check:updates` checks what a script can), and for the package release entries in `apps/docs/data/releases.json` (breaking the parser rules breaks the updates page).
- `docs/docs-conventions.md` — MDX 3-place registration, Turbopack/TypeSpec gotchas, headings & design-system rules.
- `docs/releases.md` — **canonical** package publishing & versioning: how CLI/n8n/generator/SDK/MCP manifest reach the registries, the `release-plan` build gate (a product's build changed ↔ a release entry), the `check-changelog-sync` version check and the `check-release` publish gate, version rules (CalVer/semver, exact next step), and how to cut a release.
