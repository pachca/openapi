import { inferErrors, plainResults, unusedResults } from './errors.js';
import { build as esbuild, transform, type BuildOptions as EsbuildOptions } from 'esbuild';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, dirname, join, resolve } from 'node:path';
import { artifactProblems, builtDb, type BuiltApp } from '../app.js';
import { PROTOCOL } from '../protocol.js';
import { objectSchema, type FieldsDef, type JsonSchema } from '../server.js';
import { appEnvTypes, botCallProblems, builtApps, contractTypes, contractWarnings, resolveContracts, type Contracts, type LoadContract } from './apps.js';
import { compilerOptions, isFile, tscBin, walk } from './files.js';
import {
  BuildError, bundleError, bundleInputs, buildFront, envDefine, fixViewport, INLINE, introspect, nodeBundle, refuseStatic, type FunctionInfo, type Introspected,
} from './internal.js';
import { builtSources } from './sources.js';
import { hasInlineScript, staticPathError } from './static.js';
import { problemText, type Problem } from '../problems.js';
import { limitHints, resolveLimits, type KnownLimits, type LoadLimits } from './limits.js';
import { lintSources, lintUnbundled, missingHosts, missingScopes, usageWarnings } from './lint.js';
import { syncAgents } from './template.js';
import { transitionReport, type Flow } from './transitions.js';
import { globalFetchWarnings, workerdImports } from './workerd.js';

export { TSCONFIGS } from './files.js';
export { scaffold, TEMPLATE_DIR } from './template.js';
export type { KnownLimits } from './limits.js';
export { cliSetupHint, type RunSync } from '../cli/setup.js';
export { quote } from '../cli/text.js';

const require = createRequire(import.meta.url);

export const SDK_VERSION: string = (require('../../package.json') as { version: string }).version;

const MODULE_RE = /^[A-Za-z][A-Za-z0-9_]*$/;

export { BuildError };

function modules(dir: string): { modules: string[]; problems: string[] } {
  const serverDir = join(dir, 'server');
  if (!existsSync(serverDir)) return { modules: [], problems: [] };
  const out: string[] = [];
  const problems: string[] = [];
  for (const file of readdirSync(serverDir).sort()) {
    if (!file.endsWith('.ts') || file.endsWith('.d.ts') || file.startsWith('_') || file.endsWith('.test.ts')) continue;
    const module = basename(file, '.ts');
    if (MODULE_RE.test(module)) out.push(module);
    else problems.push(`server/${file}: имя модуля функций это латиница, цифры и _, с буквы (оно становится api.${module}): переименуйте файл`);
  }
  return { modules: out, problems };
}

const HEADER = '// Сгенерировано @pachca/app-sdk. Не править.\n';

