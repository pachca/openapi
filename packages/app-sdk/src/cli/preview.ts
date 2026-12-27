// `npx pachca-app preview`: экраны на этом компьютере с ответами из preview.ts. Сборка проверяет контракты из apps.ts, функции не выполняются.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import { check, SDK_VERSION } from '../build/index.js';
import type { PreviewEvent } from '../preview/bridge.js';
import { inSpace, PREVIEW_DIR, spaceText, writePreviewDir } from '../preview/report.js';
import { PortBusyError, previewServer } from '../preview/server.js';
import { selectShots, shoot, previewFiles, shotsDetail, SHOT_NAME } from '../preview/shots.js';
import { pathError, PATH_MAX, previewBuild, type PreviewSite } from '../preview/site.js';
import { ALL_VIEWS, parseViews } from '../preview/views.js';
import { CliError, colors, EXIT, step, type Io } from './io.js';
import { resolveApi } from './api.js';
import { contractLoader } from './contracts.js';
import { exclusive } from './state.js';
import { parseSpaceColor, spaceColorCss, type SpaceColorValue } from '../preview/space-color.js';

export interface PreviewOptions {
  profile?: string;
  mode: string;
  /** Имена снимков из preview.ts и адреса с `/`, только с `--shots`. */
  targets: readonly string[];
  shots: boolean;
  views?: readonly string[];
  tall: boolean;
  port?: string;
  /** Цвет пространства `оттенок,насыщенность,светлота`, три числа как в настройках пространства. Экраны в нём такие, как их покажет Пачка. */
  spaceColor?: string;
}

/** Первые порты сервера: стенд обычно на 4178, второй просмотр рядом встаёт на следующий. */
const PORTS = Array.from({ length: 11 }, (_, i) => 4178 + i);
const FRAMES = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'];

const usage = (text: string) => new CliError(text, EXIT.usage);

/** Цвет из `--space-color` и стиль с ним, как его пишет sdk.js Пачки. */
interface Space {
  color: SpaceColorValue;
  css: string;
}

export const SPACE_COLOR_ERROR =
  '--space-color: три числа через запятую (оттенок, насыщенность, светлота), как в настройках пространства, например 155,0.15,0.56. ' +
  'Оттенок от 0 до 360, насыщенность и светлота от 0 до 1';

/** Цвет пространства из значения `--space-color`. Без флага `undefined`, неверное значение даёт ошибку с кодом 2. */
export function spaceColor(value: string | undefined): Space | undefined {
  if (value === undefined) return undefined;
  const color = /^[\s\d.,]*$/.test(value) ? parseSpaceColor(value) : null;
  if (!color || color.hue > 360 || color.chroma > 1 || color.lightness > 1) throw usage(SPACE_COLOR_ERROR);
  return { color, css: spaceColorCss(color) };
}

/** Флаги до сборки: всё, что можно проверить без preview.ts. */
function validate(o: PreviewOptions): { views: ReturnType<typeof parseViews>['views']; port?: number } {
  if (!o.shots) {
    if (o.targets.length) throw usage(`preview ${o.targets[0]}: снимок или адрес выбирают только для снимков, npx pachca-app preview --shots ${o.targets[0]}`);
    if (o.views?.length) throw usage('--view работает только со снимками: npx pachca-app preview --shots --view …');
    if (o.tall) throw usage('--tall работает только со снимками: npx pachca-app preview --shots --tall');
  } else if (o.port !== undefined) {
    throw usage('--port только для экранов в браузере: снимки берут свободный порт сами');
  }
  const { views, unknown } = parseViews(o.views);
  if (unknown.length) throw usage(`--view: нет вида ${unknown.join(', ')}. Есть ${ALL_VIEWS.join(', ')} и all`);
  let port: number | undefined;
  if (o.port !== undefined) {
    port = /^\d{1,5}$/.test(o.port) ? Number(o.port) : NaN;
    if (!(port >= 1 && port <= 65535)) throw usage('--port: число от 1 до 65535');
  }
  for (const t of o.targets) {
    if (t.startsWith('/')) {
      if (t.length > PATH_MAX) throw usage(`${t.slice(0, 40)}…: адрес экрана длиннее ${PATH_MAX} знаков`);
      const why = pathError(t);
      if (why) throw usage(`${t}: ${why}`);
    } else if (!SHOT_NAME.test(t)) {
      throw usage(`${t}: это не имя снимка из preview.ts (латиница в нижнем регистре, цифры и -) и не адрес экрана с /`);
    }
  }
  return { views, port };
}

