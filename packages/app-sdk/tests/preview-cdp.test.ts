import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { PassThrough } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { NoBrowserError, openShooter } from '../src/preview/browser.ts';
import { CdpConnection, CdpShooter, type Launched, type Shooter } from '../src/preview/cdp.ts';
import { probeExpression, type Probe } from '../src/preview/measure.ts';
import { previewFiles, shoot, type PlannedShot, type ShootResult } from '../src/preview/shots.ts';

/**
 * Настоящий браузер компьютера через свой канал отладки: страница-образец на node:http вместо сервера просмотра.
 * Без браузера тесты пропускаются, с PACHCA_PREVIEW_SHOTS=required падают.
 */
const required = process.env.PACHCA_PREVIEW_SHOTS === 'required';

const HEAD = '<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><script src="/_pachca/sdk.js"></script>';
const CSS = '<style>body{margin:0;font:16px sans-serif}</style>';

/** Заглушка в духе sdk.js просмотра: события, время последней правки DOM и idle(). */
const SDK = `
(() => {
  const hook = { events: [], lastMutation: performance.now(), idle: () => Promise.resolve() };
  new MutationObserver(() => { hook.lastMutation = performance.now(); }).observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
  Object.defineProperty(window, '__pachcaPreview', { value: hook, enumerable: false });
  class FunctionError extends Error {}
  FunctionError.prototype.name = 'FunctionError';
  window.FunctionError = FunctionError;
})();`;

const APP = `
document.getElementById('open').addEventListener('click', (e) => {
  window.__pachcaPreview.events.push({ kind: 'note', message: 'нажато ' + e.isTrusted + ' ' + (e.pointerType || 'mouse') });
  window.__pachcaPreview.events.push({ kind: 'unanswered', name: 'requests.add', fn: 'mutation' });
  setTimeout(() => { const d = document.createElement('div'); d.setAttribute('role', 'dialog'); d.innerHTML = '<button>Сохранить</button>'; document.body.append(d); }, 120);
});
console.error(new window.FunctionError('Нет примера для requests.list в preview.ts'));
window.__pachcaPreview.events.push({ kind: 'missing', name: 'requests.list', args: { page: 1 } });
`;

