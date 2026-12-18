import { chmodSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, posix, win32 } from 'node:path';
import { describe, expect, test } from 'vitest';
import {
  browserCandidates,
  labelFor,
  NoBrowserError,
  noBrowserText,
  openShooter,
  PLAYWRIGHT_VERSION,
  playwrightCache,
  type LookupSystem,
} from '../src/preview/browser.ts';
import { launchChromium, LaunchError, type Launched } from '../src/preview/cdp.ts';
import { ALL_VIEWS, DEFAULT_VIEWS, DEFAULT_WIDGET_VIEWS, parseViews, VIEWS } from '../src/preview/views.ts';

/** Компьютер из списка файлов: папки получаются из путей сами. */
function fakeSystem(platform: NodeJS.Platform, files: string[], env: Record<string, string> = {}, home = platform === 'win32' ? 'C:\\Users\\u' : '/home/u'): LookupSystem {
  const path = platform === 'win32' ? win32 : posix;
  const norm = (p: string) => path.normalize(p);
  const set = new Set(files.map(norm));
  return {
    platform,
    env,
    home,
    isFile: (p) => set.has(norm(p)),
    list(dir) {
      const prefix = norm(dir) + path.sep;
      const names = new Set<string>();
      for (const f of set) if (f.startsWith(prefix)) names.add(f.slice(prefix.length).split(path.sep)[0]!);
      return [...names];
    },
  };
}

const MAC_CACHE = '/Users/u/Library/Caches/ms-playwright';

