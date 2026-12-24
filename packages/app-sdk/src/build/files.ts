import { readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, isAbsolute, join, relative, sep } from 'node:path';
import { TEMPLATE_DIR } from './template.js';

const require = createRequire(import.meta.url);

/** Конфиги типов шаблона: фронт (DOM и `window.pachca`) и сервер (среда функций без DOM). `pull` кладёт их в папку. */
export const TSCONFIGS = ['tsconfig.json', 'server/tsconfig.json'] as const;

export const compilerOptions = (file: (typeof TSCONFIGS)[number]) =>
  (JSON.parse(readFileSync(join(TEMPLATE_DIR, file), 'utf8')) as { compilerOptions: unknown }).compilerOptions;

export function tscBin(): string {
  return join(dirname(require.resolve('typescript/package.json')), 'bin', 'tsc');
}

/** `undefined` у всего, чего не прочитать: нет файла, битая ссылка, имя длиннее, чем позволяет ОС. */
const stat = (path: string) => {
  try {
    return statSync(path);
  } catch {
    return undefined;
  }
};
export const isFile = (path: string) => stat(path)?.isFile() ?? false;

export const walk = (base: string, dir = base): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return stat(p)?.isDirectory() ? walk(base, p) : [relative(base, p).split('\\').join('/')];
  });

function real(path: string): string {
  try {
    return realpathSync(path);
  } catch {
    return path;
  }
}

/** Путь от папки приложения, если файл в ней, не в node_modules и не в _generated. Сравнивает и настоящие пути (/var и /private/var на macOS). */
export function appPath(appDir: string): (abs: string) => string | undefined {
  const roots = [...new Set([appDir, real(appDir)])];
  return (abs) => {
    for (const root of roots)
      for (const file of new Set([abs, real(abs)])) {
        const rel = relative(root, file);
        if (!rel || rel.startsWith('..') || isAbsolute(rel)) continue;
        const parts = rel.split(sep);
        return parts.includes('node_modules') || parts[0] === '_generated' ? undefined : parts.join('/');
      }
    return undefined;
  };
}
