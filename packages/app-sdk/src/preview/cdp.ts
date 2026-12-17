import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Readable, Writable } from 'node:stream';

/**
 * Свой клиент протокола отладки Chromium (DevTools) через `--remote-debugging-pipe`: без пакета браузера в зависимостях.
 * Сообщения это JSON, разделённый нулевым байтом, как у транспорта-канала Puppeteer на всех трёх системах.
 * Набор вызовов закрыт: только перечисленные в дизайне снимков. Снимки говорят с браузером через `Shooter`,
 * поэтому клиент можно заменить реализацией на playwright-core без изменения форматов и флагов.
 */

/** Флаги запуска: свой временный профиль, ничего лишнего в сети, предсказуемые цвета и язык. */
export const LAUNCH_ARGS = [
  '--headless',
  '--remote-debugging-pipe',
  '--no-first-run',
  '--no-default-browser-check',
  '--disable-extensions',
  '--disable-background-networking',
  // Снимки идут в нескольких вкладках сразу: фоновую вкладку Chrome придерживает, и экран в ней не успевает отрисоваться
  '--disable-background-timer-throttling',
  '--disable-backgrounding-occluded-windows',
  '--disable-renderer-backgrounding',
  '--disable-component-update',
  '--disable-sync',
  '--disable-default-apps',
  '--password-store=basic',
  '--use-mock-keychain',
  '--hide-scrollbars',
  '--mute-audio',
  '--force-color-profile=srgb',
  '--lang=ru-RU',
] as const;

const COMMAND_MS = 30_000;
const CRASHED = 'вкладка браузера упала';
const LOAD_MS = 15_000;
const CLOSE_MS = 3_000;

export interface CdpEvent {
  method: string;
  // Параметры событий протокола: форма у каждого своя, читаются по месту
  params: any;
  sessionId?: string;
}

export class CdpError extends Error {
  constructor(
    readonly method: string,
    message: string,
    readonly code?: number,
  ) {
    super(`${method}: ${message}`);
  }
}

interface Waiting {
  resolve(value: any): void;
  reject(error: Error): void;
  method: string;
  sessionId?: string;
  timer: NodeJS.Timeout;
}

/** Соединение по каналу: команды с id и ответами, события подписчикам. Закрытие отклоняет всё, что ждёт ответа. */
export class CdpConnection {
  #id = 0;
  #waiting = new Map<number, Waiting>();
  #listeners = new Set<(e: CdpEvent) => void>();
  #closers = new Set<(e: Error) => void>();
  #partial: Buffer[] = [];
  #closed: Error | undefined;
  readonly #out: Writable;

