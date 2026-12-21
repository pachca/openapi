import { CliError, EXIT } from '../cli/io.js';
import { plural } from '../cli/text.js';
import { pathSlug, type PreviewEvent } from './bridge.js';
import { openShooter, PLAYWRIGHT_VERSION } from './browser.js';
import type { Frame, PageEvent, Shooter, ShooterPage } from './cdp.js';
import {
  EVENTS_EXPRESSION,
  LOADING_QUIET_MS,
  MEASURE_WIDGET_EXPRESSION,
  measureExpression,
  probeExpression,
  QUIET_MS,
  SETTLE_MS,
  TOUCH_EXPRESSION,
  targetExpression,
  type Measured,
  type MeasuredWidget,
  type Probe,
  type Target,
} from './measure.js';
import {
  audienceNote,
  countProblems,
  PREVIEW_DIR,
  reportText,
  stackMapper,
  type PreviewFiles,
  type PreviewReport,
  type Problem,
  type ShotReport,
  type SourceMaps,
  type Unanswered,
  type ViewReport,
} from './report.js';
import { ALL_VIEWS, isWidgetView, TALL_CAP, VIEWS, WIDGET_VIEWS, type View } from './views.js';
import { WIDGET_MARGIN } from './widget-page.js';
import { controlsParam, DESKTOP_CONTROLS } from './host-controls.js';

/** Имя снимка: файл `.preview/<имя>.<вид>.png` и адрес `/_pachca/shot/<имя>`. */
export const SHOT_NAME = /^[a-z0-9][a-z0-9-]{0,40}$/;
/** Одновременно открытых вкладок. */
export const CONCURRENCY = 3;

/** Снимок из preview.ts, как его прочитал Node: имя может отсутствовать. */
export interface ShotSpec {
  readonly path: string;
  readonly name?: string;
  readonly click?: readonly string[];
  readonly audiences?: readonly string[];
}

export interface PlannedShot {
  name: string;
  path: string;
  click: string[];
  /** Снимок из preview.ts (свои ответы и сотрудник, адрес `/_pachca/shot/<имя>`), иначе адрес с общими ответами. */
  fromFile: boolean;
  /** Аудитории сотрудника снимка, для отчёта */
  audiences?: readonly string[];
  /** Имя в preview.ts, когда снимок файла переименован из-за совпадения с адресом: сервер знает снимок под ним. */
  source?: string;
  /** Виджет сообщения: карточка этой высоты вместо экрана. `closed`: сотрудник снимка вне аудиторий функции, на месте виджета заглушка. */
  widget?: { readonly height: number; readonly fn?: string; readonly closed?: { readonly audiences: readonly string[]; readonly actor: readonly string[] } };
}

/**
 * Какие снимки делать. Имя берёт снимок из preview.ts, `/путь` снимает адрес с общими ответами под именем из адреса.
 * Без аргументов все снимки и виджеты файла, а без снимков `/` как index. Неизвестное имя это ошибка использования со списком имён.
 */
export function selectShots(
  targets: readonly string[],
  shots: readonly ShotSpec[] | undefined,
  widgets: readonly { readonly name: string; readonly path: string; readonly height: number; readonly fn?: string; readonly closed?: { readonly audiences: readonly string[]; readonly actor: readonly string[] }; readonly audiences?: readonly string[] }[] = [],
): PlannedShot[] {
  const screens = (shots ?? []).map((s): PlannedShot => ({ name: s.name ?? pathSlug(s.path), path: s.path, click: [...(s.click ?? [])], fromFile: true, ...(s.audiences ? { audiences: s.audiences } : {}) }));
  const cards = widgets.map((w): PlannedShot => ({
    name: w.name, path: w.path, click: [], fromFile: true, ...(w.audiences ? { audiences: w.audiences } : {}),
    widget: { height: w.height, ...(w.fn === undefined ? {} : { fn: w.fn }), ...(w.closed ? { closed: w.closed } : {}) },
  }));
  if (targets.length === 0) return [...(screens.length ? screens : [{ name: 'index', path: '/', click: [], fromFile: false }]), ...cards];
  const own = [...screens, ...cards];
  const out: PlannedShot[] = [];
  for (const t of targets) {
    let shot: PlannedShot | undefined;
    if (t.startsWith('/')) shot = { name: pathSlug(t), path: t, click: [], fromFile: false };
    else {
      shot = own.find((s) => s.name === t);
      if (!shot)
        throw new CliError(
          own.length
            ? `В preview.ts нет снимка ${t}. Есть: ${own.map((s) => s.name).join(', ')}`
            : `В preview.ts нет снимков с именами, а ${t} не адрес. Снимите адрес, например: npx pachca-app preview --shots /`,
          EXIT.usage,
        );
    }
    if (out.some((s) => s.name === shot.name && s.path === shot.path && s.fromFile === shot.fromFile)) continue;
    let name = shot.name;
    for (let i = 2; out.some((s) => s.name === name); i++) name = `${shot.name.slice(0, 38)}-${i}`;
    out.push(shot.fromFile && name !== shot.name ? { ...shot, name, source: shot.name } : { ...shot, name });
  }
  return out;
}

