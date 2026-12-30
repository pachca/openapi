import { realpathSync } from 'node:fs';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { SourceMap } from 'node:module';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { plural } from '../cli/text.js';
import type { SpaceColorValue } from './space-color.js';
import type { Frame } from './cdp.js';
import type { View } from './views.js';

/** Папка снимков в папке приложения: только *.png, report.txt и report.json, каждый запуск `--shots` заново. */
export const PREVIEW_DIR = '.preview';

export type Problem =
  | { kind: 'overflow' | 'clipped'; px: number; element: string; text?: string }
  | { kind: 'covered'; element: string; text?: string }
  | { kind: 'tall'; px: number; need: number; shown: number; total: number; element: string; text?: string }
  | { kind: 'console'; message: string; at?: string }
  | { kind: 'missing'; name: string; args: unknown }
  | { kind: 'sample'; name: string; message: string }
  | { kind: 'refused'; name: string; code: 'unknown_function' | 'method_not_allowed' }
  | { kind: 'click'; step: number; label: string; candidates: string[] }
  | { kind: 'csp'; directive: string; blocked: string }
  | { kind: 'unsettled'; ms: number; why: string };

export interface ViewReport {
  view: View;
  /** Путь от папки приложения: `.preview/calendar.phone.png`. */
  file: string;
  /** CSS px окна (с `--tall` высота больше), у виджета размер карточки. */
  width: number;
  height: number;
  scale: number;
  touch: boolean;
  theme: 'light' | 'dark';
  scrollBelow: number;
  problems: Problem[];
  notes: string[];
}

export interface ShotReport {
  name: string;
  path: string;
  click: string[];
  /** Аудитории сотрудника снимка из preview.ts: пустой список, когда он вне аудиторий */
  audiences?: string[];
  views: ViewReport[];
}

export interface Unanswered {
  name: string;
  kind: 'mutation' | 'action' | 'job';
  shots: string[];
}

/** Цвет пространства из `--space-color` тремя числами (оттенок, насыщенность, светлота). */
export type SpaceColor = SpaceColorValue;

export interface PreviewReport {
  version: 1;
  sdk: string;
  browser: string;
  mode: string;
  /** Цвет пространства, в котором сделаны снимки. Без `--space-color` поля нет и снимки в стандартных цветах. */
  spaceColor?: SpaceColor;
  shots: ShotReport[];
  unanswered: Unanswered[];
  problems: number;
}

/* ---------------- Строки отчёта ---------------- */

const LABELS: Record<Problem['kind'], string> = {
  overflow: 'шире экрана',
  clipped: 'за краем экрана',
  tall: 'виджет не поместился',
  covered: 'под кнопкой Пачки',
  console: 'ошибки на странице',
  missing: 'нет примера',
  sample: 'ошибки в примерах',
  refused: 'отклонённые вызовы',
  click: 'шаги',
  csp: 'закрытые адреса',
  unsettled: 'экран не дождались',
};

const quoted = (text: string | undefined) => (text ? ` «${text}»` : '');

/** Одна строка проблемы после `✖`. `width` это ширина вида в CSS px. */
export function problemLine(p: Problem, width: number): string {
  switch (p.kind) {
    case 'overflow':
      return `шире экрана на ${p.px} px: ${p.element}${quoted(p.text)} до ${width + p.px} px из ${width}`;
    case 'clipped':
      return `за краем экрана ${p.px} px, прокрутки нет: ${p.element}${quoted(p.text)}`;
    case 'tall':
      return `виджет не поместился на ${p.px} px: целиком видно ${p.shown} из ${plural(p.total, 'блока', 'блоков', 'блоков')}, дальше обрезан ${p.element}${quoted(p.text)}. ${p.need <= 900 ? `Отправляйте с height: ${p.need} или уберите лишнее` : 'Больше 900 высоты не бывает, уберите лишнее'}`;
    case 'covered':
      return `под кнопкой Пачки в правом верхнем углу: ${p.element}${quoted(p.text)}. Оставьте угол свободным, размеры в --pachca-controls-*`;
    case 'console':
      return `ошибка на странице: ${p.message}${p.at ? ` ${p.at}` : ''}`;
    case 'missing':
      return `нет примера: ${p.name} ${JSON.stringify(p.args ?? {})}`;
    case 'sample':
      return `ошибка в примере ${p.name}: ${p.message}`;
    case 'refused':
      return p.code === 'unknown_function'
        ? `вызов ${p.name} отклонён: такой функции в приложении нет`
        : `вызов ${p.name} отклонён: функция другого вида (query, mutation, action или job)`;
    case 'click':
      return p.candidates.length
        ? `шаг ${p.step}: нет кнопки «${p.label}». На экране: ${p.candidates.map((c) => `«${c}»`).join(', ')}`
        : `шаг ${p.step}: нет кнопки «${p.label}», на экране нет кнопок и ссылок`;
    case 'csp':
      return `${p.blocked} закрыт и в Пачке (${p.directive}): хосты экранов перечисляют в browser.ts`;
    case 'unsettled':
      return `экран не успокоился за ${Math.round(p.ms / 100) / 10} с, ${p.why}: снимок сделан как есть`;
  }
}

