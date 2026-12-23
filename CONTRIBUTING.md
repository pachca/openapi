# Contributing

This repo is the Pachca API platform: one TypeSpec description generates
the OpenAPI spec, the docs site, the CLI, the SDKs, the n8n node, and the
AI-agent artifacts. **TypeSpec is the single source of truth — almost
everything else is generated.** Read this before changing anything.

> Using the Pachca API (not contributing here)? See `skill.md`,
> `/llms.txt`, the plugin in `plugins/pachca/`, or <https://dev.pachca.com> —
> not this file.

## Layout

| Path                                    | What                                                                                                                                                                                                                                     |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/spec`                         | TypeSpec (`typespec.tsp`) → `openapi.yaml`; English overlay, examples                                                                                                                                                                    |
| `packages/cli`                          | oclif CLI `@pachca/cli`, generated from OpenAPI                                                                                                                                                                                          |
| `packages/generator`                    | Multi-language SDK generator                                                                                                                                                                                                             |
| `packages/openapi-parser`               | Shared OpenAPI parser                                                                                                                                                                                                                    |
| `packages/app-sdk`                      | SDK of Pachca apps `@pachca/app-sdk`: types, function builders, the build, the `pachca-app` commands and the template of a new app; `src/generated` is generated from OpenAPI |
| `packages/app-react`                    | React hooks of apps `@pachca/app-react` and components in Pachca's design system `@pachca/app-react/ui` (`src/ui`); goes out with `@pachca/app-sdk` under one number |
| `packages/create-app`                   | `npm create @pachca/app`: a new app from the template of `@pachca/app-sdk`, or a whole ready app with `--from <name>` from the list `examples.json`; goes out with `@pachca/app-sdk` under one number |
| `packages/app-tests`                    | Private: tests of the app SDK on real apps. `apps/docs-*` are the examples the docs pages show, compiled by the tests. The ones named in `packages/create-app/examples.json` also ship inside `@pachca/create-app` (`--from`), so editing one of them is an `apps` build change, declared by the next release PR |
| `packages/mcp-manifest`                 | npm package `@pachca/mcp-manifest`: the MCP tool manifest and its JSON Schema, copied from `packages/spec` by the build, and the knowledge skills of `plugins/pachca/skills` for a server that serves them                               |
| `apps/docs`                             | Next.js 16 docs site (dev.pachca.com): `content/` MDX, `lib/`, `scripts/` generators, `public/` generated artifacts                                                                                                                      |
| `n8n-nodes-pachca` / `integrations/n8n` | n8n community node                                                                                                                                                                                                                       |
| `plugins/pachca`                        | The Pachca plugin for Claude Code, the Claude app, Codex, VS Code and GitHub Copilot, and Cursor: hand-written skills, MCP configs and one manifest per host; checked, versioned and published by `apps/docs/scripts/skills/generate.ts` |

## Build & check

Toolchain: Turborepo + bun.

```bash
npx turbo build      # compiles TypeSpec + builds every package + regenerates all generated files
npx turbo check      # lint + typecheck + knip + format:check + test — CI runs this; MUST pass before commit
bun turbo dev        # docs dev server (http://localhost:3000)
```

`check` is capped to fit a 16 GB laptop: turbo runs half the cores' worth of tasks (`concurrency` in `turbo.json`), vitest at most half the cores per package, and `packages/app-tests`, which builds apps and starts headless Chrome per file, two workers.

Targeted regeneration:

| Regenerate                                                 | Command                                             |
| ---------------------------------------------------------- | --------------------------------------------------- |
| OpenAPI only (after editing `typespec.tsp`)                | `npx turbo build --filter=@pachca/spec --force`     |
| MCP manifest and its npm copies                            | `npx turbo build --filter=@pachca/mcp-manifest`     |
| llms / skill publishing and checks / postman / per-page md | `npx turbo run generate-llms --filter=@pachca/docs` |
| CLI commands                                               | `npx turbo run generate-cli --filter=@pachca/cli`   |
| Generator test snapshots                                   | `cd packages/generator && npm run regen-snapshots`  |
| Everything (before commit)                                 | `npx turbo build`                                   |

If the generator step fails with `Cannot find module @pachca/openapi-parser`:
`bun install` → `npx turbo run build --filter=@pachca/openapi-parser --force`
→ `npx turbo run build --filter=@pachca/generator --force` →
`npx turbo build --force`.

## Generation pipeline

```
typespec.tsp → openapi.yaml → (llms / cli / sdk / docs / n8n)
```

Edit **only** the source; never hand-edit generated output:

| Generated                                                                                                                                                                                                                                                                                                                                                                                         | Source of truth                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/spec/openapi.yaml` (not in git)                                                                                                                                                                                                                                                                                                                                                         | `packages/spec/typespec.tsp`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `packages/spec/openapi.en.yaml` (not in git)                                                                                                                                                                                                                                                                                                                                                      | the spec + `packages/spec/overlay.en.yaml`, `scripts/apply-overlay.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `packages/spec/mcp-manifest.json` (not in git)                                                                                                                                                                                                                                                                                                                                                    | the spec + `packages/spec/mcp-core.ts`, `mcp-tools.ts`, `scripts/generate-mcp-manifest.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `packages/mcp-manifest/mcp-manifest.json`, `mcp-manifest.schema.json`, `skills/**` (not in git)                                                                                                                                                                                                                                                                                                   | copies of `packages/spec/mcp-manifest.json`, the hand-written `packages/spec/mcp-manifest.schema.json` and the knowledge skills of `plugins/pachca/skills` with the Markdown files their `SKILL.md` links; a changed manifest is a release: a new entry with product `mcp` on top of `apps/docs/data/releases.json` declares the version, and the same version goes on top of `packages/mcp-manifest/CHANGELOG.md`, into its `package.json` and into the root `server.json`. A changed knowledge skill changes the package too, so it ships with an `mcp` release as well (a patch step: texts) |
| `apps/docs/public/llms*.txt`, `public/**/*.md`, Postman collection (not in git)                                                                                                                                                                                                                                                                                                                   | `apps/docs/scripts/generate-llms.ts` + `apps/docs/content/**`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `apps/docs/public/skill.md`, `public/.well-known/**`, `public/skills/*.zip` (not in git), the `version` in the plugin manifests                                                                                                                                                                                                                                                                   | `plugins/pachca/**` (hand-written) via `apps/docs/scripts/skills/generate.ts`; the version from the top `plugin` entry in `apps/docs/data/releases.json`                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `packages/cli/src/commands/*/*.ts` (except the hand-written `auth/`, `config/`, `bots/listen-events.ts`, `messages/watch.ts`; the top-level `src/commands/*.ts` are hand-written too), `src/data/*.json` (except `changelog.json`), `README.md`, `oclif.manifest.json`, `CHANGELOG.md` (all not in git)                                                                                           | the spec via `packages/cli/scripts/generate-cli.ts` and `README.template.md`, then the CLI build (`oclif manifest`, `patch-manifest.js` renders `CHANGELOG.md` from `src/data/changelog.json`, `emit-commands.ts`)                                                                                                                                                                                                                                                                                                                                                                              |
| `AGENTS.md`                                                                                                                                                                                                                                                                                                                                                                                       | `apps/docs/scripts/skills/generate.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `apps/docs/data/apps-reference.json` (not in git) | the code of `packages/app-sdk` and `packages/app-react` (hooks, and the components of `src/ui` with their JSDoc), the examples `packages/app-tests/apps/docs-*` and the texts in `apps/docs/data/apps-reference.yaml`, by `apps/docs/scripts/generate-apps-reference.ts` |
| `packages/app-sdk/src/generated/**` (not in git) | `packages/generator` (`--lang apps`) from `packages/spec/openapi.yaml` |
| `packages/create-app/dist/examples/**` (not in git: the create-app build writes it) | the apps of `packages/create-app/examples.json` in `packages/app-tests/apps`, copied by `packages/create-app/scripts/copy-examples.mjs` with `index.json` (the `<title>` and the manifest `description` of each, for `--list`); edit the app in `packages/app-tests/apps`, and the next release PR declares `apps` |
| `sdk/go/generated/**`, `sdk/kotlin/generated/**`, `sdk/swift/generated/**` (not in git: `turbo run generate` writes them; an SDK release commits them on commit R, which the version tags point at, so Go modules, SwiftPM and JitPack install by the tag; hand-written `go.mod` and Gradle files stay in git) | `packages/generator` from `packages/spec/openapi.yaml` |
| `sdk/typescript/src/generated/**`, `sdk/python/generated/pachca/**` (except hand-written `py.typed`), `sdk/csharp/generated/*.cs` and `examples.json` (not in git: `turbo run generate` writes them, the publish jobs generate them from the version tag)                                                                                                                                         | `packages/generator` from `packages/spec/openapi.yaml`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `integrations/n8n/nodes/Pachca/V2/**`, `nodes/Pachca/SharedRouter.ts`, `Pachca.node.ts`, `PachcaTrigger.node.ts`, `Pachca.node.json`, `PachcaTrigger.node.json`, `credentials/PachcaApi.credentials.ts` (in git: n8n's community package scanner lints the source of the release commit from GitHub; `nodes/Pachca/GenericFunctions.ts`, `nodes/Pachca/V1/**` and the svg icons are hand-written) | `packages/spec/openapi.en.yaml` via `integrations/n8n/scripts/generate-n8n.ts` (`npx turbo run generate-n8n --filter=n8n-nodes-pachca`)                                                                                                                                                                                                                                                                                                                                                                                                                                                         |

No SDK code is in git, so a fresh clone or a branch switch has none or a stale
one: the SDK builds, examples and tests (`sdk/*`, the root `Package.swift`)
need `npx turbo run generate` first, or `bun run sdk:build`, which generates and
builds every SDK.

The table is for reading. The scripts read one list of generated paths,
`scripts/lib/generated.mjs`: for every output its files, whether it is in git,
the product that ships it, the turbo task that writes it and the hand-written
files among them (`except`). `scripts/lib/products.mjs` (what
`scripts/release-plan.mjs` hashes) and `scripts/check-generated-sync.mjs` take
their paths from it. `.gitignore`, `.gitattributes`, `.dockerignore` and
`turbo.json` cannot import it, so `scripts/check-generated-list.mjs`
(`bun run check:generated-list`, after `npx turbo build`) checks them against it
on the files on disk:

- an output that is not in git is untracked, ignored by `.gitignore` and left
  out of the docker context by `.dockerignore`;
- a committed output is tracked, not ignored and `linguist-generated`, and no
  other file is. An output where the generator writes one JSON field (`field`
  in the list: the `version` of the four plugin manifests) is the exception:
  the rest of the file is written by hand, so it is committed and not marked;
- no tracked file is ignored, and an ignored file in an output folder belongs to
  an entry (a new output the list does not know fails);
- every file a task generates inside its package folder is among its turbo
  `outputs`, and no hand-written file of a package is.

A new generator output, or a new hand-written file among outputs, goes into the
list first. The check then names every file that still needs a line, and CI runs
it after `check-generated-sync`.

After a build, review the regenerated files; a stale version
sitting in a generated file means regeneration didn't run — debug it,
don't hand-patch.

A generated file that is not in git stays on disk as the last build left it,
also after `git switch`. Run whatever reads the spec or the manifest through
turbo (`bun turbo dev`, `npx turbo run generate-mcp --filter=@pachca/spec`),
which rebuilds them first. Every CI job that needs them builds them too, and a
publish job checks the tarball with `scripts/check-npm-pack.mjs` before
`npm publish`.

In `packages/cli`, the package scripts `test`, `typecheck` and `dev` need the
generated commands and data on disk: build the CLI first
(`npx turbo build --filter=@pachca/cli`), or run them through turbo
(`npx turbo run test --filter=@pachca/cli`), which builds it. A hand-written
command inside a generated section (like `bots/listen-events.ts`) needs a `!`
line in `.gitignore` and a `!` entry in the `generate-cli` outputs in
`turbo.json`: `packages/cli/scripts/check-hand-written.mjs` (part of
`turbo check`) fails until both are there. It also goes into `except` of the
`CLI commands` entry in `scripts/lib/generated.mjs` and gets a `!` line in
`.dockerignore`, which `bun run check:generated-list` checks.

For `packages/generator` snapshot fixtures, use `npm run regen-snapshots`
(backed by top-level `scripts/regen-generator-snapshots.ts`) instead of
ad-hoc `bun -e` commands or the old `bin/` / `tests/` helpers.

## Agent skills and the plugin

`plugins/pachca` is the Pachca plugin. Claude Code and the Claude app read
`.claude-plugin/plugin.json` and `.mcp.json`, and so does VS Code: it checks the
Claude manifest before a root `plugin.json` without the Agent Plugins `$schema`.
Codex reads its own `.codex-plugin/plugin.json` and `.mcp.json`. GitHub Copilot
CLI reads the root `plugin.json` in its legacy format, with skills from `skills/`
and the server from `.mcp.json`. Cursor reads `.cursor-plugin/plugin.json`, whose MCP
server sends the token from `PACHCA_TOKEN`. The marketplaces at the repository
root (`.claude-plugin/`, `.cursor-plugin/`, `.agents/plugins/`) all point at
`./plugins/pachca`.

The root `plugin.json` must not declare the Agent Plugins `$schema`. Codex reads
such a root manifest before its own and then caps the plugin's MCP tools at
64 KB of tool specs (`codex-rs/core/src/mcp_tool_exposure.rs`): only the first
28 or so Pachca tools by name would reach the agent, without
`pachca_send_message`. The build fails on that.

Everything in the plugin is written by hand except the `version` of its four
manifests. The version is declared like every product's: a plugin release is a
new entry with product `plugin` on top of `apps/docs/data/releases.json`, one
semver step above the top `plugin` entry in `main` (from `1.0.18` to `1.0.19`,
`1.1.0` or `2.0.0`). Which step is in `docs/releases.md` («Какой шаг выбирать»):
a patch for edits and new skills, a minor when a skill is split or merged, a
major when one is removed or renamed. Hosts take the plugin from `main`, so
every version in `main` is out: a plugin that changed since `main` needs a new
entry when it is released, and a line added to an entry already in `main`
declares nothing. A task into `develop` that changes the plugin adds no entry:
the release PR declares the version for everything merged since `main`, and a
hotfix declares it in its own PR. The docs build reads the top entry and writes
the version into the four manifests. It reads nothing but the checkout, so a
commit gets the same version on any machine, without `.git` too. Do not edit the
version in the manifests. With the entry in place, run `npx turbo build` and
commit the manifests with it; if a manifest still shows the old version, rerun
with `--force`. On a release PR or a hotfix, `scripts/release-plan.mjs` fails
when the plugin files (all but `evals/`) changed since `main` without a new top
version, or a new one comes without such a change. `scripts/check-changelog-sync.mjs` fails on
a version that skips a step or goes down, and on a manifest that does not carry
it.

Skills live in `skills/<name>/`. Knowledge skills are named `pachca` or
`pachca-<topic>`, keep only `name` and `description` in the frontmatter, and the
agent picks them by description. The build publishes them on dev.pachca.com: the
discovery index, `/skill.md` and `/skills/<name>.zip` for uploads. The user can
also call a skill directly (`/pachca:pachca-watch-thread` in Claude Code). The
build still accepts commands: skills with any other name, `argument-hint` and
`disable-model-invocation: true`, plus `agents/openai.yaml` with
`policy.allow_implicit_invocation: false` for Codex. Commands run only when
the user calls them and are not published. The plugin has none: a task the agent
can do from an ordinary request belongs in a skill. A command says in words what
the user gives with it, without `$ARGUMENTS`, which only some programs fill in.
The build fails on a broken link, a missing MCP tool, CLI command or skill, an
internal id, or manifests out of step; see `apps/docs/scripts/skills/generate.ts`.

Evals live in `plugins/pachca/evals` and run with `claude plugin eval`
(Claude Code 2.1.269+). Each run calls the model with your own account:

```bash
cd plugins/pachca
# Routing: the right skill fires for a request, no sibling does
claude plugin eval . --tag routing --ablation none --model claude-sonnet-5-5 -j 6
# Knowledge: answers with the plugin and without it; the delta is what skills add
claude plugin eval . --tag knowledge --model claude-sonnet-5-5 -j 6
# Actions through the MCP server, answered by mocks
claude plugin eval . --tag action --ablation none --model claude-sonnet-5-5
```

`--tag pachca-messaging` (any skill name) narrows a run to one skill. Run the
cases of a skill after changing it, and add a case when a skill learns a rule.
A case is a folder with `case.yaml`; actions keep MCP mocks next to it in
`mocks/pachca/<tool>.md`, and the build writes the tool schemas they need
into `evals/mocks/pachca/_tools.json` from the MCP manifest. Results go to
`evals/results/` (gitignored).

## Workflow

1. Edit source.
2. `npx turbo build`
3. `npx turbo check` — fix until green. If you changed which files a generator
   writes, or added a hand-written file among them, also run
   `bun run check:generated-list`.
4. `bun run check:release-plan`: it regenerates the merge-base and your
   branch, uncommitted changes and new files included (in CI, the commit),
   and shows, per product, whether its build changed, whether a release is
   declared, and the changed build files. The rule comes from the branch: a
   task (any branch into `develop`) is compared with `origin/develop` and
   declares no release; a `release/*` or `hotfix/*` branch is compared with
   `origin/main` and declares a release for exactly the products whose build
   changed (`docs/releases.md`). It also lists what users get, which the PR diff
   cannot show because the CLI and SDK code is not in git: the operations, schemas
   and MCP tools of the regenerated `openapi.yaml` and `mcp-manifest.json`,
   the CLI commands with their changed flags and args, the TypeScript SDK
   methods with their signatures and its types, the n8n operations, and the
   dev.pachca.com pages whose source changed. Each list stops at 40 lines
   with an "and N more" line. For the code itself,
   `node scripts/release-plan.mjs --keep <dir>` keeps both builds, the spec
   and the manifest included, for `diff -r <dir>/base <dir>/head`. The docs site artifacts in
   `apps/docs/public` are not in git either: after the build read them on disk.
5. Branch from `origin/develop` (`git fetch origin develop` first) and open
   the PR into `develop`. **Never push to `develop` or `main`.** A task
   carries no versions: they go into the release PR. `main` is the released
   state and moves only two ways: promote fast-forwards it to `develop` when
   a release PR (`release/<date>` into `develop`) merges, and a hotfix PR
   (`hotfix/<name>` from `origin/main` into `main`) lands a fix that must
   ship now, with its versions. «PR route» rejects any other PR into `main`.
   After a hotfix, `back-merge.yml` opens a `back-merge/*` PR into `develop`,
   merged only with «Create a merge commit». The rulesets enforce the rest:
   pull requests only, «PR route», «Lint, typecheck, format», «Generate and
   build», «Build and validate» and «Site image» green on a branch that is up
   to date with its base; `main` takes squash merges and the promote push of
   the release app, `develop` takes squash merges and the back-merge's merge
   commit. Nothing commits to either branch from CI. The SDK code is not in
   git: an SDK release commits it on commit R, which the version tags point
   at (`scripts/release-commit.mjs`). Release tags
   (`v*`, `sdk/go/generated/v*`, `n8n-v*`) are created once and never moved
   or deleted. Once a day `registries.yml` checks that the top version of each
   npm package in `releases.json` on `main` reached its registries, tags and
   GitHub Releases, and a Pachca bot reports to the team chat what did not.
   The whole flow: `docs/releases.md`.

## Deep-dive docs

| Topic                                                                     | Doc                                                  |
| ------------------------------------------------------------------------- | ---------------------------------------------------- |
| API audit & sync with backend (the full canonical process)                | [docs/api-audit.md](docs/api-audit.md)               |
| `updates.mdx` / `releases.json` / changelog format                        | [docs/updates-format.md](docs/updates-format.md)     |
| MDX/component conventions, Turbopack & TypeSpec gotchas, design system    | [docs/docs-conventions.md](docs/docs-conventions.md) |
| Publishing packages (CLI, n8n, generator, SDK, MCP manifest) and versions | [docs/releases.md](docs/releases.md)                 |

Agent-facing repo entry point: `AGENTS.md` (generated). Claude project
instructions: `CLAUDE.md`.
