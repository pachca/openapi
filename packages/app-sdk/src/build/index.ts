import { build as esbuild, type BuildOptions as EsbuildOptions } from 'esbuild';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { browserHostProblems } from '../hosts.js';
import { manifestProblems, type BuiltManifest } from '../manifest.js';
import { PROTOCOL } from '../protocol.js';
import { scopeProblems } from '../scopes.js';
import { FUNCTION_KINDS, objectSchema, type FieldsDef, type JsonSchema } from '../server.js';
import { workerdImports } from './workerd.js';

import { syncAgents, TEMPLATE_DIR } from './template.js';

export { scaffold, TEMPLATE_DIR } from './template.js';
export { cliSetupHint, type RunSync } from '../cli/setup.js';

const require = createRequire(import.meta.url);

export const SDK_VERSION: string = (require('../../package.json') as { version: string }).version;

const MODULE_RE = /^[A-Za-z][A-Za-z0-9_]*$/;
/** Конфиги типов шаблона: фронт (DOM и `window.pachca`) и сервер (среда workerd без DOM). `pull` кладёт их в папку. */
export const TSCONFIGS = ['tsconfig.json', 'server/tsconfig.json'] as const;

export class BuildError extends Error {
  override name = 'BuildError';
}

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

function generate(dir: string): string[] {
  const { modules: mods, problems } = modules(dir);
  const out = join(dir, '_generated');
  mkdirSync(out, { recursive: true });
  syncAgents(dir);
  const options = (file: (typeof TSCONFIGS)[number]) => (JSON.parse(readFileSync(join(TEMPLATE_DIR, file), 'utf8')) as { compilerOptions: unknown }).compilerOptions;
  writeJson(join(out, 'tsconfig.json'), {
    compilerOptions: options('tsconfig.json'),
    include: ['../**/*.ts', '../**/*.tsx', '../**/*.mts'],
    exclude: ['../dist', '../node_modules', '../_generated/.check'],
  });
  writeJson(join(out, 'tsconfig.server.json'), {
    compilerOptions: options('server/tsconfig.json'),
    include: ['../server/**/*.ts', '../schema.ts', '../manifest.ts', 'server.ts', 'entry.ts'],
  });
  writeFileSync(join(out, 'window.d.ts'), `${HEADER}import type {} from "@pachca/app-sdk";\n`);
  const typeOf = `{ ${mods.map((m) => `${m}: typeof m_${m}`).join('; ')} }`;
  writeFileSync(
    join(out, 'server.ts'),
    `${HEADER}import schema from "../schema";
import type manifest from "../manifest";
import type { PachcaApi } from "@pachca/app-sdk/pachca";
import { createFunctions, type PachcaSides } from "@pachca/app-sdk/server";

/** Строители функций с типами из схемы приложения; ctx.pachca с методами по скоупам манифеста. */
export const { query, mutation, action, internalQuery, internalMutation, internalAction, webhook, pachcaEvent, job } =
  createFunctions<typeof schema, PachcaSides<PachcaApi, typeof manifest>>();
`
  );
  writeFileSync(
    join(out, 'api.ts'),
    `${HEADER}${mods.map((m) => `import type * as m_${m} from "../server/${m}";\n`).join('')}import { anyApi, type ApiFromModules, type InternalFromModules, type JobsApi } from "@pachca/app-sdk/api";

/** Типизированные ссылки на функции: api.<модуль>.<функция>; api._jobs.get и api._jobs.cancel для статуса заданий. */
export const api = anyApi as unknown as ApiFromModules<${typeOf}> & { _jobs: JobsApi };

/** Ссылки на внутренние функции (internalQuery, internalMutation, internalAction): internal.<модуль>.<функция>. */
export const internal = anyApi as unknown as InternalFromModules<${typeOf}>;
`
  );
  writeFileSync(
    join(out, 'entry.ts'),
    `${HEADER}import { FUNCTION_KINDS } from "@pachca/app-sdk/server";
import { withPachca } from "@pachca/app-sdk/runtime";
import manifest from "../manifest";
${mods.map((m) => `import * as m_${m} from "../server/${m}";\n`).join('')}
const modules: Record<string, Record<string, unknown>> = { ${mods.map((m) => `${m}: m_${m}`).join(', ')} };
type Def = { kind: string; handler: (ctx: never, args: never) => unknown };
const isFunction = (v: unknown): v is Def =>
  typeof v === "object" && v !== null && (FUNCTION_KINDS as readonly unknown[]).includes((v as { kind?: unknown }).kind) &&
  typeof (v as { handler?: unknown }).handler === "function";

export const functions = Object.fromEntries(
  Object.entries(modules).flatMap(([m, mod]) =>
    Object.entries(mod).filter((e): e is [string, Def] => isFunction(e[1])).map(([n, v]) => [m + "." + n, withPachca(v, manifest)])
  )
);
`
  );
  return problems;
}