function generate(dir: string, contracts: Contracts, limits: KnownLimits, env: Record<string, unknown>): string[] {
  const { modules: mods, problems } = modules(dir);
  const out = join(dir, '_generated');
  mkdirSync(out, { recursive: true });
  syncAgents(dir);
  writeJson(join(out, 'tsconfig.json'), {
    compilerOptions: compilerOptions('tsconfig.json'),
    include: ['../**/*.ts', '../**/*.tsx', '../**/*.mts'],
    exclude: ['../dist', '../node_modules', '../_generated/.check'],
  });
  writeJson(join(out, 'tsconfig.server.json'), {
    compilerOptions: compilerOptions('server/tsconfig.json'),
    include: ['../server/**/*.ts', '../schema.ts', 'server.ts', 'entry.ts'],
  });
  writeFileSync(join(out, 'window.d.ts'), `${HEADER}import type {} from "@pachca/app-sdk";\n`);
  const typeOf = `{ ${mods.map((m) => `${m}: typeof m_${m}`).join('; ')} }`;
  const imports = mods.map((m) => `import type * as m_${m} from "../server/${m}";\n`).join('');
  const appsFile = join(dir, 'apps.ts');
  const appEnv = appEnvTypes(contracts, env, existsSync(appsFile) ? readFileSync(appsFile, 'utf8') : '');
  const ids = Object.entries(contracts).map(([name, { id }]) => [name, id] as const);
  writeFileSync(join(out, 'apps-env.d.ts'), HEADER + appEnv);
  writeFileSync(join(out, 'apps.ts'), `${HEADER}${appEnv ? '/// <reference path="./apps-env.d.ts" />\n' : ''}${contractTypes(contracts)}`);
  writeFileSync(
    join(out, 'server.ts'),
    `${HEADER}import schema from "../schema";
import type { PachcaApi } from "@pachca/app-sdk/pachca";
import { createFunctions, type CtxDecl, type FunctionNames, type HelperCtx } from "@pachca/app-sdk/server";
import type {} from "./apps";
${imports}
/** Имена функций приложения для calls и schedules: "модуль.функция". */
export type FunctionName = FunctionNames<${typeOf}>;

/** Строители функций: ctx по объявлениям функции (db, files, pachca, apps, fetch, calls, schedules). */
export const { query, mutation, action, webhook, pachcaEvent, job, widget } =
  createFunctions<typeof schema, PachcaApi, FunctionName>();

/** ctx хелпера: только то, что он объявил. Функция без этих прав его не вызовет. */
export type Ctx<D extends CtxDecl<FunctionName>> = HelperCtx<typeof schema, PachcaApi, D>;

${limitHints(limits)}`
  );
  writeFileSync(
    join(out, 'api.ts'),
    `${HEADER}${imports}import { anyApi, type ApiFromModules, type InternalFromModules, type JobsApi } from "@pachca/app-sdk/api";

/** Типизированные ссылки на функции: api.<модуль>.<функция>; api._jobs.get и api._jobs.cancel для статуса заданий. */
export const api = anyApi as unknown as ApiFromModules<${typeOf}> & { _jobs: JobsApi };

/** Ссылки на внутренние функции: internal.<модуль>.<функция>. Их перечисляют в calls и schedules и вызывают из своих функций. */
export const internal = anyApi as unknown as InternalFromModules<${typeOf}>;
`
  );
  writeFileSync(
    join(out, 'entry.ts'),
    `${HEADER}${ids.length ? 'import "./apps";\n' : ''}import { FUNCTION_KINDS } from "@pachca/app-sdk/server";
import { ${ids.length ? 'bindApps, ' : ''}withDeclarations } from "@pachca/app-sdk/runtime";
${mods.map((m) => `import * as m_${m} from "../server/${m}";\n`).join('')}
${ids.length ? `import * as bindings from "../apps";\n\nbindApps(bindings, ${JSON.stringify(Object.fromEntries(ids))});` : ''}
const modules: Record<string, Record<string, unknown>> = { ${mods.map((m) => `${m}: m_${m}`).join(', ')} };
type Def = { kind: string; handler: (ctx: never, args: never) => unknown };
const isFunction = (v: unknown): v is Def =>
  typeof v === "object" && v !== null && (FUNCTION_KINDS as readonly unknown[]).includes((v as { kind?: unknown }).kind) &&
  typeof (v as { handler?: unknown }).handler === "function";
const isConnection = (v: unknown) => typeof v === "object" && v !== null && (v as { kind?: unknown }).kind === "connection";
const isConnector = (v: unknown) => typeof v === "object" && v !== null && (v as { kind?: unknown }).kind === "connector";
const isAudience = (v: unknown) => typeof v === "object" && v !== null && (v as { kind?: unknown }).kind === "audience";
const all = Object.entries(modules).flatMap(([m, mod]) => Object.entries(mod).map(([n, v]) => [m + "." + n, v] as const));

export const functions = Object.fromEntries(all.filter((e): e is readonly [string, Def] => isFunction(e[1])).map(([n, v]) => [n, withDeclarations(n, v)]));

/** Подключения, объявленные в модулях server/. */
export const connections = Object.fromEntries(all.filter(([, v]) => isConnection(v)));

/** Коннекторы, объявленные в модулях server/. */
export const connectors = Object.fromEntries(all.filter(([, v]) => isConnector(v)));

/** Подключённые боты и постоянные расписания: имя это имя экспорта. */
export const bots = all.filter(([, v]) => (v as { kind?: string })?.kind === 'bot');
export const crons = all.filter(([, v]) => (v as { kind?: string })?.kind === 'cron');

/** Аудитории, экспортированные модулями: имя аудитории это имя экспорта. */
export const audiences = all.filter(([, v]) => isAudience(v));
`
  );
  return problems;
}

export interface CheckOptions {
  /** Получить открытые функции по id. Без ответа берётся сохранённый контракт того же приложения и режима. */
  loadContract?: LoadContract;
  /** Получить действующие лимиты. Без ответа берутся сохранённые или значения по умолчанию. */
  loadLimits?: LoadLimits;
  mode?: string;
  /** Предупреждения: то, что платформа примет, но работать не будет. Результат проверки они не меняют. */
  log?: (message: string) => void;
  /** Вернуть и то, что проверено: приложение, контракты, лимиты и переходы заданий. */
  details?: boolean;
}

