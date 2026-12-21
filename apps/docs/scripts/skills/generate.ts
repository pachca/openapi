import fs from 'fs';
import path from 'path';
import crypto from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import * as yaml from 'js-yaml';

/**
 * The Pachca plugin is hand-written in `plugins/pachca`: skills, MCP configs and one
 * manifest per host (`.codex-plugin/plugin.json` for Codex, `plugin.json` for Copilot
 * CLI, `.claude-plugin/plugin.json` for Claude Code, the Claude app and VS Code,
 * `.cursor-plugin/plugin.json` for Cursor). This module checks all of it and
 * publishes the skills on the docs site.
 *
 * Skills come in two kinds:
 * - knowledge skills, `pachca` and `pachca-<topic>`: the agent picks them by their
 *   description; they are published;
 * - commands, any other name: `disable-model-invocation: true` and
 *   `agents/openai.yaml` with `allow_implicit_invocation: false`, so they run only
 *   when the user calls them; they ship in the plugin only.
 *
 * Written into the plugin: the `version` of the four manifests, taken from the
 * top entry with product `plugin` in `apps/docs/data/releases.json`, where it is
 * declared by hand like the version of every product, and
 * `evals/mocks/pachca/_tools.json` for the eval suite. Both come from the
 * checkout alone, without git history, network or clock, so the same checkout
 * builds the same files anywhere, the Docker build without `.git` included.
 *
 * Published, knowledge skills only:
 * - `/.well-known/agent-skills/index.json` — discovery index v0.2.0; a skill with
 *   references goes as a `.tar.gz` archive next to it, a single file as `SKILL.md`;
 * - `/.well-known/skills/index.json` and `/.well-known/skills/<name>/**` — the
 *   earlier index format (a `files` list and a content `version`), which
 *   `npx skills` falls back to after `agent-skills`, and the plain files that
 *   llms.txt and the docs link to;
 * - `/skills/<name>.zip` — the skill folder zipped with `<name>/` at the top, for
 *   upload to the Claude app and Yandex AI Studio;
 * - `/skill.md` — the entry skill, with links into its references made absolute;
 * - `AGENTS.md`.
 *
 * There is no root `SKILL.md`: `npx skills add pachca/openapi` installs a root
 * skill alone and skips the rest. It finds the plugin's skills through
 * `.claude-plugin/marketplace.json`.
 */

const SITE_URL = 'https://dev.pachca.com';
const REPO_ROOT = path.join(process.cwd(), '..', '..');
const PUBLIC_DIR = path.join(process.cwd(), 'public');
const PLUGIN_REL = 'plugins/pachca';
const SOURCE_REL = `${PLUGIN_REL}/skills`;
const SOURCE_DIR = path.join(REPO_ROOT, SOURCE_REL);
const ENTRY_SKILL = 'pachca';
const DISCOVERY_SCHEMA = 'https://schemas.agentskills.io/discovery/0.2.0/schema.json';
const PLUGIN_DIR = path.join(REPO_ROOT, PLUGIN_REL);
const PLUGIN_SOURCE = './plugins/pachca';
const MCP_URL = 'https://mcp.pachca.com/mcp';
/**
 * Fields of the root `plugin.json`, read by Copilot CLI in its legacy format: skills
 * from `skills/`, the server from `.mcp.json`. VS Code prefers the Claude manifest. It must not declare the Agent
 * Plugins `$schema`: Codex reads a root manifest with it before its own and then caps
 * the plugin's MCP tools at 64 KB of specs (codex-rs `mcp_tool_exposure.rs`), which
 * hides most Pachca tools.
 */
const ROOT_MANIFEST_KEYS = new Set([
  'name',
  'version',
  'description',
  'author',
  'homepage',
  'repository',
  'license',
  'keywords',
]);
/**
 * One manifest per host, all with the same version: Codex, Copilot CLI, Claude
 * (Claude Code, the Claude app, VS Code), Cursor.
 */
const VERSIONED_MANIFESTS = [
  '.codex-plugin/plugin.json',
  'plugin.json',
  '.claude-plugin/plugin.json',
  '.cursor-plugin/plugin.json',
];
/** What may sit at the plugin root. A `bin/` would make the Claude app refuse the plugin. */
const PLUGIN_LAYOUT = new Set([
  '.claude-plugin',
  '.codex-plugin',
  '.cursor-plugin',
  '.mcp.json',
  'plugin.json',
  'README.md',
  'skills',
  'evals',
]);
/** The release entries of every product: the top `plugin` entry is the plugin version. */
const RELEASES_REL = 'apps/docs/data/releases.json';
/** Codex metadata of a skill: interface and invocation policy. */
const OPENAI_YAML = 'agents/openai.yaml';

/** Limits from the Agent Skills spec, tightened: a skill stays short and links out. */
const MAX_DESCRIPTION = 1024;
const MAX_LINES = 300;
/**
 * A knowledge skill also ships in `@pachca/mcp-manifest`, for a server that serves
 * it over MCP (the Skills extension), where a client reads each file as a resource
 * and runs nothing: so only Markdown, and Claude's limits for a skill from a server,
 * 100 KB a file and 400 KB a skill.
 */
const MAX_FILE_BYTES = 100 * 1024;
const MAX_SKILL_BYTES = 400 * 1024;
/** The header the plugin's server config sends, so the server leaves out the skills the plugin brings. */
const PLUGIN_CLIENT_HEADER = { 'X-Pachca-Client': 'plugin' };
const NAME_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
/**
 * Knowledge skills keep to the Agent Skills fields we use: uploads to the Claude app
 * and the Skills API reject any key outside the spec. Commands add Claude Code fields
 * and ship in the plugin only.
 */
