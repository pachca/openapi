/**
 * Reference of the «Приложения» pages from the code they describe.
 *
 * Reads packages/app-sdk (commands, flags, exit codes, manifest fields, `v`,
 * function builders, `ctx`, events, error codes, API methods and scopes, the
 * views of `pachca-app preview --shots`),
 * packages/app-react (hooks and the components of src/ui), the template of a new
 * app and the example apps docs-* of packages/app-tests, takes the texts from data/apps-reference.yaml and
 * writes data/apps-reference.json: Markdown blocks that lib/apps-reference.ts puts
 * in place of <AppRef> and <AppSource>.
 *
 * Only the syntax of the sources is read, by the TypeScript of this package. A
 * construct it expects and does not find fails the run, and so does a name
 * without a text or a text without a name: the message says which line of
 * data/apps-reference.yaml to write.
 *
 * Not in git: `npx turbo run generate-apps-reference --filter=@pachca/docs`.
 */
import { createHash } from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import * as yaml from 'js-yaml';
import ts from 'typescript';
import { generateTitle } from '../lib/openapi/mapper';
import { parseOpenAPI } from '../lib/openapi/parser';
import { appSourceKey, appsTags } from '../lib/apps-reference';
import { DEFAULT_VIEWS, VIEWS } from '../../../packages/app-sdk/src/preview/views';

const DOCS = path.resolve(__dirname, '..');
const PACKAGES = path.resolve(DOCS, '../../packages');
const SDK = path.join(PACKAGES, 'app-sdk');
const TEXTS = 'apps/docs/data/apps-reference.yaml';

interface Texts {
  commands: Record<
    string,
    { usage: string; text: string; flags: string[]; flagText?: Record<string, string> }
  >;
  flags: Record<string, string>;
  flagValues: Record<string, string>;
  exitCodes: Record<string, { text: string; todo: string }>;
  manifest: Record<string, string>;
  manifestInternal: Record<string, string>;
  v: Record<string, { ts: string; args?: string; table: boolean; text: string }>;
  builders: Record<string, { who: string; text: string }>;
  ctx: Record<string, string>;
  events: Record<string, string>;
  jobStates: Record<string, string>;
  logKinds: Record<string, string>;
  errors: Record<
    string,
    {
      title: string;
      platformOnly?: boolean;
      hideStatus?: boolean;
      codes: Record<
        string,
        {
          status?: number;
          when: string;
          todo: string;
          source?: 'platform' | 'client';
          contract?: string;
        }
      >;
    }
  >;
  errorsInternal: string[];
  exports: Record<string, { public: string[]; internal: Record<string, string> }>;
  signatures: Record<string, { code: string; of?: string }>;
  template: Record<string, string>;
}

const read = (file: string) => fs.readFileSync(file, 'utf-8');
const json = (file: string) => JSON.parse(read(file));
const texts = yaml.load(read(path.join(DOCS, 'data/apps-reference.yaml'))) as Texts;

const problems: string[] = [];
const blocks: Record<string, string> = {};

/** An unquoted text with a comma inside `{ … }` falls apart into keys without a value. */
(function noEmpty(value: unknown, at: string) {
  if (value === null) problems.push(`${TEXTS}: ${at} is empty, quote the text before it`);
  else if (typeof value === 'object') {
    for (const [k, v] of Object.entries(value as object)) noEmpty(v, at ? `${at}.${k}` : k);
  }
})(texts, '');

/** Names of the code against the keys of a text section, both ways. */
function same(section: string, code: Iterable<string>, text: Iterable<string>, where: string) {
  const a = new Set(code);
  const b = new Set(text);
  for (const name of a) {
    if (!b.has(name)) problems.push(`${TEXTS}: add ${section}.${name} (new in ${where})`);
  }
  for (const name of b) {
    if (!a.has(name)) problems.push(`${TEXTS}: remove ${section}.${name} (not in ${where})`);
  }
}

// ---- TypeScript sources -----------------------------------------------------

const sourceFile = (file: string) =>
  ts.createSourceFile(
    file,
    read(file),
    ts.ScriptTarget.ES2022,
    true,
    file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS
  );

const main = sourceFile(path.join(SDK, 'src/cli/main.ts'));
const io = sourceFile(path.join(SDK, 'src/cli/io.ts'));
const setup = sourceFile(path.join(SDK, 'src/cli/setup.ts'));
const server = sourceFile(path.join(SDK, 'src/server.ts'));
const client = sourceFile(path.join(SDK, 'src/index.ts'));
const events = sourceFile(path.join(SDK, 'src/events.ts'));
const jobs = sourceFile(path.join(SDK, 'src/jobs.ts'));
const pachca = sourceFile(path.join(SDK, 'src/pachca.ts'));
const hooks = sourceFile(path.join(PACKAGES, 'app-react/src/index.ts'));
const preview = sourceFile(path.join(SDK, 'src/preview/index.ts'));

function missing(what: string, file: ts.SourceFile): never {
  throw new Error(
    `${path.relative(path.resolve(DOCS, '../..'), file.fileName)}: ${what} not found, ` +
      'apps/docs/scripts/generate-apps-reference.ts reads it and has to follow the new form'
  );
}

function variable(file: ts.SourceFile, name: string): ts.Expression {
  for (const s of file.statements) {
    if (!ts.isVariableStatement(s)) continue;
    for (const d of s.declarationList.declarations) {
      if (d.name.getText(file) === name && d.initializer) return unwrap(d.initializer);
    }
  }
  return missing(`const ${name}`, file);
}

function unwrap(e: ts.Expression): ts.Expression {
  return ts.isAsExpression(e) || ts.isParenthesizedExpression(e) || ts.isSatisfiesExpression(e)
    ? unwrap(e.expression)
    : e;
}

function object(file: ts.SourceFile, name: string): ts.ObjectLiteralExpression {
  const e = variable(file, name);
  return ts.isObjectLiteralExpression(e) ? e : missing(`object ${name}`, file);
}