/* ---------------- События заглушки Пачки ---------------- */

type Read = { problem?: Problem; note?: string; unanswered?: { name: string; kind: Unanswered['kind'] } };

/** Событие заглушки (`window.__pachcaPreview.events`, тип `PreviewEvent` из bridge.ts) → проблема отчёта, заметка или вызов без примера. */
export function readEvent(raw: unknown): Read {
  if (!raw || typeof raw !== 'object' || typeof (raw as { kind?: unknown }).kind !== 'string') return {};
  const e = raw as PreviewEvent;
  switch (e.kind) {
    case 'missing':
      return { problem: { kind: 'missing', name: e.name, args: e.args ?? {} } };
    case 'sample':
      return { problem: { kind: 'sample', name: e.name, message: e.message } };
    case 'refused':
      return { problem: { kind: 'refused', name: e.name, code: e.code } };
    case 'csp':
      return { problem: { kind: 'csp', directive: e.directive, blocked: e.blocked } };
    case 'audience':
      return { note: audienceNote(e.name, e.audiences, e.actor, false) };
    case 'unanswered':
      return { unanswered: { name: e.name, kind: e.fn } };
    case 'optimistic':
      return { note: e.message };
    case 'link':
      return { note: `ссылка ${e.href}: в Пачке её открыло бы окно Пачки` };
    case 'popup':
      return { note: `во фрейме Пачки новое окно не откроется: ${e.href}` };
    case 'download':
      return { note: `скачивание ${e.filename ?? e.url ?? 'файла'}: в Пачке файл сохранит Пачка, снимок только отмечает его` };
    case 'error':
      // В снимках ошибки страницы приходят из браузера со стеком: копия заглушки не нужна
      return {};
    default: {
      const message = (raw as { message?: unknown }).message;
      return typeof message === 'string' && message ? { note: message } : {};
    }
  }
}

/* ---------------- Ошибки страницы ---------------- */

/** Отказ функции (FunctionError, UploadError) приложение получает по задумке примера: это не ошибка вёрстки. */
const EXPECTED = /^(FunctionError|UploadError)\b/;

/** Нарушение CSP из журнала браузера: директива и адрес. Нужен, только если заглушка не прислала своё событие. */
export function cspFromLog(message: string): Problem | undefined {
  if (!/Content Security Policy/i.test(message)) return undefined;
  const directive = /directive:?\s*["']([a-z-]+)/i.exec(message)?.[1] ?? '';
  const blocked = /'((?:https?|wss?|data|blob):[^']*)'/i.exec(message)?.[1] ?? (/inline|eval/i.test(message) ? 'inline' : '');
  return { kind: 'csp', directive, blocked };
}

/** Начало предупреждений набора компонентов в консоли: компонент стоит не на своём месте или получил свойство, которого не поймёт. */
const UI_WARNING = '@pachca/app-react/ui: ';

/**
 * Ошибки страницы без отказов функций (их показывают события заглушки) и без нарушений CSP (отдельно в `csp`). Предупреждения
 * компонентов это замечания `notes`: экран работает, но собран не по правилам, и код выхода они не меняют. Прочие console.warn не в отчёте.
 */