const PAGES: Record<string, string> = {
  '/': `${HEAD}${CSS}</head><body><main><h1>Заявки</h1><button id="open">Новая заявка</button> <a href="/other">Все заявки</a></main><script src="/app.js"></script></body></html>`,
  '/fields': `${HEAD}${CSS}</head><body><label for="kind">Вид</label><button id="kind" role="combobox" aria-expanded="false" onclick="this.setAttribute('aria-expanded', 'true')">Все виды</button><input type="search" aria-label="Поиск техники"><button>Готово</button></body></html>`,
  // Панель прокручивается сама, у вкладки счётчик
  '/sheet': `${HEAD}${CSS}<style>.pui-sheet-body{position:fixed;inset:0;overflow:auto}.long{height:1500px}</style></head><body><div class="pui-sheet-body"><button role="tab" onclick="this.setAttribute('aria-selected','true')"><span>Переписка</span><span class="pui-tab-count">12</span></button><div class="long"></div></div></body></html>`,
  '/wide': `${HEAD}${CSS}<style>.pui-page-body{overflow:auto;height:100vh}.pui-page-column{min-width:480px}</style></head><body><div class="pui-page-body"><div class="pui-page-column">Константин Александрович Преображенский-Оболенский</div></div></body></html>`,
  // Место кнопки Пачки в углу задано прямо на <html>, как его ставит Пачка: кнопка и пункт меню в углу под ней, ссылка ниже свободна
  '/corner': `${HEAD.replace('<html lang="ru">', '<html lang="ru" style="--pachca-controls-top:14px;--pachca-controls-right:16px;--pachca-controls-width:80px;--pachca-controls-height:32px">')}${CSS}</head><body><button style="position:fixed;top:12px;right:24px">Ещё</button><a href="/x" style="position:fixed;top:60px;right:24px">Ниже</a><div role="menuitem" tabindex="-1" style="position:fixed;top:20px;right:70px">Пункт</div><p style="position:fixed;top:30px;right:20px;margin:0">Итого</p></body></html>`,
  // Экран без шапки, который не умеет отступить: колонка начинается ниже кнопок, предпросмотр говорит об этом заметкой
  '/shifted': `${HEAD.replace('<html lang="ru">', '<html lang="ru" style="--pachca-controls-top:14px;--pachca-controls-right:16px;--pachca-controls-width:80px;--pachca-controls-height:32px">')}${CSS}</head><body><div class="pui-page"><div class="pui-page-body"><div class="pui-page-column" style="padding:54px 20px 20px"><div class="board">Доска</div></div></div></div></body></html>`,
  // Меню base-ui до кадра, в котором начнётся его появление: прозрачное, с data-starting-style, перехода ещё нет
  '/starting': `${HEAD}${CSS}<style>[role=menu]{opacity:1;transition:opacity .15s}[role=menu][data-starting-style]{opacity:0}</style></head><body><div role="menu" data-starting-style>Пункт</div></body></html>`,
  '/clip': `${HEAD}${CSS}<style>body{overflow-x:hidden}.banner{width:500px}</style></head><body><div class="banner">Длинный баннер на всю ширину</div><svg width="40" height="40"><rect x="0" y="0" width="900" height="10"/></svg></body></html>`,
  '/notes': `${HEAD}${CSS}<style>.board{overflow-x:auto;display:flex}.col{min-width:300px}.name{width:120px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.tall{height:2000px}</style></head><body><div class="pui-tabs-list board"><div class="col">a</div><div class="col">b</div><div class="col">c</div><div class="col">d</div></div><div class="board"><div class="col">a</div><div class="col">b</div><div class="col">c</div><div class="col">d</div></div><div class="name">Константин Александрович Преображенский</div><div class="tall"></div></body></html>`,
  '/boom': `${HEAD}${CSS}</head><body><p>Сбой</p><script src="/assets/boom.js"></script></body></html>`,
  '/lost': `${HEAD}${CSS}</head><body><img src="/assets/lost.png" alt="" width="10" height="10"></body></html>`,
  '/card': `${HEAD}${CSS}</head><body><button><div>Техника</div><div>Ноутбук для дизайнера</div><div>189 990 ₽</div></button></body></html>`,
  // Настоящая заглушка Пачки до <html>, как ставит сервер просмотра, и приложение, которое рисует экран не сразу
  '/late': `<script src="/_pachca/stand-in.js"></script><!doctype html><html lang="ru"><head><meta charset="utf-8"><script type="module">setTimeout(() => { document.getElementById('root').textContent = 'Готово'; }, 1000);</script></head><body><div id="root"></div></body></html>`,
  // Заглушка Пачки рисует кнопку в углу по параметру controls, тело страницы появляется позже скрипта
  '/capsule': `<!doctype html><html lang="ru"><head><meta charset="utf-8"><script src="/_pachca/stand-in.js"></script>${CSS}</head><body><p>Экран</p></body></html>`,
};

const BOOM = `export function boom(): void {
  const data: { list?: string[] } = {};
  console.log(data.list!.slice(0));
}
setTimeout(boom, 0);
`;

let shooter: Shooter | undefined;
let standIn = '';
let server: Server;
let origin = '';
let app = '';
let result: ShootResult | undefined;
const requests: string[] = [];

const SHOTS: PlannedShot[] = [
  { name: 'index', path: '/', click: ['Новая заявка'], fromFile: true },
  { name: 'nope', path: '/', click: ['Нет такой'], fromFile: true },
  { name: 'near', path: '/', click: ['Все, 14 декабря'], fromFile: true },
  { name: 'wide', path: '/wide', click: [], fromFile: false },
  { name: 'clip', path: '/clip', click: [], fromFile: false },
  { name: 'notes', path: '/notes', click: [], fromFile: false },
  { name: 'boom', path: '/boom', click: [], fromFile: false },
  { name: 'corner', path: '/corner', click: [], fromFile: false },
  { name: 'shifted', path: '/shifted', click: [], fromFile: false },
];