const keyName = (p: ts.ObjectLiteralElementLike | ts.TypeElement) =>
  p.name && (ts.isStringLiteral(p.name) || ts.isIdentifier(p.name)) ? p.name.text : '';

function interfaceOf(file: ts.SourceFile, name: string): ts.InterfaceDeclaration {
  for (const s of file.statements) {
    if (ts.isInterfaceDeclaration(s) && s.name.text === name) return s;
  }
  return missing(`interface ${name}`, file);
}

/** Every name a module exports itself (`export … from` of other files included). */
function exportedNames(file: ts.SourceFile): string[] {
  const names: string[] = [];
  for (const s of file.statements) {
    if (ts.isExportDeclaration(s)) {
      if (s.exportClause && ts.isNamedExports(s.exportClause)) {
        names.push(...s.exportClause.elements.map((e) => e.name.text));
      } else if (s.moduleSpecifier && ts.isStringLiteral(s.moduleSpecifier)) {
        const target = path.join(
          path.dirname(file.fileName),
          s.moduleSpecifier.text.replace(/\.js$/, '.ts')
        );
        names.push(...exportedNames(sourceFile(target)));
      }
      continue;
    }
    const exported =
      ts.canHaveModifiers(s) &&
      ts.getModifiers(s)?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
    if (!exported) continue;
    if (ts.isVariableStatement(s)) {
      names.push(...s.declarationList.declarations.map((d) => d.name.getText(file)));
    } else if (
      (ts.isFunctionDeclaration(s) ||
        ts.isInterfaceDeclaration(s) ||
        ts.isTypeAliasDeclaration(s) ||
        ts.isClassDeclaration(s)) &&
      s.name
    ) {
      names.push(s.name.text);
    }
  }
  return [...new Set(names)];
}

const printer = ts.createPrinter({ removeComments: true });

/** A declaration as code without comments and bodies, two-space indented. */
function printed(file: ts.SourceFile, name: string): string | null {
  for (const s of file.statements) {
    let node: ts.Node | undefined;
    if (ts.isInterfaceDeclaration(s) && s.name.text === name) {
      node = ts.factory.updateInterfaceDeclaration(
        s,
        s.modifiers,
        s.name,
        s.typeParameters,
        s.heritageClauses,
        // Fields an author does not write (manifestInternal) are not shown.
        s.members.filter((m) => name !== 'ManifestInput' || !(keyName(m) in texts.manifestInternal))
      );
    }
    if (ts.isTypeAliasDeclaration(s) && s.name.text === name) node = s;
    if (ts.isClassDeclaration(s) && s.name?.text === name) {
      node = ts.factory.updateClassDeclaration(
        s,
        s.modifiers,
        s.name,
        s.typeParameters,
        s.heritageClauses,
        s.members
          .filter((m) => !(ts.isPropertyDeclaration(m) && m.initializer))
          .map((m) =>
            ts.isConstructorDeclaration(m)
              ? ts.factory.updateConstructorDeclaration(m, m.modifiers, m.parameters, undefined)
              : m
          )
      );
    }
    if (ts.isFunctionDeclaration(s) && s.name?.text === name) {
      node = ts.factory.updateFunctionDeclaration(
        s,
        s.modifiers,
        s.asteriskToken,
        s.name,
        s.typeParameters,
        s.parameters,
        s.type,
        undefined
      );
    }
    if (!node) continue;
    return printer
      .printNode(ts.EmitHint.Unspecified, node, file)
      .replace(/^export (declare )?/, '')
      .replace(/^( {4})+/gm, (m) => '  '.repeat(m.length / 4));
  }
  return null;
}

// ---- Markdown ---------------------------------------------------------------

const cell = (s: string) => s.replace(/\|/g, '\\|').replace(/\n/g, ' ');
function table(head: string[], rows: string[][]): string {
  return [head, head.map(() => '---'), ...rows]
    .map((r) => `| ${r.map(cell).join(' | ')} |`)
    .join('\n');
}
const code = (s: string) => `\`${s}\``;
const fence = (lang: string, body: string, title?: string) =>
  `\`\`\`${lang}${title ? ` title="${title}"` : ''}\n${body.trimEnd()}\n\`\`\``;

// ---- commands ---------------------------------------------------------------

