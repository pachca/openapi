import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, rmdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { EXAMPLES_DIR, example, examples } from './examples.js';

export { EXAMPLES_DIR, example, examples, type Example } from './examples.js';

const require = createRequire(import.meta.url);

export const VERSION: string = (require('../package.json') as { version: string }).version;

export interface CreateOptions {
  name?: string;
  /** Готовое приложение вместо заготовки: имя из `examples()`. */
  from?: string;
  install?: (dir: string) => void;
  log?: (line: string) => void;
}

/** Неверный вызов, как неверные флаги: код 2. Папка ещё не тронута. */
export class UsageError extends Error {
  override name = 'UsageError';
}

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^[-._]+|-+$/g, '') || 'pachca-app';

/** `npm create`, `pnpm create`, `bun create` и `yarn create` называют себя в `npm_config_user_agent`. */
export function packageManager(userAgent = process.env.npm_config_user_agent ?? ''): string {
  const pm = userAgent.split('/')[0];
  return pm === 'pnpm' || pm === 'bun' || pm === 'yarn' ? pm : 'npm';
}

function defaultInstall(dir: string): void {
  const pm = packageManager();
  // Ctrl+C получает и менеджер пакетов: он останавливается, а create успевает убрать за собой
  const hold = () => {};
  process.on('SIGINT', hold);
  const r = spawnSync(pm, ['install'], { cwd: dir, stdio: 'inherit', shell: process.platform === 'win32' });
  process.off('SIGINT', hold);
  if (r.error) throw new Error(`${pm} install не запустился: ${r.error.message}`);
  if (r.signal) throw new Error(`${pm} install прерван`);
  if (r.status !== 0) throw new Error(`${pm} install не прошёл, причина в его выводе выше`);
}

/** Что до заготовки кладут в папку `create` и менеджеры пакетов. После сбоя убирается только это. */
const INSTALLED = [
  'package.json', 'node_modules', 'package-lock.json', 'bun.lock', 'bun.lockb', 'pnpm-lock.yaml', 'yarn.lock',
  'yarn-error.log', '.yarn', '.pnp.cjs', '.pnp.loader.mjs',
];

/** Возвращает папку к виду до `create` и отдаёт то, что в ней осталось: чужое и то, что не удалилось. */
function undo(dir: string, created: boolean, names: string[]): string[] {
  for (const f of names) {
    try {
      rmSync(join(dir, f), { recursive: true, force: true, maxRetries: 3 });
    } catch {
    }
  }
  const left = readdirSync(dir);
  if (created && !left.length) rmdirSync(dir);
  return left;
}

export async function create(target: string, options: CreateOptions = {}): Promise<string> {
  const dir = resolve(target);
  const log = options.log ?? ((l: string) => console.error(l));
  const from = options.from === undefined ? undefined : example(options.from);
  if (options.from !== undefined && !from) {
    throw new UsageError(`Нет примера ${options.from}. Есть: ${examples().map((e) => e.name).join(', ')}`);
  }
  const created = !existsSync(dir);
  if (!created && !statSync(dir).isDirectory()) throw new Error(`${target} это файл, а нужна новая папка`);
  if (!created && readdirSync(dir).length) {
    throw new Error(`Папка ${target} не пустая. Если в ней только остаток прерванной установки, удалите её и повторите команду, иначе выберите другую`);
  }
  const name = options.name?.trim() || from?.title || basename(dir);
  mkdirSync(dir, { recursive: true });
  const pkg = {
    name: slug(basename(dir)),
    private: true,
    type: 'module',
    pachca: { name },
    dependencies: {
      '@pachca/app-sdk': VERSION,
      '@pachca/app-react': VERSION,
      '@tanstack/react-router': '^1.170.46',
      react: '^19.3.1',
      'react-dom': '^19.3.1',
    },
    devDependencies: {
      '@types/react': '^19.3.0',
      '@types/react-dom': '^19.3.0',
      // типы `vite/client` в tsconfig шаблона: менеджеры без подъёма зависимостей (pnpm, bun) иначе их не найдут
      vite: '^8.3.8',
    },
  };
  let before: string[] | undefined;
  try {
    writeFileSync(join(dir, 'package.json'), `${JSON.stringify(pkg, null, 2)}\n`);
    log(`Зависимости @pachca/app-sdk ${VERSION}…`);
    (options.install ?? defaultInstall)(dir);
    const sdk = await sdkBuild(dir);
    before = readdirSync(dir);
    sdk.scaffold(dir, { name, example: from && { dir: join(EXAMPLES_DIR, from.name), name: from.name } });
  } catch (e) {
    // scaffold пишет синхронно: новое в папке после его сбоя положил он сам
    const scaffolded = before ? readdirSync(dir).filter((f) => !before!.includes(f)) : [];
    const left = undo(dir, created, [...INSTALLED, ...scaffolded]);
    const next = left.length
      ? `В папке ${target} осталось: ${left.join(', ')}. Исправьте причину, уберите это или выберите другую папку и повторите команду`
      : `Папка ${target} ${created ? 'убрана' : 'снова пустая'}: исправьте причину и повторите ту же команду`;
    throw new Error(`${(e as Error).message}. ${next}`, { cause: e });
  }
  return dir;
}

interface SdkBuild {
  scaffold(dir: string, o: { name: string; example?: { dir: string; name: string } }): void;
  cliSetupHint(): string;
  quote(value: string): string;
}

/** `@pachca/app-sdk/build` из папки приложения: шаблон и проверка CLI Пачки той версии SDK, что поставлена. */
export async function sdkBuild(dir: string): Promise<SdkBuild> {
  const build = createRequire(join(dir, 'package.json')).resolve('@pachca/app-sdk/build');
  return (await import(pathToFileURL(build).href)) as SdkBuild;
}