  constructor(out: Writable, input: Readable) {
    this.#out = out;
    out.on('error', (e: Error) => this.close(e));
    input.on('data', (chunk: Buffer) => this.#read(chunk));
    input.on('error', (e: Error) => this.close(e));
    input.on('end', () => this.close(new Error('браузер закрыл канал отладки')));
    input.on('close', () => this.close(new Error('браузер закрыл канал отладки')));
  }

  get closed(): Error | undefined {
    return this.#closed;
  }

  send<T = any>(method: string, params: object = {}, sessionId?: string, timeoutMs = COMMAND_MS): Promise<T> {
    if (this.#closed) return Promise.reject(this.#closed);
    const id = ++this.#id;
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.#waiting.delete(id);
        reject(new CdpError(method, `нет ответа за ${Math.round(timeoutMs / 1000)} с`));
      }, timeoutMs);
      this.#waiting.set(id, { resolve, reject, method, sessionId, timer });
      const message = sessionId ? { id, method, params, sessionId } : { id, method, params };
      this.#out.write(`${JSON.stringify(message)}\0`);
    });
  }

  on(listener: (e: CdpEvent) => void): () => void {
    this.#listeners.add(listener);
    return () => void this.#listeners.delete(listener);
  }

  onClose(listener: (e: Error) => void): () => void {
    if (this.#closed) listener(this.#closed);
    else this.#closers.add(listener);
    return () => void this.#closers.delete(listener);
  }

  close(reason: Error = new Error('соединение с браузером закрыто')): void {
    if (this.#closed) return;
    this.#closed = reason;
    for (const w of this.#waiting.values()) {
      clearTimeout(w.timer);
      w.reject(reason);
    }
    this.#waiting.clear();
    for (const c of [...this.#closers]) c(reason);
    this.#closers.clear();
  }

  #read(chunk: Buffer): void {
    let start = 0;
    for (let end = chunk.indexOf(0); end !== -1; end = chunk.indexOf(0, start)) {
      this.#partial.push(chunk.subarray(start, end));
      const text = Buffer.concat(this.#partial).toString('utf8');
      this.#partial = [];
      start = end + 1;
      this.#dispatch(text);
    }
    if (start < chunk.length) this.#partial.push(chunk.subarray(start));
  }

  #dispatch(text: string): void {
    let m: { id?: number; method?: string; params?: unknown; result?: unknown; error?: { message?: string; code?: number }; sessionId?: string };
    try {
      m = JSON.parse(text);
    } catch {
      return;
    }
    if (typeof m.id === 'number') {
      const w = this.#waiting.get(m.id);
      if (!w) return;
      this.#waiting.delete(m.id);
      clearTimeout(w.timer);
      if (m.error) w.reject(new CdpError(w.method, m.error.message ?? 'ошибка протокола', m.error.code));
      else w.resolve(m.result ?? {});
      return;
    }
    if (typeof m.method !== 'string') return;
    const params = (m.params ?? {}) as { sessionId?: string };
    if (m.method === 'Target.detachedFromTarget' && params.sessionId) this.dropSession(params.sessionId, 'вкладка закрылась');
    for (const l of [...this.#listeners]) l({ method: m.method, params, sessionId: m.sessionId });
  }

  /** Отклоняет команды вкладки, которая закрылась или упала: ответа на них уже не будет. */
  dropSession(sessionId: string, reason: string): void {
    for (const [id, w] of this.#waiting) {
      if (w.sessionId !== sessionId) continue;
      this.#waiting.delete(id);
      clearTimeout(w.timer);
      w.reject(new CdpError(w.method, reason));
    }
  }
}

/** Отказ запуска: причина по-русски для строки «Пробовали». */
export class LaunchError extends Error {}

export interface BrowserVersion {
  product: string;
  userAgent: string;
  /** Версия Chromium: из userAgent (Chrome/143), у Edge и Яндекс Браузера она отличается от их собственной. */
  major: number;
}

export interface Launched {
  readonly cdp: CdpConnection;
  readonly version: BrowserVersion;
  close(): Promise<void>;
}

export interface LaunchOptions {
  /** Сколько ждать ответа на Browser.getVersion, иначе кандидат пропускается. */
  timeoutMs?: number;
  /** Каталог для временного профиля (тесты). */
  tmp?: string;
  /** Linux без песочницы Chromium: под root и повтором, когда система её не даёт (Ubuntu 24.04 без профиля AppArmor). */
  noSandbox?: boolean;
}

const SIGNALS = ['SIGINT', 'SIGTERM', 'SIGHUP'] as const;

/**
 * Запуск без окна с каналом отладки на fd 3 (наша запись) и fd 4 (наше чтение) и временным профилем.
 * Браузер, который закрылся, закрыл канал или не ответил за `timeoutMs` (запрет политикой, сбой), даёт `LaunchError`.
 * При выходе процесса, сигнале или ошибке браузер убивается, а профиль удаляется (на Windows с повторами).
 */
export async function launchChromium(exe: string, options: LaunchOptions = {}): Promise<Launched> {
  const profile = mkdtempSync(join(options.tmp ?? tmpdir(), 'pachca-preview-'));
  const root = process.platform === 'linux' && process.getuid?.() === 0;
  // Под root Chromium без --no-sandbox не стартует (контейнеры CI)
  const args = [...LAUNCH_ARGS, `--user-data-dir=${profile}`, ...(root || options.noSandbox ? ['--no-sandbox'] : []), 'about:blank'];
  let child: ChildProcess;
  try {
    child = spawn(exe, args, { stdio: ['ignore', 'ignore', 'pipe', 'pipe', 'pipe'], windowsHide: true });
  } catch (e) {
    rmSync(profile, { recursive: true, force: true, maxRetries: 3 });
    throw new LaunchError(spawnReason(e));
  }
  const proc = child;
  let stderr = '';
  proc.stderr?.setEncoding('utf8').on('data', (c: string) => void (stderr = (stderr + c).slice(-8192)));
  const exited = new Promise<{ code: number | null; signal: string | null; error?: NodeJS.ErrnoException }>((resolve) => {
    proc.once('error', (error: NodeJS.ErrnoException) => resolve({ code: null, signal: null, error }));
    proc.once('exit', (code, signal) => resolve({ code, signal }));
  });
  const cdp = new CdpConnection(proc.stdio[3] as Writable, proc.stdio[4] as Readable);
  exited.then(() => cdp.close(new Error('браузер закрылся')));

  const killNow = () => {
    try {
      if (proc.exitCode === null && proc.signalCode === null) proc.kill('SIGKILL');
    } catch {
      // уже закрыт
    }
    try {
      rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    } catch {
      // Windows держит файлы ещё мгновение: временную папку уберёт система
    }
  };
  const onExit = () => killNow();
  const onSignal = (signal: NodeJS.Signals) => {
    unguard();
    killNow();
    if (process.listenerCount(signal) > 0) return;
    try {
      process.kill(process.pid, signal);
    } catch {
      process.exit(130);
    }
  };
  const unguard = () => {
    process.off('exit', onExit);
    for (const s of SIGNALS) process.off(s, onSignal);
  };
  process.on('exit', onExit);
  for (const s of SIGNALS) process.on(s, onSignal);

  let closing: Promise<void> | undefined;
  /** `force`: браузер не ответил при запуске, просить его закрыться бесполезно. */
  const close = (force = false) =>
    (closing ??= (async () => {
      if (proc.exitCode === null && proc.signalCode === null) {
        if (!force) await cdp.send('Browser.close', {}, undefined, CLOSE_MS).catch(() => {});
        if (force || !(await settleWithin(exited, CLOSE_MS))) {
          try {
            proc.kill('SIGKILL');
          } catch {
            // уже закрыт
          }
          await settleWithin(exited, CLOSE_MS);
        }
      }
      cdp.close();
      unguard();
      await rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }).catch(() => {});
    })());

  const timeoutMs = options.timeoutMs ?? 30_000;
  try {
    const version = await Promise.race([
      cdp.send<{ product?: string; userAgent?: string }>('Browser.getVersion', {}, undefined, timeoutMs),
      exited.then((x) => {
        throw new LaunchError(exitReason(x, stderr));
      }),
    ]);
    const userAgent = version.userAgent ?? '';
    const product = version.product ?? '';
    const major = Number(/Chrome\/(\d+)/.exec(userAgent)?.[1] ?? /\/(\d+)/.exec(product)?.[1] ?? 0);
    return { cdp, version: { product, userAgent, major }, close: () => close() };
  } catch (e) {
    const gone = (await settleWithin(exited, 300)) ? await exited : undefined;
    await close(true);
    // Песочницу не дала система, а не браузер: страницы просмотра свои, повтор без неё (так запускает Chromium и Playwright)
    if (process.platform === 'linux' && !options.noSandbox && noSandbox(stderr)) return launchChromium(exe, { ...options, noSandbox: true });
    if (e instanceof LaunchError) throw e;
    if (gone) throw new LaunchError(exitReason(gone, stderr));
    if (policy(stderr)) throw new LaunchError('отладка запрещена политикой компьютера');
    if (e instanceof CdpError) throw new LaunchError(`не ответил за ${Math.round(timeoutMs / 1000)} с`);
    throw new LaunchError(`закрыл канал отладки при запуске${tail(stderr)}`);
  }
}

const policy = (stderr: string) => /remote debugging is disallowed|RemoteDebuggingAllowed/i.test(stderr);
const noSandbox = (stderr: string) => /No usable sandbox|setuid sandbox/i.test(stderr);

function tail(stderr: string): string {
  const line = stderr
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .at(-1);
  return line ? `: ${line.slice(0, 160)}` : '';
}

function spawnReason(e: unknown): string {
  const code = (e as NodeJS.ErrnoException).code;
  if (code === 'ENOENT') return 'файла нет';
  if (code === 'EACCES') return 'файл не запускается: нет права на запуск';
  return `не запустился: ${e instanceof Error ? e.message : String(e)}`;
}

function exitReason(x: { code: number | null; signal: string | null; error?: NodeJS.ErrnoException }, stderr: string): string {
  if (x.error) return spawnReason(x.error);
  if (policy(stderr)) return 'отладка запрещена политикой компьютера';
  return `закрылся при запуске (${x.signal ?? `код ${x.code}`})${tail(stderr)}`;
}

function settleWithin(p: Promise<unknown>, ms: number): Promise<boolean> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(false), ms);
    p.then(() => {
      clearTimeout(timer);
      resolve(true);
    });
  });
}

