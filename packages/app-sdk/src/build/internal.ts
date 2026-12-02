// Внутренние шаги сборки, общие для `check`, `build` и `preview`. Из `@pachca/app-sdk/build` не экспортируются.
import { build as esbuild, type Plugin } from 'esbuild';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { objectSchema, type FieldsDef, type JsonSchema } from '../server.js';
import { walk } from './files.js';
import { frontGraph } from './sources.js';
import { hasInlineScript, staticPathError } from './static.js';

export class BuildError extends Error {
  override name = 'BuildError';
}

type Described = { schema: JsonSchema; optional: boolean };
type Def = { kind: string; args: FieldsDef; returns?: Described; body?: Described; verify?: unknown; event?: string };
export type FunctionInfo = { kind: string; args?: JsonSchema; returns?: JsonSchema; body?: JsonSchema; verify?: true; event?: string };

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

/** Файлы, которые читает модуль, без его запуска: граф `preview.ts` для исходников версии. */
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

export async function introspect(dir: string, tmp: string, define: Record<string, string>): Promise<Record<string, FunctionInfo>> {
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

export interface FrontOptions {
  /** `hidden`: карты исходников рядом с файлами, без ссылки на них в коде (стек ошибки в просмотре). */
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
