// Внутренние шаги сборки, общие для `check`, `build` и `preview`. Из `@pachca/app-sdk/build` не экспортируются.
import { build as esbuild, type Plugin } from 'esbuild';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { stepPlace, type BuiltApp, type BuiltAudience, type BuiltConnection, type BuiltConnector, type BuiltFunction, type BuiltHandler, type BuiltMatch, type BuiltWebhook } from '../app.js';
import type { Place, Problem } from '../problems.js';
import { objectSchema, type FieldsDef, type JsonSchema } from '../server.js';
import { buildSignature } from '../webhooks.js';
import { walk } from './files.js';
import { frontGraph } from './sources.js';
import { hasInlineScript, staticPathError } from './static.js';

export class BuildError extends Error {
  override name = 'BuildError';
}

type Described = { schema: JsonSchema; optional: boolean };
type Conn = BuiltConnection & { kind: 'connection'; host: string };
type Cnr = { kind: 'connector'; name?: unknown; hosts?: readonly unknown[]; scopes?: readonly unknown[] };
type Aud = { kind: 'audience'; name?: unknown; docs?: unknown };
type Rights = Omit<BuiltHandler, 'fetch' | 'args'> & { args?: FieldsDef; fetch?: readonly (string | Conn | Cnr)[] };
type Def = Rights & Pick<BuiltFunction, 'kind' | 'callers'> & {
  returns?: Described; audiences?: readonly unknown[]; body?: Described; verify?: unknown; reply?: { status?: unknown; type?: unknown; body?: unknown };
  signature?: unknown; allow?: readonly string[]; id?: BuiltWebhook['id'];
  match?: Omit<BuiltMatch, 'addressing'> & { addressing?: string | readonly string[] };
  steps?: Record<string, Rights & Record<string, unknown>>;
};
/** Функция в `app.json`: объявления и схемы аргументов, результата и тела вебхука. */
export type FunctionInfo = BuiltFunction & { args?: JsonSchema; returns?: JsonSchema };

/** Что сборка узнала из модулей: функции, подключения и коннекторы из их `fetch`, аудитории и те подключения и коннекторы, которые не взяла ни одна функция. */
export interface Introspected {
  functions: Record<string, FunctionInfo>;
  connections: Record<string, BuiltConnection>;
  /** Коннекторы по имени. */
  connectors: Record<string, BuiltConnector>;
  /** Аудитории по имени экспорта. */
  audiences: Record<string, BuiltAudience>;
  bots: NonNullable<BuiltApp['bots']>;
  crons: NonNullable<BuiltApp['crons']>;
  unused: string[];
  unusedConnectors: string[];
  problems: Problem[];
}

export const bundleError = (e: unknown) =>
  ((e as { errors?: { text: string; location?: { file: string; line: number } | null }[] }).errors ?? [])
    .map((m) => (m.location ? `${m.location.file}:${m.location.line}: ${m.text}` : m.text))
    .join('\n') || String(e);

export async function nodeBundle(
  dir: string,
  entry: string,
  outfile: string,
  define: Record<string, string>,
  inputs: string[] = [],
  plugins: Plugin[] = []
) {
  const { metafile } = await esbuild({
    entryPoints: [entry], outfile, bundle: true, format: 'esm', platform: 'node', target: 'es2022',
    conditions: ['import'], logLevel: 'silent', absWorkingDir: dir, define, metafile: true, plugins,
  }).catch((e: unknown) => {
    throw new BuildError(bundleError(e));
  });
  inputs.push(...Object.keys(metafile.inputs).map((f) => resolve(dir, f)));
  return import(`${pathToFileURL(outfile).href}?t=${Date.now()}`);
}

/** Файлы, из которых собирается модуль `entry`, без его запуска. */
export async function bundleInputs(dir: string, entry: string, define: Record<string, string>): Promise<string[]> {
  const { metafile } = await esbuild({
    entryPoints: [entry], bundle: true, write: false, format: 'esm', platform: 'node', target: 'es2022',
    conditions: ['import'], logLevel: 'silent', absWorkingDir: dir, define, metafile: true, outdir: join(dir, '_generated'),
  }).catch((e: unknown) => {
    throw new BuildError(bundleError(e));
  });
  return Object.keys(metafile.inputs).map((f) => resolve(dir, f));
}