/** `app.json` без версий: функции, аудитории, подключения, коннекторы, хосты фронта, другие приложения, база. */
export type CheckedApp = BuiltApp & { functions: Record<string, FunctionInfo> };

export interface CheckResult {
  ok: boolean;
  problems: string[];
  /** Приложение, если просили (`details: true`) и сборка сервера прошла. */
  app?: CheckedApp;
  /** Контракты других приложений, по которым проверены вызовы. */
  contracts?: Contracts;
  /** Лимиты, по которым проверены известные значения. */
  limits?: KnownLimits;
  /** Переходы заданий: по месту обработчика, `reports.build` или `reports.build, шаг save`. */
  flows?: ReadonlyMap<string, Flow>;
  /** Где обработчик отдал `ctx` функции без типа `Ctx<…>`: что она делает, из кода не видно. */
  hidden?: ReadonlyMap<string, string>;
  /** Места, где время или аргументы вычисляет код (`server/a.ts:12`): их проверит платформа при исполнении. */
  dynamic?: string[];
}

function missingFile(dir: string): string | null {
  if (!existsSync(join(dir, 'schema.ts'))) {
    return existsSync(join(dir, 'server')) || existsSync(join(dir, 'manifest.ts'))
      ? 'в этой папке нет schema.ts: он нужен и приложению без таблиц, export default defineSchema({})'
      : 'в этой папке нет schema.ts: запустите из папки приложения';
  }
  if (existsSync(join(dir, 'manifest.ts')))
    return 'manifest.ts больше не читается: права объявляет каждая функция (docs, callers, db, pachca, apps, fetch, calls, schedules), ключи и прокси это connection() в server/, вход сотрудников в сервисы это connector() в server/, хосты фронта это defineBrowser в browser.ts, камера, микрофон и геолокация это defineDevice в device.ts, вебхуки и события выводятся из webhook и pachcaEvent. Перенесите и удалите manifest.ts';
  return null;
}

/** Что сборка читает из кода, кроме самого бандла: функции, подключения, коннекторы, схема и хосты фронта. */
interface Analyzed {
  intro: Introspected;
  contracts: Contracts;
  tables: Record<string, unknown>;
  app: CheckedApp;
}

async function analyze(dir: string, tmp: string, define: Record<string, string>, contracts: Contracts, inputs?: string[]): Promise<Analyzed> {
  const intro = await introspect(dir, tmp, define);
  const schemaMod = await nodeBundle(dir, join(dir, 'schema.ts'), join(tmp, 'schema.mjs'), define, inputs);
  if (!isObject(schemaMod.default) || !isObject(schemaMod.default.tables)) throw new BuildError(NO_SCHEMA);
  type TableDef = { _fields: Record<string, Described>; _indexes: Record<string, string[]> };
  const tables: Record<string, unknown> = {};
  for (const [name, t] of Object.entries(schemaMod.default.tables as Record<string, TableDef>)) {
    for (const [idx, cols] of Object.entries(t._indexes)) {
      for (const c of cols) if (!(c in t._fields)) throw new BuildError(`${name}.${idx}: нет поля ${c}`);
    }
    for (const [f, d] of Object.entries(t._fields)) {
      if (!('type' in d.schema) || !['number', 'integer', 'string', 'boolean'].includes(String(d.schema.type)))
        throw new BuildError(`${name}.${f}: объекты, массивы, null и варианты (v.union) в таблицах не поддерживаются (только в аргументах и результатах функций)`);
    }
    tables[name] = { document: objectSchema(t._fields as unknown as FieldsDef), indexes: t._indexes };
  }
  let browser: string[] | undefined;
  if (existsSync(join(dir, 'browser.ts'))) {
    const mod = await nodeBundle(dir, join(dir, 'browser.ts'), join(tmp, 'browser.mjs'), define, inputs);
    const hosts = (mod.default as { hosts?: unknown } | undefined)?.hosts;
    if (!Array.isArray(hosts)) throw new BuildError('browser.ts: нужен export default defineBrowser({ hosts: [...] })');
    browser = hosts.map(String);
  }
  let device: string[] | undefined;
  if (existsSync(join(dir, 'device.ts'))) {
    const mod = await nodeBundle(dir, join(dir, 'device.ts'), join(tmp, 'device.mjs'), define, inputs);
    const names = (mod.default as { names?: unknown } | undefined)?.names;
    if (!Array.isArray(names)) throw new BuildError('device.ts: нужен export default defineDevice({ camera: true })');
    device = names.map(String);
    if (device.length === 0) throw new BuildError('device.ts ничего не открывает: укажите camera, geolocation или microphone, либо удалите файл');
  }
  inferErrors(dir, intro.functions);
  const db = builtDb(intro.functions, Object.keys(tables));
  const apps = builtApps(contracts, intro.functions);
  const app = {
    db,
    ...(Object.keys(intro.bots).length ? { bots: intro.bots } : {}),
    ...(Object.keys(intro.crons).length ? { crons: intro.crons } : {}),
    ...(Object.keys(intro.audiences).length ? { audiences: intro.audiences } : {}),
    ...(Object.keys(intro.connections).length ? { connections: intro.connections } : {}),
    ...(Object.keys(intro.connectors).length ? { connectors: intro.connectors } : {}),
    ...(browser?.length ? { browser } : {}),
    ...(device?.length ? { device } : {}),
    ...(apps ? { apps } : {}),
    functions: intro.functions,
  };
  return { intro, contracts, tables, app };
}