beforeAll(async () => {
  app = mkdtempSync(join(tmpdir(), 'pachca-shots-'));
  const statics = join(app, '_generated/preview/static');
  mkdirSync(join(app, 'src/screens'), { recursive: true });
  writeFileSync(join(app, 'src/screens/Boom.ts'), BOOM);
  await build({ entryPoints: [join(app, 'src/screens/Boom.ts')], bundle: true, format: 'iife', outfile: join(statics, 'assets/boom.js'), sourcemap: 'external', logLevel: 'silent' });
  const bridge = join(dirname(fileURLToPath(import.meta.url)), '../src/preview/bridge.ts');
  const stand = await build({
    stdin: { contents: `import { install } from ${JSON.stringify(bridge)};\ninstall(undefined, {}, { mode: 'shots' });`, resolveDir: app, loader: 'js' },
    bundle: true, format: 'iife', platform: 'browser', target: 'es2022', write: false, logLevel: 'silent',
  });
  standIn = stand.outputFiles[0]!.text;

  server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    requests.push(url.pathname);
    const theme = url.searchParams.get('theme') ?? 'light';
    if (url.pathname.startsWith('/_pachca/shot/')) {
      const name = url.pathname.slice('/_pachca/shot/'.length);
      const to = name ? SHOTS.find((s) => s.name === name && s.fromFile)?.path : url.searchParams.get('to');
      if (!to) return void res.writeHead(404).end();
      return void res.writeHead(302, { location: `${to}?theme=${theme}` }).end();
    }
    const send = (type: string, body: string | Buffer) => void res.writeHead(200, { 'content-type': type, 'cache-control': 'no-store' }).end(body);
    // Как сервер просмотра: полный Chrome сам просит значок вкладки, без файла ответ пустой
    if (url.pathname === '/favicon.ico') return void res.writeHead(204).end();
    if (url.pathname === '/_pachca/sdk.js') return send('text/javascript', SDK);
    if (url.pathname === '/_pachca/stand-in.js') return send('text/javascript', standIn);
    if (url.pathname === '/app.js') return send('text/javascript', APP);
    if (url.pathname === '/assets/boom.js') return send('text/javascript', readFileSync(join(statics, 'assets/boom.js')));
    const page = PAGES[url.pathname];
    if (page) return send('text/html; charset=utf-8', page.replace('<html lang="ru">', `<html lang="ru" data-pachca-theme="${theme}">`));
    res.writeHead(404).end();
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  try {
    shooter = await openShooter(process.env);
  } catch (e) {
    if (required || !(e instanceof NoBrowserError)) throw e;
    return;
  }
  result = await shoot({
    origin,
    shooter,
    shots: SHOTS,
    views: ['window', 'panel', 'phone'],
    sourceMaps: { appDir: app, staticDir: statics, maps: new Map([['assets/boom.js.map', readFileSync(join(statics, 'assets/boom.js.map'))]]) },
  });
}, 120_000);

afterAll(async () => {
  await shooter?.close();
  await new Promise((r) => server?.close(r));
  if (app) rmSync(app, { recursive: true, force: true });
});

const ihdr = (png: Buffer) => [png.readUInt32BE(16), png.readUInt32BE(20)];
const view = (shot: string, v: string) => {
  const s = result!.shots.find((x) => x.name === shot)!;
  return s.views.find((x) => x.view === v)!;
};