function commands() {
  const names: string[] = [];
  const visit = (n: ts.Node) => {
    if (ts.isCaseClause(n) && ts.isStringLiteral(n.expression)) names.push(n.expression.text);
    ts.forEachChild(n, visit);
  };
  visit(main);
  if (names.length === 0) missing('switch of commands', main);
  same('commands', names, Object.keys(texts.commands), 'packages/app-sdk/src/cli/main.ts');

  const help = variable(main, 'HELP').getText(main);
  const options = new Map<string, { short?: string; value: boolean }>();
  for (const p of object(main, 'OPTIONS').properties) {
    if (!ts.isPropertyAssignment(p) || !ts.isObjectLiteralExpression(p.initializer)) continue;
    const field = (name: string) =>
      (p.initializer as ts.ObjectLiteralExpression).properties.find((f) => keyName(f) === name);
    const text = (f?: ts.ObjectLiteralElementLike) =>
      f && ts.isPropertyAssignment(f) && ts.isStringLiteral(f.initializer)
        ? f.initializer.text
        : undefined;
    options.set(keyName(p), {
      short: text(field('short')),
      value: text(field('type')) === 'string',
    });
  }
  same(
    'flags',
    options.keys(),
    Object.keys(texts.flags),
    'OPTIONS of packages/app-sdk/src/cli/main.ts'
  );

  same(
    'flagValues',
    [...options].filter(([, o]) => o.value).map(([name]) => name),
    Object.keys(texts.flagValues),
    "OPTIONS of packages/app-sdk/src/cli/main.ts with type: 'string'"
  );

  const flagName = (name: string) => {
    const o = options.get(name)!;
    const value = o.value ? ` <${texts.flagValues[name]}>` : '';
    if (name.length === 1) return code(`-${name}${value}`);
    const long = `--${name}${value}`;
    return o.short ? `${code(`-${o.short}`)}, ${code(long)}` : code(long);
  };
  const flagRows = (c: Texts['commands'][string]) =>
    c.flags.map((f) => [flagName(f), c.flagText?.[f] ?? texts.flags[f]]);

  /** HELP, the usage lines and the flags table show one value of a flag: `--space-color <о,н,с>` in all three. */
  const sameValues = (where: string, text: string) => {
    for (const [, flag, value] of text.matchAll(/(?<![\w-])--?([a-z][a-z-]*) <([^>]+)>/g)) {
      const expected = texts.flagValues[flag];
      if (expected !== undefined && expected !== value) {
        problems.push(
          `${where}: ${flag} <${value}>, flagValues.${flag} of ${TEXTS} is <${expected}>`
        );
      }
    }
  };
  sameValues('HELP of packages/app-sdk/src/cli/main.ts', help);

  for (const [name, c] of Object.entries(texts.commands)) {
    for (const f of c.flags) {
      if (!options.has(f))
        problems.push(`${TEXTS}: commands.${name}.flags: no flag ${f} in OPTIONS`);
    }
    sameValues(`${TEXTS}: commands.${name}.usage`, c.usage);
    if (!new RegExp(`^  ${name}\\b`, 'm').test(help)) {
      problems.push(`packages/app-sdk/src/cli/main.ts: HELP has no line for ${name}`);
    }
    if (c.flags.some((f) => !options.has(f))) continue;
    blocks[`command:${name}`] =
      `${fence('bash', c.usage)}\n\n${table(['Флаг', 'Что делает'], flagRows(c))}`;
  }
  if (problems.length > 0) return;
  blocks.commands = table(
    ['Команда', 'Что делает'],
    Object.entries(texts.commands).map(([name, c]) => [code(name), c.text])
  );

  const exit = object(io, 'EXIT').properties.map((p) =>
    ts.isPropertyAssignment(p) ? p.initializer.getText(io) : ''
  );
  same(
    'exitCodes',
    ['0', ...exit],
    Object.keys(texts.exitCodes),
    'EXIT of packages/app-sdk/src/cli/io.ts'
  );
  blocks['exit-codes'] = table(
    ['Код', 'Что случилось', 'Что делать'],
    Object.entries(texts.exitCodes).map(([n, e]) => [n, e.text, e.todo])
  );
}

// ---- views of preview --shots -----------------------------------------------

/** Where Pachca opens the app at the width of a view: by the name without `-dark`. */
const VIEW_PLACE: Record<string, string> = {
  panel: 'Сайдбар Пачки на компьютере',
  phone: 'Мобильное приложение Пачки',
  window: 'Основное окно Пачки на компьютере',
};

/** The table of views, read from packages/app-sdk/src/preview/views.ts itself. */
function previewViews() {
  const defaults = new Set<string>(DEFAULT_VIEWS);
  const rows = Object.entries(VIEWS).map(([name, v]) => {
    const place = VIEW_PLACE[name.replace(/-dark$/, '')];
    if (!place) {
      problems.push(
        `apps/docs/scripts/generate-apps-reference.ts: add view ${name} to VIEW_PLACE (new in packages/app-sdk/src/preview/views.ts)`
      );
    }
    return [
      code(name),
      `${place ?? name}, ${v.theme === 'dark' ? 'тёмная' : 'светлая'} тема`,
      `${v.width} × ${v.height}, PNG ${v.width * v.scale} × ${v.height * v.scale}`,
      v.touch ? 'Касание, без наведения' : 'Мышь',
      defaults.has(name) ? 'да' : 'нет',
    ];
  });
  blocks['preview-views'] = table(
    ['Вид', 'Где открыто', 'Окно и снимок, px', 'Ввод', 'Без `--view`'],
    rows
  );
}

// ---- manifest, schema, functions -------------------------------------------

function manifest() {
  const fields = interfaceOf(server, 'ManifestInput').members.filter(ts.isPropertySignature);
  same(
    'manifest',
    fields.map(keyName).filter((n) => !(n in texts.manifestInternal)),
    Object.keys(texts.manifest),
    'ManifestInput of packages/app-sdk/src/server.ts'
  );
  for (const n of Object.keys(texts.manifestInternal)) {
    if (!fields.some((f) => keyName(f) === n)) {
      problems.push(`${TEXTS}: remove manifestInternal.${n} (not in ManifestInput)`);
    }
  }
  blocks.manifest = table(
    ['Поле', 'Что задаёт'],
    Object.entries(texts.manifest).map(([n, t]) => [code(n), t])
  );
}

function validators() {
  const names = object(server, 'v').properties.map(keyName);
  same('v', names, Object.keys(texts.v), '`v` of packages/app-sdk/src/server.ts');
  blocks.v = table(
    ['Описание', 'Тип', 'В таблице', 'Что это'],
    names
      .filter((n) => texts.v[n])
      .map((n) => {
        const t = texts.v[n];
        return [code(t.args ?? `v.${n}()`), code(t.ts), t.table ? 'да' : 'нет', t.text];
      })
  );
}

