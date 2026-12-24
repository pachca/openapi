import { build as esbuild } from 'esbuild';
import { spawnSync } from 'node:child_process';
import { existsSync, lstatSync, readdirSync, readFileSync, realpathSync, writeFileSync, type Dirent } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import type { Plugin, ResolvedConfig } from 'vite';
import { readContracts } from './apps.js';
import { compilerOptions, isFile, tscBin, walk } from './files.js';

const SOURCE_FILES = [
  'package.json', 'package-lock.json', 'bun.lock', 'bun.lockb', 'pnpm-lock.yaml', 'yarn.lock',
  'browser.ts', 'device.ts', 'schema.ts', 'preview.ts', 'index.html', '.gitignore', 'AGENTS.md', 'README.md',
];
const POSTCSS = /^(postcss\.config\.[cm]?[jt]s|\.postcssrc(\.(json|ya?ml|[cm]?[jt]s))?)$/;
const STYLE = /\.(css|less|sass|scss|styl|stylus|pcss|postcss|sss)$/;
const STYLE_ID = new RegExp(`${STYLE.source.slice(0, -1)}($|\\?)`);
const CODE = /\.[cm]?[jt]sx?$/;
/** Чужой код и то, что пишет сама сборка. Папка dist глубже корня (например, в скачанной библиотеке) это код автора. */
const OUTPUT = /(^|\/)node_modules\/|^(_generated|dist)\//;
/** Секреты и привязка папки к приложению: исходники версии скачивает каждый, кто управляет приложением. */
const PRIVATE = /^\.env|^\.pachca-app.*\.json$/;

/** Что прочитала сборка фронта, а не что осталось в бандле: модули до tree-shaking, воркеры, картинки и шрифты, файлы стилей. */
export function frontGraph(dir: string) {
  const files = new Set<string>();
  const styles = new Map<string, string>();
  let config: ResolvedConfig | undefined;
  const plugin = (): Plugin => ({
    name: 'pachca-sources',
    configResolved: (c) => void (config ??= c),
    // Стили, которые обрабатывает сам Vite, вместе с <style> из index.html. С ?raw, ?url и в воркере это не стили
    transform: {
      order: 'pre',
      handler(code, id) {
        if (STYLE_ID.test(id) && !/[?&](raw|url|worker|sharedworker)\b/.test(id) && !id.includes('/node_modules/')) styles.set(id, code);
      },
    },
    buildEnd() {
      for (const id of this.getModuleIds()) if (!id.startsWith('\0')) files.add(resolve(id.split('?')[0]!));
    },
    generateBundle(_, bundle) {
      for (const f of Object.values(bundle)) if (f.type === 'asset') for (const name of f.originalFileNames) files.add(resolve(dir, name));
    },
  });
  return {
    plugin,
    /** `assetsInlineLimit`: мелкие картинки встраиваются в код и файлом не выходят. Решение остаётся за Vite. */
    asset: (file: string): undefined => void files.add(resolve(file)),
    async files(): Promise<string[]> {
      const { preprocessCSS } = await import('vite');
      for (const [id, code] of styles) {
        const file = resolve(id.split('?')[0]!);
        const r = await preprocessCSS(code, STYLE.test(file) ? file : `${file}.css`, config!).catch(() => null);
        // Tailwind называет зависимостями всю папку, поэтому только стили: остальное стили называют сами (styleRefs)
        for (const dep of r?.deps ?? []) if (STYLE.test(dep)) files.add(resolve(dep));
      }
      return [...files];
    },
  };
}

const EXTERNAL = /^([a-z][a-z0-9+.-]*:|\/\/)/i;