const KNOWLEDGE_KEYS = new Set(['name', 'description']);
const COMMAND_KEYS = new Set(['name', 'description', 'argument-hint', 'disable-model-invocation']);
/** Knowledge skills are `pachca` and `pachca-<topic>`; a command takes any other name. */
const KNOWLEDGE_NAME_RE = /^pachca(-[a-z0-9]+)*$/;
/** Internal identifiers that must never reach the public repository or the site. */
const LEAKS: [RegExp, string][] = [
  [/\b(?:BAK|WEB|PRO|ST|SEC|DES|AGT|DEVP)-\d+\b/, 'an internal ticket id'],
  [/x-beta/i, 'the beta header'],
  [/\bstaply\b/i, 'an internal repository'],
  [/(?:^|[\s(`])plans\//, 'an internal plans/ path'],
];

/**
 * One line per skill for llms.txt and the agent card, in Russian like the rest
 * of llms.txt. A new skill needs a line here, the build checks it.
 */
export const SKILL_SUMMARIES: Record<string, string> = {
  pachca:
    'Вход: подключение агента через MCP, плагин или CLI, выбор токена, проверка подключения, отказ 401/403 или нет инструмента',
  'pachca-messaging':
    'Как писать: оформление, упоминания, куда отвечать, черновики, отложенные и повторяющиеся, файлы, пересылка, реакции, закрепы, правки',
  'pachca-reports':
    'Оформление результата для коллег: текст, карточка .md, самодостаточный .html, слайды PNG для телефона, PDF, как каждый показывается в чате',
  'pachca-search':
    'Поиск и пересказ: сообщения, чаты, сотрудники, тред целиком, разбор проблемы или замечаний из треда, дайджесты, решения и напоминания по итогам, кто в теге или чате',
  'pachca-watch-thread':
    'Слежение за тредом: агент в программе на компьютере следит за тредом через CLI и отвечает в нём по вашей задаче, пока открыта сессия',
  'pachca-admin':
    'Администрирование: сотрудники, состав тегов и чатов, доступ к API, вкладка «Все токены», журнал аудита, экспорт, DLP',
  'pachca-bots':
    'Боты и интеграции: вебхуки, события, токены и права, кнопки, формы, разворачивание ссылок, витрина',
  'pachca-ai-agent':
    'AI-агент в Пачке: зовут упоминанием, контекст треда, реакция agent-thinking, ответ в тред, карточка .md, бот или MCP',
  'pachca-apps':
    'Приложения Пачки: подходит ли задача, первый ответ, готовый пример за основу, данные, функции и бот, копия и согласие на права, доступ коллегам, правки и разбор отказов, приложения пространства, работа без терминала',
  'pachca-apps-design':
    'Экраны приложений Пачки: какой компонент под задачу, ширина экрана, сайдбар и телефон с касанием, дизайн-система Пачки и цвет пространства или свой стиль, проверка снимками',
  'pachca-oauth':
    'Бот или сервис от имени сотрудника: OAuth с PKCE, обмен кода, хранение токенов, отзыв',
  'pachca-api':
    'API из кода и CI: токены, пагинация, лимиты и 429, ошибки, файлы, SDK, CLI в скриптах',
};

type Json = Record<string, unknown>;
/** A nested value of parsed JSON or YAML, or undefined. */
const at = (value: unknown, ...keys: string[]): unknown =>
  keys.reduce<unknown>((v, k) => (v && typeof v === 'object' ? (v as Json)[k] : undefined), value);

interface Skill {
  name: string;
  description: string;
  /**
   * A command: `disable-model-invocation: true`, runs only when the user calls it
   * (`/pachca:<name>`). Ships in the plugin, never published on the site.
   */
  command: boolean;
  /** Path inside the skill → content; `SKILL.md` first, then the rest sorted. */
  files: Map<string, Buffer>;
}

interface PublishedFile {
  /** Path from the repository root. */
  path: string;
  content: string | Buffer;
}

/** RFC digest format: `sha256:` + 64 lowercase hex chars. */
function sha256(content: string | Buffer): string {
  return 'sha256:' + crypto.createHash('sha256').update(content).digest('hex');
}

function listFiles(dir: string, base = dir): string[] {
  const out: string[] = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.')) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...listFiles(p, base));
    else out.push(path.relative(base, p).split(path.sep).join('/'));
  }
  return out.sort();
}

function readSkills(problems: string[]): Skill[] {
  const skills: Skill[] = [];
  for (const e of fs.readdirSync(SOURCE_DIR, { withFileTypes: true })) {
    if (!e.isDirectory() || e.name.startsWith('.')) continue;
    const dir = path.join(SOURCE_DIR, e.name);
    const rel = listFiles(dir);
    if (!rel.includes('SKILL.md')) {
      problems.push(`${SOURCE_REL}/${e.name}: no SKILL.md`);
      continue;
    }
    const files = new Map<string, Buffer>();
    for (const f of ['SKILL.md', ...rel.filter((f) => f !== 'SKILL.md')]) {
      files.set(f, fs.readFileSync(path.join(dir, f)));
    }
    const text = files.get('SKILL.md')!.toString('utf8');
    const m = text.match(/^---\n([\s\S]*?)\n---\n/);
    if (!m) {
      problems.push(`${SOURCE_REL}/${e.name}/SKILL.md: no frontmatter`);
      continue;
    }
    let meta: Record<string, unknown>;
    try {
      meta = (yaml.load(m[1]) as Record<string, unknown>) ?? {};
    } catch (err) {
      problems.push(
        `${SOURCE_REL}/${e.name}/SKILL.md: frontmatter is not valid YAML (${(err as Error).message.split('\n')[0]})`
      );
      continue;
    }
    const command = meta['disable-model-invocation'] === true;
    if ('disable-model-invocation' in meta && !command) {
      problems.push(`${SOURCE_REL}/${e.name}: disable-model-invocation is either true or absent`);
    }
    const allowed = command ? COMMAND_KEYS : KNOWLEDGE_KEYS;
    for (const key of Object.keys(meta)) {
      if (!allowed.has(key))
        problems.push(`${SOURCE_REL}/${e.name}: unexpected frontmatter key "${key}"`);
    }
    if (meta.name !== e.name)
      problems.push(`${SOURCE_REL}/${e.name}: name "${meta.name}" differs from the folder`);
    if (!NAME_RE.test(e.name) || e.name.length > 64)
      problems.push(`${SOURCE_REL}/${e.name}: invalid skill name`);
    if (/claude|anthropic/.test(e.name))
      problems.push(
        `${SOURCE_REL}/${e.name}: the Claude app rejects "claude" or "anthropic" in a name`
      );
    if (command === KNOWLEDGE_NAME_RE.test(e.name)) {
      problems.push(
        command
          ? `${SOURCE_REL}/${e.name}: a command must not be named like a knowledge skill (pachca, pachca-<topic>)`
          : `${SOURCE_REL}/${e.name}: a knowledge skill is named pachca or pachca-<topic>; a command needs disable-model-invocation: true`
      );
    }
    const hint = meta['argument-hint'];
    if (command && (typeof hint !== 'string' || !hint.trim()))
      problems.push(`${SOURCE_REL}/${e.name}: a command needs argument-hint`);
    const description = typeof meta.description === 'string' ? meta.description.trim() : '';
    if (!description) problems.push(`${SOURCE_REL}/${e.name}: empty description`);
    if (description.length > MAX_DESCRIPTION) {
      problems.push(
        `${SOURCE_REL}/${e.name}: description ${description.length} chars (max ${MAX_DESCRIPTION})`
      );
    }
    if (/[<>]/.test(description))
      problems.push(
        `${SOURCE_REL}/${e.name}: < or > in the description, the Claude app rejects it`
      );
    // The plugin list shows the start of the description, and the people reading it
    // speak Russian: the first sentence is Russian, the trigger phrases of both
    // languages follow it.
    if (description && !/[А-Яа-яЁё]/.test(description.split(/[.:]/)[0]))
      problems.push(`${SOURCE_REL}/${e.name}: the description must start in Russian`);
    skills.push({ name: e.name, description, command, files });
  }
  return skills.sort((a, b) =>
    a.name === ENTRY_SKILL ? -1 : b.name === ENTRY_SKILL ? 1 : a.name.localeCompare(b.name)
  );
}

/** Text inside code spans and fenced blocks: where tool and command names live. */
function codeText(md: string): string {
  const fenced = [...md.matchAll(/```[^\n]*\n([\s\S]*?)```/g)].map((m) => m[1]);
  const inline = [...md.replace(/```[\s\S]*?```/g, '').matchAll(/`([^`\n]+)`/g)].map((m) => m[1]);
  return [...fenced, ...inline].join('\n');
}

interface ManifestTool {
  name: string;
  title?: string;
  description: string;
  inputSchema: unknown;
  annotations?: unknown;
}

function loadManifestTools(): ManifestTool[] {
  const manifest = JSON.parse(
    fs.readFileSync(path.join(REPO_ROOT, 'packages/spec/mcp-manifest.json'), 'utf8')
  ) as { tools: ManifestTool[]; service_tools?: ManifestTool[] };
  return [...manifest.tools, ...(manifest.service_tools ?? [])];
}

/**
 * Mocked MCP tools of the plugin's eval suite carry the real descriptions and
 * schemas from the manifest, so an eval run sees the tools as a live session
 * does. Only the tools some case mocks are listed.
 */
function evalToolsJson(tools: ManifestTool[], problems: string[]): PublishedFile | null {
  const evalsDir = path.join(REPO_ROOT, PLUGIN_REL, 'evals');
  if (!fs.existsSync(evalsDir)) return null;
  const mocked = new Set<string>();
  for (const f of listFiles(evalsDir)) {
    const m = f.match(/(?:^|\/)mocks\/pachca\/(pachca_[a-z0-9_]+)\.md$/);
    if (m) mocked.add(m[1]);
  }
  const byName = new Map(tools.map((t) => [t.name, t]));
  for (const name of mocked) {
    if (!byName.has(name))
      problems.push(`${PLUGIN_REL}/evals: mock for a missing MCP tool ${name}`);
  }
  const listed = [...mocked]
    .filter((n) => byName.has(n))
    .sort()
    .map((n) => {
      const t = byName.get(n)!;
      return {
        name: t.name,
        ...(t.title ? { title: t.title } : {}),
        description: t.description,
        inputSchema: t.inputSchema,
        ...(t.annotations ? { annotations: t.annotations } : {}),
      };
    });
  return {
    path: `${PLUGIN_REL}/evals/mocks/pachca/_tools.json`,
    content: JSON.stringify({ tools: listed }, null, 2) + '\n',
  };
}

function loadCliCommands(): Set<string> {
  // Not in git: the CLI build writes it, and turbo runs that build before this
  // script (generate-llms depends on @pachca/cli#build).
  const manifestPath = path.join(REPO_ROOT, 'packages/cli/oclif.manifest.json');
  if (!fs.existsSync(manifestPath)) {
    throw new Error(
      `${manifestPath} not found: build the CLI first (\`npx turbo build --filter=@pachca/cli\`), ` +
        'or run this script through turbo (`npx turbo run generate-llms --filter=@pachca/docs`)'
    );
  }
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as {
    commands: Record<string, unknown>;
  };
  return new Set(Object.keys(manifest.commands));
}

/**
 * Path on the site → the file that serves it, for links to dev.pachca.com.
 * `planned` holds the site paths this run publishes after the checks (skill
 * archives and files): `public/` is not in git, so on a clean checkout they do
 * not exist on disk yet when the links are checked.
 */
function sitePathExists(urlPath: string, planned: Set<string>): boolean {
  const clean = decodeURIComponent(urlPath.replace(/[#?].*$/, '')).replace(/\/$/, '');
  const candidates = /\.[a-z]+$/.test(clean) ? [clean] : [`${clean}.md`, `${clean}/index.md`];
  return candidates.some((c) => planned.has(c) || fs.existsSync(path.join(PUBLIC_DIR, c)));
}

/** Site paths publishSkills writes for the published (knowledge) skills. */
function plannedSkillPaths(skills: Skill[]): Set<string> {
  const paths = new Set<string>([
    '/skill.md',
    '/.well-known/skills/index.json',
    '/.well-known/agent-skills/index.json',
  ]);
  for (const skill of skills) {
    for (const file of skill.files.keys()) paths.add(`/.well-known/skills/${skill.name}/${file}`);
    paths.add(
      skill.files.size === 1
        ? `/.well-known/agent-skills/${skill.name}/SKILL.md`
        : `/.well-known/agent-skills/${skill.name}.tar.gz`
    );
    paths.add(`/skills/${skill.name}.zip`);
  }
  return paths;
}

interface CheckContext {
  skills: Set<string>;
  tools: Set<string>;
  commands: Set<string>;
  /** Every skill of the plugin, knowledge skills and commands. */
  pluginSkills: Set<string>;
  /** Site paths this run publishes, see sitePathExists. */
  planned: Set<string>;
  problems: string[];
}

/** Checks any published Markdown: leaks, site links, tool, CLI and skill names. */
function checkMarkdown(md: string, label: string, ctx: CheckContext) {
  const lines = md.split('\n').length;
  if (lines > MAX_LINES) ctx.problems.push(`${label}: ${lines} lines (max ${MAX_LINES})`);

  for (const [re, what] of LEAKS) {
    if (re.test(md)) ctx.problems.push(`${label}: ${what}`);
  }

  for (const m of md.matchAll(/(?<![\w/.])https:\/\/dev\.pachca\.com(\/[^\s)`'"<>,]*)/g)) {
    const urlPath = m[1].replace(/[.:;]+$/, '');
    // A link that ends in a placeholder (`…/skills/<skill>`): some page sits under it.
    if (md[(m.index ?? 0) + m[0].length] === '<' && urlPath.endsWith('/')) {
      if (
        ![...ctx.planned].some((p) => p.startsWith(urlPath)) &&
        !fs.existsSync(path.join(PUBLIC_DIR, urlPath))
      )
        ctx.problems.push(`${label}: no page under ${m[0]}`);
      continue;
    }
    if (!sitePathExists(urlPath, ctx.planned))
      ctx.problems.push(`${label}: link to a missing page ${m[0]}`);
  }

  const code = codeText(md);
  // `pachca_content_…` is the tag the MCP server puts around people's words, not a tool.
  for (const m of code.matchAll(/\bpachca_(?!content_)[a-z0-9_]+/g)) {
    if (!ctx.tools.has(m[0])) ctx.problems.push(`${label}: no MCP tool ${m[0]}`);
  }
  // `pachca` in command position: a line start or after a pipe, `&&`, `;` or `(`.
  for (const m of code.matchAll(
    /(?:^|[|;&(])[ \t]*(?:\$[ \t]+)?pachca ([a-z][a-z-]*)(?: ([a-z][a-z-]*))?/gm
  )) {
    const [topic, action] = [m[1], m[2]];
    const ok =
      (action && ctx.commands.has(`${topic}:${action}`)) ||
      ctx.commands.has(topic) ||
      (!action && [...ctx.commands].some((c) => c.startsWith(`${topic}:`)));
    if (!ok) {
      ctx.problems.push(`${label}: no CLI command "pachca ${topic}${action ? ` ${action}` : ''}"`);
    }
  }
  for (const m of md.matchAll(/→ `?(pachca(?:-[a-z]+)*)`?/g)) {
    if (!ctx.skills.has(m[1])) ctx.problems.push(`${label}: points to a missing skill ${m[1]}`);
  }
  for (const m of md.matchAll(/\/pachca:([a-z-]+)/g)) {
    if (!ctx.pluginSkills.has(m[1]))
      ctx.problems.push(`${label}: no plugin skill or command /pachca:${m[1]}`);
  }
}

function checkSkill(skill: Skill, ctx: CheckContext) {
  const where = (f: string) => `${SOURCE_REL}/${skill.name}/${f}`;
  const skillMd = skill.files.get('SKILL.md')!.toString('utf8');

  for (const [file, buf] of skill.files) {
    if (!file.endsWith('.md')) continue;
    const md = buf.toString('utf8');
    checkMarkdown(md, where(file), ctx);
    for (const s of md.matchAll(/`(pachca-[a-z-]+)` skill/g)) {
      if (!ctx.skills.has(s[1])) ctx.problems.push(`${where(file)}: no skill ${s[1]}`);
    }

    for (const m of md.matchAll(/\]\(([^)\s]+)\)/g)) {
      const target = m[1];
      if (target.startsWith('#') || /^(?:https?|mailto):/.test(target)) continue;
      const resolved = path.posix.normalize(
        path.posix.join(path.posix.dirname(file), target.replace(/#.*$/, ''))
      );
      if (!skill.files.has(resolved)) ctx.problems.push(`${where(file)}: broken link ${target}`);
    }
  }

  for (const file of skill.files.keys()) {
    if (file !== 'SKILL.md' && file !== OPENAI_YAML && !skillMd.includes(`](${file}`)) {
      ctx.problems.push(`${where(file)}: not linked from SKILL.md`);
    }
  }
  if (!skill.command) {
    let total = 0;
    for (const [file, buf] of skill.files) {
      total += buf.length;
      if (file !== OPENAI_YAML && !file.endsWith('.md'))
        ctx.problems.push(
          `${where(file)}: a knowledge skill holds Markdown only, the MCP server serves it to clients that run nothing`
        );
      if (buf.length > MAX_FILE_BYTES)
        ctx.problems.push(`${where(file)}: ${buf.length} bytes (max ${MAX_FILE_BYTES})`);
    }
    if (total > MAX_SKILL_BYTES)
      ctx.problems.push(
        `${SOURCE_REL}/${skill.name}: ${total} bytes in all (max ${MAX_SKILL_BYTES})`
      );
  }
  for (const m of skill.description.matchAll(/→ (pachca(?:-[a-z]+)*)/g)) {
    if (!ctx.skills.has(m[1])) {
      ctx.problems.push(
        `${SOURCE_REL}/${skill.name}: description points to a missing skill ${m[1]}`
      );
    }
  }

  let implicit: unknown;
  const openai = skill.files.get(OPENAI_YAML);
  if (openai) {
    try {
      implicit = at(yaml.load(openai.toString('utf8')), 'policy', 'allow_implicit_invocation');
    } catch (e) {
      ctx.problems.push(
        `${where(OPENAI_YAML)}: not valid YAML (${(e as Error).message.split('\n')[0]})`
      );
    }
  }
  if (skill.command) {
    if (implicit !== false) {
      ctx.problems.push(
        `${where(OPENAI_YAML)}: a command needs policy.allow_implicit_invocation: false, or Codex starts it on its own`
      );
    }
    if (/\$(?:ARGUMENTS\b|\d)/.test(skillMd)) {
      ctx.problems.push(
        `${where('SKILL.md')}: $ARGUMENTS and $1 are filled in by only some programs; say in words what the user gives with the command`
      );
    }
  } else if (implicit === false) {
    ctx.problems.push(`${where(OPENAI_YAML)}: a knowledge skill must stay available to the agent`);
  }
}

function readJson(abs: string, label: string, problems: string[]): Json | null {
  if (!fs.existsSync(abs)) {
    problems.push(`${label}: missing`);
    return null;
  }
  try {
    return JSON.parse(fs.readFileSync(abs, 'utf8')) as Json;
  } catch (e) {
    problems.push(`${label}: not valid JSON (${(e as Error).message})`);
    return null;
  }
}

/**
 * Marketplaces at the repository root: each lists the one plugin folder and leaves
 * the version to the plugin manifests (Claude Code silently prefers plugin.json).
 * Returns the Codex category, which the Codex interface must repeat.
 */
function checkMarketplaces(description: unknown, problems: string[]): unknown {
  const read = (rel: string) => readJson(path.join(REPO_ROOT, rel), rel, problems);
  const entry = (m: Json | null, label: string): Json | undefined => {
    if (!m) return undefined;
    if (m.name !== 'pachca') problems.push(`${label}: name is not pachca`);
    const plugins = Array.isArray(m.plugins) ? (m.plugins as Json[]) : [];
    if (plugins.length !== 1 || plugins[0].name !== 'pachca') {
      problems.push(`${label}: one plugin entry named pachca expected`);
      return undefined;
    }
    if ('version' in m || 'version' in plugins[0] || at(m, 'metadata', 'version') !== undefined) {
      problems.push(`${label}: no version here, the plugin manifests carry it`);
    }
    return plugins[0];
  };
  for (const rel of ['.claude-plugin/marketplace.json', '.cursor-plugin/marketplace.json']) {
    const m = read(rel);
    const e = entry(m, rel);
    if (e && e.source !== PLUGIN_SOURCE) problems.push(`${rel}: source is not ${PLUGIN_SOURCE}`);
    if (e && description !== undefined && 'description' in e && e.description !== description) {
      problems.push(`${rel}: the plugin entry description differs from the plugin manifests`);
    }
    const top = m && (m.description ?? at(m, 'metadata', 'description'));
    if (typeof top === 'string' && /claude code/i.test(top)) {
      problems.push(`${rel}: the description names one program, every host shows it`);
    }
  }
  const codexRel = '.agents/plugins/marketplace.json';
  const codex = entry(read(codexRel), codexRel);
  if (codex && !isDeepStrictEqual(codex.source, { source: 'local', path: PLUGIN_SOURCE })) {
    problems.push(`${codexRel}: source is not {source: local, path: ${PLUGIN_SOURCE}}`);
  }
  if (
    codex &&
    (typeof at(codex, 'policy', 'installation') !== 'string' ||
      typeof at(codex, 'policy', 'authentication') !== 'string' ||
      typeof codex.category !== 'string')
  ) {
    problems.push(
      `${codexRel}: Codex wants policy.installation, policy.authentication and category`
    );
  }
  return codex?.category;
}

/**
 * The plugin version: the top entry with product `plugin` in
 * `apps/docs/data/releases.json`, backfilled entries aside. It is declared by hand
 * with the release entry, like the version of every product, and the build only
 * writes it into the manifests. Semver without pre-release or build metadata:
 * every client keeps it intact. That a new version is one step above the one in
 * `main` is checked by `scripts/check-changelog-sync.mjs`, and that a changed
 * plugin comes with a new entry by `scripts/release-plan.mjs`.
 */
function pluginVersion(problems: string[]): string | null {
  const releases: unknown = readJson(path.join(REPO_ROOT, RELEASES_REL), RELEASES_REL, problems);
  if (releases === null) return null;
  if (!Array.isArray(releases)) {
    problems.push(`${RELEASES_REL}: not a list of release entries`);
    return null;
  }
  const top = (releases as unknown[]).find(
    (r) => at(r, 'product') === 'plugin' && at(r, 'backfill') !== true
  );
  if (top === undefined) {
    problems.push(
      `${RELEASES_REL}: no entry with product "plugin", the plugin version comes from it`
    );
    return null;
  }
  const version = at(top, 'version');
  if (typeof version !== 'string' || !/^\d+\.\d+\.\d+$/.test(version)) {
    problems.push(
      `${RELEASES_REL}: the top plugin entry has version ${JSON.stringify(version)}, not X.Y.Z without pre-release or build metadata`
    );
    return null;
  }
  return version;
}

/** Writes the version into one manifest, touching nothing but that line. */
function stampVersion(f: string, version: string, problems: string[]): PublishedFile | null {
  const abs = path.join(PLUGIN_DIR, f);
  if (!fs.existsSync(abs)) return null; // reported by checkPlugin
  const text = fs.readFileSync(abs, 'utf8');
  const versionLine = /^([ \t]*)"version":[ \t]*"[^"\n]*"/m;
  const nameLine = /^([ \t]*)"name":[ \t]*"pachca",[ \t]*\n/m;
  const next = versionLine.test(text)
    ? text.replace(versionLine, `$1"version": "${version}"`)
    : text.replace(
        nameLine,
        (line, indent: string) => `${line}${indent}"version": "${version}",\n`
      );
  let ok = false;
  try {
    const { version: _old, ...before } = JSON.parse(text) as Json;
    const { version: written, ...after } = JSON.parse(next) as Json;
    // JSON.parse keeps the last of two "version" keys, stricter parsers reject the file.
    const once = (next.match(/"version"[ \t]*:/g) ?? []).length === 1;
    ok = once && written === version && isDeepStrictEqual(before, after);
  } catch {
    // reported by checkPlugin
  }
  if (!ok) {
    problems.push(
      `${PLUGIN_REL}/${f}: cannot write the version; keep "name": "pachca", on its own line and one "version" at the top level`
    );
    return null;
  }
  return { path: `${PLUGIN_REL}/${f}`, content: next };
}

/**
 * The plugin around the skills: layout, the four manifests in step, one MCP
 * address, no secret outside Cursor's header, the marketplaces. Returns the
 * manifests with the version written in.
 */
function checkPlugin(problems: string[]): PublishedFile[] {
  const rel = (p: string) => `${PLUGIN_REL}/${p}`;
  for (const e of fs.readdirSync(PLUGIN_DIR)) {
    if (PLUGIN_LAYOUT.has(e) || e === '.DS_Store') continue;
    problems.push(`${rel(e)}: not part of the plugin layout (${[...PLUGIN_LAYOUT].join(', ')})`);
  }
  for (const dir of ['.claude-plugin', '.codex-plugin', '.cursor-plugin']) {
    const abs = path.join(PLUGIN_DIR, dir);
    if (!fs.existsSync(abs)) continue; // reported as a missing manifest below
    for (const f of listFiles(abs)) {
      if (f !== 'plugin.json')
        problems.push(`${rel(`${dir}/${f}`)}: only plugin.json belongs here`);
    }
  }
  if (!fs.existsSync(path.join(PLUGIN_DIR, 'README.md')))
    problems.push(`${rel('README.md')}: missing`);

  const json = new Map<string, Json>();
  for (const f of [...VERSIONED_MANIFESTS, '.mcp.json']) {
    const v = readJson(path.join(PLUGIN_DIR, f), rel(f), problems);
    if (v) json.set(f, v);
  }
  const codexRel = '.codex-plugin/plugin.json';
  const codex = json.get(codexRel);
  const root = json.get('plugin.json');
  const claude = json.get('.claude-plugin/plugin.json');
  const cursor = json.get('.cursor-plugin/plugin.json');

  if (codex && root && claude && cursor) {
    const all = [codex, root, claude, cursor];
    for (const key of ['name', 'description', 'homepage', 'repository', 'license', 'keywords']) {
      if (new Set(all.map((m) => JSON.stringify(m[key]))).size > 1)
        problems.push(`${PLUGIN_REL}: "${key}" differs between the four plugin manifests`);
    }
    if (new Set(all.map((m) => at(m, 'author', 'name'))).size > 1)
      problems.push(`${PLUGIN_REL}: author.name differs between the four plugin manifests`);
    const shown = [claude.displayName, cursor.displayName, at(codex, 'interface', 'displayName')];
    if (new Set(shown).size > 1)
      problems.push(`${PLUGIN_REL}: displayName differs (Codex shows interface.displayName)`);
  }

  if (root) {
    if (root.name !== 'pachca') problems.push(`${rel('plugin.json')}: the plugin is named pachca`);
    if (/claude code/i.test(String(root.description)))
      problems.push(
        `${rel('plugin.json')}: the description names one program, every host shows it`
      );
    for (const k of Object.keys(root)) {
      if (!ROOT_MANIFEST_KEYS.has(k))
        problems.push(
          `${rel('plugin.json')}: "${k}" does not belong here (an Agent Plugins $schema would make Codex cap the MCP tools)`
        );
    }
    for (const k of Object.keys((root.author as Json | undefined) ?? {})) {
      if (!['name', 'email', 'url'].includes(k))
        problems.push(`${rel('plugin.json')}: author.${k} is not allowed`);
    }
  }

  if (codex) {
    if (codex.skills !== './skills/') problems.push(`${rel(codexRel)}: skills is ./skills/`);
    if (codex.mcpServers !== './.mcp.json')
      problems.push(`${rel(codexRel)}: mcpServers is ./.mcp.json`);
    const ui = codex.interface as Json | undefined;
    for (const k of [
      'displayName',
      'shortDescription',
      'developerName',
      'category',
      'websiteURL',
    ]) {
      if (typeof ui?.[k] !== 'string' || !(ui[k] as string).trim())
        problems.push(`${rel(codexRel)}: interface.${k} is empty`);
    }
    const prompts = ui?.defaultPrompt;
    if (
      !Array.isArray(prompts) ||
      prompts.length < 1 ||
      prompts.length > 3 ||
      prompts.some((p) => typeof p !== 'string' || !p.trim() || Buffer.byteLength(p, 'utf8') > 128)
    ) {
      problems.push(`${rel(codexRel)}: defaultPrompt takes 1 to 3 prompts of at most 128 bytes`);
    }
    if (
      at(codex, 'extensions', 'com.openai', 'onboardingSkill') !==
      `./skills/${ENTRY_SKILL}/SKILL.md`
    )
      problems.push(`${rel(codexRel)}: onboardingSkill is ./skills/${ENTRY_SKILL}/SKILL.md`);
  }
  const category = checkMarketplaces(root?.description, problems);
  const uiCategory = at(codex, 'interface', 'category');
  if (codex && category !== undefined && uiCategory !== category)
    problems.push(
      `${rel(codexRel)}: interface.category differs from .agents/plugins/marketplace.json`
    );

  const claudeMcp = json.get('.mcp.json');
  if (
    claudeMcp &&
    !isDeepStrictEqual(claudeMcp, {
      mcpServers: { pachca: { type: 'http', url: MCP_URL, headers: PLUGIN_CLIENT_HEADER } },
    })
  )
    problems.push(
      `${rel('.mcp.json')}: only the pachca server, type http, ${MCP_URL}, header X-Pachca-Client: plugin`
    );
  if (claude && 'mcpServers' in claude)
    problems.push(
      `${rel('.claude-plugin/plugin.json')}: no mcpServers here, Claude reads .mcp.json`
    );
  if (cursor) {
    // A plain string: Cursor fills in the variable, not this module.
    const expected = {
      pachca: {
        url: MCP_URL,
        headers: { Authorization: 'Bearer ${PACHCA_TOKEN}', ...PLUGIN_CLIENT_HEADER },
      },
    };
    if (!isDeepStrictEqual(cursor.mcpServers, expected))
      problems.push(
        `${rel('.cursor-plugin/plugin.json')}: mcpServers is the pachca server with the PACHCA_TOKEN header and X-Pachca-Client: plugin`
      );
    const declared = Object.keys((at(cursor, 'variables', 'properties') as Json | undefined) ?? {});
    for (const m of JSON.stringify(cursor.mcpServers ?? {}).matchAll(
      /\$\{([A-Za-z0-9_]+)(?::-[^}]*)?\}/g
    )) {
      if (!declared.includes(m[1]))
        problems.push(
          `${rel('.cursor-plugin/plugin.json')}: \${${m[1]}} is not declared in variables`
        );
    }
    const required = at(cursor, 'variables', 'required');
    if (Array.isArray(required) && required.includes('PACHCA_TOKEN'))
      problems.push(
        `${rel('.cursor-plugin/plugin.json')}: PACHCA_TOKEN stays optional, Cursor reads the environment first`
      );
  }

  const version = pluginVersion(problems);
  if (version === null) return [];
  return VERSIONED_MANIFESTS.map((f) => stampVersion(f, version, problems)).filter(
    (f): f is PublishedFile => f !== null
  );
}

// ---------------------------------------------------------------------------
// Deterministic .tar.gz: fixed mode, owner and time, stored (uncompressed)
// deflate blocks, so the bytes and the digest depend on the content alone and
// the generated-files check passes on any machine and zlib build.
// ---------------------------------------------------------------------------

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function tarHeader(name: string, size: number): Buffer {
  const h = Buffer.alloc(512);
  const put = (value: string, offset: number, length: number) =>
    h.write(value, offset, Math.min(length, Buffer.byteLength(value)), 'utf8');
  put(name, 0, 100);
  put('0000644\0', 100, 8);
  put('0000000\0', 108, 8);
  put('0000000\0', 116, 8);
  put(size.toString(8).padStart(11, '0') + '\0', 124, 12);
  put('00000000000\0', 136, 12);
  h.fill(' ', 148, 156);
  put('0', 156, 1);
  put('ustar\0', 257, 6);
  put('00', 263, 2);
  let sum = 0;
  for (const byte of h) sum += byte;
  put(sum.toString(8).padStart(6, '0') + '\0 ', 148, 8);
  return h;
}

function tarGz(files: Map<string, Buffer>): Buffer {
  const parts: Buffer[] = [];
  for (const [name, data] of files) {
    if (Buffer.byteLength(name) > 100) throw new Error(`skill archive: path too long ${name}`);
    parts.push(tarHeader(name, data.length), data, Buffer.alloc((512 - (data.length % 512)) % 512));
  }
  parts.push(Buffer.alloc(1024));
  const tar = Buffer.concat(parts);

  const blocks: Buffer[] = [Buffer.from([0x1f, 0x8b, 8, 0, 0, 0, 0, 0, 0, 0xff])];
  for (let off = 0; off < tar.length; off += 0xffff) {
    const chunk = tar.subarray(off, off + 0xffff);
    const head = Buffer.alloc(5);
    head[0] = off + 0xffff >= tar.length ? 1 : 0;
    head.writeUInt16LE(chunk.length, 1);
    head.writeUInt16LE(~chunk.length & 0xffff, 3);
    blocks.push(head, chunk);
  }
  const trailer = Buffer.alloc(8);
  trailer.writeUInt32LE(crc32(tar), 0);
  trailer.writeUInt32LE(tar.length >>> 0, 4);
  blocks.push(trailer);
  return Buffer.concat(blocks);
}

/**
 * Content version of one skill in the legacy index: Kilo Code and OpenCode
 * download a skill again only when it changes.
 */
function skillVersion(skill: Skill): string {
  const hash = crypto.createHash('sha256');
  for (const [file, data] of skill.files) {
    hash.update(`${file}\0${data.length}\0`);
    hash.update(data);
  }
  return hash.digest('hex').slice(0, 12);
}

// ---------------------------------------------------------------------------
// Deterministic ZIP for uploads (the Claude app, Yandex AI Studio): the skill
// folder at the top, stored entries, a fixed date and Unix modes, so the bytes
// depend on the content alone, like the .tar.gz above.
// ---------------------------------------------------------------------------

/** 1980-01-01 00:00, the earliest date a ZIP entry can hold. */
const ZIP_DOS_TIME = 0;
const ZIP_DOS_DATE = (1 << 5) | 1;

/** Entries in order; `null` data is a directory (name ends with `/`). */
function zipStored(entries: [string, Buffer | null][]): Buffer {
  const local: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const [name, data] of entries) {
    const nameBuf = Buffer.from(name, 'utf8');
    const body = data ?? Buffer.alloc(0);
    const crc = data ? crc32(body) : 0;
    const head = Buffer.alloc(30);
    head.writeUInt32LE(0x04034b50, 0);
    head.writeUInt16LE(20, 4); // version needed to extract
    head.writeUInt16LE(0, 6); // flags
    head.writeUInt16LE(0, 8); // method: stored
    head.writeUInt16LE(ZIP_DOS_TIME, 10);
    head.writeUInt16LE(ZIP_DOS_DATE, 12);
    head.writeUInt32LE(crc, 14);
    head.writeUInt32LE(body.length, 18);
    head.writeUInt32LE(body.length, 22);
    head.writeUInt16LE(nameBuf.length, 26);
    head.writeUInt16LE(0, 28); // extra length
    local.push(head, nameBuf, body);

    const dir = Buffer.alloc(46);
    dir.writeUInt32LE(0x02014b50, 0);
    dir.writeUInt16LE(0x0314, 4); // made by Unix, 2.0: the mode bits below apply
    dir.writeUInt16LE(20, 6);
    dir.writeUInt16LE(0, 8);
    dir.writeUInt16LE(0, 10);
    dir.writeUInt16LE(ZIP_DOS_TIME, 12);
    dir.writeUInt16LE(ZIP_DOS_DATE, 14);
    dir.writeUInt32LE(crc, 16);
    dir.writeUInt32LE(body.length, 20);
    dir.writeUInt32LE(body.length, 24);
    dir.writeUInt16LE(nameBuf.length, 28);
    // extra, comment, disk number and internal attributes stay 0 (offsets 30–37)
    dir.writeUInt32LE(data ? (0o100644 << 16) >>> 0 : ((0o40755 << 16) | 0x10) >>> 0, 38);
    dir.writeUInt32LE(offset, 42);
    central.push(dir, nameBuf);
    offset += head.length + nameBuf.length + body.length;
  }
  const cd = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(cd.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, cd, end]);
}

/** `<name>/` with the skill inside, each directory entry right before its first file. */
function skillZip(skill: Skill): Buffer {
  const entries: [string, Buffer | null][] = [];
  const dirs = new Set<string>();
  const addDir = (d: string) => {
    if (!dirs.has(d)) {
      dirs.add(d);
      entries.push([`${d}/`, null]);
    }
  };
  addDir(skill.name);
  for (const [file, data] of skill.files) {
    const parts = file.split('/');
    for (let i = 1; i < parts.length; i++) addDir(`${skill.name}/${parts.slice(0, i).join('/')}`);
    entries.push([`${skill.name}/${file}`, data]);
  }
  return zipStored(entries);
}

// ---------------------------------------------------------------------------

/**
 * Links into the entry skill's own files, made absolute for `/skill.md`. A sibling
 * skill named in backticks becomes a link to its published SKILL.md: on the site
 * the agent has no plugin next to it, so a bare name leads nowhere. Code blocks
 * stay as they are.
 */
function absolutizeEntryLinks(md: string, skillNames: Set<string>): string {
  return md
    .split(/(^```[\s\S]*?^```)/m)
    .map((part) =>
      part.startsWith('```')
        ? part
        : part
            .replace(
              /\]\((?!https?:|#)([^)\s]+)\)/g,
              (_, target: string) => `](${SITE_URL}/.well-known/skills/${ENTRY_SKILL}/${target})`
            )
            .replace(/(?<!\[)`(pachca-[a-z-]+)`(?!\])/g, (whole, name: string) =>
              skillNames.has(name) && name !== ENTRY_SKILL
                ? `[\`${name}\`](${SITE_URL}/.well-known/skills/${name}/SKILL.md)`
                : whole
            )
    )
    .join('');
}

/**
 * Reads, checks and publishes the skills, checks the plugin around them and
 * returns its manifests with the version written in. Runs after the page `.md`
 * files are written: the links of every skill are checked against them. Throws
 * with the full list of problems, so one build shows them all.
 */
export function publishSkills(): PublishedFile[] {
  const problems: string[] = [];
  const all = readSkills(problems);
  /** Published on the site: knowledge skills only. Commands ship in the plugin. */
  const skills = all.filter((s) => !s.command);
  const names = new Set(skills.map((s) => s.name));
  const manifestTools = loadManifestTools();
  const evalTools = evalToolsJson(manifestTools, problems);
  const ctx: CheckContext = {
    skills: names,
    tools: new Set(manifestTools.map((t) => t.name)),
    commands: loadCliCommands(),
    pluginSkills: new Set(all.map((s) => s.name)),
    planned: plannedSkillPaths(skills),
    problems,
  };

  for (const skill of all) checkSkill(skill, ctx);
  const readme = path.join(PLUGIN_DIR, 'README.md');
  if (fs.existsSync(readme))
    checkMarkdown(fs.readFileSync(readme, 'utf8'), `${PLUGIN_REL}/README.md`, ctx);
  // The index GitHub shows for the skills folder: a skill missing from it is invisible there.
  const skillsReadme = path.join(SOURCE_DIR, 'README.md');
  if (!fs.existsSync(skillsReadme)) problems.push(`${SOURCE_REL}/README.md: missing`);
  else {
    const index = fs.readFileSync(skillsReadme, 'utf8');
    checkMarkdown(index, `${SOURCE_REL}/README.md`, ctx);
    for (const s of all) {
      if (!index.includes(`](${s.name}/)`))
        problems.push(`${SOURCE_REL}/README.md: no line for the ${s.name} skill`);
    }
  }
  const pluginFiles = checkPlugin(problems);

  const entry = skills.find((s) => s.name === ENTRY_SKILL);
  if (!entry) problems.push(`${SOURCE_REL}/${ENTRY_SKILL}: the entry skill is missing`);
  else {
    const entryMd = entry.files.get('SKILL.md')!.toString('utf8');
    for (const s of skills) {
      if (s.name !== ENTRY_SKILL && !entryMd.includes(`\`${s.name}\``)) {
        problems.push(`${SOURCE_REL}/${ENTRY_SKILL}/SKILL.md: does not route to ${s.name}`);
      }
    }
  }
  for (const s of skills) {
    if (!SKILL_SUMMARIES[s.name])
      problems.push(`${SOURCE_REL}/${s.name}: no line in SKILL_SUMMARIES`);
  }
  for (const name of Object.keys(SKILL_SUMMARIES)) {
    if (!names.has(name)) problems.push(`SKILL_SUMMARIES: no skill ${name}`);
  }

  if (problems.length > 0) {
    throw new Error(`Agent skills failed the checks:\n  - ${problems.join('\n  - ')}`);
  }

  const out: PublishedFile[] = [];
  const pub = (p: string) => `apps/docs/public/${p}`;
  const v2Entries: object[] = [];
  const v1Entries: object[] = [];

  for (const skill of skills) {
    for (const [file, data] of skill.files) {
      out.push({ path: pub(`.well-known/skills/${skill.name}/${file}`), content: data });
    }
    v1Entries.push({
      name: skill.name,
      description: skill.description,
      version: skillVersion(skill),
      files: [...skill.files.keys()],
    });

    if (skill.files.size === 1) {
      const data = skill.files.get('SKILL.md')!;
      out.push({ path: pub(`.well-known/agent-skills/${skill.name}/SKILL.md`), content: data });
      v2Entries.push({
        name: skill.name,
        type: 'skill-md',
        description: skill.description,
        url: `/.well-known/agent-skills/${skill.name}/SKILL.md`,
        digest: sha256(data),
      });
    } else {
      const archive = tarGz(skill.files);
      out.push({ path: pub(`.well-known/agent-skills/${skill.name}.tar.gz`), content: archive });
      v2Entries.push({
        name: skill.name,
        type: 'archive',
        description: skill.description,
        url: `/.well-known/agent-skills/${skill.name}.tar.gz`,
        digest: sha256(archive),
      });
    }
    out.push({ path: pub(`skills/${skill.name}.zip`), content: skillZip(skill) });
  }

  const json = (value: unknown) => JSON.stringify(value, null, 2) + '\n';
  out.push({
    path: pub('.well-known/agent-skills/index.json'),
    content: json({ $schema: DISCOVERY_SCHEMA, skills: v2Entries }),
  });
  out.push({ path: pub('.well-known/skills/index.json'), content: json({ skills: v1Entries }) });
  out.push({
    path: pub('skill.md'),
    content: absolutizeEntryLinks(entry!.files.get('SKILL.md')!.toString('utf8'), names),
  });
  out.push({ path: 'AGENTS.md', content: generateAgentsMd() });
  out.push(...pluginFiles);
  if (evalTools) out.push(evalTools);

  return out;
}

/**
 * AGENTS.md (agents.md / AAIF standard): instructions for AI coding agents
 * working ON this repository — not for agents consuming the Pachca API
 * (that lives in skill.md / llms.txt / plugins/pachca/). Generated so it stays in
 * sync; keep it concise and factual.
 */
function generateAgentsMd(): string {
  return `# AGENTS.md

Guidance for AI coding agents working in this repository. (Using the Pachca
API instead of contributing here? See https://dev.pachca.com/skill.md,
https://dev.pachca.com/llms.txt, the MCP server https://mcp.pachca.com/mcp,
or the plugin in \`plugins/pachca/\` — not this file.)

## What this repo is

Monorepo (Turborepo + bun) for the Pachca API platform. TypeSpec is the
single source of truth; everything else is generated from it.

| Path | What |
|------|------|
| \`packages/spec\` | TypeSpec (\`typespec.tsp\`) → \`openapi.yaml\`; English overlay → \`openapi.en.yaml\`; MCP tool manifest (\`mcp-manifest.json\`), examples |
| \`packages/cli\` | oclif CLI \`@pachca/cli\`, generated from OpenAPI |
| \`packages/generator\` | Multi-language SDK generator |
| \`packages/openapi-parser\` | Shared OpenAPI parser |
| \`packages/app-sdk\` | SDK of Pachca apps \`@pachca/app-sdk\`: types, function builders, the build, the \`pachca-app\` commands and the template of a new app; \`src/generated\` is generated from OpenAPI |
| \`packages/app-react\`, \`packages/create-app\` | React hooks of apps \`@pachca/app-react\` and \`npm create @pachca/app\`; both go out with \`@pachca/app-sdk\` under one number |
| \`packages/app-tests\` | Private: tests of the app SDK on real apps. \`apps/docs-*\` are the examples the docs pages show, compiled by the tests |
| \`packages/mcp-manifest\` | npm package \`@pachca/mcp-manifest\`: the MCP tool manifest and its JSON Schema, copied from \`packages/spec\` by the build, and the knowledge skills of \`plugins/pachca/skills\` for a server that serves them |
| \`apps/docs\` | Next.js 16 docs site (dev.pachca.com): \`content/\` MDX, \`lib/\`, \`scripts/\` generators, \`public/\` generated artifacts |
| \`plugins/pachca\` | The Pachca plugin for Claude Code, the Claude app, Codex, VS Code and GitHub Copilot, and Cursor: hand-written skills, MCP configs and one manifest per host |
| \`integrations/n8n\` | n8n community node |

## Build & check

\`\`\`bash
npx turbo build      # compiles TypeSpec + builds all packages + regenerates generated files
npx turbo check      # lint + typecheck + knip + format:check + test — MUST pass before commit (CI runs this)
bun turbo dev        # docs dev server (Next.js 16)
\`\`\`

Standard loop: edit source → \`npx turbo build\` → \`npx turbo check\` →
\`bun run check:release-plan\` (it picks the rule by the branch; uncommitted changes count) → commit. Branch from \`origin/develop\` and open
the PR into \`develop\` (never push to \`develop\` or \`main\`).

## Branches and releases

- \`develop\` is where every task lands. A task PR changes no versions and adds no entry to \`apps/docs/data/releases.json\` or to the updates feed \`apps/docs/content/updates/\`: \`bun run check:release-plan\` and CI fail if it does. What changed for users goes into the PR description, in a few sentences for a reader of the feed: what is new and what for, methods by the titles of their pages, or that users see nothing. The release's feed entry is written from it. A task may still fix an entry already there (a typo, a link, a method name), but never removes or renames one or adds paragraphs or items to it. Keep unfinished work in your branch: whatever is in \`develop\` can be released at any moment.
- \`main\` is the released state: the site, the plugin hosts and the registries read it. It moves only by promote, when a release PR merges, or by a hotfix PR. CI rejects any other PR into \`main\` («PR route»): retarget it with \`gh pr edit <n> --base develop\`, then close and reopen it so the checks run again.
- A release is a PR from \`release/<date>\` (branched from \`origin/develop\`) into \`develop\` with the release entries, the changelogs and the other files that repeat a version. \`bun run release:plan\` on it lists every product whose build differs from \`main\`; declare exactly those. It also writes the one entry of the updates feed for everything since the last release, \`apps/docs/content/updates/<date>.md\` dated the day the release PR merges, like its release entries (if the merge slips to another day, move both), from the plan's «Для записи в ленту» section and the descriptions of the merged PRs, by \`docs/updates-format.md\`; \`bun run check:updates\` checks it. Merging the release PR moves \`main\` (\`.github/workflows/promote.yml\`). Details: \`docs/releases.md\`, «Как выпустить релиз».
- A hotfix is for a fix that must ship now: the user says «hotfix», «в обход релиза», «срочно в прод» or asks to release a fix right away. Branch \`hotfix/<name>\` from \`origin/main\`, PR into \`main\`, with the release entries of the products it changes and its updates entry when users get something to read about, as a release PR has (on the day of a release, it adds to that day's entry). A docs-only change that should reach the site now while \`develop\` holds unreleased product changes is a hotfix too. After it merges, \`back-merge.yml\` opens a \`back-merge/*\` PR into \`develop\`: it is merged only with «Create a merge commit», never squashed.
- Site-only promote: changes that alter no product's build (the site text and code, README, \`docs/\`, workflows) go out without a release entry when a person decides to. First \`git fetch origin && bun run release:plan -- --head origin/develop\` (about a minute): if no product's build changed, \`gh workflow run promote.yml --ref develop\` fast-forwards \`main\` and deploys the site; it reruns the same plan and fails before any push otherwise. Run promote only when the user asks. If the plan shows a changed product, either release \`develop\` as a whole or cherry-pick the change into a hotfix. Details: \`docs/releases.md\`, «Выкладка без выпуска пакетов».
- Work started from \`develop\` that turns out to be a hotfix: move only your commits with \`git rebase --onto origin/main origin/develop <branch>\` and rename the branch to \`hotfix/<name>\` (\`git branch -m\`), so the checks treat it as a hotfix and \`bun run check:release-plan\` asks for its release entries; «PR route» also rejects a hotfix branch that still carries commits of \`develop\`; what is already merged into \`develop\` goes into a hotfix branch from \`main\` by cherry-pick (the back-merge brings the same change back together). Never cherry-pick from \`main\` into \`develop\` instead of the back-merge. First check that the fix builds and passes the tests on \`main\` without unreleased code from \`develop\`; if it does not, tell the user and offer to adapt it or to release \`develop\` as a whole.

## Do NOT hand-edit generated files — edit the generator

| Generated | Source of truth |
|-----------|-----------------|
| \`packages/spec/openapi.yaml\` (not in git, like the next three rows: \`npx turbo build\` writes them, and every CI job that needs them builds them) | \`packages/spec/typespec.tsp\` (then \`npx turbo build --filter=@pachca/spec --force\`) |
| \`packages/spec/openapi.en.yaml\` | \`packages/spec/overlay.en.yaml\` + \`scripts/apply-overlay.ts\` (a changed Russian text also needs \`bun run overlay:fingerprints\` in \`packages/spec\`, which applies the overlay first) |
| \`packages/spec/mcp-manifest.json\` | the spec + \`packages/spec/mcp-core.ts\`, \`mcp-tools.ts\`, \`scripts/generate-mcp-manifest.ts\` (then \`npx turbo run generate-mcp --filter=@pachca/spec\`: through turbo, so the spec it reads is rebuilt first) |
| \`packages/mcp-manifest/mcp-manifest.json\`, \`mcp-manifest.schema.json\`, \`skills/**\` | copies of \`packages/spec/mcp-manifest.json\` and \`mcp-manifest.schema.json\`, and the knowledge skills of \`plugins/pachca/skills\` with the Markdown files their \`SKILL.md\` links (not in git: \`npx turbo build --filter=@pachca/mcp-manifest\` writes them); a changed manifest is a release, declared in the release PR or a hotfix: a new entry with product \`mcp\` on top of \`apps/docs/data/releases.json\` declares the version, as for every product, and the same version goes on top of \`packages/mcp-manifest/CHANGELOG.md\`, into its \`package.json\` and into the root \`server.json\`. A changed knowledge skill changes the package too, so it ships with an \`mcp\` release as well (a patch step: texts) |
| \`apps/docs/public/llms*.txt\`, \`public/**/*.md\`, Postman collection (not in git: \`npx turbo build\` writes them, the site image builds them itself) | \`apps/docs/scripts/generate-llms.ts\` |
| \`apps/docs/public/skill.md\`, \`public/.well-known/**\`, \`public/skills/*.zip\` (not in git, like the rows above), \`plugins/pachca/evals/mocks/pachca/_tools.json\`, and the \`version\` in \`plugins/pachca/plugin.json\`, \`.codex-plugin/plugin.json\`, \`.claude-plugin/plugin.json\`, \`.cursor-plugin/plugin.json\` | the hand-written plugin in \`plugins/pachca/\`, checked and published by \`apps/docs/scripts/skills/generate.ts\` (links, MCP tool and CLI command names, size, manifests in step); the version is the top entry with product \`plugin\` in \`apps/docs/data/releases.json\`, declared by hand |
| \`packages/cli/src/commands/*/*.ts\` (except the hand-written \`auth/\`, \`config/\`, \`bots/listen-events.ts\` and \`messages/watch.ts\`; the top-level \`src/commands/*.ts\` are hand-written too), \`src/data/*.json\` (except \`changelog.json\`), \`README.md\`, \`oclif.manifest.json\`, \`CHANGELOG.md\` (not in git: \`npx turbo build\` writes them, and every CI job that needs them builds them) | \`packages/cli/scripts/generate-cli.ts\` from the spec, then the CLI build (\`CHANGELOG.md\` from \`src/data/changelog.json\`) |
| \`sdk/go/generated/**\`, \`sdk/kotlin/generated/**\`, \`sdk/swift/generated/**\` (not in git: \`npx turbo run generate\` writes them; an SDK release commits them on commit R, which the version tags point at, so Go modules, SwiftPM and JitPack install by the tag and not from a branch; the hand-written \`go.mod\` and Gradle files stay in git) | \`packages/generator\` from \`packages/spec/openapi.yaml\` (\`npx turbo run generate\`) |
| \`sdk/typescript/src/generated/**\`, \`sdk/python/generated/pachca/**\` (except the hand-written \`py.typed\`), \`sdk/csharp/generated/*.cs\` and \`examples.json\` (not in git: \`npx turbo run generate\` writes them, the SDK build and typecheck and the docs site depend on it, and the publish jobs generate them from the version tag; \`sdk/typescript/src/index.ts\`, \`pyproject.toml\`, \`Pachca.csproj\`, \`README.md\` and \`.gitignore\` there are hand-written) | \`packages/generator\` from \`packages/spec/openapi.yaml\` (\`npx turbo run generate --filter=@pachca/sdk\`, likewise \`@pachca/python\` and \`@pachca/csharp\`: through turbo, so the parser and the spec it reads are built first) |
| \`integrations/n8n/nodes/Pachca/V2/**\`, \`nodes/Pachca/SharedRouter.ts\`, \`Pachca.node.ts\`, \`PachcaTrigger.node.ts\`, \`Pachca.node.json\`, \`PachcaTrigger.node.json\`, \`credentials/PachcaApi.credentials.ts\` (in git: n8n's community package scanner lints the source of the release commit from GitHub; \`nodes/Pachca/GenericFunctions.ts\`, \`nodes/Pachca/V1/**\` and the svg icons are hand-written) | \`integrations/n8n/scripts/generate-n8n.ts\` from \`packages/spec/openapi.en.yaml\` (then \`npx turbo run generate-n8n --filter=n8n-nodes-pachca\`: through turbo, so the parser and the spec it reads are rebuilt first) |
| \`apps/docs/data/apps-reference.json\` (not in git: the docs build writes it) | the code of \`packages/app-sdk\` and \`packages/app-react\`, the examples \`packages/app-tests/apps/docs-*\` and the texts in \`apps/docs/data/apps-reference.yaml\`, by \`apps/docs/scripts/generate-apps-reference.ts\` (\`npx turbo run generate-apps-reference --filter=@pachca/docs\`). A changed command, flag, field, hook or code of the app SDK needs its line in the YAML: the generator names it |
| \`packages/app-sdk/src/generated/**\` (not in git, like the SDKs) | \`packages/generator\` (\`--lang apps\`) from \`packages/spec/openapi.yaml\` (\`npx turbo run generate --filter=@pachca/app-sdk\`) |
| \`AGENTS.md\` (this file) | \`apps/docs/scripts/skills/generate.ts\` (\`generateAgentsMd()\`) |

The table is for reading. The scripts read one list, \`scripts/lib/generated.mjs\`:
for every output its files, whether it is in git, its product, the turbo task
that writes it and the hand-written files among them (\`except\`).
\`scripts/lib/products.mjs\` and \`check-generated-sync\` take their paths from it.
\`scripts/check-generated-list.mjs\` (\`bun run check:generated-list\` after
\`npx turbo build\`, in CI after \`check-generated-sync\`) fails when \`.gitignore\`,
\`.gitattributes\`, \`.dockerignore\` or the turbo \`outputs\` disagree with it on the
files on disk. A new output, or a new hand-written file among outputs, goes into
the list first, and the check names every file that still needs a line.

CI enforces this: \`scripts/check-generated-sync.mjs\` runs the SDK generators,
\`bun turbo build\` and the n8n generator, and fails the PR if any committed generated
path drifts from its source. \`.gitattributes\` marks the committed ones
\`linguist-generated\`, so GitHub collapses them in PR diffs. Files that are
not in git have no diff: read them on disk after the build, and the release
plan in the CI job summary lists what users get from them: the API and the
MCP tools, the CLI commands, the TypeScript SDK, the n8n operations and the
docs pages whose source changed.
\`scripts/release-plan.mjs\` (\`bun run check:release-plan\`) regenerates
the base and the head and compares each product's build. On a task (a PR into
\`develop\`, against \`origin/develop\`) builds may change and no release may be
declared. On a release PR or a hotfix (against \`origin/main\`) it fails when a
product's build changed without a release entry, or a release entry comes
without a build change. Its table and the changed build files are in the CI
job summary. A release entry is a top
version the base does not have: a line added to an entry already in \`main\`
counts only for a package whose top version npm does not have yet (the plan
asks npm, and fails when npm does not answer). \`scripts/check-changelog-sync.mjs\`
checks that a hand-written release names one version everywhere it is declared,
and that a new plugin version is one semver step above the one in \`main\`.

## Repo-specific gotchas

- A new MDX component must be registered in **three** places: \`apps/docs/components/mdx/mdx-components.tsx\`, \`apps/docs/components/api/markdown-content.tsx\`, and a handler in \`apps/docs/lib/mdx-expander.ts\` (else raw tags leak into generated \`.md\`/\`llms-full.txt\`).
- Next.js middleware lives in \`apps/docs/proxy.ts\` (Next 16 renamed \`middleware.ts\` → \`proxy.ts\`; both present fails the build).
- After changing \`typespec.tsp\`, always \`npx turbo build --filter=@pachca/spec --force\` — otherwise \`openapi.yaml\` stays stale. It is not in git, so switching branches leaves the last build on disk too: run scripts that read the spec or the manifest through turbo (\`bun turbo dev\`, \`npx turbo run <task> --filter=...\`), not straight from a package folder.
- Snapshot regeneration for \`packages/generator\` is a bulk snapshot rewrite. Use \`cd packages/generator && npm run regen-snapshots\` (backed by top-level \`scripts/regen-generator-snapshots.ts\`) instead of ad-hoc \`bun -e\` one-offs or the old \`bin/\` / \`tests/\` helpers.
- Restart the docs dev server after changing component registrations or new TS/TSX files (Turbopack HMR misses them).
- Hand-written files must stay out of a turbo task's \`outputs\` globs, and every file the task generates inside its package folder must be in them. On a cache **hit** turbo restores every declared output over the working tree, silently reverting hand edits — the package script alone keeps them, so it looks intermittent — and leaves an undeclared output missing. \`generate-n8n\` declares \`nodes/**/*.ts\` and \`nodes/Pachca/*.node.json\`, so \`nodes/Pachca/GenericFunctions.ts\` and \`nodes/Pachca/V1/**\` are excluded by negation in \`turbo.json\`; keep new hand-written node files excluded too. Likewise the \`generate\` outputs of \`@pachca/sdk\`, \`@pachca/python\` and \`@pachca/csharp\` name only generated paths, so \`pyproject.toml\`, \`py.typed\`, \`Pachca.csproj\` and the READMEs next to them stay out, and the shared \`build\` task declares only build folders: the CLI's \`oclif.manifest.json\`, \`src/data/commands.json\` and \`CHANGELOG.md\` are outputs of \`@pachca/cli#build\`, so the hand-written \`CHANGELOG.md\` of n8n is none. \`bun run check:generated-list\` checks both directions on the files on disk.
- A new file the n8n generator writes is already in the \`n8n node\` entry of \`scripts/lib/generated.mjs\` (it takes \`nodes/**\` and \`credentials/**\`). It needs a \`linguist-generated\` line in the n8n block of \`.gitattributes\` and an entry in the \`generate-n8n\` outputs in \`turbo.json\`, and it is committed with the change: \`bun run check:generated-list\` names what is missing, \`check-generated-sync\` reports it as untracked, and \`lint:scan\`, which lints only what git tracks, as n8n's scanner does, fails without it. A new hand-written file there goes into the entry's \`except\`. The package scripts \`lint\`, \`typecheck\`, \`test\`, \`build\` and \`dev:n8n\` in \`integrations/n8n\` need the generated node on disk: generate it first (\`npx turbo run generate-n8n --filter=n8n-nodes-pachca\`) or run them through turbo.
- A hand-written CLI command inside a generated section of \`packages/cli/src/commands\` (like \`bots/listen-events.ts\`) needs a \`!\` line in \`.gitignore\` (the generated commands are ignored file by file) and a \`!\` entry in the \`generate-cli\` outputs in \`turbo.json\`. \`packages/cli/scripts/check-hand-written.mjs\` (part of \`turbo check\`) fails until both are there. It also goes into \`except\` of the \`CLI commands\` entry in \`scripts/lib/generated.mjs\` and gets a \`!\` line in \`.dockerignore\` (\`bun run check:generated-list\`). The package scripts \`test\`, \`typecheck\` and \`dev\` in \`packages/cli\` need the generated commands on disk: build first (\`npx turbo build --filter=@pachca/cli\`) or run them through turbo.
- The SDK code of all six languages is generated on the fly, so a branch switch leaves the last generation on disk. The package scripts in \`sdk/typescript\` (\`build\`, \`typecheck\`, \`test:node\`, \`verify\`), the Python checks, \`dotnet build\` in \`sdk/csharp/generated\`, and the Go, Kotlin and Swift builds, examples and tests (\`sdk/go/examples\`, \`sdk/go/tests\`, \`sdk/kotlin/generated\`, \`sdk/swift/examples\`, \`sdk/swift/tests\`, the root \`Package.swift\`) need it there: generate it first (\`npx turbo run generate\`, or \`bun run sdk:build\`, which generates and builds every SDK) or run them through turbo.
- The plugin \`version\` is declared like every product's: a plugin release is a new entry with product \`plugin\` on top of \`apps/docs/data/releases.json\`, exactly one semver step above the top \`plugin\` entry in \`main\` (patch, minor or major). The docs build writes that version into the four plugin manifests, so never type it there. A task that changes \`plugins/pachca\` (all but \`evals/\`) adds no entry: the release PR declares the version for everything merged since \`main\`, and a hotfix declares it in its own PR. With the entry in place, run \`npx turbo build\` and commit the manifests with it. Hosts take the plugin from \`main\`, so every plugin version there is out: \`scripts/release-plan.mjs\` fails on a changed plugin without a new top entry (a line added to an entry already in \`main\` does not count), and \`scripts/check-changelog-sync.mjs\` on a version that skips a step or goes down, or a manifest that does not carry it. The step is a patch for edits and new skills, a minor when a skill is split or merged, a major when one is removed or renamed (\`docs/releases.md\`, «Какой шаг выбирать»). If a manifest still shows the old version after the build, rerun with \`--force\`.
- The ten ready apps of \`packages/create-app/examples.json\` (\`packages/app-tests/apps/docs-purchases\`, \`docs-tasks\`, \`docs-crm\`, \`docs-vacations\`, \`docs-duty\`, \`docs-rooms\`, \`docs-poll\`, \`docs-whiteboard\`, \`docs-requests\`, \`docs-onboarding\`) ship inside \`@pachca/create-app\`: its build copies them into \`dist/examples\` (\`packages/create-app/scripts/copy-examples.mjs\`), and \`npm create @pachca/app@latest <folder> -- --from <name>\` gives an author one of them whole. So editing one of them is an \`apps\` build change (\`scripts/lib/products.mjs\` lists their folders under \`apps\`, without the \`_generated/\` and \`.preview/\` that \`check\` and \`preview\` leave there): a task PR into \`develop\` adds no entry, and the next release PR declares \`apps\`. Each of them needs a \`preview.ts\` (the copy script fails without it), and \`npx pachca-app check\` type-checks it against the functions, so a changed function or result shape means updating its samples too.
- The screen blocks \`packages/app-tests/apps/docs-components/src/blocks/*.tsx\` ship inside \`@pachca/app-react\`: its build copies them into \`dist/blocks\` with a \`README.md\` that lists them (\`packages/app-react/scripts/copy-blocks.mjs\`), an agent that builds an app reads them there, and the «Блоки экрана» page of the docs shows the same files. So editing one of them is an \`apps\` build change too, declared by the next release PR. A block is one file with one exported function of the same name, a \`/** comment */\` right above it and a line in \`BLOCKS\` of \`index.ts\` there; from its app it imports only \`_generated/api\`. The copy script fails on anything else.

## Deep-dive docs (read before the relevant task)

- \`CONTRIBUTING.md\` — full layout, generation pipeline, build/check, workflow.
- \`docs/api-audit.md\` — **canonical** API-audit & backend-sync process (run on "проверь API"): scope, what to check, version/changelog bumps, backend sync checkpoint.
- \`docs/updates-format.md\` — rules for the updates feed entries \`apps/docs/content/updates/<date>.md\`, one per release, written by the release PR or a hotfix (samples at the top; \`bun run check:updates\` checks what a script can), and for the package release entries in \`apps/docs/data/releases.json\` (breaking the parser rules breaks the updates page).
- \`docs/docs-conventions.md\` — MDX 3-place registration, Turbopack/TypeSpec gotchas, headings & design-system rules.
- \`docs/releases.md\` — **canonical** package publishing & versioning: how CLI/n8n/generator/SDK/MCP manifest reach the registries, the \`release-plan\` build gate (a product's build changed ↔ a release entry), the \`check-changelog-sync\` version check and the \`check-release\` publish gate, version rules (CalVer/semver, exact next step), and how to cut a release.
`;
}