function pageProblems(events: readonly PageEvent[], at: (stack: readonly Frame[]) => string | undefined): { console: Problem[]; csp: Problem[]; notes: string[] } {
  const out: Problem[] = [];
  const csp: Problem[] = [];
  const notes: string[] = [];
  const seen = new Set<string>();
  const add = (list: Problem[], p: Problem) => {
    const key = JSON.stringify(p);
    if (seen.has(key)) return;
    seen.add(key);
    list.push(p);
  };
  for (const e of events) {
    if (e.kind === 'crash') {
      add(out, { kind: 'console', message: 'вкладка браузера упала' });
      continue;
    }
    if (e.kind === 'warning') {
      const note = e.message.startsWith(UI_WARNING) ? e.message.slice(UI_WARNING.length) : undefined;
      if (note && !notes.includes(note)) notes.push(note);
      continue;
    }
    if (e.kind !== 'log' && (EXPECTED.test(e.className ?? '') || EXPECTED.test(e.message.replace(/^Uncaught (\(in promise\) )?/, '')))) continue;
    const violation = e.kind === 'log' ? cspFromLog(e.message) : undefined;
    if (violation) {
      add(csp, violation);
      continue;
    }
    const where = at(e.stack);
    add(out, where ? { kind: 'console', message: e.message, at: where } : { kind: 'console', message: e.message });
  }
  return { console: out, csp, notes };
}

/* ---------------- Снимки ---------------- */

export interface ShootOptions {
  /** `http://127.0.0.1:<порт>` сервера просмотра. */
  origin: string;
  shots: readonly PlannedShot[];
  views: readonly View[];
  tall?: boolean;
  /** Переменные окружения для поиска браузера (PACHCA_APP_BROWSER, PLAYWRIGHT_BROWSERS_PATH, PATH, HOME). */
  env?: Record<string, string | undefined>;
  /** Скрытые карты исходников сборки экранов: стеки ошибок ведут в `src/…`. */
  sourceMaps?: SourceMaps;
  /** Готовый браузер (тесты). Без него берётся первый подходящий на компьютере, и `shoot` закрывает его сам. */
  shooter?: Shooter;
  concurrency?: number;
  /** Ожидание экрана: по умолчанию 5 с и тишина DOM 150 мс. */
  settleMs?: number;
}

export interface ViewShot extends ViewReport {
  /** PNG, если снимок получился. */
  png?: Buffer;
}

export interface ShootResult {
  browser: string;
  shots: (Omit<ShotReport, 'views'> & { views: ViewShot[] })[];
  unanswered: Unanswered[];
}

interface Job {
  shot: PlannedShot;
  view: View;
  index: number;
}

/**
 * Каждый снимок в каждом виде, в своём контексте браузера (localStorage и cookie не переходят), до трёх сразу.
 * Порядок результата постоянный: снимки как в файле, виды как в `ALL_VIEWS`.
 * Браузера нет: `NoBrowserError` (код 1). Касание не включилось: `CliError` с кодом 1.
 */
export async function shoot(o: ShootOptions): Promise<ShootResult> {
  const views = ALL_VIEWS.filter((v) => o.views.includes(v));
  // У экрана свои виды, у виджета свои: снимок в чужом виде пропускается
  const jobs: Job[] = o.shots.flatMap((shot) => views.filter((view) => isWidgetView(view) === !!shot.widget).map((view) => ({ shot, view, index: 0 })));
  if (!jobs.length) throw new CliError('--view: экраны снимают в видах экранов, а виджеты в видах widget и widget-narrow', EXIT.usage);
  jobs.forEach((j, i) => (j.index = i));
  const shooter = o.shooter ?? (await openShooter(o.env ?? process.env));
  if (!o.shooter) {
    try {
      await framesCheck(shooter);
    } catch (e) {
      await shooter.close();
      throw e;
    }
  }
  const at = stackMapper(o.sourceMaps);
  const results: { view: ViewShot; unanswered: Read['unanswered'][] }[] = new Array(jobs.length);
  let fatal: unknown;
  let next = 0;
  try {
    const worker = async () => {
      while (fatal === undefined && next < jobs.length) {
        const job = jobs[next++]!;
        try {
          results[job.index] = await shootView(shooter, job, o, at);
        } catch (e) {
          fatal ??= e;
        }
      }
    };
    await Promise.all(Array.from({ length: Math.max(1, Math.min(o.concurrency ?? CONCURRENCY, jobs.length)) }, worker));
  } finally {
    if (!o.shooter) await shooter.close();
  }
  if (fatal !== undefined) throw fatal;

  const unanswered: Unanswered[] = [];
  const shots: ShootResult['shots'] = o.shots.map((shot) => ({ name: shot.name, path: shot.path, click: [...shot.click], ...(shot.audiences ? { audiences: [...shot.audiences] } : {}), views: [] }));
  jobs.forEach((job, i) => {
    const r = results[i]!;
    for (const a of r.unanswered) {
      if (!a) continue;
      let u = unanswered.find((x) => x.name === a.name);
      if (!u) unanswered.push((u = { ...a, shots: [] }));
      if (!u.shots.includes(job.shot.name)) u.shots.push(job.shot.name);
    }
    shots[o.shots.indexOf(job.shot)]!.views.push(r.view);
  });
  // Снимок, у которого в этом запуске нет своих видов, в отчёт не идёт
  return { browser: shooter.browser, shots: shots.filter((s) => s.views.length > 0), unanswered };
}