/* ---------------- Shooter: то, через что снимки говорят с браузером ---------------- */

/** Окно одного снимка: CSS px, плотность пикселей, касание и тема. */
export interface PageOptions {
  width: number;
  height: number;
  scale: number;
  touch: boolean;
  theme: 'light' | 'dark';
}

/** Строка стека: адрес скрипта, строка и столбец с единицы. */
export interface Frame {
  url: string;
  line: number;
  column: number;
}

/** Что страница написала об ошибках: исключение, console.error, ошибка браузера (журнал), console.warn или падение вкладки. */
export type PageEvent =
  | { kind: 'exception' | 'console'; message: string; className?: string; stack: Frame[] }
  | { kind: 'log'; message: string; source: string; stack: Frame[] }
  | { kind: 'warning'; message: string }
  | { kind: 'crash' };

export interface ShooterPage {
  /** Открывает адрес и ждёт события load. */
  navigate(url: string): Promise<void>;
  /** Выражение в странице: обещание дожидается, значение приходит JSON. */
  evaluate<T>(expression: string, timeoutMs?: number): Promise<T>;
  /** Настоящее нажатие в точке (CSS px окна): мышью или касанием, как задано при открытии. */
  click(x: number, y: number): Promise<void>;
  /** Новая высота окна (`--tall`). */
  resize(height: number): Promise<void>;
  screenshot(): Promise<Buffer>;
  /** Запросы, которые ещё идут. */
  inflight(): number;
  events(): readonly PageEvent[];
  close(): Promise<void>;
}

