// What a change gives users, read from a regenerated checkout: the API and the
// MCP tools, the CLI commands, the TypeScript SDK, the operations of the n8n
// node and the docs page of each operation. The spec, the CLI and most SDK code
// are not in git, so a pull request diff does not show most of it:
// scripts/release-plan.mjs reads
// both regenerated checkouts with these readers and lists what was added,
// changed or removed, for review. Nothing here decides the verdict.
//
// Each reader returns a Map, or null when its file is missing or does not
// parse: the report then says the section was not compared, rather than
// listing every item as added or removed. The CLI, SDK and n8n readers map
// key → Item = { hash, parts?, label? }:
//   hash   content hash: the item changed when it differs
//   parts  Map<name, hash> of the item's named parts (CLI flags and args,
//          interface fields, n8n parameters), to name what changed inside it.
//          A name is already markdown: 'flag `--limit`'
//   label  shown next to the key: a summary, a signature
// `diffItems` compares two such maps, in a fixed order.
//
// `docsPages` lists the pages of dev.pachca.com whose source changed between
// two commits: a content file, a prompt the page embeds, a release entry, an
// operation, or a schema the operation shows. It mirrors the routes of
// apps/docs: content-loader.ts and updates-parser.ts for the content files.
// For the operations it reuses generateUrlFromOperation() in
// lib/openapi/mapper.ts: the CLI generator writes each operation's page with
// it into packages/cli/src/data/endpoints.json, which is read regenerated.

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const digest = (value) =>
  createHash('sha256')
    .update(typeof value === 'string' ? value : JSON.stringify(value))
    .digest('hex');
const byKey = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

function read(dir, file) {
  const abs = path.join(dir, file);
  return existsSync(abs) ? readFileSync(abs, 'utf8') : null;
}