const locate = (dir: string, file: string, refs: (string | undefined)[]) =>
  refs
    .filter((ref) => ref !== undefined && !EXTERNAL.test(ref))
    .map((ref) => ref!.split(/[?#]/)[0]!)
    .map((ref) => (ref.startsWith('/') ? join(dir, ref) : resolve(dirname(file), ref)));

/** Комментарий, `url()`, строка после директивы и просто строка. Комментарии и прочие строки файлов не называют. */
const STYLE_REF = /\/\*[\s\S]*?\*\/|url\(\s*(['"]?)(.*?)\1\s*\)|(?:@(?:config|plugin|import|reference)|\sfrom)\s+(['"])(.*?)\3|(['"])(?:\\.|(?!\5)[^\\\n])*\5/g;

/** Файлы, которые стиль называет сам: `url()`, `@config`, `@plugin`, `@import`, `@reference` и `from` у CSS-модулей. */
const styleRefs = (dir: string, file: string) =>
  locate(dir, file, [...readFileSync(file, 'utf8').matchAll(STYLE_REF)].map((m) => m[2] ?? m[4]));

/** Картинки с `?inline` из `new URL()` и `index.html`: Vite встраивает их сам, не называя файла. */
const inlineRefs = (dir: string, file: string) =>
  locate(dir, file, [...readFileSync(file, 'utf8').matchAll(/(['"`])([^'"`\s]+[?&]inline\b[^'"`\s]*)\1/g)].map((m) => m[2]));

/** Конфиг сборки и его относительные импорты. */
async function configFiles(dir: string, file: string): Promise<string[]> {
  if (!CODE.test(file)) return [file];
  const r = await esbuild({
    entryPoints: [file], bundle: true, write: false, metafile: true, packages: 'external', platform: 'node', outdir: dir,
    logLevel: 'silent', absWorkingDir: dir,
  }).catch(() => null);
  return [file, ...Object.keys(r?.metafile.inputs ?? {}).map((f) => resolve(dir, f))];
}

const AMBIENT = /^\s*declare\s+(module|global)\b/m;
const MODULE = /^\s*(import|export)\b/m;

/** Файлы папки без чужого кода и собранного, по символическим ссылкам не ходит. */
const listFolder = (dir: string): Dirent[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((f) => {
    if (!f.isDirectory()) return [f];
    return /^(node_modules|dist|_generated|\..*)$/.test(f.name) ? [] : listFolder(join(dir, f.name));
  });
const pathOf = (f: Dirent) => join(f.parentPath, f.name);

/** Файлы, из которых взяты только типы, и `*.d.ts` с глобальными типами: в бандлах их нет, а `check` скачанной папки без них не пройдёт. */
function typeFiles(tmp: string, dir: string, graph: string[], folder: Dirent[]): string[] {
  const ambient = folder.filter((f) => f.isFile() && /\.d\.m?ts$/.test(f.name)).map(pathOf).filter((f) => {
    const code = readFileSync(f, 'utf8');
    return AMBIENT.test(code) || !MODULE.test(code);
  });
  const config = join(tmp, 'tsconfig.json');
  writeFileSync(
    config,
    JSON.stringify({
      compilerOptions: compilerOptions('tsconfig.json'),
      files: [...graph.filter((f) => /\.[cm]?tsx?$/.test(f)), ...ambient],
    })
  );
  const r = spawnSync(process.execPath, [tscBin(), '--listFilesOnly', '-p', config], { cwd: dir, encoding: 'utf8', maxBuffer: 64 << 20 });
  return (r.stdout ?? '').split(/\r?\n/).filter(Boolean).map((f) => resolve(dir, f));
}

/** Исходники версии: граф сборки сервера, фронта, browser.ts и схемы, типы, стили и файлы проекта. Не вся папка: в ней бывают ключи и чужие файлы. */
export async function builtSources(dir: string, tmp: string, inputs: string[], log: (message: string) => void): Promise<string[]> {
  const real = realpathSync(dir);
  const used = new Set(inputs);
  const baseOf = (f: string) => [dir, real].find((d) => f.startsWith(d + sep));
  const at = (f: string) => {
    const base = baseOf(f);
    const rel = base && relative(base, f);
    if (!rel || rel.split(sep).some((s) => PRIVATE.test(s)) || (f.endsWith('.local') && !used.has(f)) || !isFile(f)) return null;
    return realpathSync(f) === join(real, rel) ? rel.split(sep).join('/') : null;
  };
  const own = (files: string[]) =>
    [...new Set(files)].filter((f) => {
      const rel = at(f);
      return rel !== null && !OUTPUT.test(rel);
    });

  const graph = own(inputs);
  const refs = own([
    ...graph.filter((f) => STYLE.test(f)).flatMap((f) => styleRefs(dir, f)),
    ...[...graph.filter((f) => CODE.test(f)), join(dir, 'index.html')].filter(isFile).flatMap((f) => inlineRefs(dir, f)),
  ]);
  const configs = [...refs.filter((f) => CODE.test(f)), ...readdirSync(dir).filter((f) => POSTCSS.test(f)).map((f) => join(dir, f))];
  for (const f of configs) refs.push(...(await configFiles(dir, f)));
  const folder = listFolder(dir);
  const listed = own([...graph, ...refs, ...typeFiles(tmp, dir, graph, folder)]);
  // Контракты читает сборка типов, в графе импортов их нет. Посторонний JSON из apps/ в исходники не попадает
  const fixed = [...SOURCE_FILES.map((f) => join(dir, f)), ...Object.keys(readContracts(dir).valid).map((n) => join(dir, 'apps', `${n}.json`))];
  const pub = isDirectory(join(dir, 'public')) ? walk(join(dir, 'public')).map((f) => join(dir, 'public', f)) : [];
  for (const f of used) if (!baseOf(f) && isLoose(real, f)) log(`${relative(real, f)}: вошёл в сборку, но лежит вне папки приложения, pull его не вернёт`);
  for (const f of folder.filter((e) => e.isSymbolicLink()).map(pathOf)) {
    const target = existsSync(f) ? realpathSync(f) : null;
    if (target && (f.startsWith(join(dir, 'public') + sep) || [...used].some((u) => u === target || u.startsWith(target + sep))))
      log(`${relative(dir, f)}: символическая ссылка, в исходники версии она не попадёт, и pull её не вернёт`);
  }
  return [...new Set([...listed, ...fixed, ...pub].map(at).filter((f) => f !== null))].sort();
}

/** Файл вне папки, который не вернёт и установка зависимостей: не из node_modules и не из соседнего пакета монорепозитория. */
function isLoose(dir: string, file: string): boolean {
  if (file.includes(`${sep}node_modules${sep}`) || !isFile(file)) return false;
  for (let d = dirname(file); relative(d, dir).startsWith('..'); d = dirname(d)) if (existsSync(join(d, 'package.json'))) return false;
  return true;
}

const isDirectory = (path: string) => lstatSync(path, { throwIfNoEntry: false })?.isDirectory() ?? false;
