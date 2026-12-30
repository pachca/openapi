// Сборка для `npx pachca-app preview`: проверка, экраны в `_generated/preview/static`, примеры из preview.ts и подменный
// window.pachca. dist не трогает: просмотр живёт рядом со сборкой и переживает следующий build.
import { build as esbuild, type Plugin } from 'esbuild';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { basename, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { check, type CheckOptions, type CheckResult } from '../build/index.js';
import { isFile, walk } from '../build/files.js';
import { BuildError, bundleError, buildFront, envDefine, nodeBundle, refuseStatic } from '../build/internal.js';
import { CliError, EXIT } from '../cli/io.js';
import { outsideAudience, pathSlug, widgetName, type Audiences, type Kind, type Kinds } from './bridge.js';
import { shiftClock } from './clock.js';
import { SHOT_COOKIE } from './server.js';
import { SHOT_NAME } from './shots.js';
import { WIDGET_CSS, WIDGET_ENTRY } from './widget-page.js';

/** Снимок из preview.ts после проверки: имя уникально, адрес свой. */
export interface PreviewShot {
  readonly name: string;
  readonly path: string;
  readonly click: readonly string[];
  /** Который час на снимке, `10:30`. */
  readonly time?: string;
  /** Аудитории сотрудника снимка: из его `actor` или общего. Пустой список: сотрудник вне аудиторий */
  readonly audiences?: readonly string[];
}

/** Виджет сообщения из preview.ts после проверки. Имя не повторяет имён снимков. */
export interface PreviewWidget {
  readonly name: string;
  /** `card.poll` */
  readonly fn: string;
  readonly args: unknown;
  readonly height: number;
  readonly path: string;
  readonly time?: string;
  /** Сотрудник снимка не входит ни в одну аудиторию функции: в чате вместо виджета заглушка. Аудитории функции и сотрудника. */
  readonly closed?: { readonly audiences: readonly string[]; readonly actor: readonly string[] };
  /** Аудитории сотрудника, который смотрит виджет */
  readonly audiences?: readonly string[];
}

export interface PreviewSite {
  readonly dir: string;
  readonly mode: string;
  /** `<title>` экрана, иначе имя папки. */
  readonly title: string;
  /** В папке есть preview.ts. */
  readonly hasPreview: boolean;
  /** Приложение без экрана: показывается готовая страница из public/, примеры ответов ей не нужны. */
  readonly stub?: boolean;
  readonly shots: readonly PreviewShot[];
  readonly widgets: readonly PreviewWidget[];
  /** Функции, которые зовёт клиент, и их вид. */
  readonly kinds: Kinds;
  /** Аудитории функций, у которых есть `audiences`. */
  readonly audiences: Audiences;
  /** Сколько функций у приложения (все виды). */
  readonly functions: number;
  /** Хосты browser.ts в нижнем регистре: их разрешает CSP, как в Пачке. */
  readonly browserHosts: readonly string[];
  /** Камера и микрофон из device.ts: их открывают Permissions-Policy и allow фрейма. */
  readonly devices: readonly string[];
  /** `/_pachca/sdk.js`: подменный window.pachca с примерами. */
  readonly sdk: string;
  /** `/_pachca/stand.js`. */
  readonly stand: string;
  /** `/_pachca/widget.js` и `/_pachca/widget.css`: карточка виджета. Нет, если в preview.ts нет widgets. */
  readonly widgetPage?: { readonly js: string; readonly css: string };
  /** Файлы экранов по пути от корня (`index.html`, `assets/index-….js`), без карт исходников. */
  readonly files: ReadonlyMap<string, Buffer>;
  /** Карты исходников (`assets/index-….js.map`): только чтобы показать в стеке ошибки строку исходника. */
  readonly maps: ReadonlyMap<string, string>;
}

export interface SiteOptions extends CheckOptions {}

export const PATH_MAX = 1024;
const KINDS: readonly Kind[] = ['query', 'mutation', 'action', 'job', 'widget'];
const NO_SCREENS = 'У приложения нет экранов (нет index.html): смотреть нечего, функции проверяет копия';
const NO_SERVER = 'не берите код из server/ — функции в просмотре не выполняются, вынесите данные в shared/';

/** Путь экрана для снимка: свой, с `/` в начале, не `//`. Иначе текст ошибки. */
export function pathError(path: string): string | null {
  if (!path.startsWith('/') || path.startsWith('//') || path.startsWith('/\\')) return 'адрес экрана начинается с одной /';
  if (path.length > PATH_MAX) return `адрес длиннее ${PATH_MAX} знаков`;
  return null;
}

/** Код из server/ в примерах: обработчики и строители функций в просмотре не выполняются. Импорты только типов esbuild стирает раньше. */
function refuseServer(dir: string): Plugin {
  const server = join(dir, 'server') + sep;
  return {
    name: 'pachca-preview-no-server',
    setup(build) {
      build.onResolve({ filter: /.*/ }, async (args) => {
        if (args.kind === 'entry-point' || args.pluginData === NO_SERVER) return undefined;
        const r = await build.resolve(args.path, { resolveDir: args.resolveDir, kind: args.kind, importer: args.importer, pluginData: NO_SERVER });
        if (r.errors.length) return { errors: r.errors };
        return r.path.startsWith(server) ? { errors: [{ text: NO_SERVER }] } : r;
      });
    },
  };
}

/** Соседний модуль SDK: в пакете собранный .js, в репозитории исходник .ts. */
function sibling(name: string): string {
  const js = fileURLToPath(new URL(`./${name}.js`, import.meta.url));
  return existsSync(js) ? js : js.replace(/\.js$/, '.ts');
}

const decode = (text: string) =>
  text.replace(/&(amp|lt|gt|quot|#39|#(\d+));/g, (m, name: string, code?: string) =>
    code ? String.fromCharCode(Number(code)) : ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" } as Record<string, string>)[name] ?? m
  );

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const BAD_TIME = 'time это время "10:30"';

/** Время всех экранов из preview.ts. */
function readTime(value: unknown): string | undefined {
  const time = (value as { time?: unknown }).time;
  if (time !== undefined && (typeof time !== 'string' || !TIME.test(time))) throw new BuildError(`preview.ts: ${BAD_TIME}`);
  return time;
}

/** Снимки из preview.ts: проверка имён, адресов и шагов. */
function readShots(value: unknown): PreviewShot[] {
  const bad = (text: string) => new BuildError(`preview.ts: ${text}`);
  if (typeof value !== 'object' || value === null || typeof (value as { data?: unknown }).data !== 'object')
    throw bad('нужен export default definePreview(api, { data: { … } })');
  const list = (value as { shots?: unknown }).shots;
  if (list === undefined) return [];
  if (!Array.isArray(list)) throw bad('shots это список снимков: [{ path: "/" }]');
  const seen = new Set<string>();
  return list.map((raw: unknown, i) => {
    const where = `снимок ${i + 1}`;
    if (typeof raw !== 'object' || raw === null) throw bad(`${where}: нужен объект { path: "/…" }`);
    const s = raw as { path?: unknown; name?: unknown; click?: unknown; time?: unknown; actor?: unknown };
    if (typeof s.path !== 'string') throw bad(`${where}: нет path, адреса экрана с /`);
    const why = pathError(s.path);
    if (why) throw bad(`${where}: ${why}`);
    if (s.name !== undefined && (typeof s.name !== 'string' || !SHOT_NAME.test(s.name)))
      throw bad(`${where}: имя это латиница в нижнем регистре, цифры и -, до 41 знака`);
    const name = (s.name as string | undefined) ?? pathSlug(s.path);
    if (seen.has(name)) throw bad(`${where}: имя ${name} уже занято, задайте name`);
    seen.add(name);
    if (s.click !== undefined && (!Array.isArray(s.click) || s.click.some((c) => typeof c !== 'string' || !c.trim())))
      throw bad(`${where}: click это список подписей кнопок, ["Добавить"]`);
    if (s.time !== undefined && (typeof s.time !== 'string' || !TIME.test(s.time))) throw bad(`${where}: ${BAD_TIME}`);
    const audiences = actorAudiences(s.actor, (value as { actor?: unknown }).actor);
    return { name, path: s.path, click: [...((s.click as string[] | undefined) ?? [])], ...(s.time === undefined ? {} : { time: s.time }), audiences };
  });
}

/** Виджеты из preview.ts. `taken` это имена снимков: адрес и файл у снимка и виджета общие. */
/** Аудитории сотрудника из `actor` снимка или общего, без него ни одной. */
function actorAudiences(own: unknown, common: unknown): readonly string[] {
  const actor = (own ?? common) as { audiences?: unknown } | undefined;
  const list = actor?.audiences;
  return Array.isArray(list) ? list.filter((a): a is string => typeof a === 'string') : [];
}

function readWidgets(value: unknown, kinds: Kinds, audiences: Audiences, taken: readonly string[]): PreviewWidget[] {
  const bad = (text: string) => new BuildError(`preview.ts: ${text}`);
  const list = (value as { widgets?: unknown }).widgets;
  if (list === undefined) return [];
  if (!Array.isArray(list)) throw bad('widgets это список виджетов: [{ fn: api.card.poll, args: { id: 1 }, height: 320 }]');
  const seen = new Set(taken);
  return list.map((raw: unknown, i) => {
    const where = `виджет ${i + 1}`;
    const w = (typeof raw === 'object' && raw !== null ? raw : {}) as { fn?: { _name?: unknown }; args?: unknown; height?: unknown; path?: unknown; name?: unknown; time?: unknown; actor?: unknown };
    const fn = w.fn?._name;
    if (typeof fn !== 'string' || kinds[fn] !== 'widget') throw bad(`${where}: fn это функция widget, например api.card.poll`);
    if (w.name !== undefined && (typeof w.name !== 'string' || !SHOT_NAME.test(w.name)))
      throw bad(`${where}: имя это латиница в нижнем регистре, цифры и -, до 41 знака`);
    const name = widgetName({ name: w.name as string | undefined, fn: { _name: fn } });
    if (seen.has(name)) throw bad(`${where}: имя ${name} уже занято, задайте name`);
    seen.add(name);
    const height = w.height ?? 100;
    if (!Number.isInteger(height) || (height as number) < 100 || (height as number) > 900) throw bad(`${where}: height это целое число от 100 до 900, иначе в чате будет 100`);
    const path = w.path ?? '/';
    const why = typeof path === 'string' ? pathError(path) : 'path это адрес экрана с /';
    if (why) throw bad(`${where}: ${why}`);
    if (w.time !== undefined && (typeof w.time !== 'string' || !TIME.test(w.time))) throw bad(`${where}: ${BAD_TIME}`);
    const own = Object.hasOwn(audiences, fn) ? audiences[fn] : undefined;
    const actor = actorAudiences(w.actor, (value as { actor?: unknown }).actor);
    const closed = outsideAudience(own, actor) ? { closed: { audiences: [...own!], actor: [...actor] } } : {};
    return { name, fn, args: w.args ?? {}, height: height as number, path: path as string, ...(w.time === undefined ? {} : { time: w.time as string }), ...closed, audiences: actor };
  });
}

/** Шаг 1: та же проверка, что `check` (типы и preview.ts). Функции нужны сборке просмотра. */
export const previewCheck = (dir: string, options: SiteOptions = {}): Promise<CheckResult> => check(dir, { ...options, details: true });

/** Шаг 2: экраны, примеры и подменный window.pachca. `functions` из результата проверки. */
export async function previewBuild(dir: string, functions: Readonly<Record<string, { kind: string; audiences?: readonly string[] }>>, options: SiteOptions = {}): Promise<PreviewSite> {
  dir = resolve(dir);
  const mode = options.mode ?? 'production';
  const log = options.log ?? (() => {});
  const out = join(dir, '_generated', 'preview');
  const staticDir = join(out, 'static');
  rmSync(out, { recursive: true, force: true });
  mkdirSync(staticDir, { recursive: true });

  if (existsSync(join(dir, 'index.html'))) {
    await buildFront(dir, staticDir, mode, log, { sourcemap: 'hidden' }).catch((e: unknown) => {
      throw new BuildError(`сборка экранов: ${e instanceof Error ? e.message : String(e)}`);
    });
  } else if (isFile(join(dir, 'public', 'index.html'))) cpSync(join(dir, 'public'), staticDir, { recursive: true });
  else throw new CliError(NO_SCREENS, EXIT.error);
  refuseStatic(dir, staticDir);

  const define = await envDefine(dir, mode);
  const browserFile = existsSync(join(dir, 'browser.ts')) ? await nodeBundle(dir, join(dir, 'browser.ts'), join(out, 'browser.mjs'), define) : {};
  const browserHosts = ((browserFile.default as { hosts?: readonly string[] } | undefined)?.hosts ?? []).map((h) => h.trim().toLowerCase());
  const deviceFile = existsSync(join(dir, 'device.ts')) ? await nodeBundle(dir, join(dir, 'device.ts'), join(out, 'device.mjs'), define) : {};
  const deviceNames = (deviceFile.default as { names?: unknown } | undefined)?.names;
  if (existsSync(join(dir, 'device.ts')) && !Array.isArray(deviceNames)) {
    throw new BuildError('device.ts: нужен export default defineDevice({ camera: true })');
  }
  const devices = (Array.isArray(deviceNames) ? deviceNames : []).map(String);

  const previewFile = join(dir, 'preview.ts');
  const hasPreview = existsSync(previewFile);
  let shots: PreviewShot[] = [];
  let widgets: PreviewWidget[] = [];
  const kinds: Record<string, Kind> = {};
  const audiences: Record<string, readonly string[]> = {};
  for (const [name, f] of Object.entries(functions)) {
    if (!(KINDS as readonly string[]).includes(f.kind)) continue;
    kinds[name] = f.kind as Kind;
    if (f.audiences?.length) audiences[name] = [...f.audiences];
  }
  const times: Record<string, string> = {};
  if (hasPreview) {
    const mod = await nodeBundle(dir, previewFile, join(out, 'preview.mjs'), define, [], [refuseServer(dir)]).catch((e: unknown) => {
      const text = e instanceof Error ? e.message : String(e);
      throw new BuildError(text.startsWith('preview.ts') ? text : `preview.ts: ${text}`);
    });
    shots = readShots(mod.default);
    widgets = readWidgets(mod.default, kinds, audiences, shots.map((s) => s.name));
    const common = readTime(mod.default);
    if (common) times[''] = common;
    for (const s of [...shots, ...widgets]) if (s.time) times[s.name] = s.time;
  }

  const entry =
    `import { install } from ${JSON.stringify(sibling('bridge'))};\n` +
    (hasPreview ? `import preview from ${JSON.stringify(previewFile)};\n` : 'const preview = undefined;\n') +
    `install(preview, ${JSON.stringify(kinds)}, ${JSON.stringify({ browserHosts, audiences })});\n`;
  const browser = { bundle: true, format: 'iife', platform: 'browser', target: 'es2022', write: false, logLevel: 'silent', legalComments: 'none' } as const;
  const sdk = await esbuild({
    ...browser, stdin: { contents: entry, resolveDir: dir, sourcefile: 'pachca-preview.js', loader: 'js' }, absWorkingDir: dir, define,
    plugins: [refuseServer(dir)],
  }).catch((e: unknown) => {
    const text = bundleError(e);
    throw new BuildError(text.startsWith('preview.ts') ? text : `preview.ts: ${text}`);
  });
  const clock = Object.keys(times).length ? `(${shiftClock.toString()})(${JSON.stringify(times)}, ${JSON.stringify(SHOT_COOKIE)});\n` : '';
  const stand = await esbuild({ ...browser, entryPoints: [sibling('stand')] }).catch((e: unknown) => {
    throw new BuildError(bundleError(e));
  });

  const card = widgets.length
    ? await esbuild({
        ...browser, stdin: { contents: WIDGET_ENTRY, resolveDir: dir, sourcefile: 'pachca-widget.js', loader: 'js' }, absWorkingDir: dir, outdir: out, minify: true,
        define: { ...define, 'process.env.NODE_ENV': '"production"' },
      }).catch((e: unknown) => {
        throw new BuildError(`снимки виджетов: ${bundleError(e)}`);
      })
    : undefined;
  const built = (ext: string) => card?.outputFiles.find((f) => f.path.endsWith(ext))?.text ?? '';

  const files = new Map<string, Buffer>();
  const maps = new Map<string, string>();
  for (const f of walk(staticDir).sort()) {
    const body = readFileSync(join(staticDir, f));
    if (f.endsWith('.map')) maps.set(f, body.toString('utf8'));
    else files.set(f, body);
  }
  const title = /<title[^>]*>([^<]*)<\/title>/i.exec(files.get('index.html')?.toString('utf8') ?? '')?.[1]?.trim();
  return {
    dir, mode, title: title ? decode(title) : basename(dir), hasPreview, stub: !existsSync(join(dir, 'index.html')), shots, widgets, kinds, audiences, functions: Object.keys(functions).length, browserHosts, devices,
    sdk: clock + sdk.outputFiles[0]!.text, stand: stand.outputFiles[0]!.text, files, maps,
    ...(card ? { widgetPage: { js: built('.js'), css: built('.css') + WIDGET_CSS } } : {}),
  };
}

/** Проверка и сборка просмотра одним вызовом. Не прошла проверка: BuildError со списком ошибок. */
export async function previewSite(dir: string, options: SiteOptions = {}): Promise<PreviewSite> {
  const r = await previewCheck(dir, options);
  if (!r.ok) throw new BuildError(`check не прошёл:\n${r.problems.join('\n')}`);
  return previewBuild(dir, r.app?.functions ?? {}, options);
}
