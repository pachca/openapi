import { spawnSync } from 'node:child_process';
import { compareVersions } from './update.js';

export const MIN_CLI = '2026.12.0';
export const INSTALL = 'npm install -g @pachca/cli';
export const LOGIN = 'pachca auth login';

export const SETUP = [
  'Команды pachca-app работают через CLI Пачки и его вход:',
  `  ${INSTALL}`,
  `  ${LOGIN}           владелец, администратор или сотрудник с правом создавать приложения`,
  'Без браузера (агент, CI) CLI берёт токен из PACHCA_TOKEN: токен со скоупами apps:read и apps:write.',
].join('\n');

/** Что не так с версией CLI Пачки по выводу `pachca --version`, или `undefined`. */
export function outdatedCli(versionOutput: string): string | undefined {
  const version = versionOutput.match(/(\d{4}\.\d{1,2}\.\d+(?:-[\w.]+)?|\d+\.\d+\.\d+)/)?.[1];
  if (!version || version === '0.0.0' || compareVersions(version, MIN_CLI) >= 0) return undefined;
  return `CLI Пачки ${version} устарел, нужен ${MIN_CLI} или новее: pachca upgrade (или ${INSTALL})`;
}

export type RunSync = (command: string, args: string[]) => { status: number | null; stdout: string; missing: boolean };

const runSync: RunSync = (command, args) => {
  const r = spawnSync(command, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], shell: process.platform === 'win32' });
  return { status: r.status, stdout: r.stdout ?? '', missing: (r.error as NodeJS.ErrnoException | undefined)?.code === 'ENOENT' };
};

/** Что сделать с CLI Пачки перед первой загрузкой (поставить, обновить, войти), или пустая строка. */
export function cliSetupHint(run: RunSync = runSync): string {
  const login = `  ${LOGIN}        вход владельца, администратора или сотрудника с правом создавать приложения\n`;
  const version = run('pachca', ['--version']);
  if (version.missing) return `\nЗагрузка идёт через CLI Пачки, поставьте его и войдите:\n\n  ${INSTALL}\n${login}`;
  const outdated = outdatedCli(version.stdout);
  if (outdated) return `\n${outdated}\n`;
  if (run('pachca', ['auth', 'status', '-o', 'json']).status !== 0) return `\nЗагрузка идёт через вход CLI Пачки, войдите:\n\n${login}`;
  return '';
}