describe('снимки в настоящем браузере', () => {
  test('порядок снимков и видов, размеры PNG, тема и касание', ({ skip }) => {
    if (!result) return skip();
    expect(result.browser).toMatch(/ \d{3}$/);
    expect(result.shots.map((s) => s.name)).toEqual(SHOTS.map((s) => s.name));
    for (const s of result.shots) expect(s.views.map((v) => v.view)).toEqual(['panel', 'phone', 'window']);
    expect(ihdr(view('index', 'panel').png!)).toEqual([700, 1440]);
    expect(ihdr(view('index', 'phone').png!)).toEqual([780, 1688]);
    expect(ihdr(view('index', 'window').png!)).toEqual([1100, 760]);
    expect(view('index', 'phone').touch).toBe(true);
    expect(requests.every((p) => !p.startsWith('/_pachca/events'))).toBe(true);
  });

  test('шаг нажимает настоящую кнопку мышью или касанием, затем ждёт экран', ({ skip }) => {
    if (!result) return skip();
    expect(view('index', 'panel').notes).toContain('нажато true mouse');
    expect(view('index', 'phone').notes).toContain('нажато true touch');
    for (const v of ['panel', 'phone', 'window']) expect(view('index', v).problems).toEqual([{ kind: 'missing', name: 'requests.list', args: { page: 1 } }]);
    expect(result.unanswered).toEqual([{ name: 'requests.add', kind: 'mutation', shots: ['index'] }]);
  });

  test('нет кнопки: шаг с тем, что есть на экране, снимок всё равно сделан', ({ skip }) => {
    if (!result) return skip();
    const v = view('nope', 'panel');
    expect(v.problems).toContainEqual({ kind: 'click', step: 1, label: 'Нет такой', candidates: ['Новая заявка', 'Все заявки'] });
    expect(v.png).toBeDefined();
    // Первыми имена, где есть слова подписи
    expect(view('near', 'panel').problems).toContainEqual({ kind: 'click', step: 1, label: 'Все, 14 декабря', candidates: ['Все заявки', 'Новая заявка'] });
  });

  test('шире экрана внутри .pui-page-body в 350 и 390, не в 1100', ({ skip }) => {
    if (!result) return skip();
    expect(view('wide', 'panel').problems).toEqual([{ kind: 'overflow', px: 130, element: 'div.pui-page-column', text: 'Константин Александрович Преображенский…' }]);
    expect(view('wide', 'phone').problems).toEqual([{ kind: 'overflow', px: 90, element: 'div.pui-page-column', text: 'Константин Александрович Преображенский…' }]);
    expect(view('wide', 'window').problems).toEqual([]);
  });

  test('за краем при body overflow-x: hidden, содержимое svg не считается', ({ skip }) => {
    if (!result) return skip();
    expect(view('clip', 'panel').problems).toEqual([{ kind: 'clipped', px: 150, element: 'div.banner', text: 'Длинный баннер на всю ширину' }]);
    expect(view('clip', 'window').problems).toEqual([]);
  });

  test('кнопка и пункт открытого меню под кнопкой Пачки в углу названы, ниже угла нет', ({ skip }) => {
    if (!result) return skip();
    const covered = [
      { kind: 'covered', element: 'button', text: 'Ещё' },
      { kind: 'covered', element: 'div', text: 'Пункт' },
      { kind: 'covered', element: 'p', text: 'Итого' },
    ];
    expect(view('corner', 'panel').problems).toEqual(covered);
    expect(view('corner', 'window').problems).toEqual(covered);
  });

  test('экран, начатый ниже кнопки Пачки, назван в заметках', ({ skip }) => {
    if (!result) return skip();
    const v = view('shifted', 'panel');
    expect(v.problems).toEqual([]);
    expect(v.notes).toEqual([expect.stringContaining('экран начинается на 34 px ниже, под кнопкой Пачки в углу: первым стоит div.board.')]);
  });

  test('заметки: внутренняя прокрутка, многоточие, ниже в прокрутке', ({ skip }) => {
    if (!result) return skip();
    const v = view('notes', 'panel');
    expect(v.problems).toEqual([]);
    expect(v.notes[0]).toBe('по ширине прокручивается div.board');
    expect(v.notes[1]).toMatch(/^обрезано: «Константин.*…»$/);
    expect(v.notes[2]).toMatch(/^ниже в прокрутке ещё \d+ px$/);
    expect(v.scrollBelow).toBeGreaterThan(1000);
  });

  test('ошибка на странице со строкой исходника по скрытой карте, отказ функции не считается', ({ skip }) => {
    if (!result) return skip();
    const problems = view('boom', 'panel').problems;
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatchObject({ kind: 'console', message: "TypeError: Cannot read properties of undefined (reading 'slice')" });
    expect((problems[0] as { at?: string }).at).toMatch(/^src\/screens\/Boom\.ts:3:\d+$/);
  });

  test('отчёт: текст и JSON', ({ skip }) => {
    if (!result) return skip();
    const files = previewFiles(result, { sdk: '0.0.0', mode: 'production', title: 'Заявки', hasPreview: true });
    expect(files.images.size).toBe(SHOTS.length * 3);
    expect(files.report.problems).toBe(files.report.shots.reduce((n, s) => n + s.views.reduce((m, v) => m + v.problems.length, 0), 0));
    expect(files.text).toMatch(/^◆ preview --shots: Заявки, режим production, .+ \d+, 9 снимков × 3 вида\n/);
    expect(files.text).toMatch(/Код 3\n$/);
  });

  test('файл не загрузился: строка ошибки называет его адрес', async ({ skip }) => {
    if (!shooter) return skip();
    const r = await shoot({ origin, shooter, shots: [{ name: 'lost', path: '/lost', click: [], fromFile: false }], views: ['panel'] });
    expect(r.shots[0]!.views[0]!.problems).toContainEqual(expect.objectContaining({ kind: 'console', message: expect.stringMatching(/\(Not Found\) \/assets\/lost\.png$/) }));
  }, 60_000);

  test('имя карточки-кнопки: её блоки через пробел, как читает сотрудник', async ({ skip }) => {
    if (!shooter) return skip();
    const r = await shoot({ origin, shooter, shots: [{ name: 'card', path: '/card', click: ['Нет такой'], fromFile: false }], views: ['panel'] });
    expect(r.shots[0]!.views[0]!.problems).toContainEqual({ kind: 'click', step: 1, label: 'Нет такой', candidates: ['Техника Ноутбук для дизайнера 189 990 ₽'] });
  }, 60_000);

  test('список и поле: шаг находит их по подписи, а не по значению внутри', async ({ skip }) => {
    if (!shooter) return skip();
    const r = await shoot({ origin, shooter, shots: [{ name: 'fields', path: '/fields', click: ['Вид', 'Поиск техники', 'Нет такой'], fromFile: false }], views: ['panel'] });
    expect(r.shots[0]!.views[0]!.problems.filter((p) => p.kind === 'click')).toEqual([{ kind: 'click', step: 3, label: 'Нет такой', candidates: ['Вид', 'Поиск техники', 'Готово'] }]);
  }, 60_000);

  test('панель: вкладку находят без счётчика, содержимое ниже видимого названо и помещается с tall', async ({ skip }) => {
    if (!shooter) return skip();
    const o = { origin, shooter, shots: [{ name: 'sheet', path: '/sheet', click: ['Переписка'], fromFile: false }], views: ['panel' as const] };
    const v = (await shoot(o)).shots[0]!.views[0]!;
    expect(v.problems.filter((p) => p.kind === 'click')).toEqual([]);
    expect(v.scrollBelow).toBeGreaterThan(700);
    expect((await shoot({ ...o, tall: true })).shots[0]!.views[0]!.scrollBelow).toBe(0);
  }, 60_000);

  test('кнопка Пачки в углу: капсула 60 на 36 с иконкой приложения и стрелкой, нажатия и диктор её не замечают', async ({ skip }) => {
    if (!shooter) return skip();
    const page = await shooter.open({ width: 350, height: 720, scale: 1, touch: false, theme: 'light' });
    try {
      await page.navigate(`${origin}/capsule?controls=12,20,60,36`);
      const corner = await page.evaluate<object>(`(() => {
        const box = document.querySelector('[data-pachca-preview-controls]');
        const r = box.getBoundingClientRect();
        return {
          place: [r.top, document.documentElement.clientWidth - r.right, r.width, r.height],
          parts: Array.from(box.children, (c) => c.localName + ' ' + c.getBoundingClientRect().width + 'x' + c.getBoundingClientRect().height),
          hidden: box.getAttribute('aria-hidden'),
          pointer: getComputedStyle(box).pointerEvents,
          width: getComputedStyle(document.documentElement).getPropertyValue('--pachca-controls-width').trim(),
        };
      })()`);
      expect(corner).toEqual({ place: [12, 20, 60, 36], parts: ['span 20x20', 'svg 20x20'], hidden: 'true', pointer: 'none', width: '60px' });
    } finally {
      await page.close();
    }
  }, 30_000);

  test('экран начат, когда его рисует приложение, а не разбор HTML: <div id="root"> из разметки не считается', async ({ skip }) => {
    if (!shooter) return skip();
    const page = await shooter.open({ width: 350, height: 720, scale: 1, touch: false, theme: 'light' });
    try {
      await page.navigate(`${origin}/late`);
      const before = await page.evaluate<Probe>(probeExpression());
      expect(before.ready).toBe(true);
      expect(before.started).toBe(false);
      let after = before;
      for (const until = Date.now() + 5000; !after.started && Date.now() < until; ) {
        await new Promise((r) => setTimeout(r, 100));
        after = await page.evaluate<Probe>(probeExpression());
      }
      expect(after.started).toBe(true);
      expect(await page.evaluate<string>('document.getElementById("root").textContent')).toBe('Готово');
    } finally {
      await page.close();
    }
  }, 30_000);

  test('меню base-ui с data-starting-style ещё не открылось: экран не готов к снимку, пока атрибут не снят', async ({ skip }) => {
    if (!shooter) return skip();
    const page = await shooter.open({ width: 350, height: 720, scale: 1, touch: false, theme: 'light' });
    try {
      await page.navigate(`${origin}/starting`);
      expect((await page.evaluate<Probe>(probeExpression())).motion).toBe(false);
      await page.evaluate<void>('document.querySelector("[role=menu]").removeAttribute("data-starting-style")');
      let probe = await page.evaluate<Probe>(probeExpression());
      for (const until = Date.now() + 3000; !probe.motion && Date.now() < until; ) {
        await new Promise((r) => setTimeout(r, 50));
        probe = await page.evaluate<Probe>(probeExpression());
      }
      expect(probe.motion).toBe(true);
    } finally {
      await page.close();
    }
  }, 30_000);

  test('--tall: окно растёт на скрытое ниже, не выше 4000', async ({ skip }) => {
    if (!shooter) return skip();
    const r = await shoot({ origin, shooter, shots: [SHOTS.find((s) => s.name === 'notes')!], views: ['panel'], tall: true });
    const v = r.shots[0]!.views[0]!;
    expect(v.height).toBeGreaterThan(2000);
    expect(v.scrollBelow).toBe(0);
    expect(ihdr(v.png!)).toEqual([700, v.height * 2]);
  }, 60_000);
});