// Два кадра подряд за 3 с: браузер рисует. Без кадров экран снимается до отрисовки, а анимации и requestAnimationFrame стоят
const FRAME_CHECK =
  'new Promise((done) => { requestAnimationFrame(() => requestAnimationFrame(() => done(true))); setTimeout(() => done(false), 3000); })';

/** Браузер, который не рисует кадры (полный Chrome на Linux без видеокарты), даёт неготовые снимки: лучше сказать сразу. */
async function framesCheck(shooter: Shooter): Promise<void> {
  const page = await shooter.open({ width: 350, height: 720, scale: 1, touch: false, theme: 'light' });
  try {
    const drawn = await page.evaluate<boolean>(FRAME_CHECK, 5000).catch(() => false);
    if (!drawn)
      throw new CliError(
        `браузер не рисует кадры: ${shooter.browser}. Так ведёт себя полный Chrome на Linux без видеокарты, снимки в нём выходят до отрисовки экрана. Поставьте браузер только для снимков:\n  npx -y playwright@${PLAYWRIGHT_VERSION} install chromium-headless-shell`,
        EXIT.error,
      );
  } finally {
    await page.close();
  }
}

/** Сайдбар и окно это Пачка на компьютере: её кнопка с иконкой приложения поверх угла. В мобильном приложении её нет. */
function shotUrl(origin: string, shot: PlannedShot, theme: string, desktop: boolean): string {
  const base = origin.replace(/\/+$/, '');
  if (shot.widget) return `${base}/_pachca/widget/${encodeURIComponent(shot.source ?? shot.name)}?theme=${theme}`;
  const query = `theme=${theme}${desktop ? `&controls=${controlsParam(DESKTOP_CONTROLS)}` : ''}`;
  return shot.fromFile
    ? `${base}/_pachca/shot/${encodeURIComponent(shot.source ?? shot.name)}?${query}`
    : `${base}/_pachca/shot/?to=${encodeURIComponent(shot.path)}&${query}`;
}

/** Чего ждёт экран, словами для отчёта. Пусто: экран готов. */
function waiting(probe: Probe | undefined, loaded: boolean, inflight: number): string | undefined {
  if (!probe) return 'страница не отвечает';
  if (!probe.ready || probe.started === false) return 'приложение ещё не нарисовало экран';
  if (!probe.idle) return 'ответ функции ещё в пути';
  if (inflight > 0) return 'файл или запрос ещё загружается';
  if (!probe.images) return 'картинка ещё загружается';
  if (!probe.fonts) return 'шрифт ещё загружается';
  if (!loaded) return 'на экране загрузка';
  if (probe.motion === false) return 'анимация ещё идёт';
  if (!probe.quiet) return 'экран перерисовывается без остановки (таймеру хватает раза в секунду, движение отдайте CSS)';
  return undefined;
}