function readJson(dir, file) {
  const text = read(dir, file);
  if (text === null) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** Inline code that survives backticks in the text. */
export function code(text) {
  const runs = String(text).match(/`+/g) ?? [];
  const fence = '`'.repeat(Math.max(0, ...runs.map((r) => r.length)) + 1);
  const pad = /^`|`$/.test(text) ? ' ' : '';
  return `${fence}${pad}${text}${pad}${fence}`;
}

/** Plain text on one line, safe outside code spans: no HTML, no line breaks. */
export function plain(text) {
  return String(text ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Added, changed and removed items, sorted by key. A changed item carries the
 * names of its added, changed and removed parts.
 */
export function diffItems(before, after) {
  const out = [];
  for (const [key, item] of after) {
    const old = before.get(key);
    if (!old) out.push({ change: 'added', key, item });
    else if (old.hash !== item.hash)
      out.push({ change: 'changed', key, item, old, parts: diffParts(old.parts, item.parts) });
  }
  for (const [key, item] of before) if (!after.has(key)) out.push({ change: 'removed', key, item });
  return out.sort((a, b) => byKey(a.key, b.key));
}

function diffParts(before = new Map(), after = new Map()) {
  const parts = { added: [], changed: [], removed: [] };
  for (const [name, hash] of after) {
    if (!before.has(name)) parts.added.push(name);
    else if (before.get(name) !== hash) parts.changed.push(name);
  }
  for (const name of before.keys()) if (!after.has(name)) parts.removed.push(name);
  for (const list of Object.values(parts)) list.sort(byKey);
  return parts;
}

/** "added flag `--x`; changed `description`", or '' when no part changed. */
export function describeParts(parts) {
  if (!parts) return '';
  return ['added', 'changed', 'removed']
    .filter((change) => parts[change].length)
    .map((change) => `${change} ${parts[change].join(', ')}`)
    .join('; ');
}

// ── API and MCP tools ────────────────────────────────────────────────────────

const componentKey = (group, name) => `${group === 'schemas' ? 'schema' : group} ${name}`;

/**
 * Each operation and each component of packages/spec/openapi.yaml, key → its
 * lines. tsp writes block YAML with two-space indents: a path at 2, its
 * methods at 4; a component group at 2 under `components:`, its members at 4.
 */
function specBlocks(dir) {
  const spec = read(dir, 'packages/spec/openapi.yaml');
  if (spec === null) return null;
  const blocks = new Map();
  let section = null;
  let group = null;
  let key = null;
  let lines = [];
  const flush = () => {
    if (key) blocks.set(key, lines);
    key = null;
    lines = [];
  };
  for (const line of spec.split('\n')) {
    const top = /^([^\s#][^:]*):/.exec(line);
    const second = /^ {2}(\S[^:]*):\s*$/.exec(line);
    const third = /^ {4}(\S[^:]*):\s*$/.exec(line);
    if (top) {
      flush();
      section = top[1];
      continue;
    }
    if ((section === 'paths' || section === 'components') && second) {
      flush();
      group = second[1];
      continue;
    }
    if (section === 'paths' && third && /^(get|put|post|delete|patch|head|options)$/.test(third[1])) {
      flush();
      key = `operation ${third[1].toUpperCase()} ${group}`;
      continue;
    }
    if (section === 'components' && third) {
      flush();
      key = componentKey(group, third[1]);
      continue;
    }
    if (key) lines.push(line);
  }
  flush();
  return blocks;
}

/**
 * Each operation and each component of packages/spec/openapi.yaml, each tool
 * and each top-level rule of packages/spec/mcp-manifest.json, key → hash.
 * Neither file is in git. No spec gives null, a manifest that cannot be read
 * gives no tools.
 */
export function contract(dir) {
  const blocks = specBlocks(dir);
  if (!blocks) return null;
  const items = new Map();
  for (const [key, lines] of blocks) items.set(key, digest(lines.join('\n')));
  const manifest = readJson(dir, 'packages/spec/mcp-manifest.json');
  if (manifest) {
    const { tools = [], generated_from: _, ...rules } = manifest;
    for (const tool of Array.isArray(tools) ? tools : []) items.set(`tool ${tool.name}`, digest(tool));
    for (const [name, value] of Object.entries(rules)) items.set(`manifest ${name}`, digest(value));
  }
  return items;
}

/** The components each operation and component of the spec refers to (`$ref`), key → keys. */
export function specRefs(dir) {
  const blocks = specBlocks(dir);
  if (!blocks) return null;
  const refs = new Map();
  for (const [key, lines] of blocks) {
    const to = new Set();
    for (const [, group, name] of lines.join('\n').matchAll(/#\/components\/([^/'"\s]+)\/([^'"\s]+)/g)) {
      to.add(componentKey(group, name));
    }
    refs.set(key, to);
  }
  return refs;
}

/**
 * Everything the report reads from a regenerated checkout, for diffing once
 * the checkout is gone. A reader that throws gives null: the report is for
 * review and never stops the gate.
 */
export function surface(dir) {
  const readers = {
    api: contract,
    refs: specRefs,
    cli: cliCommands,
    sdk: sdkSurface,
    n8n: n8nOperations,
    pages: operationPages,
  };
  return Object.fromEntries(
    Object.entries(readers).map(([name, reader]) => {
      try {
        return [name, reader(dir)];
      } catch {
        return [name, null];
      }
    }),
  );
}

// ── CLI commands ─────────────────────────────────────────────────────────────

export const CLI_MANIFEST = 'packages/cli/oclif.manifest.json';
// Where oclif found the command, not what the command does.
const CLI_LOCATION = new Set(['id', 'pluginAlias', 'pluginName', 'pluginType', 'isESM', 'relativePath']);

/** Every command of the regenerated oclif manifest, `pachca <topic> <command>` → item. */
export function cliCommands(dir) {
  const manifest = readJson(dir, CLI_MANIFEST);
  if (!manifest?.commands) return null;
  const items = new Map();
  for (const [id, command] of Object.entries(manifest.commands)) {
    const parts = new Map();
    for (const [name, flag] of Object.entries(command.flags ?? {}))
      parts.set(`flag ${code(`--${name}`)}`, digest(flag));
    for (const [name, arg] of Object.entries(command.args ?? {})) parts.set(`arg ${code(name)}`, digest(arg));
    for (const [field, value] of Object.entries(command)) {
      if (field !== 'flags' && field !== 'args' && !CLI_LOCATION.has(field)) parts.set(code(field), digest(value));
    }
    const label = command.summary || String(command.description ?? '').split('\n')[0];
    items.set(`pachca ${id.replaceAll(':', ' ')}`, { hash: digest([...parts].sort()), parts, label });
  }
  return items;
}

// ── TypeScript SDK ───────────────────────────────────────────────────────────

export const SDK_DIR = 'sdk/typescript/src/generated';
// What src/index.ts exports: `export *` of each.
const SDK_FILES = ['types.ts', 'client.ts', 'utils.ts'];

/**
 * Blocks of a TypeScript file at one indent: a block starts at a line with
 * exactly that indent that is not a closing bracket, and takes the deeper
 * lines after it. Comments before a declaration join it, so a changed JSDoc
 * (a deprecation, say) changes the declaration. The generators write one
 * declaration per block, formatted the same way every time.
 */
function blocks(lines, indent) {
  const start = new RegExp(`^ {${indent}}[^\\s})\\]]`);
  const result = [];
  let comment = []; // comment lines waiting for the declaration below them
  let current = null; // the declaration that takes the deeper lines, or null in a comment
  for (const line of lines) {
    if (start.test(line)) {
      const body = line.slice(indent);
      if (body.startsWith('//') || body.startsWith('/*')) {
        comment.push(line);
        current = null;
        continue;
      }
      current = { head: body, lines: [...comment, line], body: [] };
      comment = [];
      result.push(current);
      continue;
    }
    if (current) {
      current.lines.push(line);
      current.body.push(line);
    } else if (comment.length) comment.push(line);
  }
  // Drop the blank lines between blocks from their content.
  for (const block of result) {
    for (const list of [block.lines, block.body]) while (list.length && list.at(-1).trim() === '') list.pop();
  }
  return result;
}

const MEMBER =
  /^(?:(?:public|private|protected|static|readonly|declare|override|abstract|async|get|set)\s+)*\*?\s*(\w+|"[^"]+"|'[^']+')\s*[?!]?\s*(?:<[^(]*>)?\s*[(:=;,]/;

/** The signature of a method or function block: its lines up to the body, on one line. */
function signature(block) {
  const text = [];
  for (const line of block.lines) {
    if (/^\s*(\/\/|\/\*|\*)/.test(line) && !text.length) continue;
    text.push(line.trim());
    if (/\{$/.test(line.trim()) || /;$/.test(line.trim())) break;
  }
  return text
    .join(' ')
    .replace(/\s*\{$/, '')
    .replace(/;$/, '')
    .replace(/^export\s+/, '')
    .replace(/^(?:(?:public|static|async|function)\s+)*\*?\s*/, '')
    .replace(/\(\s+/g, '(')
    .replace(/,\s*\)/g, ')')
    .replace(/\s+/g, ' ');
}

/** Named members of a class, interface or enum block, at two spaces. */
function members(block) {
  const named = new Map();
  for (const member of blocks(block.body, 2)) {
    const name = MEMBER.exec(member.head)?.[1];
    if (!name) continue;
    named.set(name, [...(named.get(name) ?? []), member]);
  }
  return named;
}

/**
 * The public surface of the regenerated TypeScript SDK: each method of each
 * service of `PachcaClient` (`client.<service>.<method>`, its stub and its
 * implementation together), each exported type, class, function and
 * constant, and the services on the client. Imports and module-private
 * helpers are left out: a change there shows in the changed build files.
 */
export function sdkSurface(dir) {
  const files = SDK_FILES.map((file) => read(dir, path.join(SDK_DIR, file)));
  if (files.some((text) => text === null)) return null;
  const declarations = files.flatMap((text) => blocks(text.split('\n'), 0)).filter((b) => b.head.startsWith('export '));
  const declared = (block) =>
    /^export\s+(?:declare\s+)?(?:abstract\s+)?(enum|interface|type|class|const|let|function|async\s+function)\s+(\w+)/.exec(
      block.head,
    );
  // `readonly messages: MessagesService;` on the client: the service a reader calls.
  const client = declarations.find((b) => declared(b)?.[2] === 'PachcaClient');
  const services = new Map();
  for (const [name, list] of client ? members(client) : []) {
    const type = /:\s*(\w+)\s*;?$/.exec(list[0].head)?.[1];
    if (list[0].head.startsWith('readonly ') && type) services.set(type, name);
  }
  const items = new Map();
  const add = (key, lines, label, parts) => {
    const item = items.get(key) ?? { lines: [], label, parts };
    item.lines.push(...lines);
    item.label ??= label;
    items.set(key, item);
  };
  for (const block of declarations) {
    const match = declared(block);
    if (!match) continue;
    const [, kind, name] = match;
    const base = /\bextends\s+(\w+)/.exec(block.head)?.[1];
    const service = services.get(name) ?? (name.endsWith('Impl') ? services.get(base) : undefined);
    if (kind === 'class' && service) {
      // A service and its Impl: one item per method, the constructor is wiring.
      // The service comes before its Impl in client.ts, so its signature wins.
      for (const [method, list] of members(block)) {
        if (method === 'constructor') continue;
        add(
          `method client.${service}.${method}`,
          list.flatMap((m) => m.lines),
          `client.${service}.${signature(list[0])}`,
        );
      }
      continue;
    }
    if (kind === 'class' || kind === 'interface' || kind === 'enum') {
      // Parts: the JSDoc with the head line (`extends`, a deprecation), and
      // each member. PachcaClient's members are its services (`readonly
      // messages`), its constructor and `stub`.
      const parts = new Map([['declaration', digest(block.lines.slice(0, block.lines.length - block.body.length))]]);
      for (const [member, list] of members(block)) {
        parts.set(`${kind === 'interface' ? 'field' : 'member'} ${code(member)}`, digest(list.flatMap((m) => m.lines)));
      }
      add(`${kind === 'class' ? 'class' : 'type'} ${name}`, block.lines, undefined, parts);
      continue;
    }
    if (kind === 'type') {
      // A union of names (`type X = A | B;`) has its variants as parts.
      const union = /=\s*([\s\S]*?);?\s*$/.exec(
        block.lines.filter((l) => !/^\s*(\/\/|\/\*|\*)/.test(l)).join(' '),
      )?.[1];
      const variants =
        union
          ?.split('|')
          .map((v) => v.trim())
          .filter(Boolean) ?? [];
      const simple = variants.length > 1 && variants.every((v) => /^(\w+|"[^"]*"|'[^']*'|\d+)$/.test(v));
      const parts = simple ? new Map(variants.map((v) => [`variant ${code(v)}`, digest(v)])) : undefined;
      add(`type ${name}`, block.lines, undefined, parts);
    } else if (kind.endsWith('function')) add(`function ${name}`, block.lines, signature(block));
    else add(`const ${name}`, block.lines);
  }
  return new Map(
    [...items].map(([key, { lines, label, parts }]) => [key, { hash: digest(lines.join('\n')), label, parts }]),
  );
}

// ── n8n node ─────────────────────────────────────────────────────────────────

export const N8N_DIR = 'integrations/n8n/nodes/Pachca/V2';
const QUOTED = String.raw`'((?:[^'\\]|\\.)*)'`;
const unquote = (text) => text.replace(/\\(.)/g, '$1');

/**
 * Each operation of the generated n8n node (V2), `resource: operation` → item,
 * with its parameters as parts: every top-level parameter of the resource's
 * `…Fields` whose displayOptions show it for that operation.
 */
export function n8nOperations(dir) {
  const folder = path.join(dir, N8N_DIR);
  if (!existsSync(folder)) return null;
  const files = readdirSync(folder)
    .filter((f) => f.endsWith('Description.ts'))
    .sort();
  if (!files.length) return null;
  const operations = new Map();
  for (const file of files) {
    const text = readFileSync(path.join(folder, file), 'utf8');
    // Parameters at one tab inside the exported arrays.
    for (const param of text.split(/\n(?=\t\{\n)/).slice(1)) {
      const body = param.slice(0, param.search(/\n\t\},?(\n|$)/) + 3);
      const show = /\n\t\tdisplayOptions: \{ show: \{ resource: \[([^\]]*)\](?:, operation: \[([^\]]*)\])?/.exec(body);
      if (!show) continue;
      const list = (text) => [...(text ?? '').matchAll(new RegExp(QUOTED, 'g'))].map((m) => unquote(m[1]));
      const name = new RegExp(`\\n\\t\\tname: ${QUOTED}`).exec(body)?.[1];
      if (name === 'operation') {
        // The operation list of a resource: name, value, action of each.
        const options = new RegExp(`name: ${QUOTED},\\s*value: ${QUOTED},\\s*action: ${QUOTED}`, 'g');
        for (const resource of list(show[1])) {
          for (const [, label, value, action] of body.matchAll(options)) {
            const op = operations.get(`${resource}: ${unquote(value)}`) ?? { parts: new Map() };
            op.label = unquote(action);
            op.parts.set('display name', digest([unquote(label), op.label]));
            operations.set(`${resource}: ${unquote(value)}`, op);
          }
        }
        continue;
      }
      if (!name || !show[2]) continue;
      for (const resource of list(show[1])) {
        for (const value of list(show[2])) {
          const op = operations.get(`${resource}: ${value}`) ?? { parts: new Map() };
          const part = `parameter ${code(unquote(name))}`;
          op.parts.set(part, digest((op.parts.get(part) ?? '') + body));
          operations.set(`${resource}: ${value}`, op);
        }
      }
    }
  }
  return new Map(
    [...operations].map(([key, { label, parts }]) => [key, { hash: digest([...parts].sort()), parts, label }]),
  );
}

// ── Docs pages ───────────────────────────────────────────────────────────────

export const SITE = 'https://dev.pachca.com';
const CONTENT = 'apps/docs/content/';
const RELEASES = 'apps/docs/data/releases.json';
export const ENDPOINTS = 'packages/cli/src/data/endpoints.json';

/**
 * `METHOD /path` → the path of its page on the site, from the regenerated
 * endpoints.json: the CLI generator writes each operation's `docLink` with the
 * site's own generateUrlFromOperation().
 */
export function operationPages(dir) {
  const endpoints = readJson(dir, ENDPOINTS);
  if (!Array.isArray(endpoints)) return null;
  const pages = new Map();
  for (const { method, path: route, docLink } of endpoints) {
    if (method && route && docLink) pages.set(`${method} ${route}`, String(docLink).replace(/^https?:\/\/[^/]+/, ''));
  }
  return pages;
}

const git = (args, cwd, input) =>
  execFileSync('git', args, { cwd, input, maxBuffer: 256 * 1024 * 1024, stdio: ['pipe', 'pipe', 'pipe'] });

/** Every file under apps/docs/content and releases.json at a commit. */
function siteSources(sha, cwd) {
  const paths = git(['ls-tree', '-r', '-z', '--name-only', sha, '--', CONTENT, RELEASES], cwd)
    .toString('utf8')
    .split('\0')
    .filter(Boolean);
  const out = git(['cat-file', '--batch'], cwd, paths.map((p) => `${sha}:${p}\n`).join(''));
  const files = new Map();
  let at = 0;
  for (const file of paths) {
    const header = out.subarray(at, out.indexOf(10, at)).toString('utf8');
    const size = Number(header.split(' ')[2]);
    const start = out.indexOf(10, at) + 1;
    files.set(file, out.subarray(start, start + size).toString('utf8'));
    at = start + size + 1;
  }
  return files;
}

/** The date of an update, as updates-parser.ts reads it: frontmatter `date`, else the file name. */
function updateDate(file, text) {
  const front = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1] ?? '';
  const raw = /^date:[ \t]*(.*?)[ \t]*$/m.exec(front)?.[1] ?? '';
  const quoted = /^(['"])(.*)\1$/.exec(raw);
  if (quoted) return quoted[2] || path.basename(file, '.md');
  // Unquoted, YAML reads a date as a Date, which the parser cuts to YYYY-MM-DD.
  return /^\d{4}-\d{2}-\d{2}/.exec(raw)?.[0] ?? (raw || path.basename(file, '.md'));
}

/**
 * The page a content file is, as content-loader.ts and the app routes read
 * them, or null: home.mdx is `/`, updates.mdx `/updates`, api/<slug>.md(x)
 * `/api/<slug>` (one level), guides/<path>.md(x) `/guides/<path>` (an
 * index.md(x) is its folder), updates/<file>.md `/updates/<date>`. Prompts
 * and other files are not pages of their own.
 */
function contentPage(file, text) {
  const rel = file.slice(CONTENT.length);
  if (rel === 'home.mdx') return '/';
  if (rel === 'updates.mdx') return '/updates';
  const api = /^api\/([^/]+)\.mdx?$/.exec(rel);
  if (api) return `/api/${api[1]}`;
  const guide = /^guides\/(.+)\.mdx?$/.exec(rel);
  if (guide) {
    const slug = guide[1].replace(/(^|\/)index$/, '');
    return slug ? `/guides/${slug}` : null;
  }
  if (/^updates\/[^/]+\.md$/.test(rel)) return `/updates/${updateDate(file, text)}`;
  return null;
}

/** The prompt a file is, `content/prompts/<id>.md`, or null. */
const promptId = (file) => /^prompts\/([^/]+)\.md$/.exec(file.slice(CONTENT.length))?.[1] ?? null;

function releaseEntries(files) {
  try {
    const entries = new Map();
    for (const entry of JSON.parse(files.get(RELEASES) ?? '[]')) {
      let key = `${entry.product} ${entry.version}`;
      while (entries.has(key)) key += '+';
      entries.set(key, entry);
    }
    return entries;
  } catch {
    return new Map();
  }
}

/** Every page the sources at a commit make: content files, release dates, operations. */
function pagesAt(files, operations) {
  const pages = new Set();
  for (const [file, text] of files) if (file.startsWith(CONTENT)) pages.add(contentPage(file, text));
  // A beta is not shown on the site (apps/docs/lib/updates-parser.ts).
  for (const entry of releaseEntries(files).values())
    if (entry.date && !/-beta\.\d+$/.test(entry.version ?? '')) pages.add(`/updates/${entry.date}`);
  for (const page of operations?.values() ?? []) pages.add(page);
  pages.delete(null);
  return pages;
}

/** The components a spec item reaches through `$ref`, itself left out. */
function reached(refs, key) {
  const seen = new Set();
  const stack = [...(refs.get(key) ?? [])];
  while (stack.length) {
    const next = stack.pop();
    if (seen.has(next)) continue;
    seen.add(next);
    stack.push(...(refs.get(next) ?? []));
  }
  return seen;
}

/**
 * Pages of the site whose source changed from `base` to `head`, sorted by
 * path, the pages changed only through a schema after the rest:
 * { pages: [{ change, page, url, sources }], unknown }. A source is a content
 * file, a prompt the page embeds (`<AgentPrompt id="…">`), a release entry,
 * an operation the page documents that was added, changed or removed, or a
 * changed component (a schema) that such an operation shows. `change` is
 * `added` or `removed` when the page exists on one side only. `unknown`: the
 * changed operations with no page in endpoints.json. `before` and `after`
 * are surface() of the two regenerated checkouts.
 */
export function docsPages({ base, head, cwd, before, after }) {
  // Without the spec on both sides, no operation counts as changed.
  const toItems = (api) => new Map([...api].map(([key, hash]) => [key, { hash }]));
  const apiChanges = before.api && after.api ? diffItems(toItems(before.api), toItems(after.api)) : [];
  const was = siteSources(base, cwd);
  const now = siteSources(head, cwd);
  const changed = new Map();
  // Direct: the page's own file, prompt, release entry or operation changed,
  // not only a schema it shows.
  const direct = new Set();
  const touch = (page, source, own = true) => {
    if (!page) return;
    changed.set(page, new Set([...(changed.get(page) ?? []), source]));
    if (own) direct.add(page);
  };
  // The pages that embed a prompt: `<AgentPrompt id="<id>" />` in their file.
  const embedding = (files, id) => {
    const tag = new RegExp(`<AgentPrompt\\s+id=["']${id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["']`);
    return [...files]
      .filter(([file, text]) => file.startsWith(CONTENT) && tag.test(text))
      .map(([file, text]) => contentPage(file, text));
  };

  for (const file of [...new Set([...was.keys(), ...now.keys()])].sort(byKey)) {
    if (!file.startsWith(CONTENT) || was.get(file) === now.get(file)) continue;
    const id = promptId(file);
    if (id) {
      for (const page of [...embedding(was, id), ...embedding(now, id)]) touch(page, `prompt ${code(id)}`);
      continue;
    }
    if (was.has(file)) touch(contentPage(file, was.get(file)), code(file));
    if (now.has(file)) touch(contentPage(file, now.get(file)), code(file));
  }

  const entriesBefore = releaseEntries(was);
  const entriesAfter = releaseEntries(now);
  for (const key of new Set([...entriesBefore.keys(), ...entriesAfter.keys()])) {
    const [old, entry] = [entriesBefore.get(key), entriesAfter.get(key)];
    if (JSON.stringify(old) === JSON.stringify(entry)) continue;
    const source = `release ${code(key)}`;
    if (old?.date) touch(`/updates/${old.date}`, source);
    if (entry?.date) touch(`/updates/${entry.date}`, source);
  }

  const unknown = [];
  const operations = new Set();
  for (const { change, key } of apiChanges) {
    if (!key.startsWith('operation ')) continue;
    const operation = key.slice('operation '.length);
    operations.add(key);
    const page = (change === 'removed' ? before : after).pages?.get(operation);
    if (page) touch(page, `operation ${code(operation)}`);
    else unknown.push(operation);
  }
  // An operation whose own lines are the same, but whose page shows a changed
  // component: a new field of a schema it returns, a new value of an enum.
  const components = new Set(apiChanges.map((d) => d.key).filter((key) => !/^(operation|tool|manifest) /.test(key)));
  for (const key of after.refs?.keys() ?? []) {
    if (!key.startsWith('operation ') || operations.has(key)) continue;
    const page = after.pages?.get(key.slice('operation '.length));
    const shown = [...reached(after.refs, key)].filter((component) => components.has(component)).sort(byKey);
    for (const component of page ? shown : []) {
      const [kind, ...name] = component.split(' ');
      touch(page, `${kind} ${code(name.join(' '))}`, false);
    }
  }
  // An operation whose page moved: a new override in mapper.ts, a new tag.
  for (const [operation, page] of after.pages ?? []) {
    const old = before.pages?.get(operation);
    if (old && old !== page) {
      touch(old, `operation ${code(operation)}`);
      touch(page, `operation ${code(operation)}`);
    }
  }

  const pagesBefore = pagesAt(was, before.pages);
  const pagesAfter = pagesAt(now, after.pages);
  const pages = [...changed]
    .map(([page, sources]) => ({
      change: !pagesBefore.has(page) ? 'added' : !pagesAfter.has(page) ? 'removed' : 'changed',
      page,
      url: `${SITE}${page}`,
      sources: [...sources].sort((a, b) => byKey(a.replaceAll('`', ''), b.replaceAll('`', ''))),
    }))
    // A changed enum can reach most operation pages: those come last, so a
    // capped list keeps the pages whose own source changed.
    .sort((a, b) => Number(!direct.has(a.page)) - Number(!direct.has(b.page)) || byKey(a.page, b.page));
  return { pages, unknown: unknown.sort(byKey) };
}