function functions() {
  const create = server.statements.find(
    (s): s is ts.FunctionDeclaration =>
      ts.isFunctionDeclaration(s) && s.name?.text === 'createFunctions'
  );
  const ret = create?.body?.statements.find(ts.isReturnStatement)?.expression;
  if (!ret || !ts.isObjectLiteralExpression(ret)) missing('builders of createFunctions', server);
  const kinds: Record<string, string> = {};
  for (const p of (ret as ts.ObjectLiteralExpression).properties) {
    const type = p.getText(server);
    const ctx =
      /Builder<(\w+)Ctx</.exec(type)?.[1] ??
      (/(WebhookBuilder|PachcaEventBuilder)</.test(type) ? 'Background' : undefined);
    if (!ctx) missing(`ctx type of ${keyName(p)}`, server);
    kinds[keyName(p)] = ctx!;
  }
  same(
    'builders',
    Object.keys(kinds),
    Object.keys(texts.builders),
    'createFunctions of packages/app-sdk/src/server.ts'
  );
  const names = Object.keys(texts.builders).filter((n) => n in kinds);
  blocks.builders = table(
    ['Функция', 'Кто вызывает', 'Когда брать'],
    names.map((n) => [code(n), texts.builders[n].who, texts.builders[n].text])
  );

  const ctx = json(path.join(SDK, 'contract/ctx.json')) as Record<string, string[]>;
  const columns = [
    { key: 'query', ctx: 'Query' },
    { key: 'mutation', ctx: 'Mutation' },
    { key: 'action', ctx: 'Action' },
    { key: 'background', ctx: 'Background' },
  ];
  const rows = new Set<string>();
  for (const { key } of columns) {
    for (const member of ctx[key] ?? []) {
      if (member === 'pachca')
        for (const side of ctx[`${key}.pachca`] ?? []) rows.add(`pachca.${side}`);
      else rows.add(member);
    }
  }
  same('ctx', rows, Object.keys(texts.ctx), 'packages/app-sdk/contract/ctx.json');
  const list = (key: string) => (ctx[key] ?? []).map(code).join(', ');
  const value = (column: string, row: string): string => {
    if (row.startsWith('pachca.'))
      return ctx[`${column}.pachca`]?.includes(row.slice(7)) ? 'да' : 'нет';
    if (!ctx[column]?.includes(row)) return 'нет';
    // The contract lists the key everywhere, what is in it the platform decides:
    // nobody opened the app when a schedule, a webhook or an event runs the code.
    if (row === 'actor') {
      if (column === 'background') return 'всегда `null`';
      return 'да, без сотрудника `null`';
    }
    const writes = column !== 'query';
    if (row === 'db') return list(column === 'query' ? 'db.reader' : 'db.writer');
    if (row === 'files') return list(writes ? 'files.writer' : 'files.reader');
    if (row === 'scheduler') return list('scheduler');
    return 'да';
  };
  blocks.ctx = table(
    [
      'В `ctx`',
      ...columns.map((c) =>
        names
          .filter((n) => kinds[n] === c.ctx)
          .map(code)
          .join(', ')
      ),
    ],
    Object.entries(texts.ctx).map(([row, text]) => [
      `${code(row)}. ${text}`,
      ...columns.map((c) => value(c.key, row)),
    ])
  );
}

// ---- events, jobs, journal --------------------------------------------------

function eventsAndStates() {
  const map = interfaceOf(events, 'PachcaEvents').members.filter(ts.isPropertySignature);
  same(
    'events',
    map.map(keyName),
    Object.keys(texts.events),
    'PachcaEvents of packages/app-sdk/src/events.ts'
  );
  blocks.events = table(
    ['Событие', 'Когда приходит'],
    Object.entries(texts.events).map(([n, t]) => [code(n), t])
  );
  const states = (json(path.join(SDK, 'contract/jobs.json')) as { states: string[] }).states;
  same('jobStates', states, Object.keys(texts.jobStates), 'packages/app-sdk/contract/jobs.json');
  blocks['job-states'] = table(
    ['Состояние', 'Что значит'],
    Object.entries(texts.jobStates).map(([n, t]) => [code(n), t])
  );
}

async function fromSpec() {
  const api = await parseOpenAPI();
  const kinds = (api.schemas?.AppLogKind as { enum?: string[] } | undefined)?.enum;
  if (!kinds) throw new Error('spec: enum AppLogKind not found');
  same('logKinds', kinds, Object.keys(texts.logKinds), 'AppLogKind of packages/spec/typespec.tsp');
  blocks['log-kinds'] = table(
    ['Вид', 'Что записывается'],
    Object.entries(texts.logKinds).map(([n, t]) => [code(n), t])
  );

  const scopes = json(path.join(SDK, 'src/generated/scopes.json')) as Record<string, boolean>;
  const scopeSchema = api.schemas?.OAuthScope as
    | { 'x-enum-descriptions'?: Record<string, string> }
    | undefined;
  const described = scopeSchema?.['x-enum-descriptions'] ?? {};
  blocks.scopes = table(
    ['Скоуп', 'Что разрешает'],
    Object.entries(scopes)
      .filter(([, forApps]) => forApps)
      .map(([name]) => {
        // Keys of x-enum-descriptions are member names: `chats_read` for `chats:read`.
        const text = described[name] ?? described[name.replace(/:/g, '_')];
        if (!text) problems.push(`spec: scope ${name} has no description`);
        return [code(name), text ?? ''];
      })
  );

  const ops = json(path.join(SDK, 'src/generated/ops.json')) as Record<
    string,
    { method: string; path: string; scope: string; botOnly?: boolean; roles?: string[] }
  >;
  blocks.methods = table(
    ['Метод', 'Скоуп', 'Описание'],
    Object.entries(ops)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([name, op]) => {
        const endpoint = api.endpoints.find((e) => e.method === op.method && e.path === op.path);
        if (!endpoint) {
          problems.push(`spec: no operation ${op.method} ${op.path} of ctx.pachca.${name}`);
          return [];
        }
        const title = generateTitle(endpoint);
        return [
          code(name),
          code(op.scope),
          `[${title}](${op.method} ${op.path})${op.botOnly ? '. Только от бота' : ''}`,
        ];
      })
  );
}