async function settle(page: ShooterPage, capMs: number): Promise<string | undefined> {
  const started = Date.now();
  for (;;) {
    if (page.events().some((e) => e.kind === 'crash')) return undefined;
    let probe: Probe | undefined;
    try {
      probe = await page.evaluate<Probe>(probeExpression(QUIET_MS), 2000);
    } catch {
      probe = undefined;
    }
    // Загрузка, которая держится секунду при молчащем DOM и без ответов в пути, так и останется: экран готов как есть
    const loaded = probe?.loading !== true || (probe.quietFor ?? 0) >= LOADING_QUIET_MS;
    const why = waiting(probe, loaded, page.inflight());
    if (!why) return undefined;
    const spent = Date.now() - started;
    if (spent >= capMs) return why;
    await new Promise((r) => setTimeout(r, Math.min(50, capMs - spent)));
  }
}

async function shootView(
  shooter: Shooter,
  job: Job,
  o: ShootOptions,
  at: ReturnType<typeof stackMapper>,
): Promise<{ view: ViewShot; unanswered: Read['unanswered'][] }> {
  const card = job.shot.widget;
  const spec = isWidgetView(job.view) ? { ...WIDGET_VIEWS[job.view], height: card?.height ?? 0 } : VIEWS[job.view];
  const margin = card ? WIDGET_MARGIN * 2 : 0;
  // PACHCA_PREVIEW_SETTLE_MS продлевает ожидание на занятой машине, например когда тесты снимают несколько примеров сразу
  const cap = o.settleMs ?? (Number(process.env.PACHCA_PREVIEW_SETTLE_MS) || SETTLE_MS);
  const view: ViewShot = {
    view: job.view,
    file: `${PREVIEW_DIR}/${job.shot.name}.${job.view}.png`,
    width: spec.width,
    height: spec.height,
    scale: spec.scale,
    touch: spec.touch,
    theme: spec.theme,
    scrollBelow: 0,
    problems: [],
    notes: [],
  };
  let page: ShooterPage;
  try {
    page = await shooter.open({ width: spec.width + margin, height: spec.height + margin, scale: spec.scale, touch: spec.touch, theme: spec.theme });
  } catch (e) {
    throw new CliError(`браузер не открыл вкладку для снимка: ${e instanceof Error ? e.message : String(e)}`, EXIT.error);
  }
  const steps: Problem[] = [];
  const layout: Problem[] = [];
  let unsettled: string | undefined;
  const wait = async () => {
    unsettled = (await settle(page, cap)) ?? unsettled;
  };
  try {
    try {
      await page.navigate(shotUrl(o.origin, job.shot, spec.theme, !spec.touch));
      await wait();
      if (spec.touch && !(await page.evaluate<boolean>(TOUCH_EXPRESSION))) {
        throw new CliError(`касание в этом браузере не включилось: ${shooter.browser}`, EXIT.error);
      }
      for (const [i, label] of job.shot.click.entries()) {
        // Кнопку ждём, как Playwright: на занятой машине экран дорисовывается после того, как DOM на миг замолчал
        let target = await page.evaluate<Target>(targetExpression(label));
        for (const started = Date.now(); 'candidates' in target && Date.now() - started < cap; ) {
          await new Promise((r) => setTimeout(r, 100));
          await wait();
          target = await page.evaluate<Target>(targetExpression(label));
        }
        if ('candidates' in target) {
          steps.push({ kind: 'click', step: i + 1, label, candidates: target.candidates });
          break;
        }
        await page.click(target.x, target.y);
        await wait();
      }
      let m = await page.evaluate<Measured>(measureExpression());
      if (!card && o.tall && m.below > 0) {
        const height = Math.min(TALL_CAP, spec.height + m.below);
        if (height > spec.height) {
          await page.resize(height);
          view.height = height;
          await wait();
          m = await page.evaluate<Measured>(measureExpression());
        }
      }
      // Отчёт описывает то, что на снимке: замер после снимка совпадает с замером до него. Иначе экран менялся,
      // например на занятой машине Linux страница дорисовалась к кадру снимка, и снимок повторяется на готовом экране
      for (const started = Date.now(); ; ) {
        view.png = await page.screenshot();
        const after = await page.evaluate<Measured>(measureExpression());
        // Кадр снимка мог запустить появление меню, которое до него ждало кадра: тогда на снимке оно полупрозрачное
        const moving = await page.evaluate<Probe>(probeExpression(QUIET_MS), 2000).then((p) => p.motion === false, () => false);
        if (JSON.stringify(after) === JSON.stringify(m) && !moving) break;
        m = after;
        if (Date.now() - started >= cap) {
          unsettled = moving ? 'анимация ещё идёт' : 'вёрстка меняется от кадра к кадру';
          break;
        }
        await wait();
        m = await page.evaluate<Measured>(measureExpression());
      }
      layout.push(...m.problems);
      if (card?.closed) view.notes.push(audienceNote(card.fn ?? job.shot.name, card.closed.audiences, card.closed.actor, true));
      else if (card) {
        const w = await page.evaluate<MeasuredWidget>(MEASURE_WIDGET_EXPRESSION);
        layout.push(...w.problems);
        for (const t of w.clamped) view.notes.push(`обрезано по числу строк: «${t}»`);
        if (w.spare > 24) view.notes.push(`внизу пусто ${w.spare} px`);
      }
      view.scrollBelow = m.below;
      for (const s of m.scrollers) view.notes.push(`по ширине прокручивается ${s}`);
      for (const t of m.ellipsis) view.notes.push(`обрезано: «${t}»`);
      if (m.below > 0) view.notes.push(`ниже в прокрутке ещё ${m.below} px`);
      if (m.shifted)
        view.notes.push(
          `экран начинается на ${m.shifted.px} px ниже, под кнопкой Пачки в углу: первым стоит ${m.shifted.element}. Начните его строкой (Toolbar, Heading, вкладки, шапка карточки или календаря) или пометьте свою первую строку data-pachca-row, она останется наверху и отступит от кнопки`,
        );
    } catch (e) {
      if (e instanceof CliError) throw e;
      // Упавшая вкладка уже названа ошибкой страницы
      if (!page.events().some((x) => x.kind === 'crash')) steps.push({ kind: 'console', message: `снимок не получился: ${e instanceof Error ? e.message : String(e)}` });
    }
    const raw = await page.evaluate<unknown[]>(EVENTS_EXPRESSION).catch(() => []);
    const reads = (Array.isArray(raw) ? raw : []).map(readEvent);
    const fromPage = pageProblems(page.events(), at);
    const fromBridge = reads.flatMap((r) => (r.problem ? [r.problem] : []));
    view.problems.push(
      ...fromPage.console,
      ...fromBridge,
      // Нарушение CSP заглушка присылает с директивой и адресом. Журнал браузера только на случай, если её событий нет
      ...(fromBridge.some((p) => p.kind === 'csp') ? [] : fromPage.csp),
      ...steps,
      ...layout,
      ...(unsettled ? [{ kind: 'unsettled' as const, ms: cap, why: unsettled }] : []),
    );
    for (const note of [...reads.map((r) => r.note), ...fromPage.notes]) if (note && !view.notes.includes(note)) view.notes.push(note);
    return { view, unanswered: reads.map((r) => r.unanswered) };
  } finally {
    await page.close();
  }
}