function analyzedProblems(a: Analyzed, limits: KnownLimits): Problem[] {
  return [...a.intro.problems, ...artifactProblems(a.app, Object.keys(a.tables), limits.values), ...botCallProblems(a.contracts, a.intro.functions)];
}

function analyzedWarnings(a: Analyzed): string[] {
  return [
    ...a.intro.unused.map((n) => `${n}: подключение не берёт ни одна функция (fetch), платформа его не узнает`),
    ...a.intro.unusedConnectors.map((n) => `${n}: коннектор не берёт ни одна функция (fetch), платформа его не узнает`),
    ...contractWarnings(a.contracts, a.intro.functions),
    ...Object.entries(a.intro.functions).flatMap(([fn, f]) =>
      (f.callers?.ui || f.callers?.api) && !f.audiences?.length && f.db?.read?.includes('_scheduled')
        ? [`${fn}: чтение _scheduled открывает аргументы и результаты запусков всех исполнителей. Ограничьте вход через audiences и возвращаемые поля`]
        : []),
  ];
}

const BUILDERS = /\bfrom "[^"\n]*\/_generated\/server(\.\w+)?"/;

/**
 * Функции в server/*.tsx, *.mts и *.cts: модулями функций становятся только *.ts, и без отказа такие функции исчезли бы молча.
 * Файл из сборки сервера (`inputs`) модуль *.ts уже подключил. Остальные только читаем: это может быть посторонний скрипт.
 */
async function strayModules(dir: string, inputs: string[]): Promise<string[]> {
  const serverDir = join(dir, 'server');
  const out: string[] = [];
  for (const file of existsSync(serverDir) ? readdirSync(serverDir).sort() : []) {
    const [, name, ext] = /^([^_].*)\.(tsx|mts|cts)$/.exec(file) ?? [];
    if (!name || name.endsWith('.d') || name.endsWith('.test') || inputs.includes(`server/${file}`)) continue;
    const { code } = await transform(readFileSync(join(serverDir, file), 'utf8'), {
      loader: ext === 'tsx' ? 'tsx' : 'ts', tsconfigRaw: '{}', logLevel: 'silent',
    }).catch(() => ({ code: '' }));
    if (BUILDERS.test(code) && /^export\b/m.test(code))
      out.push(`server/${file}: функции собираются только из файлов .ts, переименуйте в server/${name}.ts`);
  }
  return out;
}

/** Файлы сервера, когда сборка не удалась и списка исходников нет: `server/` и файлы, где esbuild нашёл ошибку. */
function serverFiles(dir: string, e: unknown): string[] {
  const failed = ((e as { errors?: { location?: { file: string } | null }[] }).errors ?? []).flatMap((m) => (m.location ? [m.location.file] : []));
  const own = existsSync(join(dir, 'server')) ? walk(join(dir, 'server')).map((f) => `server/${f}`) : [];
  return [...new Set([...own, ...failed])].filter((f) => /\.(c|m)?tsx?$/.test(f) && !/\.d\.ts$|\.test\.ts$|(^|\/)node_modules\/|^_generated\/|^\.\./.test(f));
}