describe('поиск браузера', () => {
  test('macOS: PACHCA_APP_BROWSER, оболочка Playwright новыми ревизиями первыми, полный Chromium, затем программы', () => {
    const sys = fakeSystem(
      'darwin',
      [
        `${MAC_CACHE}/chromium_headless_shell-1208/chrome-headless-shell-mac-arm64/chrome-headless-shell`,
        `${MAC_CACHE}/chromium_headless_shell-1217/chrome-headless-shell-mac-arm64/chrome-headless-shell`,
        `${MAC_CACHE}/chromium_headless_shell-999/chrome-mac/headless_shell`,
        `${MAC_CACHE}/chromium-1217/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`,
        `${MAC_CACHE}/chromium-tip-of-tree-1300/chrome-mac/Chromium.app/Contents/MacOS/Chromium`,
        `${MAC_CACHE}/webkit-2000/pw_run.sh`,
        '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
        '/Applications/Yandex.app/Contents/MacOS/Yandex',
        '/Users/u/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
      ],
      { PACHCA_APP_BROWSER: '/opt/my/chrome' },
      '/Users/u',
    );
    expect(browserCandidates(sys)).toEqual([
      { exe: '/opt/my/chrome', label: 'Google Chrome', own: true },
      { exe: `${MAC_CACHE}/chromium_headless_shell-1217/chrome-headless-shell-mac-arm64/chrome-headless-shell`, label: 'Chrome Headless Shell' },
      { exe: `${MAC_CACHE}/chromium_headless_shell-1208/chrome-headless-shell-mac-arm64/chrome-headless-shell`, label: 'Chrome Headless Shell' },
      { exe: `${MAC_CACHE}/chromium_headless_shell-999/chrome-mac/headless_shell`, label: 'Chrome Headless Shell' },
      { exe: `${MAC_CACHE}/chromium-1217/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`, label: 'Chromium' },
      { exe: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', label: 'Google Chrome' },
      { exe: '/Users/u/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge', label: 'Microsoft Edge' },
      { exe: '/Applications/Yandex.app/Contents/MacOS/Yandex', label: 'Яндекс Браузер' },
    ]);
  });

  test('macOS: путь к .app в PACHCA_APP_BROWSER ведёт к его исполняемому файлу', () => {
    const sys = fakeSystem('darwin', ['/Applications/Brave Browser.app/Contents/MacOS/Brave Browser'], { PACHCA_APP_BROWSER: '/Applications/Brave Browser.app' }, '/Users/u');
    expect(browserCandidates(sys)[0]).toEqual({ exe: '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser', label: 'Brave', own: true });
  });

  test('PLAYWRIGHT_BROWSERS_PATH заменяет папку по умолчанию, «0» значит папку по умолчанию', () => {
    const files = ['/pw/chromium_headless_shell-1300/chrome-headless-shell-linux64/chrome-headless-shell', '/home/u/.cache/ms-playwright/chromium_headless_shell-1400/chrome-linux/headless_shell'];
    expect(browserCandidates(fakeSystem('linux', files, { PLAYWRIGHT_BROWSERS_PATH: '/pw' })).map((c) => c.exe)).toEqual([files[0]]);
    expect(browserCandidates(fakeSystem('linux', files, { PLAYWRIGHT_BROWSERS_PATH: '0' })).map((c) => c.exe)).toEqual([files[1]]);
    expect(playwrightCache(fakeSystem('win32', [], { LOCALAPPDATA: 'C:\\Users\\u\\AppData\\Local' }))).toBe('C:\\Users\\u\\AppData\\Local\\ms-playwright');
    expect(playwrightCache(fakeSystem('win32', []))).toBeUndefined();
  });

  test('Linux: команды из PATH в порядке списка, первая найденная папка', () => {
    const sys = fakeSystem('linux', ['/usr/bin/chromium', '/usr/local/bin/google-chrome-stable', '/usr/bin/google-chrome-stable', '/snap/bin/microsoft-edge', '/usr/bin/firefox'], {
      PATH: '/usr/local/bin:/usr/bin:/snap/bin',
    });
    expect(browserCandidates(sys)).toEqual([
      { exe: '/usr/local/bin/google-chrome-stable', label: 'Google Chrome' },
      { exe: '/usr/bin/chromium', label: 'Chromium' },
      { exe: '/snap/bin/microsoft-edge', label: 'Microsoft Edge' },
    ]);
    expect(browserCandidates(fakeSystem('linux', ['/usr/bin/chromium'], { PATH: '' }))).toEqual([]);
    expect(browserCandidates(fakeSystem('linux', ['/usr/bin/brave-browser'], { PATH: '/usr/bin' }))).toEqual([{ exe: '/usr/bin/brave-browser', label: 'Brave' }]);
  });

  test('Windows: Program Files, Program Files (x86) и LOCALAPPDATA, кэш Playwright с .exe', () => {
    const env = { ProgramFiles: 'C:\\Program Files', 'ProgramFiles(x86)': 'C:\\Program Files (x86)', LOCALAPPDATA: 'C:\\Users\\u\\AppData\\Local' };
    const sys = fakeSystem(
      'win32',
      [
        'C:\\Users\\u\\AppData\\Local\\ms-playwright\\chromium_headless_shell-1217\\chrome-headless-shell-win64\\chrome-headless-shell.exe',
        'C:\\Users\\u\\AppData\\Local\\ms-playwright\\chromium-1217\\chrome-win64\\chrome.exe',
        'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
        'C:\\Users\\u\\AppData\\Local\\Yandex\\YandexBrowser\\Application\\browser.exe',
        'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
        'C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe',
      ],
      env,
    );
    expect(browserCandidates(sys).map((c) => [c.label, c.exe])).toEqual([
      ['Chrome Headless Shell', 'C:\\Users\\u\\AppData\\Local\\ms-playwright\\chromium_headless_shell-1217\\chrome-headless-shell-win64\\chrome-headless-shell.exe'],
      ['Chromium', 'C:\\Users\\u\\AppData\\Local\\ms-playwright\\chromium-1217\\chrome-win64\\chrome.exe'],
      ['Google Chrome', 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'],
      ['Microsoft Edge', 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'],
      ['Яндекс Браузер', 'C:\\Users\\u\\AppData\\Local\\Yandex\\YandexBrowser\\Application\\browser.exe'],
      ['Brave', 'C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe'],
    ]);
  });

  test('названия по пути', () => {
    expect(labelFor('C:\\x\\msedge.exe')).toBe('Microsoft Edge');
    expect(labelFor('/usr/bin/yandex-browser')).toBe('Яндекс Браузер');
    expect(labelFor('/usr/bin/chromium-browser')).toBe('Chromium');
    expect(labelFor('/x/headless_shell')).toBe('Chrome Headless Shell');
    expect(labelFor('/nonexistent')).toBe('nonexistent');
  });
});

describe('запуск', () => {
  const launched = (major: number, closed: string[], exe: string): Launched => ({
    cdp: undefined as never,
    version: { product: `HeadlessChrome/${major}.0.0.0`, userAgent: `Mozilla/5.0 HeadlessChrome/${major}.0.0.0`, major },
    close: async () => void closed.push(exe),
  });

  test('PACHCA_APP_BROWSER побеждает, если запустился', async () => {
    const sys = fakeSystem('linux', ['/usr/bin/chromium'], { PACHCA_APP_BROWSER: '/opt/chrome', PATH: '/usr/bin' });
    const tried: string[] = [];
    const shooter = await openShooter({}, { system: sys, launch: async (exe) => (tried.push(exe), launched(143, [], exe)) });
    expect(tried).toEqual(['/opt/chrome']);
    expect(shooter.browser).toBe('Google Chrome 143');
  });

  test('сбой, запрет и старая версия пропускаются с причиной, затем первый рабочий', async () => {
    const sys = fakeSystem('linux', ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/microsoft-edge'], { PACHCA_APP_BROWSER: '/nonexistent', PATH: '/usr/bin' });
    const closed: string[] = [];
    const shooter = await openShooter(
      {},
      {
        system: sys,
        launch: async (exe) => {
          if (exe === '/nonexistent') throw new LaunchError('файла нет');
          if (exe.endsWith('google-chrome')) throw new LaunchError('отладка запрещена политикой компьютера');
          if (exe.endsWith('chromium')) return launched(110, closed, exe);
          return launched(131, closed, exe);
        },
      },
    );
    expect(shooter.browser).toBe('Microsoft Edge 131');
    expect(closed).toEqual(['/usr/bin/chromium']);
  });

  test('ни одного: код 1, команда скачивания и что пробовали', async () => {
    const sys = fakeSystem('linux', ['/usr/bin/google-chrome'], { PACHCA_APP_BROWSER: '/nonexistent', PATH: '/usr/bin', PLAYWRIGHT_BROWSERS_PATH: '/empty' });
    const e = await openShooter(
      {},
      {
        system: sys,
        launch: async (exe) => {
          throw new LaunchError(exe === '/nonexistent' ? 'файла нет' : 'отладка запрещена политикой компьютера');
        },
      },
    ).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(NoBrowserError);
    const err = e as NoBrowserError;
    expect(err.exitCode).toBe(1);
    expect(err.short).toBe('нет браузера');
    expect(err.message).toBe(
      [
        'Для снимков нужен Chrome, Edge, Chromium, Яндекс Браузер или Brave. Поставьте один из них или скачайте браузер только для снимков',
        '  (один раз на компьютер):',
        `    npx -y playwright@${PLAYWRIGHT_VERSION} install chromium-headless-shell`,
        '  Свой браузер: PACHCA_APP_BROWSER=/путь/к/браузеру npx pachca-app preview --shots',
        '  Экраны без снимков: npx pachca-app preview',
        '  Пробовали: PACHCA_APP_BROWSER=/nonexistent — файла нет',
        '             Google Chrome — отладка запрещена политикой компьютера',
      ].join('\n'),
    );
    expect(noBrowserText([])).not.toContain('Пробовали');
    expect(err.message).not.toMatch(/; |, —/);
  });
});

describe.skipIf(process.platform === 'win32')('запуск настоящего процесса: причины отказа', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pachca-launch-'));
  const script = (name: string, body: string) => {
    const file = join(dir, name);
    writeFileSync(file, `#!/bin/sh\n${body}\n`);
    chmodSync(file, 0o755);
    return file;
  };
  const reason = (exe: string, timeoutMs = 4500) =>
    launchChromium(exe, { timeoutMs, tmp: dir }).then(
      () => 'запустился',
      (e: unknown) => (e instanceof LaunchError ? e.message : String(e)),
    );

  test('нет файла, не запускается, закрылся с кодом, запрет политикой, молчит', async () => {
    expect(await reason(join(dir, 'nope'))).toBe('файла нет');
    expect(await reason(dir)).toBe('файл не запускается: нет права на запуск');
    expect(await reason(script('crash.sh', 'echo "сбой профиля" >&2\nexit 3'))).toBe('закрылся при запуске (код 3): сбой профиля');
    expect(await reason(script('policy.sh', 'echo "DevTools remote debugging is disallowed by the system admin." >&2\nexec sleep 30'))).toBe('отладка запрещена политикой компьютера');
    expect(await reason(script('silent.sh', 'exec sleep 30'), 300)).toBe('не ответил за 0 с');
    // Временные профили удалены
    expect(readdirSync(dir).filter((f) => f.startsWith('pachca-preview-'))).toEqual([]);
  }, 20_000);
});

describe('виды', () => {
  test('по умолчанию четыре, all все шесть, порядок как в VIEWS, через запятую и повтором флага', () => {
    expect(parseViews(undefined)).toEqual({ views: [...DEFAULT_VIEWS, ...DEFAULT_WIDGET_VIEWS], unknown: [] });
    expect(parseViews(['all']).views).toEqual(ALL_VIEWS);
    expect(parseViews(['widget-narrow,phone']).views).toEqual(['phone', 'widget-narrow']);
    expect(parseViews(['window,phone', 'panel', 'phone'])).toEqual({ views: ['panel', 'phone', 'window'], unknown: [] });
    expect(parseViews(['huge', 'panel,tiny']).unknown).toEqual(['huge', 'tiny']);
  });

  test('размеры снимков: 700×1440, 780×1688, 1100×760 пикселей, касание только у телефона, граница 383.98 между 350 и 390', () => {
    const px = (v: keyof typeof VIEWS) => [VIEWS[v].width * VIEWS[v].scale, VIEWS[v].height * VIEWS[v].scale];
    expect(px('panel')).toEqual([700, 1440]);
    expect(px('phone')).toEqual([780, 1688]);
    expect(px('window')).toEqual([1100, 760]);
    expect(Object.entries(VIEWS).filter(([, v]) => v.touch).map(([k]) => k)).toEqual(['phone', 'phone-dark']);
    expect(VIEWS.panel.width < 383.98 && VIEWS.phone.width > 383.98).toBe(true);
    for (const [name, v] of Object.entries(VIEWS)) expect(v.theme).toBe(name.endsWith('-dark') ? 'dark' : 'light');
  });
});
