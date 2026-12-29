import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import { build } from 'esbuild';
import { describe, expect, test } from 'vitest';
import { CliError } from '../src/cli/io.ts';
import { CdpConnection, CdpError, stackFromText, type PageEvent, type PageOptions, type Shooter, type ShooterPage } from '../src/preview/cdp.ts';
import { EVENTS_EXPRESSION, MEASURE_WIDGET_EXPRESSION, measureExpression, probeExpression, TOUCH_EXPRESSION, targetExpression, type Measured, type MeasuredWidget, type Probe, type Target } from '../src/preview/measure.ts';
import { inSpace, problemLine, reportText, stackMapper, writePreviewDir, type PreviewReport, type Problem } from '../src/preview/report.ts';
import { pathSlug } from '../src/preview/bridge.ts';
import { cspFromLog, previewFiles, readEvent, SHOT_NAME, selectShots, shoot, shotsDetail, type PlannedShot } from '../src/preview/shots.ts';
import type { View } from '../src/preview/views.ts';

/* ---------------- Поддельный браузер ---------------- */

interface Screen {
  measure?: Partial<Measured>;
  /** Измерение после роста окна (`--tall`). */
  tall?: Partial<Measured>;
  /** Измерение после первого снимка: страница дорисовалась к кадру снимка. */
  drawn?: Partial<Measured>;
  widget?: Partial<MeasuredWidget>;
  targets?: Record<string, Target>;
  events?: unknown[];
  page?: PageEvent[];
  probe?: Partial<Probe>;
  touch?: boolean;
  fail?: string;
  delay?: number;
}

interface Log {
  opened: PageOptions[];
  urls: string[];
  clicks: { url: string; x: number; y: number }[];
  resized: number[];
  closed: number;
  busy: number;
  maxBusy: number;
  shooterClosed: boolean;
  screenshots: number;
}

const PNG = Buffer.from('89504e470d0a1a0a', 'hex');