/**
 * Снимок как у сотрудника вне аудитории: функция с `audiences`, в которых его нет. Пачка отказывает такому вызову
 * `platform_not_in_audience`, а вместо виджета в чате показывает заглушку. Это замечание, а не проблема: так и задумано.
 */
export function audienceNote(name: string, audiences: readonly string[], actor: readonly string[], widget: boolean): string {
  const who = `у сотрудника снимка ${actor.length ? `аудитории ${actor.join(', ')}` : 'аудиторий нет'}`;
  return widget
    ? `снимок как у сотрудника вне аудитории: виджет ${name} открыт аудиториям ${audiences.join(', ')}, ${who}, в чате на месте виджета заглушка`
    : `снимок как у сотрудника вне аудитории: ${name} открыта аудиториям ${audiences.join(', ')}, ${who}, вызов отклонён platform_not_in_audience`;
}

/** «в цвете пространства 155,0.15,0.56 (оттенок, насыщенность, светлота)» для отчёта и терминала. */
export const spaceText = (s: SpaceColor) => `в цвете пространства ${s.hue},${s.chroma},${s.lightness} (оттенок, насыщенность, светлота)`;

function unansweredLine(u: Unanswered): string {
  const what = u.kind === 'job' ? 'задание сразу выполнено, result null' : 'ответ undefined';
  return `без примера, ${what}: ${u.name}${u.shots.length ? ` (снимки ${u.shots.join(', ')})` : ''}`;
}

export interface TextOptions {
  /** Название приложения из `<title>`. */
  title: string;
  /** Есть ли preview.ts у приложения. */
  hasPreview: boolean;
}

/** report.txt и stdout: заголовок, файл за файлом с проблемами и заметками, вызовы без примеров, итог с кодом. */
export function reportText(report: PreviewReport, o: TextOptions): string {
  const views = report.shots.reduce((n, s) => Math.max(n, s.views.length), 0);
  // У экранов и виджетов видов бывает разное число
  const same = report.shots.every((s) => s.views.length === views);
  const total = report.shots.reduce((n, s) => n + s.views.length, 0);
  const lines = [
    `◆ preview --shots: ${o.title}, режим ${report.mode}, ${report.browser}, ${plural(report.shots.length, 'снимок', 'снимка', 'снимков')}${same ? ` × ${plural(views, 'вид', 'вида', 'видов')}` : ''}`,
    ...(report.spaceColor ? [`  Снимки ${spaceText(report.spaceColor)}.`] : []),
    '  Функции не выполнялись: ответы из preview.ts.',
  ];
  if (!o.hasPreview) lines.push('! preview.ts нет: экраны без примеров ответов, пример в AGENTS.md («Проверка и отладка»)');
  // Аудитории в строке снимка, когда хоть один снимок смотрит сотрудник из аудитории: так видно, чьими глазами снят экран
  const byAudience = report.shots.some((s) => s.audiences?.length);
  for (const shot of report.shots)
    for (const v of shot.views) {
      lines.push(byAudience && shot.audiences ? `${v.file} · ${shot.audiences.length ? `аудитории: ${shot.audiences.join(", ")}` : "вне аудиторий"}` : v.file);
      for (const p of v.problems) lines.push(`  ✖ ${problemLine(p, v.width)}`);
      for (const n of v.notes) lines.push(`  ! ${n}`);
    }
  for (const u of report.unanswered) lines.push(`! ${unansweredLine(u)}`);
  const counts = new Map<Problem['kind'], number>();
  for (const s of report.shots) for (const v of s.views) for (const p of v.problems) counts.set(p.kind, (counts.get(p.kind) ?? 0) + 1);
  const byKind = (Object.keys(LABELS) as Problem['kind'][])
    .filter((k) => counts.has(k))
    .map((k) => `${LABELS[k]} ${counts.get(k)}`)
    .join(', ');
  const code = report.problems > 0 ? 3 : 0;
  lines.push(`Снимков ${total} в ${PREVIEW_DIR}, ${report.problems ? `проблем ${report.problems}: ${byKind}` : 'проблем нет'}. Код ${code}`);
  return `${lines.join('\n')}\n`;
}