function errors() {
  const contract = json(path.join(SDK, 'contract/errors.json')) as Record<
    string,
    Record<string, number | string> | string[] | string
  >;
  const inContract = new Map<string, Set<string>>();
  for (const [group, codes] of Object.entries(contract)) {
    if (typeof codes !== 'object' || Array.isArray(codes)) continue;
    inContract.set(group, new Set(Object.keys(codes).filter((c) => c !== '_comment')));
  }
  for (const [group, { codes, platformOnly, hideStatus }] of Object.entries(texts.errors)) {
    const known = inContract.get(group);
    if (!known && !platformOnly)
      problems.push(`${TEXTS}: errors.${group}: no such group in contract/errors.json`);
    const described = new Set<string>();
    for (const [name, e] of Object.entries(codes)) {
      const key = e.contract ?? name;
      if (e.source || platformOnly) {
        if (e.source === 'platform' && known?.has(key)) {
          problems.push(
            `${TEXTS}: errors.${group}.${name}: now in contract/errors.json, drop source`
          );
        }
        continue;
      }
      described.add(key);
      const status = (contract[group] as Record<string, number | string> | undefined)?.[key];
      if (status === undefined) {
        problems.push(`${TEXTS}: remove errors.${group}.${name} (not in contract/errors.json)`);
      } else if (typeof status === 'number' && status !== (e.status ?? 0)) {
        problems.push(
          `${TEXTS}: errors.${group}.${name}: status is ${status} in contract/errors.json`
        );
      }
    }
    for (const key of known ?? []) {
      if (!described.has(key) && !texts.errorsInternal.includes(key)) {
        problems.push(`${TEXTS}: add errors.${group}.${key} (new in contract/errors.json)`);
      }
    }
    const withStatus = !hideStatus && Object.values(codes).some((e) => e.status);
    blocks[`errors:${group}`] = table(
      ['Код', ...(withStatus ? ['Статус'] : []), 'Когда', 'Что делать'],
      Object.entries(codes).map(([name, e]) => [
        code(name),
        ...(withStatus ? [e.status ? String(e.status) : 'нет'] : []),
        e.when,
        e.todo,
      ])
    );
  }
  // `fatal` is a list, `gateway` repeats codes of the function group, `http` is
  // what the platform itself answers: every code of the first two is described.
  const all = new Set(Object.values(texts.errors).flatMap((g) => Object.keys(g.codes)));
  for (const key of [...(contract.fatal as string[]), ...(inContract.get('gateway') ?? [])]) {
    if (!all.has(key) && !texts.errorsInternal.includes(key)) {
      problems.push(
        `${TEXTS}: add ${key} to errors or errorsInternal (new in contract/errors.json)`
      );
    }
  }
}

// ---- exports and signatures -------------------------------------------------

function signatures() {
  const entries: Record<string, ts.SourceFile> = {
    '@pachca/app-sdk': client,
    '@pachca/app-react': hooks,
    '@pachca/app-sdk/server': server,
    '@pachca/app-sdk/preview': preview,
  };
  for (const [name, file] of Object.entries(entries)) {
    const described = texts.exports[name];
    same(
      `exports.${name}`,
      exportedNames(file),
      [...described.public, ...Object.keys(described.internal)],
      path.relative(path.resolve(DOCS, '../..'), file.fileName)
    );
  }
  const files = [client, hooks, server, pachca, events, jobs, preview];
  for (const name of new Set(Object.values(texts.exports).flatMap((e) => e.public))) {
    const source = files.map((f) => printed(f, name)).find((p) => p !== null);
    const short = texts.signatures[name];
    if (!source && !short) continue; // `v`, defineSchema and the like: shown by their own blocks
    if (short) {
      const of = createHash('sha256')
        .update(source ?? '')
        .digest('hex')
        .slice(0, 8);
      if (short.of !== of) {
        problems.push(
          `${TEXTS}: signatures.${name}: the declaration changed, read the text again and set \`of: ${of}\``
        );
      }
    }
    blocks[`sig:${name}`] = fence('ts', short?.code ?? source!);
  }
}

// ---- components -------------------------------------------------------------

const UI = path.join(PACKAGES, 'app-react/src/ui');
const FIELDS = '/guides/apps/components-forms#obschie-svoystva-poley';
/**
 * Types of src/ui/internal that several components share: one block each, not a table in every
 * component. Only what index.ts exports: the rest of these files is for the library itself.
 */
const SHARED = [
  'internal/options.ts',
  'internal/people.tsx',
  'internal/chart.ts',
  'internal/schedule.ts',
];

/** A cell of a table ends without a period, as the other tables of the section. */
const sentences = (text: string) => text.replace(/\.$/, '');

/** Text and tags of the JSDoc of a declaration. */
function doc(node: ts.Node): { text: string; preset?: string } {
  const comment = ts.getJSDocCommentsAndTags(node).find(ts.isJSDoc);
  const text = ts.getTextOfJSDocComment(comment?.comment) ?? '';
  const preset = ts.getJSDocTags(node).find((t) => t.tagName.text === 'default');
  const value = ts.getTextOfJSDocComment(preset?.comment)?.trim();
  return { text: text.trim(), ...(value ? { preset: value } : {}) };
}

/** A type as the author reads it: an alias of the library is shown by its value. */
function typeText(type: ts.TypeNode | undefined, file: ts.SourceFile): string {
  if (!type) return '';
  const text = type.getText(file).replace(/\s+/g, ' ');
  for (const f of [file, sourceFile(path.join(UI, 'internal/base.ts'))]) {
    for (const s of f.statements) {
      if (ts.isTypeAliasDeclaration(s) && s.name.text === text && !s.typeParameters) {
        return s.type.getText(f).replace(/\s+/g, ' ').replace(/^\| /, '');
      }
    }
  }
  return text;
}

/** A default of `@default`: a value is code, a phrase with code inside stays text. */
const presetCell = (preset: string) =>
  !preset.includes('`') && (/^"[^"]*"$/.test(preset) || !/[а-яё]/i.test(preset))
    ? code(preset)
    : preset;

/** Parts of a type at the top level: `a | (b | c)` gives `a` and `(b | c)`. */
function topLevel(text: string, separator: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let from = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if ('([{<'.includes(ch)) depth++;
    else if (')]}>'.includes(ch) && text[i - 1] !== '=') depth--;
    else if (depth === 0 && text.startsWith(separator, i)) {
      parts.push(text.slice(from, i).trim());
      from = i + separator.length;
    }
  }
  return [...parts, text.slice(from).trim()].filter(Boolean);
}