/* ---------------- Отчёт ---------------- */

export interface ReportOptions {
  sdk: string;
  mode: string;
  /** Название приложения из `<title>` для заголовка отчёта. */
  title: string;
  hasPreview: boolean;
}

/** Отчёт JSON, его текст и снимки для `writePreviewDir`. Код выхода: 3, если `report.problems` больше нуля. */
export function previewFiles(result: ShootResult, o: ReportOptions): PreviewFiles {
  const images = new Map<string, Buffer>();
  const shots: ShotReport[] = result.shots.map((s) => ({
    name: s.name,
    path: s.path,
    click: s.click,
    ...(s.audiences ? { audiences: [...s.audiences] } : {}),
    views: s.views.map(({ png, ...v }) => {
      if (png) images.set(v.file, png);
      return v;
    }),
  }));
  const report: PreviewReport = {
    version: 1,
    sdk: o.sdk,
    browser: result.browser,
    mode: o.mode,
    shots,
    unanswered: result.unanswered,
    problems: countProblems(shots),
  };
  return { report, text: reportText(report, { title: o.title, hasPreview: o.hasPreview }), images };
}

/** Подробность шага «снимки»: «24 снимка, Google Chrome 143». */
export function shotsDetail(result: ShootResult): string {
  const n = result.shots.reduce((k, s) => k + s.views.length, 0);
  return `${plural(n, 'снимок', 'снимка', 'снимков')}, ${result.browser}`;
}
