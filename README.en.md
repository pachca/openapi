# Pachca API

[![CI](https://github.com/pachca/openapi/actions/workflows/check.yml/badge.svg)](https://github.com/pachca/openapi/actions/workflows/check.yml)
[![npm](https://img.shields.io/npm/v/@pachca/sdk)](https://www.npmjs.com/package/@pachca/sdk)
[![npm](https://img.shields.io/npm/v/@pachca/cli)](https://www.npmjs.com/package/@pachca/cli)
[![npm](https://img.shields.io/npm/v/@pachca/generator)](https://www.npmjs.com/package/@pachca/generator)
[![npm](https://img.shields.io/npm/v/@pachca/mcp-manifest)](https://www.npmjs.com/package/@pachca/mcp-manifest)
[![npm](https://img.shields.io/npm/v/@pachca/app-sdk)](https://www.npmjs.com/package/@pachca/app-sdk)
[![npm](https://img.shields.io/npm/v/n8n-nodes-pachca)](https://www.npmjs.com/package/n8n-nodes-pachca)
[![PyPI](https://img.shields.io/pypi/v/pachca-sdk)](https://pypi.org/project/pachca-sdk/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

> Русская версия: [README.md](README.md)

Everything for working with the API of [Pachca](https://pachca.com), a team chat app: the docs, an MCP server and skills for AI agents, a CLI, SDKs in six languages, an SDK for apps inside Pachca and an n8n node. The API is described in TypeSpec, and the rest is built from that description: the OpenAPI spec, the method pages, the CLI, the SDKs, the n8n node, the MCP server's tool set and the files for agents. The skills are written by hand, and the build checks them against the same description.

| What | For whom | In this repo |
|------|----------|--------------|
| [MCP server](#mcp-server) | An employee in a program with an AI agent: one tool per API method | tool set: sources in `packages/spec`, package `packages/mcp-manifest`; the server itself runs in Pachca's backend |
| [CLI](#cli) | The terminal, scripts, CI and agents with a terminal | `packages/cli` |
| [Skills and plugin](#skills-and-plugin) | An agent with the MCP server, the CLI or code on the API: twelve skills on Pachca tasks that take several steps, and the Pachca plugin for Claude Code, the Claude app, Codex, VS Code and Cursor | `plugins/pachca` |
| [SDKs](#sdk) and the [generator](#generator) | Your own code in TypeScript, Python, Go, Kotlin, Swift and C# | `sdk/`, `packages/generator` |
| [Apps](#apps) | A team that needs its own tool right in Pachca: requests, a schedule, a register. An agent or a developer writes the code, screens are built from ready components in Pachca's design system, Pachca hosts it and keeps the data | `packages/app-sdk`, `packages/app-react`, `packages/create-app`, examples in `packages/app-tests/apps` |
| [n8n](#n8n) | Automations without code | `integrations/n8n` |
| [Docs](https://dev.pachca.com) and [files for agents](#ai-integrations) | Developers and agents: guides, methods, `llms.txt`, Markdown of every page | `apps/docs` |
| [OpenAPI](https://dev.pachca.com/openapi.yaml) | Any tool that reads OpenAPI | `packages/spec` |

**Docs**: https://dev.pachca.com · **OpenAPI**: https://dev.pachca.com/openapi.yaml · **Authorization**: https://dev.pachca.com/api/authorization · **Changelog**: https://dev.pachca.com/updates · **Postman/Bruno**: https://dev.pachca.com/pachca.postman_collection.json

## MCP server

`https://mcp.pachca.com/mcp` — one tool per API method. Which tools an agent sees depends on the employee's role, the workspace plan and the kind of token. Claude Code, Claude, VS Code and GitHub Copilot, Codex and the ChatGPT desktop app sign in through the browser, other clients send a token in a header. The server is published in the official MCP Registry as `com.pachca/mcp`, described by [`server.json`](server.json). The server gives each method's rules in its tool descriptions and the general rules of conduct in its instructions, and the [skills](#skills-and-plugin) help the agent finish tasks that take several steps; they install separately, with one command.

```bash
claude mcp add --transport http pachca https://mcp.pachca.com/mcp
```

**Docs (Russian)**: [dev.pachca.com/guides/mcp](https://dev.pachca.com/guides/mcp/overview) · **Connecting clients (Russian)**: [dev.pachca.com/guides/mcp/connect](https://dev.pachca.com/guides/mcp/connect), in English: [mcp-clients.md](https://dev.pachca.com/.well-known/skills/pachca/references/mcp-clients.md) · **Tool manifest**: [`@pachca/mcp-manifest`](packages/mcp-manifest)

## CLI

```bash
# Without installing (npx)
npx @pachca/cli messages create --entity-id=123 --content="Hello!" --token $PACHCA_TOKEN

# For regular use
npm install -g @pachca/cli
pachca auth login
pachca messages create --entity-id=123 --content="Hello!"

# Built-in API reference right in the terminal (for agents)
pachca api ls                          # list every endpoint
pachca api POST /messages --describe   # params, body, example
pachca api POST /messages -F 'message[entity_id]=123' -f 'message[content]=Hello'  # direct request
```

Every API method is available as a command: typed flags, validation, four output formats (table, JSON, YAML, CSV), cursor pagination, multiple auth profiles, and a non-interactive mode for CI and AI agents. The `pachca api` command sends direct requests to any method and ships a built-in API reference (`ls`, `--describe`, `--spec`, `--docs`) from the same OpenAPI spec — an agent never needs to open the docs website.

An agent that can run commands does everything through the CLI that it does through the MCP server and spends less of the model's context: it learns the commands from `--help`. The [skills](#skills-and-plugin) work with the CLI too. Run `pachca auth login` in your own terminal, not in an agent's command; more in the [AI agent with the CLI](https://dev.pachca.com/guides/cli/overview#ai-agent-s-cli) section (in Russian).

**Docs**: https://dev.pachca.com/guides/cli

## Skills and plugin

Skills are know-how for Pachca tasks that take several steps: retelling a whole thread in order, a digest, connecting a client and picking a token, building a bot, an app or a script. An agent on the MCP server already gets each method's rules and the general rules of conduct from the tool descriptions and the server instructions. The skills go deeper into messaging colleagues, and tell an agent on the CLI, the API or an SDK up front what matters for the task. An MCP tool or a CLI command describes one API method, and a skill tells how to chain calls into a task. The argument reference comes from the MCP tool descriptions, `pachca <command> --help` and the method pages, so the skills do not repeat it. Skills work with any access path: the MCP server, the CLI, the API or an SDK. The agent picks a skill by itself when a task matches it.

| Skill | Use it for |
|-------|------------|
| `pachca` | The way into Pachca, leading on to the right skill: connecting over MCP, CLI or API, picking a token, a missing permission or tool |
| `pachca-messaging` | Writing, replying in a thread, mentions, drafts, scheduled messages, files |
| `pachca-reports` | Shaping a result for colleagues: a report as an `.md` file, a self-contained `.html`, PNG slides for a phone, a PDF |
| `pachca-search` | Finding a discussion, chat or employee, summarizing a thread, explaining a problem or going through the feedback in a thread, digests, reminders from a discussion |
| `pachca-watch-thread` | Watching a thread through the CLI and replying in it while the session is open, and with no thread yet, opening one under a message or starting an unattached thread with a colleague |
| `pachca-admin` | Employees, tags, chat members, API access, audit log, export, DLP |
| `pachca-bots` | A bot or integration: webhooks, events, tokens, buttons, forms, link unfurling |
| `pachca-ai-agent` | An AI agent that lives in Pachca and answers in threads |
| `pachca-apps` | An app inside Pachca: building it from a ready example, uploading a copy, opening it to colleagues, changing it, sorting out a refusal |
| `pachca-apps-design` | The screens of an app: which component to take, the sidebar and the phone, Pachca's design system or the team's own style |
| `pachca-oauth` | A bot or service acting on behalf of each employee |
| `pachca-api` | Scripts, SDKs and CI: pagination, limits, errors, files |

One command installs the skills; it needs Node.js 22.20 or newer. You can also ask the agent: "Install the Pachca skills: npx skills add https://dev.pachca.com -g -a <this program> -y".

```bash
# claude-code, codex, cursor, github-copilot, opencode, devin, cline, kilo, qwen-code, gemini-cli and others
npx skills add https://dev.pachca.com -g -a claude-code -y
```

The Pachca plugin is optional: it installs the MCP server and skills in one go in Claude Code, the Claude app, Codex, VS Code with GitHub Copilot and Cursor, and its skills update with it:

```bash
# Claude Code
claude plugin marketplace add pachca/openapi --sparse .claude-plugin plugins
claude plugin install pachca@pachca

# Codex
codex plugin marketplace add pachca/openapi --sparse .agents/plugins --sparse plugins/pachca
codex plugin add pachca@pachca

# GitHub Copilot CLI and VS Code
copilot plugin marketplace add pachca/openapi
copilot plugin install pachca@pachca

# Cursor CLI: then run /plugin in an agent session and install pachca
agent plugin marketplace add https://github.com/pachca/openapi
```

In Cursor the plugin's server connects with a personal token from the `PACHCA_TOKEN` variable. Do not add skills with `npx skills` to an agent that already has the plugin: it would get two copies of each skill. Cursor, the Claude app and signing in to Pachca are covered on the [Plugin](https://dev.pachca.com/guides/ai-agents/plugin) page, installing skills without Node.js or in GigaCode CLI in the [Manual installation](https://dev.pachca.com/guides/ai-agents/skills#ustanovka-vruchnuyu) section of the Skills page (both in Russian).

You can also call a skill directly, such as `/pachca-watch-thread` in Claude Code, or `/pachca:pachca-watch-thread` with the plugin. How to do it in other programs is in the [Calling a skill](https://dev.pachca.com/guides/ai-agents/skills#vyzov-skilla) section of the Skills page (in Russian).

Skills are written by hand in `plugins/pachca/skills/<name>/`. The build publishes them on dev.pachca.com (`/.well-known/agent-skills/index.json`, `/skill.md`) and checks their links and the MCP tool and CLI command names. Skills hold instructions only. `pachca-watch-thread` watches the thread with the CLI command `pachca messages watch`, so it needs `@pachca/cli` signed in with `pachca auth login` or a personal token in the `PACHCA_TOKEN` variable. `pachca-apps` needs Node.js 22.12 or newer (20.19 or newer in branch 20) to build an app and, to upload it, `@pachca/cli` 2026.12.0 or newer signed in as the owner or an administrator. Plugin evals for `claude plugin eval` live in `plugins/pachca/evals`; how to run them is in [CONTRIBUTING.md](CONTRIBUTING.md#agent-skills-and-the-plugin).

## n8n

A community node for [n8n](https://n8n.io/) — 19 resources, more than 100 operations, and a Pachca Trigger with automatic webhook registration.

```bash
# In n8n: Settings > Community Nodes > n8n-nodes-pachca
npm install n8n-nodes-pachca
```

Generated automatically from the OpenAPI spec, fully backward-compatible with v1.

**Docs**: [dev.pachca.com/guides/n8n](https://dev.pachca.com/guides/n8n/overview) · **Ready-made workflows (Russian)**: [dev.pachca.com/guides/n8n/workflows](https://dev.pachca.com/guides/n8n/workflows) · **[README](integrations/n8n/README.md)**

## SDK

| Language | Package | Registry |
|----------|---------|----------|
| [TypeScript](sdk/typescript/README.md) | `@pachca/sdk` | npm |
| [Python](sdk/python/generated/README.md) | `pachca-sdk` | PyPI |
| [Go](sdk/go/README.md) | `github.com/pachca/openapi/sdk/go/generated` | Go modules |
| [Kotlin](sdk/kotlin/README.md) | `com.github.pachca:openapi` | JitPack |
| [Swift](sdk/swift/README.md) | `PachcaSDK` | SPM |
| [C#](sdk/csharp/generated/README.md) | `Pachca.Sdk` | NuGet |

Every SDK follows one pattern: `PachcaClient(token)` → `client.service.method(request)`.

**Conventions:**
- **Input**: path params are passed as method arguments. A body with a single required field, such as a chat member's role, is spread into an argument too. Any other body is passed as one request object.
- **Output**: if an API response contains a single `data` field, the SDK returns its contents directly. If `meta` comes next to `data` (lists and the `New chat` method), the SDK returns the whole response: `data` and `meta`.
- Service names come from the OpenAPI tags, method names from the operationId without the prefix before `_` (`UserOperations_listUsers` → `listUsers`), and method and field names follow each language's style: `listUsers` and `createdAt` in TypeScript, `list_users` and `created_at` in Python, `ListUsers` and `CreatedAt` in Go.

**Example (TypeScript):**

```typescript
import { PachcaClient } from "@pachca/sdk";

const pachca = new PachcaClient("YOUR_TOKEN");
const users = await pachca.users.listUsers();
await pachca.reactions.addReaction(messageId, { code: "👍" }); // multi-field body → request object
```

SDKs are generated from `openapi.yaml`. The SDK code is not in git on the branches: `turbo run generate` writes it. An SDK release creates commit R, the released commit with the code generated from it. The version tags point at R, so Go, Swift and Kotlin install from the repository by tag, not from a branch. When `apps/docs/data/releases.json` gains a new `sdk` version, CI tags it and publishes it to npm, PyPI, NuGet and JitPack. Swift and Go ship through Git tags. Version rules are in [docs/releases.md](docs/releases.md).

### Generator

Instead of a prebuilt SDK, you can generate a typed client straight into your own project:

```bash
npx @pachca/generator --output ./generated --lang typescript
npx @pachca/generator --output ./generated --lang typescript,python,go,kotlin,swift,csharp
```

| Option | Description |
|--------|-------------|
| `--spec <path\|url>` | Path or URL to an OpenAPI 3.0 YAML (default: `https://dev.pachca.com/openapi.yaml`) |
| `--output <dir>` | Output directory for the generated code |
| `--lang <langs>` | Comma-separated languages: `typescript`, `python`, `go`, `kotlin`, `swift`, `csharp` |
| `--examples` | Generate `examples.json` with call examples |

**Docs**: https://dev.pachca.com/guides/sdk/overview

## Apps

An app is React screens and server functions in TypeScript that Pachca hosts. Pachca keeps the app's data, and employees open the app right in Pachca on a computer and in the Pachca app for iOS and Android. Screens are built from [ready components](https://dev.pachca.com/guides/apps/components) `@pachca/app-react/ui` in Pachca's design system. An agent with the [`pachca-apps`](#skills-and-plugin) skill or a developer builds the app.

```bash
# A new app from the template or from a ready example
npm create @pachca/app@latest notes -- --name "Notes"
npm create @pachca/app@latest vacations -- --from vacations
npm create @pachca/app@latest -- --list   # the ready examples

cd vacations
npx pachca-app check            # types, manifest scopes, hosts, imports
npx pachca-app preview --shots  # screens on sample data from preview.ts and PNG shots for the agent
npx pachca-app ship             # check, build and upload a version to Pachca
```

| Package | What's inside |
|---------|---------------|
| [`@pachca/create-app`](packages/create-app) | The template and five ready examples for `--from` |
| [`@pachca/app-sdk`](packages/app-sdk) | Function builders, the data schema, the Pachca API client for functions, the `pachca-app` command |
| [`@pachca/app-react`](packages/app-react) | Hooks for screens and the `@pachca/app-react/ui` components |

Node.js 22.12 or newer is required (20.19 or newer in branch 20). The workspace owner or an administrator uploads the app: `ship` needs `@pachca/cli` 2026.12.0 or newer signed in with `pachca auth login`. `check`, `build` and `preview` run on your computer without a sign-in and without Pachca.

**Docs (in Russian)**: [dev.pachca.com/guides/apps](https://dev.pachca.com/guides/apps/overview) · **Quickstart**: [dev.pachca.com/guides/apps/quickstart](https://dev.pachca.com/guides/apps/quickstart) · **Components**: [dev.pachca.com/guides/apps/components](https://dev.pachca.com/guides/apps/components) · **Preview on your computer**: [dev.pachca.com/guides/apps/preview](https://dev.pachca.com/guides/apps/preview)

## Testing

| Tool | How to use |
|------|------------|
| [Scalar](https://client.scalar.com/?url=https://dev.pachca.com/openapi.yaml) | Online client right in the browser — no install |
| [Postman Collection](https://dev.pachca.com/pachca.postman_collection.json) | Download and import into Postman |
| Bruno | Download the same file and import it: the + button at the top left → Import Collection |

## AI integrations

| File | Contents |
|------|----------|
| [`/llms.txt`](https://dev.pachca.com/llms.txt) | Short index: core rules, ways to work, every endpoint with links + a line map |
| [`/api/llms.txt`](https://dev.pachca.com/api/llms.txt), [`/guides/llms.txt`](https://dev.pachca.com/guides/llms.txt), [`/updates/llms.txt`](https://dev.pachca.com/updates/llms.txt) | Section indexes: methods, guides, updates |
| [`/llms-full.txt`](https://dev.pachca.com/llms-full.txt) | Full docs: guides + endpoints with parameters |
| [`/llms-en.txt`](https://dev.pachca.com/llms-en.txt) | API rules, guides and the method reference in English |
| [`/skill.md`](https://dev.pachca.com/skill.md) | Entry skill for AI agents: connecting and links |
| `/api/{section}/{action}.md`, `/guides/{slug}.md` | A standalone .md for each endpoint and guide |
| `<any page>.md` | Markdown version of any page (or the `Accept: text/markdown` header) |
| `/.well-known/agent-skills/index.json` | Skills index (Agent Skills Discovery 0.2.0), with `.tar.gz` archives next to it. ZIP for upload — `/skills/<skill>.zip` |
| `/.well-known/api-catalog` | API catalog (RFC 9727): descriptions, docs and metadata in one JSON |

Through the CLI, the API reference is available without the website, without signing in and without a token: `pachca api ls`, `pachca api <METHOD> <path> --describe`.

All files are served with `Access-Control-Allow-Origin: *` and `Cache-Control: public, max-age=300, s-maxage=3600, stale-while-revalidate=86400`. Page `.md` versions, `llms-full.txt`, `llms-en.txt` and the skill files are marked `X-Robots-Tag: noindex`, while `/llms.txt` stays indexable so agents can find it through search.

## Development

```bash
bun install

bun turbo dev            # Development with hot reload (localhost:3000)
bun turbo build          # Production build
bun turbo check          # lint, typecheck, knip, format, tests, spec and docs consistency checks
bun turbo generate       # TypeSpec → openapi.yaml + SDK
```

Before a PR run the steps of `check.yml`: `bun turbo check`, `bun run check:changelog`, `bun run check:docs-format`, `bun run check:markdown`, `bun run check:release-plan` (uncommitted changes count), after committing `CI=1 bun run check:generated` (without `CI=1` or `--force` the generated-file check is skipped locally) and then `bun run check:generated-list`. The last one checks that `.gitignore`, `.gitattributes`, `.dockerignore` and the turbo task outputs agree with the list of generated paths in `scripts/lib/generated.mjs`. After a spec change `bun run sdk:build` repeats the SDK build from `sdk.yml`, and `bun run check:mcp-manifest` validates the MCP manifest package against its schema. The workflow and branch rules are in [CONTRIBUTING.md](CONTRIBUTING.md). AI agents working in this repo start from [AGENTS.md](AGENTS.md) (`CLAUDE.md` links to it); the build generates it, so it is not edited by hand.

## Contact

- [GitHub Issues](https://github.com/pachca/openapi/issues)
- support@pachca.com · team@pachca.com

---

Architecture and maintainer internals are documented in the Russian [README.md](README.md) and in [CONTRIBUTING.md](CONTRIBUTING.md).