export interface CheckOptions {
  mode?: string;
}

export interface CheckResult {
  ok: boolean;
  problems: string[];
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

export async function check(dir: string, options: CheckOptions = {}): Promise<CheckResult> {
  dir = resolve(dir);
  const problems = generate(dir);
  const define = await envDefine(dir, options.mode ?? 'production');
  const tmp = join(dir, '_generated', '.check');
  try {
    const mf = (await nodeBundle(dir, join(dir, 'manifest.ts'), join(tmp, 'manifest.mjs'), define)).default as ManifestShape;
    problems.push(...pairProblems(dir), ...scopeProblems(mf.pachca), ...browserHostProblems(mf.browser));
    const bundled = await esbuild({ ...serverBundle(dir, define, problems), write: false }).then(
      () => true,
      (e: unknown) => void problems.push(bundleError(e))
    );
    if (bundled) {
      const fns = await introspect(dir, tmp, define).catch((e: unknown) => void problems.push((e as Error).message));
      if (fns) problems.push(...manifestProblems({ ...mf, db: mf.db !== false }, fns));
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
  problems.push(...typeErrors);
  return { ok: problems.length === 0, problems };
}

export interface BuildOptions extends CheckOptions {
  skipCheck?: boolean;
  log?: (message: string) => void;
}

export interface BuildResult {
  functions: number;
  tables: number;
  mode: string;
  dist: string;
}

type Described = { schema: JsonSchema; optional: boolean };
type ManifestShape = Omit<BuiltManifest, 'pachca'> & { pachca?: { bot?: string[]; user?: string[]; events?: string[] }; browser?: string[] } & Record<string, unknown>;
type Def = { kind: string; args: FieldsDef; returns?: Described; body?: Described; verify?: unknown; event?: string };
type FunctionInfo = { kind: string; args?: JsonSchema; returns?: JsonSchema; body?: JsonSchema; verify?: true; event?: string };

export async function build(dir: string, options: BuildOptions = {}): Promise<BuildResult> {
  dir = resolve(dir);
  const mode = options.mode ?? 'production';
  const log = options.log ?? ((m: string) => console.error(m));
  if (!options.skipCheck) {
    const r = await check(dir, { mode });
    if (!r.ok) throw new BuildError(`check не прошёл:\n${r.problems.join('\n')}`);
  } else {
    const problems = generate(dir);
    if (problems.length) throw new BuildError(problems.join('\n'));
  }
  const dist = join(dir, 'dist');
  rmSync(dist, { recursive: true, force: true });
  mkdirSync(join(dist, 'static'), { recursive: true });
  const tmp = join(dist, '.introspect');
  const define = await envDefine(dir, mode);

  const problems: string[] = [];
  const server = await esbuild({ ...serverBundle(dir, define, problems), outfile: join(dist, 'app.js'), logLevel: 'silent', metafile: true }).catch((e: unknown) => {
    throw new BuildError(bundleError(e));
  });
  const inputs = Object.keys(server.metafile.inputs).map((f) => resolve(dir, f));
  if (problems.length) throw new BuildError(problems.join('\n'));

  try {
    const functions = await introspect(dir, tmp, define);
    writeJson(join(dist, 'functions.json'), functions);

    const schemaMod = await nodeBundle(dir, join(dir, 'schema.ts'), join(tmp, 'schema.mjs'), define);
    type TableDef = { _fields: Record<string, Described>; _indexes: Record<string, string[]> };
    const tables: Record<string, unknown> = {};
    for (const [name, t] of Object.entries(schemaMod.default.tables as Record<string, TableDef>)) {
      for (const [idx, cols] of Object.entries(t._indexes)) {
        for (const c of cols) if (!(c in t._fields)) throw new BuildError(`${name}.${idx}: нет поля ${c}`);
      }
      for (const [f, d] of Object.entries(t._fields)) {
        if (d.schema.type === 'array' || d.schema.type === 'object')
          throw new BuildError(`${name}.${f}: объекты и массивы в таблицах не поддерживаются (только в аргументах и результатах функций)`);
      }
      tables[name] = { document: objectSchema(t._fields), indexes: t._indexes };
    }
    writeJson(join(dist, 'schema.json'), { tables });

    const mf = (await nodeBundle(dir, join(dir, 'manifest.ts'), join(tmp, 'manifest.mjs'), define)).default as ManifestShape;
    const manifest: ManifestShape = { ...mf, protocol: PROTOCOL, sdk: SDK_VERSION };
    if (Object.keys(tables).length > 0) {
      if (manifest.db === false) throw new BuildError('манифест: db: false, но в schema.ts есть таблицы');
      manifest.db = true;
    }
    const refused = manifestProblems(manifest, functions);
    if (refused.length) throw new BuildError(refused.join('\n'));
    writeJson(join(dist, 'manifest.json'), manifest);

    if (existsSync(join(dir, 'index.html'))) inputs.push(...(await buildFront(dir, join(dist, 'static'), mode, log)));
    else if (existsSync(join(dir, 'src')))
      throw new BuildError('фронт собирает Vite: нужен index.html в корне приложения со <script type="module" src="/src/main.tsx"></script>');
    else if (existsSync(join(dir, 'public'))) cpSync(join(dir, 'public'), join(dist, 'static'), { recursive: true });
    if (!existsSync(join(dist, 'static/index.html')))
      throw new BuildError(
        'нужен index.html: в Пачке приложение открывается только с него. Фронт это index.html в корне приложения (собирает Vite), ' +
          'а если интерфейс не нужен, положите в public/index.html страницу-заглушку с пояснением, что делает приложение'
      );
    writeJson(join(dist, 'sources.json'), builtSources(dir, inputs));
    return { functions: Object.keys(functions).length, tables: Object.keys(tables).length, mode, dist };
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

async function introspect(dir: string, tmp: string, define: Record<string, string>): Promise<Record<string, FunctionInfo>> {
  const entry = await nodeBundle(dir, join(dir, '_generated/entry.ts'), join(tmp, 'entry.mjs'), define);
  const functions: Record<string, FunctionInfo> = {};
  for (const [name, def] of Object.entries(entry.functions as Record<string, Def>)) {
    if (!/^[A-Za-z][A-Za-z0-9_]*\.[A-Za-z][A-Za-z0-9_]*$/.test(name)) throw new BuildError(`${name}: имя функции это латиница, цифры и _, с буквы`);
    const fromPlatform = def.kind === 'webhook' || def.kind === 'pachcaEvent';
    functions[name] = {
      kind: def.kind,
      ...(fromPlatform ? {} : { args: objectSchema(def.args) }),
      ...(def.kind === 'webhook' && def.body ? { body: def.body.schema } : {}),
      ...(def.kind === 'webhook' && typeof def.verify === 'function' ? { verify: true as const } : {}),
      ...(def.kind === 'pachcaEvent' && def.event ? { event: def.event } : {}),
      ...(def.returns ? { returns: def.returns.schema } : {}),
    };
  }
  return functions;
}

function serverBundle(dir: string, define: Record<string, string>, problems: string[]): EsbuildOptions {
  return {
    entryPoints: [join(dir, '_generated/entry.ts')], bundle: true, format: 'esm', platform: 'neutral', target: 'es2022',
    mainFields: ['module', 'main'], conditions: ['import'], logLevel: 'silent', absWorkingDir: dir, define,
    plugins: [workerdImports(dir, problems)],
  };
}

const bundleError = (e: unknown) =>
  ((e as { errors?: { text: string; location?: { file: string; line: number } | null }[] }).errors ?? [])
    .map((m) => (m.location ? `${m.location.file}:${m.location.line}: ${m.text}` : m.text))
    .join('\n') || String(e);

async function nodeBundle(dir: string, entry: string, outfile: string, define: Record<string, string>) {
  await esbuild({
    entryPoints: [entry], outfile, bundle: true, format: 'esm', platform: 'node', target: 'es2022',
    conditions: ['import'], logLevel: 'silent', absWorkingDir: dir, define,
  }).catch((e: unknown) => {
    throw new BuildError(bundleError(e));
  });
  return import(`${pathToFileURL(outfile).href}?t=${Date.now()}`);
}

async function envDefine(dir: string, mode: string): Promise<Record<string, string>> {
  const { loadEnv } = await import('vite');
  const env = { ...loadEnv(mode, dir, 'VITE_'), MODE: mode, DEV: false, PROD: true, BASE_URL: '/', SSR: false };
  return { 'import.meta.env': JSON.stringify(env) };
}

async function buildFront(dir: string, outDir: string, mode: string, log: (m: string) => void): Promise<string[]> {
  const { build: vite } = await import('vite');
  const customLogger = {
    info: () => {}, warn: log, warnOnce: log, error: log, clearScreen: () => {},
    hasErrorLogged: () => false, hasWarned: false,
  };
  const out = await vite({
    root: dir, mode, configFile: false, base: '/', logLevel: 'warn', customLogger, clearScreen: false,
    build: {
      outDir, emptyOutDir: true,
      // "use client" в библиотеках React для браузерной сборки ничего не значит, предупреждение только шумит
      rolldownOptions: { onwarn: (w, warn) => void (w.code !== 'MODULE_LEVEL_DIRECTIVE' && warn(w)) },
    },
  });
  const html = readFileSync(join(outDir, 'index.html'), 'utf8');
  for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    if (!/\bsrc\s*=/.test(m[1]!) && m[2]!.trim()) throw new BuildError('index.html: inline-скрипт заблокирует CSP платформы, перенесите код в модуль (src/…)');
  }
  return (Array.isArray(out) ? out : [out]).flatMap((o) =>
    'output' in o ? o.output.flatMap((c) => (c.type === 'chunk' ? c.moduleIds : [])) : []
  );
}

function tscBin(): string {
  return join(dirname(require.resolve('typescript/package.json')), 'bin', 'tsc');
}

const writeJson = (file: string, value: unknown) => writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);

const walk = (base: string, dir = base): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(base, p) : [relative(base, p).split('\\').join('/')];
  });

export interface Artifact {
  code: string;
  manifest: Record<string, unknown>;
  schema: { tables: Record<string, unknown> };
  functions: Record<string, FunctionInfo>;
  static: Record<string, string>;
}

export function artifact(dir: string): Artifact {
  const dist = join(resolve(dir), 'dist');
  const read = (f: string) => JSON.parse(readFileSync(join(dist, f), 'utf8'));
  const staticDir = join(dist, 'static');
  const files: Record<string, string> = {};
  if (existsSync(staticDir)) for (const f of walk(staticDir).sort()) files[f] = readFileSync(join(staticDir, f)).toString('base64');
  return {
    code: readFileSync(join(dist, 'app.js'), 'utf8'), manifest: read('manifest.json'),
    schema: read('schema.json'), functions: read('functions.json'), static: files,
  };
}

const SOURCE_FILES = [
  'package.json', 'package-lock.json', 'bun.lock', 'bun.lockb', 'pnpm-lock.yaml', 'yarn.lock',
  'manifest.ts', 'schema.ts', 'index.html', '.gitignore', 'AGENTS.md', 'README.md',
];
const SOURCE_MAX_BYTES = 5 << 20;

function builtSources(dir: string, inputs: string[]): string[] {
  const own = inputs
    .map((f) => f.split('?')[0]!)
    .filter((f) => f.startsWith(dir + sep) && existsSync(f) && statSync(f).isFile())
    .map((f) => relative(dir, f).split(sep).join('/'))
    .filter((f) => !f.split('/').some((s) => s === 'node_modules' || s === '_generated' || s === 'dist'));
  const fixed = SOURCE_FILES.filter((f) => existsSync(join(dir, f)));
  const pub = existsSync(join(dir, 'public')) ? walk(join(dir, 'public')).map((f) => `public/${f}`) : [];
  return [...new Set([...fixed, ...own, ...pub])].sort();
}

export function sources(dir: string): Record<string, string> {
  dir = resolve(dir);
  const list = join(dir, 'dist', 'sources.json');
  if (!existsSync(list)) throw new BuildError('нет dist/sources.json: исходники версии перечисляет build, запустите его');
  const out: Record<string, string> = {};
  let total = 0;
  for (const rel of JSON.parse(readFileSync(list, 'utf8')) as string[]) {
    const file = join(dir, rel);
    if (lstatSync(file).isSymbolicLink()) continue;
    if ((total += statSync(file).size) > SOURCE_MAX_BYTES)
      throw new BuildError(`исходники больше ${SOURCE_MAX_BYTES >> 20} МБ: уберите крупные файлы из кода и public/`);
    out[rel] = readFileSync(file).toString('base64');
  }
  return out;
}
