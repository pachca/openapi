import { readdirSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative } from 'node:path';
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