export async function envDefine(dir: string, mode: string): Promise<Record<string, string>> {
  const { loadEnv } = await import('vite');
  const env = { ...loadEnv(mode, dir, 'VITE_'), MODE: mode, DEV: false, PROD: true, BASE_URL: '/', SSR: false };
  return { 'import.meta.env': JSON.stringify(env) };
}

const pick = <T extends object, K extends keyof T>(o: T, keys: readonly K[]) =>
  Object.fromEntries(keys.filter((k) => o[k] !== undefined).map((k) => [k, o[k]])) as Pick<T, K>;
const CONNECTION_FIELDS = ['secret', 'header', 'prefix', 'query', 'path', 'proxy', 'headers'] as const;

/** Подпись и `id` вебхука в app.json: сервис из `signature.from` раскрыт в схему, которую проверяет платформа. */
function builtAuth(fn: string, def: Def): Pick<BuiltWebhook, 'signature' | 'id'> {
  if (def.signature === undefined) return pick(def, ['id'] as const);
  const { problem, ...auth } = buildSignature(def.signature, def.id);
  if (problem) throw new BuildError(`${fn}: ${problem}`);
  return auth;
}

/** Условие события в app.json: `addressing` всегда списком по алфавиту. */
const builtMatch = ({ addressing, ...match }: NonNullable<Def['match']>): BuiltMatch => ({
  ...match,
  ...(addressing === undefined ? {} : { addressing: typeof addressing === 'string' ? [addressing] : [...new Set(addressing)].sort() }),
});

/** Поля, которые бывают только у самого задания: у шага их видит проверка `app.json`. */
const JOB_ONLY = ['callers', 'audiences', 'returns', 'steps', 'match'] as const;

/** Ответ вебхука в app.json: тело всегда строка, объект становится JSON с типом json. */
function builtReply(fn: string, r: { status?: unknown; type?: unknown; body?: unknown }): NonNullable<BuiltWebhook['reply']> {
  const object = r.body !== undefined && typeof r.body !== 'string';
  if (object && r.type !== undefined && r.type !== 'json') throw new BuildError(`${fn}: reply: объект в body уходит как JSON, уберите type или задайте "json"`);
  return {
    ...(r.status !== undefined ? { status: r.status as number } : {}),
    ...(object ? { type: 'json' } : r.type !== undefined ? { type: r.type as string } : {}),
    ...(r.body !== undefined ? { body: object ? JSON.stringify(r.body) : (r.body as string) } : {}),
  };
}

