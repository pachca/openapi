import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { DEFAULT_API, type Api } from './api.js';
import { CliError } from './io.js';
import { command } from './text.js';

/** `pending`: id придуман и отправлен, а ответа о создании приложения ещё не было. */
export type AppState = Record<string, { id: string; version: number; pending?: true }>;

const stateFile = (dir: string, apiUrl: string) =>
  join(dir, apiUrl === DEFAULT_API ? '.pachca-app.json' : `.pachca-app.${new URL(apiUrl).host.replace(/[^a-z0-9]+/gi, '-')}.json`);

function readState(dir: string, apiUrl: string): AppState {
  const f = stateFile(dir, apiUrl);
  if (!existsSync(f)) return {};
  const text = readFileSync(f, 'utf8');
  try {
    return JSON.parse(text) as AppState;
  } catch {
    throw new CliError(`Файл ${basename(f)} повреждён, это не JSON. Обычно в нём остались метки слияния git: оставьте нужную сторону и повторите команду`);
  }
}

/** Через временный файл: прерванная запись не оставит половину файла. */
function writeState(dir: string, apiUrl: string, state: AppState): void {
  const f = stateFile(dir, apiUrl);
  const tmp = `${f}.${process.pid}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(state, null, 2)}\n`);
  renameSync(tmp, f);
}

const alive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === 'EPERM';
  }
};

/** Занимает папку на время команды: две сборки разом смешали бы `dist` и `_generated`. Замок завершённого процесса не считается. */
export async function exclusive<T>(dir: string, fn: () => Promise<T>): Promise<T> {
  if (!existsSync(join(dir, 'manifest.ts')) || !existsSync(join(dir, 'schema.ts'))) return fn();
  mkdirSync(join(dir, '_generated'), { recursive: true });
  const lock = join(dir, '_generated', '.lock');
  const holder = () => {
    try {
      return readFileSync(lock, 'utf8');
    } catch {
      return '';
    }
  };
  const last = holder();
  if (last && !alive(Number(last))) rmSync(lock, { force: true });
  try {
    writeFileSync(lock, String(process.pid), { flag: 'wx' });
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e;
    throw new CliError(`В этой папке уже работает pachca-app (процесс ${holder()}). Дождитесь его и повторите команду`);
  }
  try {
    return await fn();
  } finally {
    rmSync(lock, { force: true });
  }
}

export function saveState(dir: string, apiUrl: string, mode: string, id: string, version: number, pending = false): void {
  const state = readState(dir, apiUrl);
  for (const [m, v] of Object.entries(state)) if (m !== mode && v.id === id) delete state[m];
  state[mode] = { id, version, ...(pending ? { pending } : {}) };
  writeState(dir, apiUrl, state);
}

export function forget(dir: string, apiUrl: string, id: string): void {
  const state = readState(dir, apiUrl);
  const left = Object.fromEntries(Object.entries(state).filter(([, v]) => v.id !== id));
  if (Object.keys(left).length !== Object.keys(state).length) writeState(dir, apiUrl, left);
}

export function target(dir: string, apiUrl: string, opts: { app?: string; mode: string }): { id?: string; version: number; pending?: boolean } {
  const state = readState(dir, apiUrl);
  if (opts.app) return { id: opts.app, version: Object.values(state).find((s) => s.id === opts.app)?.version ?? 0 };
  return state[opts.mode] ?? { version: 0 };
}

/** Режим приложения в папке. Повреждённое состояние режима не знает: `pull` идёт в другую папку и от этой не зависит. */
export function modeOf(dir: string, apiUrl: string, app: string): string | undefined {
  try {
    return Object.entries(readState(dir, apiUrl)).find(([, v]) => v.id === app)?.[0];
  } catch (e) {
    if (e instanceof CliError) return undefined;
    throw e;
  }
}

export function appOf(dir: string, a: Api, opts: { app?: string; mode: string }): string {
  const { id, pending } = target(dir, a.url, opts);
  if (id && !pending) return id;
  const mode = opts.mode === 'production' ? '' : ` в режиме ${opts.mode}`;
  const ship = command('ship', { mode: opts.mode, profile: a.profile });
  if (pending) throw new CliError(`Создание приложения${mode} не подтверждено, ответ Пачки не пришёл: повторите ${ship}`);
  throw new CliError(`Эта папка ещё не загружалась${mode}: сначала ${ship}, или укажите --app <id>`);
}