/** Снимки с `--space-color`: поле `spaceColor` в отчёте сразу за `mode` и строка о цвете в заголовке текста. */
export function inSpace(files: PreviewFiles, spaceColor: SpaceColor, o: TextOptions): PreviewFiles {
  const { version, sdk, browser, mode, ...rest } = files.report;
  const report: PreviewReport = { version, sdk, browser, mode, spaceColor, ...rest };
  return { ...files, report, text: reportText(report, o) };
}

export function countProblems(shots: readonly ShotReport[]): number {
  return shots.reduce((n, s) => n + s.views.reduce((m, v) => m + v.problems.length, 0), 0);
}

/* ---------------- Файлы ---------------- */

export interface PreviewFiles {
  report: PreviewReport;
  text: string;
  /** Путь из `ViewReport.file` → PNG. Вид без снимка (сбой вкладки) в этом списке отсутствует. */
  images: ReadonlyMap<string, Buffer>;
}

/** Стирает `.preview` и пишет снимки, report.txt и report.json. Других файлов там не бывает. */
export async function writePreviewDir(appDir: string, files: PreviewFiles): Promise<string> {
  const dir = join(appDir, PREVIEW_DIR);
  await rm(dir, { recursive: true, force: true, maxRetries: 3 });
  await mkdir(dir, { recursive: true });
  for (const [file, png] of files.images) await writeFile(join(appDir, file), png);
  await writeFile(join(dir, 'report.txt'), files.text);
  await writeFile(join(dir, 'report.json'), `${JSON.stringify(files.report, null, 2)}\n`);
  return dir;
}

/* ---------------- Стек по скрытым картам исходников ---------------- */

/** Карты исходников сборки экранов: путь в собранной папке (`assets/index-abc.js.map`) → JSON карты. */
export interface SourceMaps {
  /** Папка приложения: пути исходников даются от неё. */
  appDir: string;
  /** Папка сборки экранов, от которой ключи `maps` (`_generated/preview/static`). */
  staticDir: string;
  maps: ReadonlyMap<string, string | Buffer>;
}

/**
 * Первая строка стека, которая ведёт в код приложения: `src/screens/Calendar.tsx:31:18`.
 * Строки из node_modules и вне папки приложения пропускаются. Без карты или без такой строки `undefined`.
 */
export function stackMapper(source: SourceMaps | undefined): (stack: readonly Frame[]) => string | undefined {
  if (!source) return () => undefined;
  const keys = new Map<string, string | Buffer>();
  for (const [k, v] of source.maps) keys.set(k.replace(/\\/g, '/').replace(/^\/+/, ''), v);
  const inside = appPath(source.appDir);
  const parsed = new Map<string, SourceMap | null>();
  const mapFor = (key: string) => {
    if (!parsed.has(key)) {
      const raw = keys.get(key);
      let map: SourceMap | null = null;
      if (raw !== undefined)
        try {
          map = new SourceMap(JSON.parse(raw.toString()));
        } catch {
          map = null;
        }
      parsed.set(key, map);
    }
    return parsed.get(key) ?? null;
  };
  return (stack) => {
    for (const f of stack) {
      let path: string;
      try {
        path = decodeURIComponent(new URL(f.url).pathname).replace(/^\/+/, '');
      } catch {
        continue;
      }
      const key = `${path}.map`;
      const map = mapFor(key);
      if (!map) continue;
      const entry = map.findEntry(f.line - 1, f.column - 1) as { originalSource?: string; originalLine?: number; originalColumn?: number };
      // Виртуальные модули сборщика («\0vite/…») не файлы приложения
      if (!entry.originalSource || entry.originalSource.includes('\0') || entry.originalLine === undefined) continue;
      const original = entry.originalSource.startsWith('file:') ? fileURLToPath(entry.originalSource) : entry.originalSource;
      const abs = isAbsolute(original) ? original : resolve(dirname(join(source.staticDir, key)), original);
      const rel = inside(abs);
      if (!rel) continue;
      return `${rel}:${entry.originalLine + 1}:${(entry.originalColumn ?? 0) + 1}`;
    }
    return undefined;
  };
}

function real(path: string): string {
  try {
    return realpathSync(path);
  } catch {
    return path;
  }
}

/** Путь от папки приложения, если файл в ней, не в node_modules и не в _generated. Сравнивает и настоящие пути (/var и /private/var на macOS). */
function appPath(appDir: string): (abs: string) => string | undefined {
  const roots = [...new Set([appDir, real(appDir)])];
  return (abs) => {
    for (const root of roots)
      for (const file of new Set([abs, real(abs)])) {
        const rel = relative(root, file);
        if (!rel || rel.startsWith('..') || isAbsolute(rel)) continue;
        const parts = rel.split(sep);
        return parts.includes('node_modules') || parts[0] === '_generated' ? undefined : parts.join('/');
      }
    return undefined;
  };
}