function fakeShooter(screens: Record<string, Screen>, browser = 'Google Chrome 143'): Shooter & { log: Log } {
  const log: Log = { opened: [], urls: [], clicks: [], resized: [], closed: 0, busy: 0, maxBusy: 0, shooterClosed: false, screenshots: 0 };
  const screenOf = (url: string) => {
    const u = new URL(url);
    const key = u.searchParams.get('to') ?? u.pathname.replace(/^\/_pachca\/(shot|widget)\//, '');
    return screens[key] ?? {};
  };
  return {
    browser,
    log,
    async open(options) {
      log.opened.push(options);
      log.busy++;
      log.maxBusy = Math.max(log.maxBusy, log.busy);
      let url = '';
      let grown = false;
      let shots = 0;
      const page: ShooterPage = {
        async navigate(to) {
          url = to;
          log.urls.push(to);
          const s = screenOf(to);
          await new Promise((r) => setTimeout(r, s.delay ?? 1));
          if (s.fail) throw new Error(s.fail);
        },
        async evaluate<T>(expression: string): Promise<T> {
          const s = screenOf(url);
          if (expression === probeExpression()) return { ready: true, started: true, loading: false, idle: true, quiet: true, fonts: true, images: true, motion: true, ...s.probe } as T;
          if (expression === TOUCH_EXPRESSION) return (s.touch ?? options.touch) as T;
          if (expression === EVENTS_EXPRESSION) return (s.events ?? []) as T;
          if (expression === MEASURE_WIDGET_EXPRESSION) return { problems: [], clamped: [], spare: 0, ...s.widget } as T;
          if (expression === measureExpression())
            return { width: options.width, touch: options.touch, problems: [], scrollers: [], ellipsis: [], below: 0, ...s.measure, ...(grown ? s.tall : {}), ...(shots > 0 ? s.drawn : {}) } as T;
          for (const [label, target] of Object.entries(s.targets ?? {})) if (expression === targetExpression(label)) return target as T;
          return { candidates: ['Назад'] } as T;
        },
        async click(x, y) {
          log.clicks.push({ url, x, y });
        },
        async resize(height) {
          grown = true;
          log.resized.push(height);
        },
        async screenshot() {
          shots++;
          log.screenshots++;
          return PNG;
        },
        inflight: () => 0,
        events: () => screenOf(url).page ?? [],
        async close() {
          log.busy--;
          log.closed++;
        },
      };
      return page;
    },
    async close() {
      log.shooterClosed = true;
    },
  };
}

const ORIGIN = 'http://127.0.0.1:4178';
const shot = (name: string, path = '/', click: string[] = [], fromFile = true): PlannedShot => ({ name, path, click, fromFile });

/* ---------------- Какие снимки ---------------- */

describe('выбор снимков', () => {
  const file = [{ path: '/', name: 'calendar' }, { path: '/', name: 'new', click: ['Отпуск'] }, { path: '/notes/1' }];

  test('без аргументов все снимки файла, имя по адресу, без файла / как index', () => {
    expect(selectShots([], file)).toEqual([shot('calendar'), shot('new', '/', ['Отпуск']), shot('notes-1', '/notes/1')]);
    expect(selectShots([], undefined)).toEqual([shot('index', '/', [], false)]);
    expect(selectShots([], [])).toEqual([shot('index', '/', [], false)]);
  });

  test('имя берёт снимок файла, /путь снимает адрес с общими ответами, повтор не снимается дважды', () => {
    expect(selectShots(['new', '/notes/2', 'new', '/'], file)).toEqual([shot('new', '/', ['Отпуск']), shot('notes-2', '/notes/2', [], false), shot('index', '/', [], false)]);
    expect(selectShots(['notes-1', '/notes/1'], file)).toEqual([shot('notes-1', '/notes/1'), shot('notes-1-2', '/notes/1', [], false)]);
  });

  test('снимок файла, переименованный из-за адреса с тем же именем, снимается по своему имени в preview.ts', async () => {
    const planned = selectShots(['/notes', 'notes'], [{ path: '/notes', name: 'notes' }]);
    expect(planned).toEqual([shot('notes', '/notes', [], false), { ...shot('notes-2', '/notes'), source: 'notes' }]);
    const s = fakeShooter({});
    const r = await shoot({ origin: ORIGIN, shooter: s, shots: planned, views: ['panel'] });
    expect([...s.log.urls].sort()).toEqual([`${ORIGIN}/_pachca/shot/?to=%2Fnotes&theme=light&controls=12,20,60,36`, `${ORIGIN}/_pachca/shot/notes?theme=light&controls=12,20,60,36`]);
    expect(r.shots.map((x) => x.views[0]!.file)).toEqual(['.preview/notes.panel.png', '.preview/notes-2.panel.png']);
  });

  test('неизвестное имя: код 2 со списком имён', () => {
    const e = (() => {
      try {
        selectShots(['nope'], file);
      } catch (x) {
        return x;
      }
    })() as CliError;
    expect(e).toBeInstanceOf(CliError);
    expect(e.exitCode).toBe(2);
    expect(e.message).toBe('В preview.ts нет снимка nope. Есть: calendar, new, notes-1');
    expect(() => selectShots(['nope'], undefined)).toThrow(/npx pachca-app preview --shots \//);
  });

  test('виджет идёт после экранов, снимается только в своих видах и по своему адресу, отчёт называет нужную высоту', async () => {
    const planned = selectShots([], file, [{ name: 'card', path: '/notes/1', height: 200 }]);
    expect(planned.at(-1)).toEqual({ ...shot('card', '/notes/1'), widget: { height: 200 } });
    expect(selectShots(['card'], file, [{ name: 'card', path: '/', height: 200 }])).toHaveLength(1);
    const tall = { kind: 'tall', px: 40, need: 240, shown: 1, total: 2, element: 'div.pui-poll', text: 'Да' } as const;
    const s = fakeShooter({ card: { widget: { problems: [tall], clamped: ['Длинный вопрос'], spare: 0 } } });
    const r = await shoot({ origin: ORIGIN, shooter: s, shots: planned.slice(-2), views: ['panel', 'widget', 'widget-narrow'] });
    expect(r.shots.map((x) => x.views.map((v) => v.view))).toEqual([['panel'], ['widget', 'widget-narrow']]);
    expect([...s.log.urls].filter((u) => u.includes('/widget/'))).toEqual(Array(2).fill(`${ORIGIN}/_pachca/widget/card?theme=light`));
    const view = r.shots[1]!.views[0]!;
    expect(view.problems).toEqual([tall]);
    expect(view.notes).toContain('обрезано по числу строк: «Длинный вопрос»');
    expect(problemLine(tall, 380)).toBe('виджет не поместился на 40 px: целиком видно 1 из 2 блоков, дальше обрезан div.pui-poll «Да». Отправляйте с height: 240 или уберите лишнее');
    await expect(shoot({ origin: ORIGIN, shooter: s, shots: planned.slice(-1), views: ['panel'] })).rejects.toThrow('--view');
  });

  test('виджет вне аудитории сотрудника снимка: заглушка без замера блоков и замечание в отчёте, код 0', async () => {
    const closed = { audiences: ['voters'], actor: [] };
    const planned = selectShots(['card'], [], [{ name: 'card', path: '/', height: 200, fn: 'card.poll', closed }]);
    expect(planned).toEqual([{ ...shot('card', '/'), widget: { height: 200, fn: 'card.poll', closed } }]);
    const s = fakeShooter({ card: { widget: { problems: [], clamped: [], spare: 160 } } });
    const r = await shoot({ origin: ORIGIN, shooter: s, shots: planned, views: ['widget'] });
    const view = r.shots[0]!.views[0]!;
    expect(view.problems).toEqual([]);
    expect(view.notes).toEqual(['снимок как у сотрудника вне аудитории: виджет card.poll открыт аудиториям voters, у сотрудника снимка аудиторий нет, в чате на месте виджета заглушка']);
    const files = previewFiles(r, { sdk: '1.2.3', mode: 'production', title: 'Опросы', hasPreview: true });
    expect(files.report.problems).toBe(0);
    expect(files.text).toContain('  ! снимок как у сотрудника вне аудитории: виджет card.poll');
  });

  test('имя по адресу то же, что у сервера и заглушки', () => {
    expect(selectShots(['/Notes/7?tab=Done'], undefined)).toEqual([shot('notes-7', '/Notes/7?tab=Done', [], false)]);
    expect(pathSlug('/')).toBe('index');
    expect(pathSlug('/заявки')).toBe('index');
    const long = pathSlug(`/${'a-'.repeat(60)}`);
    expect(long.length).toBeLessThanOrEqual(41);
    expect(long).toMatch(SHOT_NAME);
  });
});

/* ---------------- Снимки ---------------- */

describe('снимки', () => {
  test('порядок постоянный, не больше трёх вкладок сразу, у каждого вида своя вкладка, адреса снимков', async () => {
    const screens = { a: { delay: 15 }, b: { delay: 2 }, '/x/y': { delay: 8 } };
    const s = fakeShooter(screens);
    const views: View[] = ['window', 'panel-dark', 'phone', 'panel'];
    const r = await shoot({ origin: `${ORIGIN}/`, shooter: s, shots: [shot('a'), shot('b'), shot('x-y', '/x/y', [], false)], views });
    expect(r.shots.map((x) => [x.name, x.views.map((v) => v.view)])).toEqual([
      ['a', ['panel', 'panel-dark', 'phone', 'window']],
      ['b', ['panel', 'panel-dark', 'phone', 'window']],
      ['x-y', ['panel', 'panel-dark', 'phone', 'window']],
    ]);
    expect(s.log.opened).toHaveLength(12);
    expect(s.log.closed).toBe(12);
    expect(s.log.maxBusy).toBeLessThanOrEqual(3);
    expect(s.log.shooterClosed).toBe(false);
    expect(s.log.urls).toContain(`${ORIGIN}/_pachca/shot/a?theme=dark&controls=12,20,60,36`);
    // Мобильное приложение без кнопки Пачки поверх угла, сайдбар и окно с ней
    expect(s.log.urls).toContain(`${ORIGIN}/_pachca/shot/?to=%2Fx%2Fy&theme=light`);
    expect(s.log.urls).toContain(`${ORIGIN}/_pachca/shot/?to=%2Fx%2Fy&theme=light&controls=12,20,60,36`);
    expect(s.log.opened.filter((o) => o.touch)).toEqual([{ width: 390, height: 844, scale: 2, touch: true, theme: 'light' }, { width: 390, height: 844, scale: 2, touch: true, theme: 'light' }, { width: 390, height: 844, scale: 2, touch: true, theme: 'light' }]);
    const v = r.shots[0]!.views[0]!;
    expect(v).toEqual({ view: 'panel', file: '.preview/a.panel.png', width: 350, height: 720, scale: 2, touch: false, theme: 'light', scrollBelow: 0, problems: [], notes: [], png: PNG });
    expect(shotsDetail(r)).toBe('12 снимков, Google Chrome 143');
  });

  test('шаги: найденная кнопка нажимается, ненайденная останавливает шаги, снимок всё равно сделан', async () => {
    const s = fakeShooter({ new: { targets: { 'Отпуск': { x: 10, y: 20 } } } });
    const r = await shoot({ origin: ORIGIN, shooter: s, shots: [shot('new', '/', ['Отпуск', 'Нет такой', 'Сохранить'])], views: ['panel'], settleMs: 300 });
    expect(s.log.clicks).toEqual([{ url: `${ORIGIN}/_pachca/shot/new?theme=light&controls=12,20,60,36`, x: 10, y: 20 }]);
    const v = r.shots[0]!.views[0]!;
    expect(v.problems).toEqual([{ kind: 'click', step: 2, label: 'Нет такой', candidates: ['Назад'] }]);
    expect(v.png).toBe(PNG);
  });

  test('касание не включилось: код 1 с браузером, вкладки закрыты', async () => {
    const s = fakeShooter({ a: { touch: false } }, 'Brave 120');
    const e = await shoot({ origin: ORIGIN, shooter: s, shots: [shot('a')], views: ['panel', 'phone', 'window'] }).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(CliError);
    expect((e as CliError).exitCode).toBe(1);
    expect((e as CliError).message).toBe('касание в этом браузере не включилось: Brave 120');
    expect(s.log.closed).toBe(s.log.opened.length);
  });

  test('ошибки страницы: отказы функций не считаются, повтор один раз, CSP из журнала только без события заглушки', async () => {
    const page: PageEvent[] = [
      { kind: 'console', message: 'FunctionError: Слишком много запросов', className: 'FunctionError', stack: [] },
      { kind: 'exception', message: 'Uncaught (in promise) FunctionError: Нет примера', stack: [] },
      { kind: 'exception', message: "TypeError: Cannot read properties of undefined (reading 'name')", className: 'TypeError', stack: [] },
      { kind: 'console', message: "TypeError: Cannot read properties of undefined (reading 'name')", className: 'TypeError', stack: [] },
      { kind: 'log', message: "Loading the image 'https://example.com/x.png' violates the following Content Security Policy directive: \"img-src 'self' data:\". The action has been blocked.", source: 'security', stack: [] },
      { kind: 'log', message: 'Failed to load resource: the server responded with a status of 404 (Not Found)', source: 'network', stack: [] },
      { kind: 'crash' },
    ];
    const csp = { kind: 'csp', directive: 'img-src', blocked: 'https://example.com/x.png' };
    const s = fakeShooter({ a: { page }, b: { page, events: [csp] } });
    const r = await shoot({ origin: ORIGIN, shooter: s, shots: [shot('a'), shot('b')], views: ['panel'] });
    const expected: Problem[] = [
      { kind: 'console', message: "TypeError: Cannot read properties of undefined (reading 'name')" },
      { kind: 'console', message: 'Failed to load resource: the server responded with a status of 404 (Not Found)' },
      { kind: 'console', message: 'вкладка браузера упала' },
      { kind: 'csp', directive: 'img-src', blocked: 'https://example.com/x.png' },
    ];
    expect(r.shots[0]!.views[0]!.problems).toEqual(expected);
    expect(r.shots[1]!.views[0]!.problems).toEqual(expected);
  });

  test('предупреждения компонентов о месте: замечания `!` без начала пакета, один раз, код выхода 0; чужие console.warn не в отчёте', async () => {
    const toolbar = 'SearchInput: поиск в строке фильтров `Toolbar`. Поиск раздела стоит в шапке: `search` у `Page` или `head` у самого `SearchInput`';
    const page: PageEvent[] = [
      { kind: 'warning', message: `@pachca/app-react/ui: ${toolbar}` },
      { kind: 'warning', message: `@pachca/app-react/ui: ${toolbar}` },
      { kind: 'warning', message: 'Warning: Each child in a list should have a unique "key" prop.' },
      { kind: 'warning', message: 'Tabs: search без начала пакета' },
    ];
    const s = fakeShooter({ a: { page, measure: { ellipsis: ['Константин Алекс…'] }, events: [{ kind: 'link', href: 'https://example.com/' }] } });
    const r = await shoot({ origin: ORIGIN, shooter: s, shots: [shot('a')], views: ['panel'] });
    const v = r.shots[0]!.views[0]!;
    expect(v.problems).toEqual([]);
    expect(v.notes).toEqual(['обрезано: «Константин Алекс…»', 'ссылка https://example.com/: в Пачке её открыло бы окно Пачки', toolbar]);
    const files = previewFiles(r, { sdk: '1.2.3', mode: 'production', title: 'Заявки', hasPreview: true });
    expect(files.report.problems).toBe(0);
    expect(files.text).toContain(`.preview/a.panel.png\n  ! обрезано: «Константин Алекс…»\n  ! ссылка https://example.com/: в Пачке её открыло бы окно Пачки\n  ! ${toolbar}\n`);
    expect(files.text).toMatch(/проблем нет\. Код 0\n$/);
  });

  test('события заглушки: проблемы, заметки и вызовы без примеров по снимкам', async () => {
    const events = [
      { kind: 'missing', name: 'vacations.inMonth', args: { month: '2026-12' } },
      { kind: 'sample', name: 'vacations.add', message: 'boom' },
      { kind: 'refused', name: 'nope.x', code: 'unknown_function' },
      { kind: 'unanswered', name: 'vacations.remove', fn: 'mutation' },
      { kind: 'unanswered', name: 'notes.send', fn: 'job' },
      { kind: 'link', href: 'https://example.com/' },
      { kind: 'popup', href: 'http://127.0.0.1:4178/x' },
      { kind: 'optimistic', name: 'vacations.add', message: 'optimisticUpdate у vacations.add бросил ошибку, слой пропущен: x' },
      { kind: 'error', message: 'в снимках не нужна' },
    ];
    const s = fakeShooter({ a: { events }, b: { events: [events[3]] } });
    const r = await shoot({ origin: ORIGIN, shooter: s, shots: [shot('a'), shot('b')], views: ['panel', 'phone'] });
    const v = r.shots[0]!.views[1]!;
    expect(v.problems).toEqual([
      { kind: 'missing', name: 'vacations.inMonth', args: { month: '2026-12' } },
      { kind: 'sample', name: 'vacations.add', message: 'boom' },
      { kind: 'refused', name: 'nope.x', code: 'unknown_function' },
    ]);
    expect(v.notes).toEqual([
      'ссылка https://example.com/: в Пачке её открыло бы окно Пачки',
      'во фрейме Пачки новое окно не откроется: http://127.0.0.1:4178/x',
      'optimisticUpdate у vacations.add бросил ошибку, слой пропущен: x',
    ]);
    expect(r.unanswered).toEqual([
      { name: 'vacations.remove', kind: 'mutation', shots: ['a', 'b'] },
      { name: 'notes.send', kind: 'job', shots: ['a'] },
    ]);
  });

  test('вёрстка и заметки из измерения, --tall растит окно не выше 4000', async () => {
    const overflow = { kind: 'overflow' as const, px: 38, element: 'div.pui-timeline-row', text: 'Константин' };
    const s = fakeShooter({
      a: { measure: { problems: [overflow], scrollers: ['div.pui-board-scroll'], ellipsis: ['Константин Алекс…'], below: 420 }, tall: { below: 0, problems: [] } },
      b: { measure: { below: 9000 }, tall: { below: 5280 } },
    });
    const r = await shoot({ origin: ORIGIN, shooter: s, shots: [shot('a'), shot('b')], views: ['panel'] });
    expect(r.shots[0]!.views[0]!.problems).toEqual([overflow]);
    expect(r.shots[0]!.views[0]!.notes).toEqual(['по ширине прокручивается div.pui-board-scroll', 'обрезано: «Константин Алекс…»', 'ниже в прокрутке ещё 420 px']);
    expect(r.shots[0]!.views[0]!.scrollBelow).toBe(420);

    const t = fakeShooter({ a: { measure: { below: 420 }, tall: { below: 0 } }, b: { measure: { below: 9000 }, tall: { below: 5280 } } });
    const tall = await shoot({ origin: ORIGIN, shooter: t, shots: [shot('a'), shot('b')], views: ['panel'], tall: true });
    expect(t.log.resized).toEqual([1140, 4000]);
    expect(tall.shots.map((x) => [x.views[0]!.height, x.views[0]!.scrollBelow, x.views[0]!.notes])).toEqual([
      [1140, 0, []],
      [4000, 5280, ['ниже в прокрутке ещё 5280 px']],
    ]);
  });

  test('страница дорисовалась к кадру снимка: снимок повторяется, отчёт по готовому экрану', async () => {
    const overflow = { kind: 'overflow' as const, px: 130, element: 'div.pui-page-column', text: 'Декабрь 2026' };
    const s = fakeShooter({ a: { drawn: { problems: [overflow] } }, b: {} });
    const r = await shoot({ origin: ORIGIN, shooter: s, shots: [shot('a'), shot('b')], views: ['panel'] });
    expect(r.shots.map((x) => x.views[0]!.problems)).toEqual([[overflow], []]);
    // a: снимок, другой замер, снимок на готовом экране; b: один снимок
    expect(s.log.screenshots).toBe(3);
  });

  test('экран не успокоился: снимок как есть и unsettled, сбой перехода: проблема без PNG', async () => {
    const s = fakeShooter({ a: { probe: { quiet: false } }, b: { fail: 'страница не открылась: net::ERR_CONNECTION_REFUSED' }, c: { probe: { motion: false } } });
    const r = await shoot({ origin: ORIGIN, shooter: s, shots: [shot('a'), shot('b'), shot('c')], views: ['panel'], settleMs: 60 });
    expect(r.shots[0]!.views[0]!.problems).toEqual([{ kind: 'unsettled', ms: 60, why: 'экран перерисовывается без остановки (таймеру хватает раза в секунду, движение отдайте CSS)' }]);
    // короткая анимация не доиграла: тоже ждём
    expect(r.shots[2]!.views[0]!.problems).toEqual([{ kind: 'unsettled', ms: 60, why: 'анимация ещё идёт' }]);
    expect(r.shots[0]!.views[0]!.png).toBe(PNG);
    expect(r.shots[1]!.views[0]!.problems).toEqual([{ kind: 'console', message: 'снимок не получился: страница не открылась: net::ERR_CONNECTION_REFUSED' }]);
    expect(r.shots[1]!.views[0]!.png).toBeUndefined();
  });

  test('загрузка на экране: ждём, пока DOM молчит меньше секунды, а загрузка, что держится при молчащем DOM, и есть снимок', async () => {
    const s = fakeShooter({ fresh: { probe: { loading: true, quietFor: 200 } }, lasting: { probe: { loading: true, quietFor: 1200 } } });
    const r = await shoot({ origin: ORIGIN, shooter: s, shots: [shot('fresh'), shot('lasting')], views: ['panel'], settleMs: 60 });
    expect(r.shots[0]!.views[0]!.problems).toEqual([{ kind: 'unsettled', ms: 60, why: 'на экране загрузка' }]);
    expect(r.shots[1]!.views[0]!.problems).toEqual([]);
  });
});

/* ---------------- Отчёт ---------------- */

describe('отчёт', () => {
  test('строки проблем', () => {
    const line = (p: Problem, w = 390) => problemLine(p, w);
    expect(line({ kind: 'overflow', px: 38, element: 'div.pui-timeline-row', text: 'Константин Александрович Преображенский…' })).toBe(
      'шире экрана на 38 px: div.pui-timeline-row «Константин Александрович Преображенский…» до 428 px из 390',
    );
    expect(line({ kind: 'overflow', px: 12, element: 'html' }, 350)).toBe('шире экрана на 12 px: html до 362 px из 350');
    expect(line({ kind: 'clipped', px: 150, element: 'div.banner', text: 'Баннер' })).toBe('за краем экрана 150 px, прокрутки нет: div.banner «Баннер»');
    expect(line({ kind: 'covered', element: 'button', text: 'Ещё' })).toBe(
      'под кнопкой Пачки в правом верхнем углу: button «Ещё». Оставьте угол свободным, размеры в --pachca-controls-*',
    );
    expect(line({ kind: 'console', message: "TypeError: Cannot read properties of undefined (reading 'slice')", at: 'src/screens/NewVacation.tsx:31:18' })).toBe(
      "ошибка на странице: TypeError: Cannot read properties of undefined (reading 'slice') src/screens/NewVacation.tsx:31:18",
    );
    expect(line({ kind: 'missing', name: 'vacations.inMonth', args: { month: '2026-12' } })).toBe('нет примера: vacations.inMonth {"month":"2026-12"}');
    expect(line({ kind: 'sample', name: 'vacations.add', message: 'x is not defined' })).toBe('ошибка в примере vacations.add: x is not defined');
    expect(line({ kind: 'refused', name: 'a.b', code: 'unknown_function' })).toBe('вызов a.b отклонён: такой функции в приложении нет');
    expect(line({ kind: 'refused', name: 'a.b', code: 'method_not_allowed' })).toBe('вызов a.b отклонён: функция другого вида (query, mutation, action или job)');
    expect(line({ kind: 'click', step: 1, label: 'Отпуск', candidates: ['Предыдущий месяц', 'Следующий месяц', 'Добавить отпуск'] })).toBe(
      'шаг 1: нет кнопки «Отпуск». На экране: «Предыдущий месяц», «Следующий месяц», «Добавить отпуск»',
    );
    expect(line({ kind: 'click', step: 2, label: 'Да', candidates: [] })).toBe('шаг 2: нет кнопки «Да», на экране нет кнопок и ссылок');
    expect(line({ kind: 'csp', directive: 'img-src', blocked: 'https://example.com/x.png' })).toBe(
      'https://example.com/x.png закрыт и в Пачке (img-src): хосты экранов перечисляют в browser.ts',
    );
    expect(line({ kind: 'unsettled', ms: 5000, why: 'картинка ещё загружается' })).toBe('экран не успокоился за 5 с, картинка ещё загружается: снимок сделан как есть');
  });

  test('текст и JSON: заголовок, файл за файлом, вызовы без примеров, итог с кодом, PNG отдельно', async () => {
    const s = fakeShooter({
      calendar: { measure: {} },
      new: { measure: { below: 420 }, targets: {} },
    });
    s.open = ((open) => async (o: PageOptions) => {
      const page = await open(o);
      if (o.width === 390) {
        const evaluate = page.evaluate.bind(page);
        page.evaluate = (async (e: string) =>
          e === measureExpression()
            ? { width: 390, touch: true, problems: [{ kind: 'overflow', px: 38, element: 'div.pui-timeline-row', text: 'Константин Александрович Преображенский…' }], scrollers: [], ellipsis: [], below: 0 }
            : evaluate(e)) as ShooterPage['evaluate'];
      }
      return page;
    })(s.open.bind(s));
    const r = await shoot({ origin: ORIGIN, shooter: s, shots: [shot('calendar'), shot('new', '/', ['Отпуск'])], views: ['panel', 'phone'], settleMs: 300 });
    r.unanswered.push({ name: 'vacations.remove', kind: 'mutation', shots: ['new'] });
    const files = previewFiles(r, { sdk: '1.2.3', mode: 'production', title: 'Отпуска отдела', hasPreview: true });
    expect(files.text).toBe(
      [
        '◆ preview --shots: Отпуска отдела, режим production, Google Chrome 143, 2 снимка × 2 вида',
        '  Функции не выполнялись: ответы из preview.ts.',
        '.preview/calendar.panel.png',
        '.preview/calendar.phone.png',
        '  ✖ шире экрана на 38 px: div.pui-timeline-row «Константин Александрович Преображенский…» до 428 px из 390',
        '.preview/new.panel.png',
        '  ✖ шаг 1: нет кнопки «Отпуск». На экране: «Назад»',
        '  ! ниже в прокрутке ещё 420 px',
        '.preview/new.phone.png',
        '  ✖ шаг 1: нет кнопки «Отпуск». На экране: «Назад»',
        '  ✖ шире экрана на 38 px: div.pui-timeline-row «Константин Александрович Преображенский…» до 428 px из 390',
        '! без примера, ответ undefined: vacations.remove (снимки new)',
        'Снимков 4 в .preview, проблем 4: шире экрана 2, шаги 2. Код 3',
        '',
      ].join('\n'),
    );
    expect(files.report).toEqual({
      version: 1,
      sdk: '1.2.3',
      browser: 'Google Chrome 143',
      mode: 'production',
      shots: [
        {
          name: 'calendar',
          path: '/',
          click: [],
          views: [
            { view: 'panel', file: '.preview/calendar.panel.png', width: 350, height: 720, scale: 2, touch: false, theme: 'light', scrollBelow: 0, problems: [], notes: [] },
            {
              view: 'phone',
              file: '.preview/calendar.phone.png',
              width: 390,
              height: 844,
              scale: 2,
              touch: true,
              theme: 'light',
              scrollBelow: 0,
              problems: [{ kind: 'overflow', px: 38, element: 'div.pui-timeline-row', text: 'Константин Александрович Преображенский…' }],
              notes: [],
            },
          ],
        },
        expect.objectContaining({ name: 'new', click: ['Отпуск'] }),
      ],
      unanswered: [{ name: 'vacations.remove', kind: 'mutation', shots: ['new'] }],
      problems: 4,
    });
    expect([...files.images.keys()]).toEqual(['.preview/calendar.panel.png', '.preview/calendar.phone.png', '.preview/new.panel.png', '.preview/new.phone.png']);
    expect(JSON.stringify(files.report)).not.toContain('png":');
  });

  test('без проблем и без preview.ts', () => {
    const report: PreviewReport = { version: 1, sdk: '1', browser: 'Chromium 140', mode: 'staging', shots: [{ name: 'index', path: '/', click: [], views: [] }], unanswered: [], problems: 0 };
    report.shots[0]!.views.push({ view: 'window', file: '.preview/index.window.png', width: 1100, height: 760, scale: 1, touch: false, theme: 'light', scrollBelow: 0, problems: [], notes: [] });
    report.unanswered.push({ name: 'notes.send', kind: 'job', shots: [] });
    expect(reportText(report, { title: 'Заметки', hasPreview: false })).toBe(
      [
        '◆ preview --shots: Заметки, режим staging, Chromium 140, 1 снимок × 1 вид',
        '  Функции не выполнялись: ответы из preview.ts.',
        '! preview.ts нет: экраны без примеров ответов, пример в AGENTS.md («Проверка и отладка»)',
        '.preview/index.window.png',
        '! без примера, задание сразу выполнено, result null: notes.send',
        'Снимков 1 в .preview, проблем нет. Код 0',
        '',
      ].join('\n'),
    );
  });

  test('аудитории: у снимков из preview.ts строка файла называет аудитории сотрудника или «вне аудиторий»', () => {
    const view = (file: string) => ({ view: 'window' as const, file, width: 1100, height: 760, scale: 1, touch: false, theme: 'light' as const, scrollBelow: 0, problems: [], notes: [] });
    const report: PreviewReport = {
      version: 1,
      sdk: '1',
      browser: 'Chromium 140',
      mode: 'production',
      shots: [
        { name: 'board', path: '/', click: [], audiences: ['buyers'], views: [view('.preview/board.window.png')] },
        { name: 'board-employee', path: '/', click: [], audiences: [], views: [view('.preview/board-employee.window.png')] },
      ],
      unanswered: [],
      problems: 0,
    };
    const text = reportText(report, { title: 'Заявки', hasPreview: true });
    expect(text).toContain('.preview/board.window.png · аудитории: buyers\n');
    expect(text).toContain('.preview/board-employee.window.png · вне аудиторий\n');
    report.shots.forEach((s) => (s.audiences = []));
    expect(reportText(report, { title: 'Заявки', hasPreview: true })).not.toContain('аудитор');
  });

  test('в цвете пространства: строка в заголовке и поле spaceColor сразу за mode', () => {
    const report: PreviewReport = { version: 1, sdk: '1', browser: 'Chromium 140', mode: 'production', shots: [{ name: 'index', path: '/', click: [], views: [] }], unanswered: [], problems: 0 };
    report.shots[0]!.views.push({ view: 'panel', file: '.preview/index.panel.png', width: 350, height: 720, scale: 2, touch: false, theme: 'light', scrollBelow: 0, problems: [], notes: [] });
    const o = { title: 'Заметки', hasPreview: true };
    const images = new Map([['.preview/index.panel.png', PNG]]);
    const files = inSpace({ report, text: reportText(report, o), images }, { hue: 155, chroma: 0.15, lightness: 0.56 }, o);
    expect(Object.keys(files.report)).toEqual(['version', 'sdk', 'browser', 'mode', 'spaceColor', 'shots', 'unanswered', 'problems']);
    expect(files.report).toEqual({ ...report, spaceColor: { hue: 155, chroma: 0.15, lightness: 0.56 } });
    expect(files.images).toBe(images);
    expect(files.text).toBe(
      [
        '◆ preview --shots: Заметки, режим production, Chromium 140, 1 снимок × 1 вид',
        '  Снимки в цвете пространства 155,0.15,0.56 (оттенок, насыщенность, светлота).',
        '  Функции не выполнялись: ответы из preview.ts.',
        '.preview/index.panel.png',
        'Снимков 1 в .preview, проблем нет. Код 0',
        '',
      ].join('\n'),
    );
    expect(reportText(report, o)).not.toContain('цвете пространства');
  });

  test('.preview стирается и пишется заново: только PNG, report.txt и report.json', async () => {
    const app = mkdtempSync(join(tmpdir(), 'pachca-report-'));
    mkdirSync(join(app, '.preview'));
    writeFileSync(join(app, '.preview/old.panel.png'), 'x');
    const report: PreviewReport = { version: 1, sdk: '1', browser: 'b', mode: 'production', shots: [], unanswered: [], problems: 0 };
    await writePreviewDir(app, { report, text: 'отчёт\n', images: new Map([['.preview/a.panel.png', PNG]]) });
    expect(readdirSync(join(app, '.preview')).sort()).toEqual(['a.panel.png', 'report.json', 'report.txt']);
    expect(readFileSync(join(app, '.preview/report.txt'), 'utf8')).toBe('отчёт\n');
    expect(JSON.parse(readFileSync(join(app, '.preview/report.json'), 'utf8'))).toEqual(report);
    expect(existsSync(join(app, '.preview/old.panel.png'))).toBe(false);
  });
});

/* ---------------- События и журнал ---------------- */

describe('события заглушки и журнал браузера', () => {
  test('незнакомое событие с текстом становится заметкой, без текста пропускается', () => {
    expect(readEvent({ kind: 'download', filename: 'Отчёт.csv' })).toEqual({ note: 'скачивание Отчёт.csv: в Пачке файл сохранит Пачка, снимок только отмечает его' });
    expect(readEvent({ kind: 'download', url: '/_files/1?dl=1' })).toEqual({ note: 'скачивание /_files/1?dl=1: в Пачке файл сохранит Пачка, снимок только отмечает его' });
    expect(readEvent({ kind: 'something', message: 'новое' })).toEqual({ note: 'новое' });
    expect(readEvent({ kind: 'audience', name: 'polls.results', audiences: ['admins', 'editors'], actor: ['voters'] })).toEqual({
      note: 'снимок как у сотрудника вне аудитории: polls.results открыта аудиториям admins, editors, у сотрудника снимка аудитории voters, вызов отклонён platform_not_in_audience',
    });
    expect(readEvent({ kind: 'something' })).toEqual({});
    expect(readEvent({ type: 'missing' })).toEqual({});
    expect(readEvent(null)).toEqual({});
    expect(readEvent('x')).toEqual({});
  });

  test('нарушение CSP из журнала', () => {
    expect(cspFromLog("Refused to connect to 'https://api.example.com/x' because it violates the following Content Security Policy directive: \"connect-src 'self'\".")).toEqual({
      kind: 'csp',
      directive: 'connect-src',
      blocked: 'https://api.example.com/x',
    });
    expect(cspFromLog("Executing inline script violates the following Content Security Policy directive 'script-src 'self''.")).toEqual({ kind: 'csp', directive: 'script-src', blocked: 'inline' });
    expect(cspFromLog('Failed to load resource')).toBeUndefined();
  });
});

/* ---------------- Канал отладки ---------------- */

describe('канал отладки', () => {
  const pair = () => {
    const toBrowser = new PassThrough();
    const fromBrowser = new PassThrough();
    const written: unknown[] = [];
    toBrowser.on('data', (b: Buffer) => {
      for (const part of b.toString('utf8').split('\0').filter(Boolean)) written.push(JSON.parse(part));
    });
    return { cdp: new CdpConnection(toBrowser, fromBrowser), fromBrowser, written };
  };
  const tick = () => new Promise((r) => setImmediate(r));

  test('команда и ответ, сообщения на границе кусков, события подписчикам, ошибка протокола', async () => {
    const { cdp, fromBrowser, written } = pair();
    const events: unknown[] = [];
    cdp.on((e) => events.push(e));
    const a = cdp.send('Browser.getVersion');
    const b = cdp.send('Page.navigate', { url: 'http://127.0.0.1/' }, 'S1');
    await tick();
    expect(written).toEqual([
      { id: 1, method: 'Browser.getVersion', params: {} },
      { id: 2, method: 'Page.navigate', params: { url: 'http://127.0.0.1/' }, sessionId: 'S1' },
    ]);
    const text = `${JSON.stringify({ method: 'Page.loadEventFired', params: { timestamp: 1 }, sessionId: 'S1' })}\0${JSON.stringify({ id: 1, result: { product: 'Ястреб/1' } })}\0${JSON.stringify({ id: 2, error: { code: -32000, message: 'Cannot navigate' } })}\0`;
    const bytes = Buffer.from(text, 'utf8');
    // Куски режут и JSON, и букву UTF-8 в «Ястреб»
    const cuts = [0, 5, bytes.indexOf('Ястреб') + 1, bytes.indexOf('Ястреб') + 2, bytes.length];
    for (let i = 1; i < cuts.length; i++) fromBrowser.write(bytes.subarray(cuts[i - 1], cuts[i]));
    expect(await a).toEqual({ product: 'Ястреб/1' });
    await expect(b).rejects.toEqual(new CdpError('Page.navigate', 'Cannot navigate', -32000));
    expect(events).toEqual([{ method: 'Page.loadEventFired', params: { timestamp: 1 }, sessionId: 'S1' }]);
  });

  test('вкладка закрылась: её команды отклонены, остальные ждут, закрытие канала отклоняет всё', async () => {
    const { cdp, fromBrowser } = pair();
    const s1 = cdp.send('Runtime.evaluate', {}, 'S1');
    const root = cdp.send('Target.createTarget', {});
    fromBrowser.write(`${JSON.stringify({ method: 'Target.detachedFromTarget', params: { sessionId: 'S1' } })}\0`);
    await expect(s1).rejects.toThrow('вкладка закрылась');
    fromBrowser.end();
    await expect(root).rejects.toThrow('браузер закрыл канал отладки');
    await expect(cdp.send('Browser.close')).rejects.toThrow('браузер закрыл канал отладки');
  });

  test('нет ответа: отказ по времени', async () => {
    const { cdp } = pair();
    await expect(cdp.send('Browser.getVersion', {}, undefined, 20)).rejects.toThrow('Browser.getVersion: нет ответа за 0 с');
  });
});

/* ---------------- Стек ---------------- */

describe('стек ошибок', () => {
  test('строки стека V8', () => {
    expect(
      stackFromText("TypeError: x\n    at boom (http://127.0.0.1:4178/assets/index-a.js:4:24)\n    at http://127.0.0.1:4178/assets/index-a.js:9:3\n    at <anonymous>"),
    ).toEqual([
      { url: 'http://127.0.0.1:4178/assets/index-a.js', line: 4, column: 24 },
      { url: 'http://127.0.0.1:4178/assets/index-a.js', line: 9, column: 3 },
    ]);
    expect(stackFromText(undefined)).toEqual([]);
  });

  test('скрытая карта ведёт в src/, node_modules и чужие файлы пропускаются', async () => {
    const app = mkdtempSync(join(tmpdir(), 'pachca-map-'));
    const statics = join(app, '_generated/preview/static');
    mkdirSync(join(app, 'src'), { recursive: true });
    mkdirSync(join(app, 'node_modules/lib'), { recursive: true });
    writeFileSync(join(app, 'node_modules/lib/index.js'), 'export function lib(f) {\n  return f();\n}\n');
    writeFileSync(join(app, 'src/App.ts'), "import { lib } from '../node_modules/lib/index.js';\n\nexport function app(): number {\n  return lib(() => {\n    throw new Error('x');\n  });\n}\napp();\n");
    await build({ entryPoints: [join(app, 'src/App.ts')], bundle: true, format: 'esm', outfile: join(statics, 'assets/index-a.js'), sourcemap: 'external', logLevel: 'silent' });
    const out = readFileSync(join(statics, 'assets/index-a.js'), 'utf8').split('\n');
    const lineOf = (needle: string) => out.findIndex((l) => l.includes(needle)) + 1;
    const colOf = (needle: string) => out[lineOf(needle) - 1]!.indexOf(needle) + 1;
    const map = stackMapper({ appDir: app, staticDir: statics, maps: new Map([['assets\\index-a.js.map', readFileSync(join(statics, 'assets/index-a.js.map'))]]) });
    const url = 'http://127.0.0.1:4178/assets/index-a.js';
    expect(
      map([
        { url, line: lineOf('return f()'), column: colOf('f()') },
        { url, line: lineOf('throw new Error'), column: colOf('throw') },
      ]),
    ).toBe('src/App.ts:5:5');
    expect(map([{ url: 'http://127.0.0.1:4178/_pachca/sdk.js', line: 1, column: 1 }])).toBeUndefined();
    expect(stackMapper(undefined)([{ url, line: 1, column: 1 }])).toBeUndefined();
  });
});