/** Шаг с готовым текстом отказа: `short` у ошибки («нет браузера») вместо «ошибка». */
async function phase<T>(io: Io, label: string, fn: () => Promise<T>, detail: (r: T) => string): Promise<T> {
  const c = colors(io);
  const pad = label.padEnd(14);
  let i = 0;
  const timer = io.tty ? setInterval(() => io.err(`\r  ${c.cyan(FRAMES[i++ % FRAMES.length]!)} ${pad}`), 80) : undefined;
  const clear = io.tty ? '\r\x1b[2K' : '';
  const started = Date.now();
  try {
    const r = await fn();
    if (timer) clearInterval(timer);
    io.err(`${clear}  ${c.green('✔')} ${pad}${detail(r)} ${c.dim(`${((Date.now() - started) / 1000).toFixed(1)}s`)}\n`);
    return r;
  } catch (e) {
    if (timer) clearInterval(timer);
    const short = (e as { short?: unknown }).short;
    io.err(`${clear}  ${c.red('✖')} ${pad}${c.red(typeof short === 'string' ? short : 'ошибка')}\n`);
    throw e;
  }
}

/** Проверка (типы, в том числе preview.ts) и сборка просмотра. Ошибки проверки: код 3. */
async function buildSite(io: Io, mode: string, profile?: string): Promise<PreviewSite> {
  const c = colors(io);
  const warn = (text: string) => io.err(`  ${c.cyan('!')} ${text}\n`);
  const warnings: string[] = [];
  const checked = await step(
    io,
    'проверка',
    async (log) => {
      const r = await check(io.cwd, { mode, loadContract: contractLoader(io, () => resolveApi(io, { profile })).loadContract, log: (m) => void warnings.push(m), details: true });
      if (!r.ok) {
        for (const p of r.problems) log(p);
        throw new CliError('Проверка не прошла: исправьте ошибки выше и повторите', EXIT.check);
      }
      return r;
    },
    (r) => `функций ${Object.keys(r.app?.functions ?? {}).length}, режим ${mode}`,
  );
  for (const w of warnings.splice(0)) warn(w);
  const site = await step(
    io,
    'сборка',
    (log) => previewBuild(io.cwd, checked.app?.functions ?? {}, { mode, log: (m) => (warnings.push(m), log(m)) }),
    (s) => (s.hasPreview ? 'экраны и примеры preview.ts' : s.stub ? 'страница из public/' : 'экраны, preview.ts нет'),
  );
  for (const w of warnings) warn(w);
  return site;
}

const time = () => new Date().toLocaleTimeString('ru-RU', { hour12: false });

/** Строка терминала для события страницы: `✖` то, что в Пачке сломалось бы или чего нет в примерах, `!` заметка. */
export function eventLine(e: PreviewEvent): { problem: boolean; text: string } {
  switch (e.kind) {
    case 'missing':
      return { problem: true, text: `нет примера: ${e.name} ${JSON.stringify(e.args ?? {})}` };
    case 'sample':
      return { problem: true, text: `ошибка в примере ${e.name}: ${e.message}` };
    case 'refused':
      return { problem: true, text: e.code === 'unknown_function' ? `нет функции ${e.name}` : `${e.name} вызвана не тем методом` };
    case 'csp':
      return { problem: true, text: `закрыто CSP (${e.directive}): ${e.blocked}. Хосты фронта перечисляет browser.ts` };
    case 'error':
      return { problem: true, text: `ошибка на странице: ${e.message}` };
    case 'unanswered':
      return { problem: false, text: `без примера, ${e.fn === 'job' ? 'задание сразу выполнено, result null' : 'ответ undefined'}: ${e.name}` };
    case 'optimistic':
      return { problem: false, text: e.message };
    case 'link':
      return { problem: false, text: `ссылка ${e.href}: в Пачке её открыло бы окно Пачки, здесь открыта в новой вкладке` };
    case 'popup':
      return { problem: false, text: `во фрейме Пачки новое окно не откроется${e.href ? `: ${e.href}` : ''}` };
    case 'download':
      return { problem: false, text: `скачивание ${e.url ?? e.filename ?? ''}: в Пачке файл сохраняет Пачка после согласия сотрудника` };
    default:
      return { problem: false, text: JSON.stringify(e) };
  }
}

/** Открыть стенд в браузере: только в терминале, не в CI и не при BROWSER=none. Агент окна не получает. */
function openBrowser(io: Io, url: string): void {
  if (!io.tty || io.env.CI || io.env.BROWSER === 'none') return;
  const [cmd, args] =
    process.platform === 'darwin' ? ['open', [url]] : process.platform === 'win32' ? ['cmd', ['/c', 'start', '""', url]] : ['xdg-open', [url]];
  try {
    const child = spawn(cmd as string, args as string[], { detached: true, stdio: 'ignore', windowsVerbatimArguments: process.platform === 'win32' });
    child.on('error', () => {});
    child.unref();
  } catch {
    // нет программы открытия: адрес напечатан
  }
}