/* ---------------- Переход ждёт свой документ ---------------- */

describe('переход по каналу отладки', () => {
  /** Поддельный браузер: на Page.navigate сначала поздний load пустой вкладки, потом ответ, потом load нового документа. */
  function fakeBrowser(lateMs: number) {
    const toBrowser = new PassThrough();
    const fromBrowser = new PassThrough();
    const cdp = new CdpConnection(toBrowser, fromBrowser);
    const sent: string[] = [];
    const emit = (m: object) => fromBrowser.write(`${JSON.stringify(m)}\0`);
    let rest = '';
    toBrowser.on('data', (chunk: Buffer) => {
      const parts = (rest + chunk.toString('utf8')).split('\0');
      rest = parts.pop()!;
      for (const raw of parts) {
        const m = JSON.parse(raw) as { id: number; method: string; sessionId?: string };
        sent.push(m.method);
        const reply = (result: object) => emit({ id: m.id, result, ...(m.sessionId ? { sessionId: m.sessionId } : {}) });
        if (m.method === 'Target.createBrowserContext') reply({ browserContextId: 'C' });
        else if (m.method === 'Target.createTarget') reply({ targetId: 'T' });
        else if (m.method === 'Target.attachToTarget') reply({ sessionId: 'S' });
        else if (m.method === 'Page.navigate') {
          emit({ method: 'Page.lifecycleEvent', sessionId: 'S', params: { frameId: 'F', loaderId: 'BLANK', name: 'load', timestamp: 1 } });
          reply({ frameId: 'F', loaderId: 'DOC' });
          setTimeout(() => {
            sent.push('load DOC');
            emit({ method: 'Page.lifecycleEvent', sessionId: 'S', params: { frameId: 'F', loaderId: 'DOC', name: 'load', timestamp: 2 } });
          }, lateMs);
        } else reply({});
      }
    });
    const shooter = new CdpShooter({ cdp, close: async () => {} } as unknown as Launched, 'поддельный');
    return { shooter, sent, emit };
  }

  test('поздний load пустой вкладки не завершает переход, load документа перехода завершает', async () => {
    const { shooter, sent } = fakeBrowser(150);
    const page = await shooter.open({ width: 350, height: 720, scale: 1, touch: false, theme: 'light' });
    expect(sent).toContain('Page.setLifecycleEventsEnabled');
    await page.navigate('http://127.0.0.1:1/');
    expect(sent.at(-1)).toBe('load DOC');
  });

  test('console.warn вкладки приходит событием warning с текстом аргументов, console.log нет', async () => {
    const { shooter, emit } = fakeBrowser(0);
    const page = await shooter.open({ width: 350, height: 720, scale: 1, touch: false, theme: 'light' });
    const call = (type: string, ...args: object[]) => emit({ method: 'Runtime.consoleAPICalled', sessionId: 'S', params: { type, args, executionContextId: 1, timestamp: 1 } });
    call('warning', { type: 'string', value: '@pachca/app-react/ui: Tabs: search рисуется только в панели `Sheet`' });
    call('log', { type: 'string', value: 'отладка' });
    call('warning', { type: 'string', value: 'два' }, { type: 'number', value: 2 });
    // Событие о другой вкладке не её
    emit({ method: 'Runtime.consoleAPICalled', sessionId: 'X', params: { type: 'warning', args: [{ type: 'string', value: 'чужое' }] } });
    await new Promise((r) => setTimeout(r, 20));
    expect(page.events()).toEqual([
      { kind: 'warning', message: '@pachca/app-react/ui: Tabs: search рисуется только в панели `Sheet`' },
      { kind: 'warning', message: 'два 2' },
    ]);
  });
});