export async function introspect(dir: string, tmp: string, define: Record<string, string>): Promise<Introspected> {
  const entry = await nodeBundle(dir, join(dir, '_generated/entry.ts'), join(tmp, 'entry.mjs'), define);
  const functions: Record<string, FunctionInfo> = {};
  const connections: Record<string, BuiltConnection> = {};
  const connectors: Record<string, BuiltConnector> = {};
  const problems: Problem[] = [];
  const refuse = (place: Place, text: string) => void problems.push({ place, text: [`${place.at}: ${text}`] });
  const bots: Record<string, { scopes: readonly string[] }> = Object.create(null);
  for (const [qualified, { name, scopes }] of entry.bots ?? []) {
    if (name in bots) refuse({ at: qualified }, `бот ${name} уже объявлен`);
    bots[name] = { scopes };
  }
  const crons: Record<string, NonNullable<BuiltApp['crons']>[string]> = Object.create(null);
  for (const [qualified, { kind: _kind, ...spec }] of entry.crons ?? []) {
    const key = qualified.slice(qualified.lastIndexOf('.') + 1);
    if (key in crons) refuse({ at: qualified }, `расписание ${key} уже объявлено`);
    crons[key] = spec;
  }
  const used = new Set<object>();
  // Аудитория это экспорт `audience(...)` модуля server/: имя экспорта, один объект на имя
  const audiences: Record<string, BuiltAudience> = {};
  const audienceName = new Map<object, string>();
  for (const [qualified, a] of (entry.audiences ?? []) as [string, Aud][]) {
    const name = qualified.slice(qualified.indexOf('.') + 1);
    const known = audienceName.get(a);
    if (known !== undefined && known !== name) refuse({ at: qualified }, `аудитория уже экспортирована как ${known}: у аудитории одно имя`);
    else if (known === undefined && name in audiences) refuse({ at: qualified }, `аудитория ${name} уже объявлена в другом модуле: имя аудитории одно на приложение`);
    if (known === undefined) {
      audienceName.set(a, name);
      audiences[name] ??= { name: typeof a.name === 'string' ? a.name : '', docs: typeof a.docs === 'string' ? a.docs : '' };
    }
  }
  // Хост как есть: типы и обёртка сравнивают адрес ctx.fetch с ним без приведения, поэтому другой регистр или пробелы это ошибка
  const hostOf = (at: string, what: string, raw: unknown) => {
    const host = String(raw ?? '');
    if (host !== host.trim().toLowerCase()) refuse({ at, field: 'fetch', item: host }, `${what}: хост "${host}" пишите строчными без пробелов: "${host.trim().toLowerCase()}"`);
    return host;
  };
  /** Хосты строкой в fetch по функциям: строка с хостом подключения прятала бы, что функция получает его ключ. */
  const plain: [string, string][] = [];
  const take = (fn: string, c: Conn) => {
    used.add(c);
    const host = hostOf(fn, 'подключение', c.host);
    const conn = pick(c, CONNECTION_FIELDS);
    const prev = connections[host];
    if (prev && JSON.stringify(prev) !== JSON.stringify(conn)) refuse({ at: fn, field: 'fetch' }, `подключение ${host} объявлено дважды по-разному: одно подключение на хост`);
    connections[host] = conn;
    return host;
  };
  const takeConnector = (fn: string, c: Cnr) => {
    used.add(c);
    const name = String(c.name ?? '');
    const hosts = (c.hosts ?? []).map((h) => hostOf(fn, `коннектор ${name}`, h));
    const scopes = (c.scopes ?? []).map((sc) => String(sc ?? '').trim());
    const built: BuiltConnector = { hosts, ...(scopes.length ? { scopes } : {}) };
    const prev = connectors[name];
    if (prev && JSON.stringify(prev) !== JSON.stringify(built)) refuse({ at: fn, field: 'fetch' }, `коннектор ${name} объявлен дважды по-разному: одно имя на приложение`);
    connectors[name] = built;
    return hosts;
  };
  /** Права функции или шага в порядке полей `app.json`, `fetch` хостами. */
  const rights = (at: string, def: Rights) => {
    const fetch = def.fetch?.flatMap((f) => {
      if (typeof f !== 'string') return f.kind === 'connector' ? takeConnector(at, f) : [take(at, f)];
      plain.push([at, f]);
      return [hostOf(at, 'fetch', f)];
    });
    return { ...pick(def, ['db', 'files', 'pachca', 'apps'] as const), ...(fetch ? { fetch } : {}), ...pick(def, ['calls', 'schedules'] as const) };
  };
  for (const [name, def] of Object.entries(entry.functions as Record<string, Def>)) {
    if (!/^[A-Za-z][A-Za-z0-9_]*\.[A-Za-z][A-Za-z0-9_]*$/.test(name)) throw new BuildError(`${name}: имя функции это латиница, цифры и _, с буквы`);
    const fromPlatform = def.kind === 'webhook' || def.kind === 'pachcaEvent';
    const webhook: BuiltWebhook | undefined =
      def.kind === 'webhook'
        ? {
            ...builtAuth(name, def),
            ...pick(def, ['allow'] as const),
            ...(def.body ? { body: def.body.schema } : {}),
            ...(typeof def.verify === 'function' ? { verify: true } : {}),
            ...(def.reply ? { reply: builtReply(name, def.reply) } : {}),
          }
        : undefined;
    const aud = def.audiences?.map((a) => {
      const n = typeof a === 'object' && a !== null ? audienceName.get(a) : undefined;
      if (n === undefined) refuse({ at: name, field: 'audiences' }, `audiences: ${typeof a === 'string' ? `"${a}"` : 'значение'} не аудитория: перечисляйте экспорты audience({ name, docs }) из server/`);
      return n ?? String(a);
    });
    if (!fromPlatform && !def.args) refuse({ at: name }, `нет args: опишите аргументы через v, а функции без аргументов напишите args: {}`);
    functions[name] = {
      kind: def.kind,
      ...pick(def, ['type', 'docs', 'callers'] as const),
      ...(aud ? { audiences: aud } : {}),
      ...rights(name, def),
      ...(def.match ? { match: builtMatch(def.match) } : {}),
      ...(webhook ? { webhook } : {}),
      ...(fromPlatform ? {} : { args: objectSchema(def.args ?? {}) }),
      ...(def.returns ? { returns: def.returns.schema } : {}),
      ...(def.steps
        ? {
            steps: Object.fromEntries(
              Object.entries(def.steps).map(([step, d]) => [
                step,
                { ...pick(d, ['type', 'docs'] as const), ...rights(stepPlace(name, step), d), ...pick(d, JOB_ONLY), ...(d.args ? { args: objectSchema(d.args) } : {}) },
              ])
            ),
          }
        : {}),
    };
  }
  const connectorHosts = new Set(Object.values(connectors).flatMap((c) => c.hosts));
  for (const [fn, host] of plain) {
    if (Object.hasOwn(connections, host)) refuse({ at: fn, field: 'fetch', item: host }, `fetch: "${host}" это хост подключения: укажите само подключение (fetch: [имя]), тогда ключ подключения виден в объявлении`);
    else if (connectorHosts.has(host)) refuse({ at: fn, field: 'fetch', item: host }, `fetch: "${host}" это хост коннектора: укажите сам коннектор (fetch: [имя]), тогда токен коннектора виден в объявлении`);
  }
  const unusedOf = (list: unknown) =>
    Object.entries((list ?? {}) as Record<string, object>)
      .filter(([, c]) => !used.has(c))
      .map(([n]) => n);
  return { functions, connections, connectors, audiences, bots, crons, unused: unusedOf(entry.connections), unusedConnectors: unusedOf(entry.connectors), problems };
}