const stopSignal = () =>
  new Promise<void>((done) => {
    const stop = () => {
      process.off('SIGINT', stop);
      process.off('SIGTERM', stop);
      done();
    };
    process.once('SIGINT', stop);
    process.once('SIGTERM', stop);
  });

async function serveSite(io: Io, site: PreviewSite, port: number | undefined, space: Space | undefined): Promise<number> {
  const c = colors(io);
  const server = await previewServer(site, {
    mode: 'serve',
    spaceCss: space?.css,
    ports: port === undefined ? [...PORTS, 0] : [port],
    onEvent: (e) => {
      const line = eventLine(e);
      io.err(`  ${c.dim(time())}  ${line.problem ? c.red('✖') : c.cyan('!')} ${line.text}\n`);
    },
  }).catch((e: unknown) => {
    if (e instanceof PortBusyError) throw new CliError(`Порт ${port} занят: укажите другой --port или уберите флаг, просмотр найдёт свободный сам`, EXIT.error);
    throw e;
  });
  const o = server.origin;
  const stand = `${o}/_pachca/stand/`;
  const names = site.shots.map((s) => s.name);
  io.err(`  ${c.cyan('◆')} Экраны: ${c.bold(stand)}   ${c.dim('(Ctrl+C остановит)')}\n`);
  if (space) io.err(`    Экраны ${spaceText(space.color)}.\n`);
  // Через /_pachca/shot/?to= адрес стирает снимок, выбранный раньше на стенде: приложение целиком с общими ответами
  io.err(`    Приложение целиком: ${o}/_pachca/shot/?to=/&theme=light · ${o}/_pachca/shot/?to=/&theme=dark\n`);
  if (names.length) io.err(`    Снимки из preview.ts: ${o}/_pachca/shot/<имя> (${names.join(', ')})\n`);
  if (site.widgets.length) io.err(`    Виджеты: ${o}/_pachca/widget/<имя> (${site.widgets.map((w) => w.name).join(', ')})\n`);
  if (!site.hasPreview && !site.stub) io.err(`  ${c.cyan('!')} preview.ts нет: экраны без примеров ответов, пример в AGENTS.md («Проверка и отладка»)\n`);
  io.err('    Ответы функций берутся из preview.ts. Приложение работает локально. После правок остановите и запустите снова.\n');
  io.out(`${stand}\n`);
  openBrowser(io, stand);
  await stopSignal();
  await server.close();
  io.err(`\n  Просмотр остановлен\n`);
  return 0;
}

async function shootSite(
  io: Io,
  site: PreviewSite,
  o: PreviewOptions,
  views: ReturnType<typeof parseViews>['views'],
  space: Space | undefined,
): Promise<number> {
  const planned = selectShots(o.targets, site.shots, site.widgets);
  const server = await previewServer(site, { mode: 'shots', spaceCss: space?.css });
  try {
    const result = await phase(
      io,
      'снимки',
      () =>
        shoot({
          origin: server.origin, shots: planned, views, tall: o.tall, env: io.env,
          sourceMaps: { appDir: site.dir, staticDir: join(site.dir, '_generated', 'preview', 'static'), maps: site.maps },
        }),
      shotsDetail,
    );
    const text = { title: site.title, hasPreview: site.hasPreview || site.stub === true };
    const plain = previewFiles(result, { sdk: SDK_VERSION, mode: o.mode, ...text });
    // Снимки с --space-color и без него различаются по report.json и report.txt
    const files = space ? inSpace(plain, space.color, text) : plain;
    await writePreviewDir(site.dir, files);
    io.out(files.text);
    return files.report.problems > 0 ? EXIT.check : 0;
  } finally {
    await server.close();
  }
}

/**
 * Без `--shots`: проверка, сборка и сервер на 127.0.0.1 до Ctrl+C, папка свободна для других команд, пока он работает.
 * С `--shots`: снимки PNG и отчёт в .preview, папка занята до записи отчёта. Код 3, если отчёт нашёл проблемы.
 */
export async function preview(io: Io, o: PreviewOptions): Promise<number> {
  const { views, port } = validate(o);
  const space = spaceColor(o.spaceColor);
  const c = colors(io);
  io.err(`\n  ${c.cyan('◆')} ${c.bold('pachca-app preview')} ${c.dim('·')} функции не выполняются, версия не публикуется\n\n`);
  if (o.shots)
    return exclusive(io.cwd, async () => {
      // Отчёт прошлого запуска не переживает проверку, сборку или снимки, которые не прошли. Только в папке приложения
      if (existsSync(join(io.cwd, 'schema.ts'))) await rm(join(io.cwd, PREVIEW_DIR), { recursive: true, force: true, maxRetries: 3 });
      return shootSite(io, await buildSite(io, o.mode, o.profile), o, views, space);
    });
  const site = await exclusive(io.cwd, () => buildSite(io, o.mode, o.profile));
  return serveSite(io, site, port, space);
}