function publicProblems(dir: string): string[] {
  const pub = join(dir, 'public');
  if (!existsSync(pub)) return [];
  return walk(pub).sort().flatMap((f) => {
    if (!isFile(join(pub, f))) return [`public/${f}: символическая ссылка никуда не ведёт, исправьте или удалите её`];
    const why = staticPathError(f);
    return why ? [`public/${f}: ${why}. Переименуйте файл`] : [];
  });
}

function publicWarnings(dir: string): string[] {
  const html = join(dir, 'public', 'index.html');
  if (existsSync(join(dir, 'index.html')) || !isFile(html) || !hasInlineScript(readFileSync(html, 'utf8'))) return [];
  return [`public/index.html: ${INLINE} файл рядом и подключите его через src`];
}

function pairProblems(dir: string): string[] {
  let main: string;
  try {
    main = createRequire(join(dir, 'package.json')).resolve('@pachca/app-react');
  } catch {
    return [];
  }
  const { version } = JSON.parse(readFileSync(join(dirname(main), '..', 'package.json'), 'utf8')) as { version: string };
  if (version === SDK_VERSION) return [];
  return [`@pachca/app-react ${version} и @pachca/app-sdk ${SDK_VERSION} разных версий: поставьте обе одной версией, @pachca/app-sdk@${SDK_VERSION} @pachca/app-react@${SDK_VERSION}`];
}

async function prepare(dir: string, options: CheckOptions) {
  const mode = options.mode ?? 'production';
  const define = await envDefine(dir, mode);
  const contracts = await resolveContracts(dir, mode, define, options.loadContract, options.log);
  const limits = await resolveLimits(dir, options.loadLimits);
  return { define, contracts, limits, problems: generate(dir, contracts, limits, JSON.parse(define['import.meta.env']!)) };
}

export async function check(dir: string, options: CheckOptions = {}): Promise<CheckResult> {
  dir = resolve(dir);
  const missing = missingFile(dir);
  if (missing) return { ok: false, problems: [missing] };
  try {
    return await checkPrepared(dir, options, await prepare(dir, options));
  } catch (e) {
    if (e instanceof BuildError) return { ok: false, problems: [e.message] };
    throw e;
  }
}

