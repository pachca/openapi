import { accessSync, constants, readdirSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { posix, win32 } from 'node:path';
import { CliError, EXIT } from '../cli/io.js';
import { CdpShooter, launchChromium, LaunchError, type Launched, type LaunchOptions, type Shooter } from './cdp.js';

/**
 * Где взять браузер для снимков: пакет браузера в зависимости не ставится, preview ничего не скачивает сам.
 * Порядок: PACHCA_APP_BROWSER, кэш Playwright (сначала chromium-headless-shell, затем полный Chromium, новые ревизии первыми),
 * затем установленные Chrome, Edge, Chromium, Яндекс Браузер и Brave. Побеждает первый, который запустился с каналом отладки.
 */

/** Версия в подсказке скачивания. Подходит любая: поиск берёт самую новую оболочку в кэше. */
export const PLAYWRIGHT_VERSION = '1.65.1';
/** Chromium ниже этой версии не берём: протокол и эмуляция касания проверены от неё. */
export const MIN_CHROMIUM = 120;
// Первый запуск браузера на занятой машине (CI, несколько снимков сразу) бывает дольше 10 с
export const LAUNCH_TIMEOUT_MS = 30_000;

export interface Candidate {
  exe: string;
  /** «Google Chrome», «Яндекс Браузер»: так браузер назван в отчёте и в строке «Пробовали». */
  label: string;
  /** Из PACHCA_APP_BROWSER: в строке «Пробовали» показан путь. */
  own?: boolean;
}

/** Всё, что поиску нужно знать о компьютере: тесты подменяют файлы, переменные и PATH. */
export interface LookupSystem {
  platform: NodeJS.Platform;
  env: Record<string, string | undefined>;
  home: string;
  /** Есть исполняемый файл. */
  isFile(path: string): boolean;
  /** Имена в папке, пустой список без папки. */
  list(dir: string): string[];
}

export function nodeSystem(env: Record<string, string | undefined> = process.env, platform: NodeJS.Platform = process.platform): LookupSystem {
  return {
    platform,
    env,
    home: env.HOME || env.USERPROFILE || homedir(),
    isFile(path) {
      try {
        if (!statSync(path).isFile()) return false;
        if (platform !== 'win32') accessSync(path, constants.X_OK);
        return true;
      } catch {
        return false;
      }
    },
    list(dir) {
      try {
        return readdirSync(dir);
      } catch {
        return [];
      }
    },
  };
}

const MAC_APPS: [string, string][] = [
  ['Google Chrome', 'Google Chrome'],
  ['Microsoft Edge', 'Microsoft Edge'],
  ['Chromium', 'Chromium'],
  ['Yandex', 'Яндекс Браузер'],
  ['Brave Browser', 'Brave'],
];
const WINDOWS_EXES: [string, string][] = [
  ['Google\\Chrome\\Application\\chrome.exe', 'Google Chrome'],
  ['Microsoft\\Edge\\Application\\msedge.exe', 'Microsoft Edge'],
  ['Yandex\\YandexBrowser\\Application\\browser.exe', 'Яндекс Браузер'],
  ['BraveSoftware\\Brave-Browser\\Application\\brave.exe', 'Brave'],
];
const LINUX_COMMANDS: [string, string][] = [
  ['google-chrome', 'Google Chrome'],
  ['google-chrome-stable', 'Google Chrome'],
  ['chromium', 'Chromium'],
  ['chromium-browser', 'Chromium'],
  ['microsoft-edge', 'Microsoft Edge'],
  ['yandex-browser', 'Яндекс Браузер'],
  ['brave-browser', 'Brave'],
];

const SHELL_EXES = {
  win32: ['chrome-headless-shell.exe', 'headless_shell.exe'],
  other: ['chrome-headless-shell', 'headless_shell'],
};
const CHROMIUM_EXES = {
  win32: ['chrome.exe'],
  darwin: ['Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing', 'Chromium.app/Contents/MacOS/Chromium'],
  other: ['chrome'],
};

/** Название по пути: для PACHCA_APP_BROWSER, где браузер может быть любым. */
export function labelFor(exe: string): string {
  if (/chrome-headless-shell|headless_shell/i.test(exe)) return 'Chrome Headless Shell';
  if (/Chrome for Testing/i.test(exe)) return 'Chrome for Testing';
  if (/msedge|microsoft[ -]edge/i.test(exe)) return 'Microsoft Edge';
  if (/yandex/i.test(exe)) return 'Яндекс Браузер';
  if (/brave/i.test(exe)) return 'Brave';
  if (/chromium/i.test(exe)) return 'Chromium';
  if (/chrome/i.test(exe)) return 'Google Chrome';
  return exe.split(/[\\/]/).pop() || exe;
}

/** Кандидаты в порядке поиска, без повторов. Файлы проверены, запуск ещё нет. */
export function browserCandidates(sys: LookupSystem): Candidate[] {
  const path = sys.platform === 'win32' ? win32 : posix;
  const out: Candidate[] = [];
  const add = (exe: string, label: string, own?: boolean) => {
    if (!out.some((c) => c.exe === exe)) out.push(own ? { exe, label, own } : { exe, label });
  };

  const own = sys.env.PACHCA_APP_BROWSER?.trim();
  if (own) add(appBundle(sys, own), labelFor(own), true);

  for (const c of playwrightCandidates(sys)) add(c.exe, c.label);

  if (sys.platform === 'darwin') {
    for (const [app, label] of MAC_APPS)
      for (const dir of ['/Applications', path.join(sys.home, 'Applications')]) {
        const exe = path.join(dir, `${app}.app`, 'Contents', 'MacOS', app);
        if (sys.isFile(exe)) add(exe, label);
      }
  } else if (sys.platform === 'win32') {
    const roots = [sys.env.ProgramFiles, sys.env['ProgramFiles(x86)'], sys.env.LOCALAPPDATA].filter((r): r is string => Boolean(r));
    for (const [rel, label] of WINDOWS_EXES)
      for (const root of roots) {
        const exe = path.join(root, rel);
        if (sys.isFile(exe)) add(exe, label);
      }
  } else {
    const dirs = (sys.env.PATH ?? '').split(':').filter(Boolean);
    for (const [name, label] of LINUX_COMMANDS)
      for (const dir of dirs) {
        const exe = path.join(dir, name);
        if (sys.isFile(exe)) {
          add(exe, label);
          break;
        }
      }
  }
  return out;
}

/** macOS: путь к самому .app тоже годится, берётся его исполняемый файл. */
function appBundle(sys: LookupSystem, exe: string): string {
  if (sys.platform !== 'darwin' || !/\.app\/?$/.test(exe)) return exe;
  const dir = posix.join(exe, 'Contents', 'MacOS');
  const name = posix.basename(exe.replace(/\/$/, ''), '.app');
  const files = sys.list(dir);
  const pick = files.includes(name) ? name : files[0];
  return pick ? posix.join(dir, pick) : exe;
}

/** Кэш Playwright: PLAYWRIGHT_BROWSERS_PATH, иначе папка системы по умолчанию, как ищет сам Playwright. */
export function playwrightCache(sys: LookupSystem): string | undefined {
  const path = sys.platform === 'win32' ? win32 : posix;
  const own = sys.env.PLAYWRIGHT_BROWSERS_PATH;
  if (own && own !== '0') return own;
  if (sys.platform === 'darwin') return path.join(sys.home, 'Library', 'Caches', 'ms-playwright');
  if (sys.platform === 'win32') return sys.env.LOCALAPPDATA ? path.join(sys.env.LOCALAPPDATA, 'ms-playwright') : undefined;
  return path.join(sys.home, '.cache', 'ms-playwright');
}

function playwrightCandidates(sys: LookupSystem): Candidate[] {
  const cache = playwrightCache(sys);
  if (!cache) return [];
  const path = sys.platform === 'win32' ? win32 : posix;
  const entries = sys.list(cache);
  const revisions = (re: RegExp) =>
    entries
      .map((name) => ({ name, rev: Number(re.exec(name)?.[1] ?? NaN) }))
      .filter((x) => Number.isFinite(x.rev))
      .sort((a, b) => b.rev - a.rev)
      .map((x) => path.join(cache, x.name));
  const find = (dir: string, names: string[]) => {
    for (const sub of sys.list(dir))
      for (const name of names) {
        const exe = path.join(dir, sub, ...name.split('/'));
        if (sys.isFile(exe)) return exe;
      }
    return undefined;
  };
  const out: Candidate[] = [];
  const shellNames = sys.platform === 'win32' ? SHELL_EXES.win32 : SHELL_EXES.other;
  for (const dir of revisions(/^chromium_headless_shell-(\d+)$/)) {
    const exe = find(dir, shellNames);
    if (exe) out.push({ exe, label: 'Chrome Headless Shell' });
  }
  const fullNames = sys.platform === 'win32' ? CHROMIUM_EXES.win32 : sys.platform === 'darwin' ? CHROMIUM_EXES.darwin : CHROMIUM_EXES.other;
  for (const dir of revisions(/^chromium-(\d+)$/)) {
    const exe = find(dir, fullNames);
    if (exe) out.push({ exe, label: 'Chromium' });
  }
  return out;
}

export interface Tried extends Candidate {
  reason: string;
}

/** Ни один браузер не подошёл: код 1 и команда, которая скачает браузер только для снимков. */
export class NoBrowserError extends CliError {
  readonly short = 'нет браузера';

  constructor(readonly tried: readonly Tried[]) {
    super(noBrowserText(tried), EXIT.error);
  }
}

/** Текст после строки «✖ снимки нет браузера». Первая строка без отступа: main добавляет его сам. */
export function noBrowserText(tried: readonly Tried[]): string {
  const lines = [
    'Для снимков нужен Chrome, Edge, Chromium, Яндекс Браузер или Brave. Поставьте один из них или скачайте браузер только для снимков',
    '  (один раз на компьютер):',
    `    npx -y playwright@${PLAYWRIGHT_VERSION} install chromium-headless-shell`,
    '  Свой браузер: PACHCA_APP_BROWSER=/путь/к/браузеру npx pachca-app preview --shots',
    '  Экраны без снимков: npx pachca-app preview',
  ];
  tried.forEach((t, i) => lines.push(`  ${i === 0 ? 'Пробовали: ' : ' '.repeat(11)}${t.own ? `PACHCA_APP_BROWSER=${t.exe}` : t.label} — ${t.reason}`));
  return lines.join('\n');
}

export interface OpenOptions {
  system?: LookupSystem;
  launch?: (exe: string, options: LaunchOptions) => Promise<Launched>;
}

/** Первый кандидат, который запустился с каналом отладки, с Chromium 120 или новее. Иначе `NoBrowserError`. */
export async function openShooter(env: Record<string, string | undefined>, options: OpenOptions = {}): Promise<Shooter> {
  const sys = options.system ?? nodeSystem(env);
  const launch = options.launch ?? launchChromium;
  const tried: Tried[] = [];
  for (const c of browserCandidates(sys)) {
    try {
      const launched = await launch(c.exe, { timeoutMs: LAUNCH_TIMEOUT_MS });
      if (launched.version.major < MIN_CHROMIUM) {
        await launched.close();
        tried.push({ ...c, reason: `версия ${launched.version.major || 'неизвестна'}, нужна ${MIN_CHROMIUM} или новее` });
        continue;
      }
      return new CdpShooter(launched, `${c.label} ${launched.version.major}`);
    } catch (e) {
      tried.push({ ...c, reason: e instanceof LaunchError ? e.message : `не запустился: ${e instanceof Error ? e.message : String(e)}` });
    }
  }
  throw new NoBrowserError(tried);
}