/**
 * A type for a narrow table: every variant of a union is its own code, so the
 * cell wraps between them. Two call signatures of an object type likewise.
 */
function typeCell(text: string): string {
  const calls = /^\{(.*);\s*\}$/.exec(text);
  if (calls) return topLevel(calls[1], ';').map(code).join(' или ');
  // An arrow at the top level makes the whole text one function: a union after it is its result.
  if (topLevel(text, '=>').length > 1) return code(text);
  return topLevel(text, ' | ').map(code).join(' | ');
}

/**
 * Properties of an interface in two columns, so that a narrow page needs no scroll:
 * the name with `?` when it may be left out, as in the signatures of the hooks, then
 * what it sets, its type and the default.
 */
function propsTable(
  node: ts.InterfaceDeclaration,
  file: ts.SourceFile,
  where: string,
  first = 'Свойство'
): string {
  const rows = node.members.filter(ts.isPropertySignature).map((m) => {
    const name = m.name.getText(file);
    const { text, preset } = doc(m);
    if (!text) problems.push(`${where}: ${node.name.text}.${name} has no JSDoc`);
    if (/[<{]/.test(text.replace(/`[^`]*`/g, ''))) {
      problems.push(`${where}: JSDoc of ${node.name.text}.${name} has < or { outside backticks`);
    }
    const about = [
      sentences(text),
      `Тип ${typeCell(typeText(m.type, file))}`,
      ...(preset ? [`по умолчанию ${presetCell(preset)}`] : []),
    ];
    return [code(m.questionToken ? `${name}?` : name), `${about[0]}. ${about.slice(1).join(', ')}`];
  });
  return rows.length > 0 ? table([first, 'Что задаёт'], rows) : '';
}

/**
 * Tables of the types a property takes that the component's own file declares:
 * columns of a table, items of a menu. Shared types have their own block.
 */
function partsOf(node: ts.InterfaceDeclaration, file: ts.SourceFile, where: string): string[] {
  const seen = new Set<string>([node.name.text]);
  const parts: string[] = [];
  const visit = (types: string[]) => {
    for (const name of types.flatMap((t) => t.match(/\b[A-Z]\w+\b/g) ?? [])) {
      if (seen.has(name)) continue;
      seen.add(name);
      const own = file.statements.find(
        (s): s is ts.InterfaceDeclaration | ts.TypeAliasDeclaration =>
          (ts.isInterfaceDeclaration(s) || ts.isTypeAliasDeclaration(s)) && s.name.text === name
      );
      if (!own) continue;
      if (ts.isTypeAliasDeclaration(own)) {
        const value = own.type.getText(file).replace(/\s+/g, ' ');
        const { text } = doc(own);
        if (/[<{]/.test(text.replace(/`[^`]*`/g, ''))) {
          problems.push(`${where}: JSDoc of ${name} has < or { outside backticks`);
        }
        parts.push([`${code(name)} это ${code(value)}.`, ...(text ? [text] : [])].join(' '));
        visit([value]);
        continue;
      }
      parts.push(`Поля ${code(name)}:`, propsTable(own, file, where, 'Поле'));
      visit(own.members.filter(ts.isPropertySignature).map((m) => typeText(m.type, file)));
    }
  };
  visit(node.members.filter(ts.isPropertySignature).map((m) => typeText(m.type, file)));
  // A type the data must fit: `Timeline<E extends TimelineEvent, R extends TimelineRow>`
  visit(
    (node.typeParameters ?? []).flatMap((p) => (p.constraint ? [p.constraint.getText(file)] : []))
  );
  return parts;
}

/** Names of the icons: the keys of ICONS in src/ui/icons.ts. */
function iconNames(): string[] {
  const icons = sourceFile(path.join(UI, 'icons.ts'));
  return object(icons, 'ICONS').properties.map(keyName);
}

/**
 * The line that sends a field to the shared properties: `extends FieldBase` gets all of them,
 * `extends Omit<FieldBase, "a" | "b">` all but the ones it leaves out, named after «кроме».
 * Any other form of `FieldBase` in `extends` fails the run: the line would promise properties
 * the component does not have.
 */
function fieldBaseLine(
  props: ts.InterfaceDeclaration,
  file: ts.SourceFile,
  where: string,
  fieldBase: ts.InterfaceDeclaration
): string | undefined {
  const types = props.heritageClauses?.flatMap((h) => [...h.types]) ?? [];
  const parent = types.find((t) => /\bFieldBase\b/.test(t.getText(file)));
  if (!parent) return undefined;
  const line = `И [общие свойства полей](${FIELDS})`;
  const name = parent.expression.getText(file);
  if (name === 'FieldBase' && !parent.typeArguments) return `${line}.`;
  const [base, keys, ...rest] = parent.typeArguments ?? [];
  const form = `${props.name.text} extends FieldBase or Omit<FieldBase, "…" | "…">`;
  if (
    name !== 'Omit' ||
    rest.length > 0 ||
    !base ||
    !keys ||
    !ts.isTypeReferenceNode(base) ||
    base.typeName.getText(file) !== 'FieldBase' ||
    base.typeArguments
  ) {
    return missing(form, file);
  }
  const omitted = (ts.isUnionTypeNode(keys) ? [...keys.types] : [keys]).map((k) =>
    ts.isLiteralTypeNode(k) && ts.isStringLiteral(k.literal) ? k.literal.text : missing(form, file)
  );
  const own = new Set(fieldBase.members.map(keyName));
  for (const key of omitted) {
    if (!own.has(key))
      problems.push(`${where}: ${props.name.text} omits ${key}, FieldBase has no such property`);
  }
  return `${line}, кроме ${omitted.map(code).join(', ')}.`;
}

/** A block per public component or function of src/ui: what it is for and its properties. */
function components() {
  const repo = path.resolve(DOCS, '../..');
  const index = sourceFile(path.join(UI, 'index.ts'));
  const field = sourceFile(path.join(UI, 'internal/field.tsx'));
  const fieldBase = interfaceOf(field, 'FieldBase');
  for (const s of index.statements) {
    // Импорт без имён загружает модуль ради его действия (место кнопок Пачки), в справке его нет
    if (ts.isImportDeclaration(s) && !s.importClause) continue;
    if (!ts.isExportDeclaration(s) || !s.exportClause || !ts.isNamedExports(s.exportClause)) {
      missing('only `export { … } from "./…"`', index);
    }
    const target = (s.moduleSpecifier as ts.StringLiteral).text.replace(/\.js$/, '');
    const name = ['.tsx', '.ts']
      .map((e) => path.join(UI, target + e))
      .find((f) => fs.existsSync(f));
    if (!name) missing(target, index);
    const file = sourceFile(name);
    const where = path.relative(repo, name);
    for (const e of s.exportClause.elements) {
      if (e.isTypeOnly || s.isTypeOnly) continue;
      const fn = file.statements.find(
        (d): d is ts.FunctionDeclaration =>
          ts.isFunctionDeclaration(d) && d.name?.text === e.name.text
      );
      if (!fn) missing(`function ${e.name.text}`, file);
      const title = e.name.text;
      const { text } = doc(fn);
      if (!text) problems.push(`${where}: ${title} has no JSDoc`);
      const [first, ...example] = text.split(/\n\s*\n/);
      // The first paragraph goes into the prose of the page: MDX would read `<` and `{` there as markup.
      // The example paragraphs go into a code block.
      if (/[<{]/.test(first.replace(/`[^`]*`/g, ''))) {
        problems.push(`${where}: JSDoc of ${title} has < or { outside backticks`);
      }
      // A long example at the end of the sentence does not wrap: it goes below as code.
      const tail = /:\s*`([^`]{40,})`\.?$/.exec(first.replace(/\s*\n\s*/g, ' '));
      const about = first.replace(/\s*\n\s*/g, ' ');
      const parts = [tail ? `${about.slice(0, tail.index)}.` : about];
      if (tail) example.unshift(tail[1]);
      if (example.length > 0) parts.push(fence('tsx', dedented(example.join('\n\n'))));
      // A function is called, so its signature comes first: `confirm(options)`, `useForm(initial)`.
      if (!/^[A-Z]/.test(title)) parts.push(fence('ts', printed(file, title)!));
      const returned =
        fn.type && ts.isTypeReferenceNode(fn.type) ? fn.type.typeName.getText(file) : '';
      const props = file.statements.find(
        (d): d is ts.InterfaceDeclaration =>
          ts.isInterfaceDeclaration(d) &&
          [`${title}Props`, `${title[0].toUpperCase()}${title.slice(1)}Options`].includes(
            d.name.text
          )
      );
      const result = file.statements.find(
        (d): d is ts.InterfaceDeclaration =>
          ts.isInterfaceDeclaration(d) && d.name.text === returned
      );
      if (props) {
        const rows = propsTable(props, file, where);
        if (rows) parts.push(rows);
        parts.push(...partsOf(props, file, where));
        const shared = fieldBaseLine(props, file, where, fieldBase);
        if (shared) parts.push(shared);
      } else if (result) {
        parts.push(`Что возвращает, ${code(returned)}:`, propsTable(result, file, where, 'Поле'));
      }
      if (title === 'Icon') parts.push(`Имена значков: ${iconNames().map(code).join(', ')}.`);
      blocks[`ui:${title}`] = parts.join('\n\n');
    }
  }
  blocks['ui:fields'] = propsTable(fieldBase, field, path.relative(repo, field.fileName));
  // Shared types of the fields, the charts and the calendars: a block each.
  const published = new Set(
    index.statements.flatMap((s) =>
      ts.isExportDeclaration(s) && s.exportClause && ts.isNamedExports(s.exportClause)
        ? s.exportClause.elements.map((e) => e.name.text)
        : []
    )
  );
  for (const f of SHARED) {
    const shared = sourceFile(path.join(UI, f));
    const where = path.relative(repo, shared.fileName);
    const heads = new Set<string>();
    let first = '';
    for (const d of shared.statements) {
      if (!ts.isInterfaceDeclaration(d) || !published.has(d.name.text)) continue;
      const exported = ts.getModifiers(d)?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
      if (!exported) continue;
      const alias = shared.statements.find(
        (a): a is ts.TypeAliasDeclaration =>
          ts.isTypeAliasDeclaration(a) &&
          new RegExp(`\\b${d.name.text}\\b`).test(a.type.getText(shared))
      );
      const head = alias
        ? `${code(alias.name.text)} это ${code(alias.type.getText(shared).replace(/\s+/g, ' '))}. Поля ${code(d.name.text)}:`
        : `Поля ${code(d.name.text)}:`;
      if (alias) heads.add(alias.name.text);
      first ||= `ui:${d.name.text}`;
      blocks[`ui:${d.name.text}`] = [head, propsTable(d, shared, where, 'Поле')].join('\n\n');
    }
    // The other public types of the file go under its first block: `ChartTone`, `ChartFormat`.
    for (const a of shared.statements) {
      if (
        !first ||
        !ts.isTypeAliasDeclaration(a) ||
        !published.has(a.name.text) ||
        heads.has(a.name.text)
      ) {
        continue;
      }
      const { text } = doc(a);
      if (/[<{]/.test(text.replace(/`[^`]*`/g, ''))) {
        problems.push(`${where}: JSDoc of ${a.name.text} has < or { outside backticks`);
      }
      const value = a.type.getText(shared).replace(/\s+/g, ' ');
      blocks[first] +=
        `\n\n${[`${code(a.name.text)} это ${code(value)}.`, ...(text ? [text] : [])].join(' ')}`;
    }
  }
}

const dedented = (text: string): string => {
  const lines = text.split('\n');
  const indent = Math.min(
    ...lines.filter((l) => l.trim()).map((l) => l.length - l.trimStart().length)
  );
  return lines.map((l) => l.slice(indent)).join('\n');
};

// ---- template and code of the pages -----------------------------------------

function walk(dir: string, base = dir): string[] {
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .flatMap((e) =>
      e.isDirectory()
        ? ['_generated', 'dist', 'node_modules'].includes(e.name)
          ? []
          : walk(path.join(dir, e.name), base)
        : [path.relative(base, path.join(dir, e.name))]
    )
    .sort();
}

function template() {
  const files = walk(path.join(SDK, 'template'));
  same('template', files, Object.keys(texts.template), 'packages/app-sdk/template');
  blocks.template = table(
    ['Файл', 'Что в нём'],
    Object.entries(texts.template).map(([f, t]) => [code(f === 'gitignore' ? '.gitignore' : f), t])
  );
}

/** Folder of an app a page takes code from: an example, or the template. */
const appDir = (app: string) =>
  app === 'template' ? path.join(SDK, 'template') : path.join(PACKAGES, 'app-tests/apps', app);

/** The comment that stands right above a declaration, without a blank line between. */
function commentAbove(text: string, node: ts.Node): string {
  const ranges = ts.getLeadingCommentRanges(text, node.getFullStart()) ?? [];
  const kept: string[] = [];
  let next = node.getStart();
  for (const range of [...ranges].reverse()) {
    const comment = text.slice(range.pos, range.end);
    if (/\n\s*\n/.test(text.slice(range.end, next)) || /^\/\/ #(region|endregion)/.test(comment))
      break;
    kept.unshift(comment);
    next = range.pos;
  }
  return kept.map((c) => `${c}\n`).join('');
}

/** An exported declaration of a file with the comment above it, or a marked region. */
function cut(file: string, attrs: Record<string, string>): string | null {
  const text = read(file);
  if (attrs.region) {
    const m = new RegExp(
      `^[ \\t]*// #region ${attrs.region}\\n([\\s\\S]*?)^[ \\t]*// #endregion`,
      'm'
    ).exec(text);
    if (!m) return null;
    const lines = m[1].trimEnd().split('\n');
    const indent = Math.min(
      ...lines.filter((l) => l.trim()).map((l) => l.length - l.trimStart().length)
    );
    return lines.map((l) => l.slice(indent)).join('\n');
  }
  if (attrs.symbol) {
    const source = sourceFile(file);
    const parts = attrs.symbol.split(',').map((name) => {
      const s = source.statements.find(
        (st) =>
          (ts.isVariableStatement(st) &&
            st.declarationList.declarations.some((d) => d.name.getText(source) === name)) ||
          ((ts.isFunctionDeclaration(st) ||
            ts.isInterfaceDeclaration(st) ||
            ts.isTypeAliasDeclaration(st)) &&
            st.name?.text === name)
      );
      return s ? commentAbove(text, s) + text.slice(s.getStart(source, false), s.getEnd()) : null;
    });
    if (parts.some((p) => p === null)) return null;
    const imports = source.statements.filter(ts.isImportDeclaration).map((i) => i.getText(source));
    return [...(attrs.imports === 'no' ? [] : [imports.join('\n')]), ...(parts as string[])].join(
      '\n\n'
    );
  }
  return text.replace(/^[ \t]*\/\/ #(region|endregion).*\n/gm, '').trimEnd();
}

function sources() {
  const pages = walk(path.join(DOCS, 'content/guides/apps')).filter((f) => f.endsWith('.mdx'));
  for (const page of pages) {
    for (const { tag, attrs, raw } of appsTags(
      read(path.join(DOCS, 'content/guides/apps', page))
    )) {
      const at = `content/guides/apps/${page}: ${raw.trim()}`;
      if (tag === 'AppRef') {
        if (!(attrs.id in blocks)) problems.push(`${at}: no block «${attrs.id}»`);
        continue;
      }
      const file = path.join(appDir(attrs.app), attrs.file ?? '');
      if (!attrs.file || !fs.existsSync(file)) {
        problems.push(`${at}: no file ${path.relative(path.resolve(DOCS, '../..'), file)}`);
        continue;
      }
      const body = cut(file, attrs);
      if (body === null) {
        problems.push(`${at}: no such symbol or region in the file`);
        continue;
      }
      const lang = path.extname(file).slice(1) || 'text';
      blocks[appSourceKey(attrs)] = fence(
        lang === 'mts' ? 'ts' : lang,
        body,
        attrs.title ?? attrs.file
      );
    }
  }
}

// ---- versions ---------------------------------------------------------------

function versions() {
  const cli = variable(setup, 'MIN_CLI');
  if (!ts.isStringLiteral(cli)) missing('MIN_CLI', setup);
  const node = (json(path.join(SDK, 'package.json')) as { engines: { node: string } }).engines.node;
  // `^20.19.0 || >=22.12.0`: the oldest version of every branch the SDK runs on.
  return { cli: (cli as ts.StringLiteral).text, node: node.match(/\d+\.\d+/g) ?? [] };
}

async function run() {
  commands();
  previewViews();
  manifest();
  validators();
  functions();
  eventsAndStates();
  await fromSpec();
  errors();
  signatures();
  components();
  template();
  const report = () => {
    console.error('✗ the apps reference does not match the code:');
    for (const p of problems) console.error(`  - ${p}`);
    process.exit(1);
  };
  if (problems.length > 0) report();
  // A wrong tag of one page does not hold back the blocks of the others: the run
  // fails after writing them.
  sources();
  const file = path.join(DOCS, 'data/apps-reference.json');
  const tmp = `${file}.${process.pid}`;
  fs.writeFileSync(tmp, `${JSON.stringify({ versions: versions(), blocks }, null, 2)}\n`);
  fs.renameSync(tmp, file);
  if (problems.length > 0) report();
  console.log(`✓ data/apps-reference.json (${Object.keys(blocks).length} blocks)`);
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