export interface Shooter {
  /** Как браузер показан в отчёте: «Google Chrome 143». */
  readonly browser: string;
  /** Новая вкладка в своём контексте браузера (свои cookie и localStorage) с уже заданными размерами, касанием и темой. */
  open(options: PageOptions): Promise<ShooterPage>;
  close(): Promise<void>;
}

export class CdpShooter implements Shooter {
  constructor(
    private readonly launched: Launched,
    readonly browser: string,
  ) {}

  open(options: PageOptions): Promise<ShooterPage> {
    return CdpPage.open(this.launched.cdp, options);
  }

  close(): Promise<void> {
    return this.launched.close();
  }
}

interface RemoteObject {
  type?: string;
  subtype?: string;
  className?: string;
  value?: unknown;
  unserializableValue?: string;
  description?: string;
}

interface StackTrace {
  callFrames?: { url: string; lineNumber: number; columnNumber: number }[];
}

class CdpPage implements ShooterPage {
  readonly #cdp: CdpConnection;
  readonly #context: string;
  readonly #session: string;
  readonly #options: PageOptions;
  readonly #events: PageEvent[] = [];
  readonly #inflight = new Set<string>();
  /** Ждущие `load`: id загрузчика документа, без id при сбое или закрытии вкладки. */
  readonly #loads = new Set<(loaderId?: string) => void>();
  /** Документы этой вкладки, у которых уже был `load`, с последнего перехода. */
  readonly #loaded = new Set<string>();
  readonly #off: () => void;
  #closed = false;
  #crashed = false;