async function checkPrepared(dir: string, options: CheckOptions, { define, contracts, limits, problems }: Awaited<ReturnType<typeof prepare>>): Promise<CheckResult> {
  const warnings = [...publicWarnings(dir), ...styleWarnings(dir)];
  const tmp = join(dir, '_generated', '.check');
  let app: CheckedApp | undefined;
  let dynamic: string[] = [];
  let flows: ReadonlyMap<string, Flow> = new Map();
  const hidden = new Map<string, string>();
  try {
    problems.push(...pairProblems(dir), ...publicProblems(dir));
    const bundled = await esbuild({ ...serverBundle(dir, define, problems), write: false, metafile: true }).catch(async (e: unknown) => {
      problems.push(bundleError(e), ...(await lintUnbundled(dir, serverFiles(dir, e), limits.values)));
    });
    if (bundled) {
      const inputs = Object.keys(bundled.metafile.inputs);
      problems.push(...(await strayModules(dir, inputs)));
      warnings.push(...(await globalFetchWarnings(dir, inputs)));
      const lint = await lintSources(dir, inputs, limits.values);
      ({ dynamic, flows } = lint);
      for (const [at, { escaped }] of lint.usage) if (escaped) hidden.set(at, escaped);
      problems.push(...lint.problems);
      warnings.push(...lint.warnings);
      await analyze(dir, tmp, define, contracts)
        .then((a) => {
          app = a.app;
          const { functions, bots } = app;
          const located = (list: readonly Problem[]) => list.map((p) => problemText(p, lint.places.locate));
          const transitions = transitionReport(flows, functions, (at) => hidden.get(at));
          problems.push(...located([...analyzedProblems(a, limits), ...transitions.problems]), ...missingScopes(lint.usage, functions), ...missingHosts(lint.usage, functions));
          warnings.push(...analyzedWarnings(a), ...located([...transitions.warnings, ...usageWarnings(lint.usage, functions, a.intro.connectors, bots)]));
        })
        .catch((e: unknown) => problems.push((e as Error).message));
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
  const typeErrors = new Set<string>();
  for (const config of ['tsconfig.server.json', 'tsconfig.json']) {
    const r = spawnSync(process.execPath, [tscBin(), '--noEmit', '-p', join(dir, '_generated', config)], { cwd: dir, encoding: 'utf8' });
    if (r.status === 0) continue;
    const out = `${r.stdout ?? ''}${r.stderr ?? ''}`.trimEnd() || `tsc: код ${r.status}`;
    for (const e of out.split(/\n(?=\S)/)) typeErrors.add(e);
  }
  for (const e of [...typeErrors]) {
    const at = RETURNS_REQUIRED.test(e) && /^(.+?)\((\d+),\d+\)/.exec(e);
    if (at) typeErrors.add(`${at[1]}:${at[2]}: функция возвращает any или unknown: верните значение через ok(…) и опишите его в returns: v.… (например returns: v.array(doc(schema, "tasks")))`);
  }
  problems.push(...typeErrors);
  problems.push(...(typeErrors.size ? plainResults(dir) : unusedResults(dir)));
  for (const w of warnings) options.log?.(w);
  const details = options.details ? { ...(app ? { app } : {}), contracts, limits, dynamic, flows, hidden } : {};
  return { ok: problems.length === 0, problems, ...details };
}

export interface BuildOptions extends CheckOptions {
  skipCheck?: boolean;
}

export interface BuildResult {
  functions: number;
  tables: number;
  mode: string;
  dist: string;
}

type Described = { schema: JsonSchema; optional: boolean };

export async function build(dir: string, options: BuildOptions = {}): Promise<BuildResult> {
  dir = resolve(dir);
  const mode = options.mode ?? 'production';
  const log = options.log ?? ((m: string) => console.error(m));
  const missing = missingFile(dir);
  if (missing) throw new BuildError(missing);
  const prepared = await prepare(dir, { ...options, log });
  const { define, contracts, limits } = prepared;
  if (!options.skipCheck) {
    const r = await checkPrepared(dir, { ...options, log }, prepared);
    if (!r.ok) throw new BuildError(`check не прошёл:\n${r.problems.join('\n')}`);
  } else {
    const problems = prepared.problems;
    if (problems.length) throw new BuildError(problems.join('\n'));
  }
  const dist = join(dir, 'dist');
  rmSync(dist, { recursive: true, force: true });
  mkdirSync(join(dist, 'static'), { recursive: true });
  const tmp = join(dist, '.introspect');

  const problems: string[] = [];
  const server = await esbuild({ ...serverBundle(dir, define, problems), outfile: join(dist, 'app.js'), logLevel: 'silent', metafile: true }).catch((e: unknown) => {
    throw new BuildError(bundleError(e));
  });
  const inputs = Object.keys(server.metafile.inputs).map((f) => resolve(dir, f));
  if (problems.length) throw new BuildError(problems.join('\n'));

  try {
    problems.push(...(await strayModules(dir, Object.keys(server.metafile.inputs))));
    if (problems.length) throw new BuildError(problems.join('\n'));
    const a = await analyze(dir, tmp, define, contracts, inputs);
    const refused = analyzedProblems(a, limits);
    if (refused.length) throw new BuildError(refused.map((p) => problemText(p)).join('\n'));
    const functions = a.intro.functions;
    const tables = a.tables;
    writeJson(join(dist, 'app.json'), { protocol: PROTOCOL, sdk: SDK_VERSION, ...a.app });
    writeJson(join(dist, 'schema.json'), { tables });

    if (existsSync(join(dir, 'index.html'))) inputs.push(...(await buildFront(dir, join(dist, 'static'), mode, log)));
    else if (existsSync(join(dir, 'src')))
      throw new BuildError('фронт собирает Vite: нужен index.html в корне приложения со <script type="module" src="/src/main.tsx"></script>');
    else if (existsSync(join(dir, 'public'))) cpSync(join(dir, 'public'), join(dist, 'static'), { recursive: true });
    if (!existsSync(join(dist, 'static/index.html')))
      throw new BuildError(
        'нужен index.html: в Пачке приложение открывается только с него. Фронт это index.html в корне приложения (собирает Vite), ' +
          'а если интерфейс не нужен, положите в public/index.html страницу-заглушку с пояснением, что делает приложение'
      );
    fixViewport(join(dist, 'static'));
    refuseStatic(dir, join(dist, 'static'));
    // Примеры ответов для preview уходят с исходниками версии вместе с тем, что они берут из shared/
    if (existsSync(join(dir, 'preview.ts'))) inputs.push(...(await bundleInputs(dir, join(dir, 'preview.ts'), define)));
    writeJson(join(dist, 'sources.json'), await builtSources(dir, tmp, inputs, log));
    const own = Object.keys(tables).filter((t) => !t.startsWith('_'));
    return { functions: Object.keys(functions).length, tables: own.length, mode, dist };
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

/**
 * Условия пакетов: в среде функций есть веб-API и нет модулей Node, поэтому берётся сборка пакета для такой среды или для браузера.
 * Без них пакет, у которого версия для Node стоит под `import`, тянет `fs` и `path`.
 */
const CONDITIONS = ['workerd', 'worker', 'browser', 'import'];

function serverBundle(dir: string, define: Record<string, string>, problems: string[]): EsbuildOptions {
  return {
    entryPoints: [join(dir, '_generated/entry.ts')], bundle: true, format: 'esm', platform: 'neutral', target: 'es2022',
    mainFields: ['browser', 'module', 'main'], conditions: CONDITIONS, logLevel: 'silent', absWorkingDir: dir, define,
    plugins: [workerdImports(dir, problems)],
  };
}

/** Компоненты без своих стилей выглядят голой разметкой, а ни типы, ни сборка этого не видят. */
function styleWarnings(dir: string): string[] {
  const src = join(dir, 'src');
  if (!existsSync(src)) return [];
  const texts = walk(src).filter((f) => /\.(tsx?|jsx?|css)$/.test(f)).map((f) => readFileSync(join(src, f), 'utf8'));
  const used = texts.some((t) => /from\s*["']@pachca\/app-react\/ui["']/.test(t));
  const styled = texts.some((t) => t.includes('@pachca/app-react/ui.css'));
  return used && !styled ? ['компоненты подключены без стилей: добавьте первой строкой в src/styles.css @import "@pachca/app-react/ui.css";'] : [];
}

/** Ключ требования `returns` в типах строителя (`KnownResult` в server.ts): ошибка tsc про него непонятна без пояснения. */
const RETURNS_REQUIRED = /returns is required: the handler returns any or unknown/;

const NO_SCHEMA = 'schema.ts: нужен export default defineSchema({ … })';
const isObject = (v: unknown) => typeof v === 'object' && v !== null;

const writeJson = (file: string, value: unknown) => writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);

export interface Artifact {
  code: string;
  /** `dist/app.json`: версии протокола и SDK, база, аудитории, подключения, коннекторы, хосты фронта, другие приложения и функции с объявлениями. */
  app: Record<string, unknown> & { functions: Record<string, FunctionInfo> };
  schema: { tables: Record<string, unknown> };
  static: Record<string, string>;
}

export function artifact(dir: string): Artifact {
  const dist = join(resolve(dir), 'dist');
  const read = (f: string) => JSON.parse(readFileSync(join(dist, f), 'utf8'));
  const staticDir = join(dist, 'static');
  const files: Record<string, string> = {};
  if (existsSync(staticDir)) for (const f of walk(staticDir).sort()) files[f] = readFileSync(join(staticDir, f)).toString('base64');
  return {
    code: readFileSync(join(dist, 'app.js'), 'utf8'), app: read('app.json'),
    schema: read('schema.json'), static: files,
  };
}

const SOURCE_MAX_BYTES = 5 << 20;
const SOURCE_MAX_FILES = 1000;

export function sources(dir: string): Record<string, string> {
  dir = resolve(dir);
  const list = join(dir, 'dist', 'sources.json');
  if (!existsSync(list)) throw new BuildError('нет dist/sources.json: исходники версии перечисляет build, запустите его');
  const out: Record<string, string> = {};
  let total = 0;
  const listed = JSON.parse(readFileSync(list, 'utf8')) as string[];
  if (listed.length > SOURCE_MAX_FILES) throw new BuildError(`исходников больше ${SOURCE_MAX_FILES} файлов: уберите лишнее из кода и public/`);
  for (const rel of listed) {
    const file = join(dir, rel);
    if (lstatSync(file).isSymbolicLink()) continue;
    if ((total += statSync(file).size) > SOURCE_MAX_BYTES)
      throw new BuildError(`исходники больше ${SOURCE_MAX_BYTES >> 20} МБ: уберите крупные файлы из кода и public/`);
    out[rel] = readFileSync(file).toString('base64');
  }
  return out;
}