export interface FrontOptions {
  /** Карты исходников фронта. `hidden`: рядом с файлами, без ссылки на них в коде. */
  sourcemap?: boolean | 'hidden';
}

export async function buildFront(dir: string, outDir: string, mode: string, log: (m: string) => void, options: FrontOptions = {}): Promise<string[]> {
  const { build: vite } = await import('vite');
  const customLogger = {
    info: () => {}, warn: log, warnOnce: log, error: log, clearScreen: () => {},
    hasErrorLogged: () => false, hasWarned: false,
  };
  const graph = frontGraph(dir);
  await vite({
    root: dir, mode, configFile: false, base: '/', logLevel: 'warn', customLogger, clearScreen: false,
    plugins: [graph.plugin()],
    worker: { plugins: () => [graph.plugin()] },
    build: {
      outDir, emptyOutDir: true, assetsInlineLimit: graph.asset, sourcemap: options.sourcemap ?? false,
      // React, роутер и компоненты вместе больше порога Vite в 500 КБ, а предел платформы 10 МБ на сборку
      chunkSizeWarningLimit: 2000,
      // "use client" в библиотеках React для браузерной сборки ничего не значит, предупреждение только шумит
      rolldownOptions: { onwarn: (w, warn) => void (w.code !== 'MODULE_LEVEL_DIRECTIVE' && warn(w)) },
    },
  });
  return graph.files();
}

const VIEWPORT = '<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no" />';

// Экран приложения не масштабируется: поля набраны 14 пикселями, и iOS иначе увеличивала бы экран при вводе
export function fixViewport(staticDir: string): void {
  const file = join(staticDir, 'index.html');
  const html = readFileSync(file, 'utf8');
  const meta = /<meta\s[^>]*name=["']viewport["'][^>]*>/i;
  const next = meta.test(html) ? html.replace(meta, VIEWPORT) : /<\/head>/i.test(html) ? html.replace(/<\/head>/i, `${VIEWPORT}</head>`) : html;
  if (next !== html) writeFileSync(file, next);
}

export const INLINE = 'inline-скрипт заблокирует CSP платформы, перенесите код в';

export function refuseStatic(dir: string, staticDir: string): void {
  const bad = walk(staticDir).flatMap((f) => {
    const why = staticPathError(f);
    if (!why) return [];
    return [existsSync(join(dir, 'public', f)) ? `public/${f}: ${why}. Переименуйте файл` : `${f}: ${why}. Переименуйте исходный файл`];
  });
  if (bad.length) throw new BuildError(bad.join('\n'));
  if (existsSync(join(dir, 'index.html')) && hasInlineScript(readFileSync(join(staticDir, 'index.html'), 'utf8')))
    throw new BuildError(`index.html: ${INLINE} модуль (src/…)`);
}