  private constructor(cdp: CdpConnection, context: string, session: string, options: PageOptions) {
    this.#cdp = cdp;
    this.#context = context;
    this.#session = session;
    this.#options = options;
    this.#off = cdp.on((e) => this.#onEvent(e));
  }

  static async open(cdp: CdpConnection, options: PageOptions): Promise<CdpPage> {
    const { browserContextId } = await cdp.send<{ browserContextId: string }>('Target.createBrowserContext', { disposeOnDetach: true });
    let page: CdpPage | undefined;
    try {
      // Своё окно у каждой вкладки: безголовый Chrome на Linux не рисует кадры в фоновой вкладке, и анимации в ней не идут
      const { targetId } = await cdp.send<{ targetId: string }>('Target.createTarget', { url: 'about:blank', browserContextId, newWindow: true });
      const { sessionId } = await cdp.send<{ sessionId: string }>('Target.attachToTarget', { targetId, flatten: true });
      page = new CdpPage(cdp, browserContextId, sessionId, options);
      await page.#init();
      return page;
    } catch (e) {
      if (page) await page.close();
      else await cdp.send('Target.disposeBrowserContext', { browserContextId }).catch(() => {});
      throw e;
    }
  }

  #send<T = any>(method: string, params: object = {}, timeoutMs?: number): Promise<T> {
    if (this.#crashed) return Promise.reject(new CdpError(method, CRASHED));
    return this.#cdp.send<T>(method, params, this.#session, timeoutMs);
  }

