import { transform, type Loader, type Plugin } from 'esbuild';
import { readFileSync } from 'node:fs';
import { builtinModules, SourceMap, type SourceMapPayload } from 'node:module';
import { extname, join, relative } from 'node:path';

const NODE = new Set(builtinModules);
const SKIP = Symbol('workerd-imports');

export function workerdImports(dir: string, problems: string[]): Plugin {
  return {
    name: 'workerd-imports',
    setup(b) {
      b.onResolve({ filter: /^(node:|cloudflare:)|^[a-z_]+(\/[a-z_]+)?$/ }, async (args) => {
        if ((args.pluginData as { skip?: symbol } | undefined)?.skip === SKIP) return undefined;
        const from = args.importer ? relative(dir, args.importer) : '?';
        if (args.path.startsWith('node:') || args.path.startsWith('cloudflare:')) {
          problems.push(importProblem(from, args.path));
          return { path: args.path, external: true };
        }
        if (!NODE.has(args.path)) return undefined;
        const r = await b.resolve(args.path, { resolveDir: args.resolveDir, kind: args.kind, importer: args.importer, pluginData: { skip: SKIP } });
        if (r.errors.length === 0) return r;
        problems.push(importProblem(from, args.path));
        return { path: args.path, external: true };
      });
    },
  };
}

const importProblem = (from: string, path: string) =>
  `${from}: импорт ${path} недоступен на платформе: модулей Node в среде функций нет. ` +
  `Сеть это ctx.fetch, файлы ctx.files, время и случайные числа есть глобально`;

const GLOBAL_FETCH = '__pachca_global_fetch';
/** Только вызов: `typeof fetch` и `fetch` значением по умолчанию в сеть не ходят, адрес `data:` тоже. */
const FETCH_CALL = new RegExp(`${GLOBAL_FETCH}(?:\\?\\.)?\\((?!["'\`]data:)`);

/**
 * Глобальный `fetch` в модулях `server/`: в среде функций он есть, но сеть ему закрыта, любой запрос получает 403.
 * Код вне `server/` может быть общим с фронтом, где `fetch` работает, поэтому он не проверяется.
 */
export async function globalFetchWarnings(dir: string, files: string[]): Promise<string[]> {
  const warnings: string[] = [];
  for (const file of files.filter((f) => /^server\/.*\.[cm]?[jt]sx?$/.test(f))) {
    const { code, map } = await transform(readFileSync(join(dir, file), 'utf8'), {
      loader: extname(file).replace(/^\.[cm]?/, '') as Loader, sourcemap: 'external', sourcefile: file, logLevel: 'silent',
      define: { fetch: GLOBAL_FETCH, 'globalThis.fetch': GLOBAL_FETCH, 'self.fetch': GLOBAL_FETCH },
    });
    const source = new SourceMap(JSON.parse(map) as SourceMapPayload);
    for (const [i, line] of code.split('\n').entries()) {
      const at = line.search(FETCH_CALL);
      if (at < 0) continue;
      const { originalLine } = source.findEntry(i, at) as { originalLine: number };
      warnings.push(`${file}:${originalLine + 1}: глобальный fetch на платформе не работает, ходите в сеть через ctx.fetch`);
    }
  }
  return warnings;
}