  /** Касание и размеры задаются до перехода: набор компонентов читает касание один раз при монтировании. */
  async #init(): Promise<void> {
    const o = this.#options;
    await Promise.all([this.#send('Page.enable'), this.#send('Runtime.enable'), this.#send('Log.enable'), this.#send('Network.enable')]);
    await this.#send('Page.setLifecycleEventsEnabled', { enabled: true });
    await this.#metrics(o.height);
    // Вкладка считается в фокусе, как единственная на экране: снимки идут в нескольких сразу
    await this.#send('Emulation.setFocusEmulationEnabled', { enabled: true });
    if (o.touch) await this.#send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    await this.#send('Emulation.setEmulatedMedia', {
      features: [
        { name: 'prefers-color-scheme', value: o.theme },
        { name: 'prefers-reduced-motion', value: 'reduce' },
      ],
    });
    await this.#send('Emulation.setLocaleOverride', { locale: 'ru-RU' });
  }

  #metrics(height: number): Promise<unknown> {
    const o = this.#options;
    return this.#send('Emulation.setDeviceMetricsOverride', {
      width: o.width,
      height,
      deviceScaleFactor: o.scale,
      mobile: o.touch,
      screenWidth: o.width,
      screenHeight: height,
    });
  }

  #onEvent(e: CdpEvent): void {
    if (e.sessionId !== this.#session) return;
    const p = e.params;
    switch (e.method) {
      // load с id загрузчика: переход ждёт свой документ, а не позднюю загрузку about:blank новой вкладки
      case 'Page.lifecycleEvent':
        if (p.name !== 'load' || typeof p.loaderId !== 'string') return;
        this.#loaded.add(p.loaderId);
        for (const done of [...this.#loads]) done(p.loaderId);
        return;
      case 'Network.requestWillBeSent':
        this.#inflight.add(p.requestId);
        return;
      case 'Network.loadingFinished':
      case 'Network.loadingFailed':
        this.#inflight.delete(p.requestId);
        return;
      case 'Runtime.exceptionThrown':
        this.#events.push(exception(p.exceptionDetails ?? {}));
        return;
      case 'Runtime.consoleAPICalled':
        if (p.type === 'error') this.#events.push(consoleCall(p.args ?? [], p.stackTrace));
        else if (p.type === 'warning') this.#events.push({ kind: 'warning', message: ((p.args ?? []) as RemoteObject[]).map(show).filter(Boolean).join(' ') });
        return;
      case 'Log.entryAdded':
        if (p.entry?.level === 'error') {
          const entry = p.entry as { text?: string; source?: string; url?: string; lineNumber?: number; stackTrace?: StackTrace };
          const stack = frames(entry.stackTrace);
          if (!stack.length && entry.url) stack.push({ url: entry.url, line: (entry.lineNumber ?? 0) + 1, column: 1 });
          // Текст сетевой ошибки адреса не называет («Failed to load resource: … 404»): адрес дописывается в конец
          const message = entry.source === 'network' && entry.url ? `${entry.text ?? ''} ${resourceOf(entry.url)}` : (entry.text ?? '');
          this.#events.push({ kind: 'log', message, source: entry.source ?? 'other', stack });
        }
        return;
      case 'Inspector.targetCrashed':
        this.#events.push({ kind: 'crash' });
        this.#crashed = true;
        this.#cdp.dropSession(this.#session, CRASHED);
        for (const done of [...this.#loads]) done();
        return;
    }
  }

  /**
   * Переход и `load` его документа, как ждёт Puppeteer: по id загрузчика из ответа Page.navigate (переадресация его
   * не меняет). Если load пришёл раньше ответа, он уже в #loaded.
   */
  async navigate(url: string): Promise<void> {
    this.#loaded.clear();
    let want: string | undefined;
    let done!: (loaderId?: string) => void;
    let timer: NodeJS.Timeout | undefined;
    const loaded = new Promise<void>((resolve, reject) => {
      const finish = () => {
        this.#loads.delete(done);
        clearTimeout(timer);
        resolve();
      };
      done = (loaderId) => {
        if (loaderId === undefined || (want !== undefined && loaderId === want)) finish();
      };
      this.#loads.add(done);
      timer = setTimeout(() => {
        this.#loads.delete(done);
        reject(new Error(`страница не загрузилась за ${LOAD_MS / 1000} с`));
      }, LOAD_MS);
    });
    loaded.catch(() => {});
    try {
      const r = await this.#send<{ errorText?: string; loaderId?: string }>('Page.navigate', { url });
      if (r.errorText) throw new Error(`страница не открылась: ${r.errorText}`);
      // Без id переход внутри документа: загрузки не будет
      if (!r.loaderId || this.#loaded.has(r.loaderId)) done();
      else want = r.loaderId;
    } catch (e) {
      done();
      throw e;
    }
    await loaded;
  }

  async evaluate<T>(expression: string, timeoutMs = 10_000): Promise<T> {
    const r = await this.#send<{ result?: { value?: unknown }; exceptionDetails?: { text?: string; exception?: RemoteObject } }>(
      'Runtime.evaluate',
      { expression, awaitPromise: true, returnByValue: true },
      timeoutMs,
    );
    if (r.exceptionDetails) {
      const d = r.exceptionDetails;
      throw new Error(firstLine(d.exception?.description ?? d.text ?? 'ошибка в странице'));
    }
    return r.result?.value as T;
  }

  async click(x: number, y: number): Promise<void> {
    const at = { x: Math.round(x), y: Math.round(y) };
    if (this.#options.touch) {
      await this.#send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...at, radiusX: 1, radiusY: 1, force: 1 }] });
      await this.#send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      return;
    }
    await this.#send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...at, button: 'none', buttons: 0 });
    await this.#send('Input.dispatchMouseEvent', { type: 'mousePressed', ...at, button: 'left', buttons: 1, clickCount: 1 });
    await this.#send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...at, button: 'left', buttons: 0, clickCount: 1 });
  }

  async resize(height: number): Promise<void> {
    await this.#metrics(height);
  }

  async screenshot(): Promise<Buffer> {
    const r = await this.#send<{ data: string }>('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    return Buffer.from(r.data, 'base64');
  }

  inflight(): number {
    return this.#inflight.size;
  }

  events(): readonly PageEvent[] {
    return this.#events;
  }

  async close(): Promise<void> {
    if (this.#closed) return;
    this.#closed = true;
    this.#off();
    for (const done of [...this.#loads]) done();
    await this.#cdp.send('Target.disposeBrowserContext', { browserContextId: this.#context }, undefined, CLOSE_MS * 2).catch(() => {});
  }
}

/** Адрес из сетевой ошибки: свой сервер путём (`/assets/logo.png`), чужой полностью. */
function resourceOf(url: string): string {
  try {
    const u = new URL(url);
    return u.hostname === '127.0.0.1' || u.hostname === 'localhost' ? u.pathname + u.search : u.href;
  } catch {
    return url;
  }
}

const firstLine = (s: string) => s.split('\n')[0]!.trim();

/** Стек из текста ошибки V8: «at f (http://…/a.js:1:20)» или «at http://…/a.js:1:20», строки и столбцы с единицы. */
export function stackFromText(text: string | undefined): Frame[] {
  const out: Frame[] = [];
  for (const line of (text ?? '').split('\n').slice(1)) {
    const m = /\(?([a-z][a-z0-9+.-]*:\/\/[^\s()]+?):(\d+):(\d+)\)?\s*$/i.exec(line.trim());
    if (m) out.push({ url: m[1]!, line: Number(m[2]), column: Number(m[3]) });
  }
  return out;
}

function frames(trace: StackTrace | undefined): Frame[] {
  return (trace?.callFrames ?? []).filter((f) => f.url).map((f) => ({ url: f.url, line: f.lineNumber + 1, column: f.columnNumber + 1 }));
}

function show(o: RemoteObject): string {
  if (o.value !== undefined) return typeof o.value === 'string' ? o.value : JSON.stringify(o.value);
  if (o.unserializableValue) return o.unserializableValue;
  if (o.subtype === 'error' && o.description) return firstLine(o.description);
  return o.description ?? o.type ?? '';
}

function exception(d: { text?: string; exception?: RemoteObject; stackTrace?: StackTrace; url?: string; lineNumber?: number; columnNumber?: number }): PageEvent {
  const ex = d.exception;
  const message = ex?.description ? firstLine(ex.description) : [d.text, ex ? show(ex) : ''].filter(Boolean).join(' ');
  let stack = stackFromText(ex?.description);
  if (!stack.length) stack = frames(d.stackTrace);
  if (!stack.length && d.url) stack = [{ url: d.url, line: (d.lineNumber ?? 0) + 1, column: (d.columnNumber ?? 0) + 1 }];
  return { kind: 'exception', message, className: ex?.className, stack };
}

function consoleCall(args: RemoteObject[], trace: StackTrace | undefined): PageEvent {
  const error = args.find((a) => a.subtype === 'error');
  const message = args.map(show).filter(Boolean).join(' ');
  let stack = stackFromText(error?.description);
  if (!stack.length) stack = frames(trace);
  return { kind: 'console', message, className: error?.className, stack };
}
