// Сервер `npx pachca-app preview`: только 127.0.0.1, только собранное в памяти. Исходники, .env и файлы привязки к
// приложению он не отдаёт: их нет в карте файлов.
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { PreviewEvent } from './bridge.js';
import { APP_HEADERS, appCsp, permissionsPolicy, STAND_CSP } from './csp.js';
import { controlsParam, parseControls } from './host-controls.js';
import { pathError, type PreviewSite } from './site.js';
import { STAND_CSS, standPage } from './stand-page.js';
import { widgetPage } from './widget-page.js';

export interface ServerOptions {
  /** `serve`: экраны в браузере, события страницы приходят в `onEvent`. `shots`: снимки. */
  mode: 'serve' | 'shots';
  /** Порты по порядку, берётся первый свободный. 0 значит любой свободный, он же по умолчанию. */
  ports?: readonly number[];
  onEvent?: (event: PreviewEvent) => void;
  /** Стиль с цветом пространства (`spaceColorCss`): ставится сразу за sdk.js, раньше стилей приложения, как его ставит Пачка. */
  spaceCss?: string;
}

export interface PreviewServer {
  readonly port: number;
  /** `http://127.0.0.1:<порт>`. */
  readonly origin: string;
  close(): Promise<void>;
}

/** Все порты из списка заняты. */
export class PortBusyError extends Error {
  constructor(readonly ports: readonly number[]) {
    super(`порт ${ports.join(', ')} занят`);
  }
}

/** Начало имени cookie снимка, за ним `-<порт>`: браузер не делит cookie по портам, а снимок одного просмотра не должен попасть в другой. */
export const SHOT_COOKIE = 'pachca-preview-shot';
const EVENTS_MAX = 64 << 10;

const TYPES: Record<string, string> = {
  html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8', json: 'application/json; charset=utf-8', txt: 'text/plain; charset=utf-8',
  svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp',
  avif: 'image/avif', ico: 'image/x-icon', woff: 'font/woff', woff2: 'font/woff2', ttf: 'font/ttf', otf: 'font/otf',
  wasm: 'application/wasm', mp4: 'video/mp4', webm: 'video/webm', mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg',
  pdf: 'application/pdf', xml: 'application/xml', webmanifest: 'application/manifest+json',
};
const IMAGE = /\.(png|jpe?g|webp|gif|svg)$/i;
const FILE = /^\/_files\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;

const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const HTML_OPEN = /<html\b[^>]*>/i;
const HEAD_OPEN = /<head\b[^>]*>/i;
const DOCTYPE = /^\s*<!doctype[^>]*>/i;
const LEADING_DOCTYPE = /^(?:﻿)?\s*<!doctype[^>]*>/i;
const THEME_ATTR = /\sdata-pachca-theme\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/i;

/** Тема на `<html>` и `<meta name="color-scheme">` после `<head>`, как ставит Пачка. Документ без `<html>` получает его после doctype. */
export function themed(doc: string, theme: 'light' | 'dark'): string {
  const attr = ` data-pachca-theme="${theme}"`;
  const meta = `<meta name="color-scheme" content="${theme}">`;
  const open = HTML_OPEN.exec(doc);
  if (open) {
    let tag = open[0];
    tag = THEME_ATTR.test(tag) ? tag.replace(THEME_ATTR, attr) : `${tag.slice(0, -1)}${attr}>`;
    const end = open.index + open[0].length;
    const rest = doc.slice(end);
    const head = HEAD_OPEN.exec(rest);
    const at = head ? head.index + head[0].length : 0;
    return doc.slice(0, open.index) + tag + rest.slice(0, at) + meta + rest.slice(at);
  }
  const d = DOCTYPE.exec(doc);
  const at = d ? d[0].length : 0;
  return `${doc.slice(0, at)}<html${attr}>${meta}${doc.slice(at)}`;
}

/** Тег скрипта первым элементом документа: сразу после doctype, до `<html>` и `<head>`, как ставит sdk.js Пачка. */
export function withScript(doc: string, tag: string): string {
  const d = LEADING_DOCTYPE.exec(doc);
  const at = d ? d[0].length : 0;
  return doc.slice(0, at) + tag + doc.slice(at);
}

/** Заглушка файла из примера `file()`: картинка с именем или текст. */
function placeholder(name: string): { type: string; body: string } {
  if (!IMAGE.test(name)) return { type: TYPES.txt!, body: `Пример файла ${name}\n` };
  const label = escapeHtml(name.length > 40 ? `${name.slice(0, 39)}…` : name);
  return {
    type: TYPES.svg!,
    body:
      '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="320" viewBox="0 0 480 320">' +
      '<rect width="480" height="320" fill="#e7e8ec"/><path d="M200 196l40-48 32 36 20-22 36 34z" fill="#c4c7cf"/>' +
      '<circle cx="300" cy="132" r="14" fill="#c4c7cf"/>' +
      `<text x="240" y="250" font-family="system-ui, sans-serif" font-size="16" text-anchor="middle" fill="#6b6f7a">${label}</text></svg>`,
  };
}

/** Безопасный путь файла экранов: без `..`, обратной косой и пустых частей. */
function assetPath(pathname: string): string | null {
  let rel: string;
  try {
    rel = decodeURIComponent(pathname.slice(1));
  } catch {
    return null;
  }
  if (!rel || rel.includes('\\') || rel.includes('\0') || rel.split('/').some((p) => p === '' || p === '.' || p === '..')) return null;
  return rel;
}

function listen(server: ReturnType<typeof createServer>, port: number): Promise<boolean> {
  return new Promise((done, fail) => {
    const onError = (e: NodeJS.ErrnoException) => {
      server.off('listening', onListening);
      if (e.code === 'EADDRINUSE' || e.code === 'EACCES') done(false);
      else fail(e);
    };
    const onListening = () => {
      server.off('error', onError);
      done(true);
    };
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(port, '127.0.0.1');
  });
}

export async function previewServer(site: PreviewSite, options: ServerOptions): Promise<PreviewServer> {
  let port = 0;
  const serve = options.mode === 'serve';
  const appHeaders = {
    'Content-Security-Policy': appCsp(site.browserHosts),
    'Permissions-Policy': permissionsPolicy(site.devices),
    ...APP_HEADERS,
  };

  const send = (req: IncomingMessage, res: ServerResponse, status: number, headers: Record<string, string>, body: string | Buffer = '') => {
    res.writeHead(status, { 'Cache-Control': 'no-store', ...headers });
    res.end(req.method === 'HEAD' ? undefined : body);
  };
  const text = (req: IncomingMessage, res: ServerResponse, status: number, body: string, headers: Record<string, string> = {}) =>
    send(req, res, status, { 'Content-Type': TYPES.txt!, ...headers }, `${body}\n`);
  // Порт известен только после listen: имя cookie считается при каждом ответе
  const redirect = (req: IncomingMessage, res: ServerResponse, to: string, cookie: string) =>
    send(req, res, 302, { Location: to, 'Set-Cookie': `${SHOT_COOKIE}-${port}=${cookie}; Path=/; SameSite=Lax${cookie ? '' : '; Max-Age=0'}` });

  const documentFor = (html: string, theme: 'light' | 'dark' | undefined, shot = '') => {
    let doc = html;
    if (theme) doc = themed(doc, theme);
    const space = options.spaceCss ? `<style id="pachca-space-color">${options.spaceCss}</style>` : '';
    return withScript(doc, `<script src="/_pachca/sdk.js" data-mode="${options.mode}"${shot}></script>${space}`);
  };

  const events = (req: IncomingMessage, res: ServerResponse, host: string) => {
    if (!serve) return text(req, res, 404, 'Не найдено');
    if (req.method !== 'POST') return text(req, res, 405, 'Только POST', { Allow: 'POST' });
    if (req.headers.origin !== `http://${host}`) return text(req, res, 403, 'Чужой origin');
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (c: Buffer) => {
      size += c.length;
      if (size <= EVENTS_MAX) chunks.push(c);
    });
    req.on('end', () => {
      if (size > EVENTS_MAX) return text(req, res, 413, 'Больше 64 КБ');
      try {
        const body = JSON.parse(Buffer.concat(chunks).toString('utf8')) as { events?: unknown };
        for (const e of Array.isArray(body.events) ? body.events : []) {
          if (typeof e === 'object' && e !== null && typeof (e as { kind?: unknown }).kind === 'string') options.onEvent?.(e as PreviewEvent);
        }
      } catch {
        return text(req, res, 400, 'Нужен JSON');
      }
      send(req, res, 204, {});
    });
  };

  const handle = (req: IncomingMessage, res: ServerResponse) => {
    const host = req.headers.host ?? '';
    // Защита от подмены DNS: чужое имя хоста с адресом 127.0.0.1 не получит ни страниц, ни событий
    if (host !== `127.0.0.1:${port}` && host !== `localhost:${port}`) return text(req, res, 421, 'Сервер просмотра отвечает только на 127.0.0.1');
    let url: URL;
    try {
      url = new URL(req.url ?? '/', `http://${host}`);
    } catch {
      return text(req, res, 400, 'Неверный адрес');
    }
    const path = url.pathname;
    if (path === '/_pachca/events') return events(req, res, host);
    if (req.method !== 'GET' && req.method !== 'HEAD') return text(req, res, 405, 'Только GET', { Allow: 'GET, HEAD' });
    const asked = url.searchParams.get('theme');
    const theme = asked === 'light' || asked === 'dark' ? asked : undefined;
    // Место кнопки Пачки в углу переходит на экран вместе с темой, как его передаёт Пачка
    const controls = parseControls(url.searchParams.get('controls'));

    if (path === '/_pachca/sdk.js') return send(req, res, 200, { 'Content-Type': TYPES.js!, ...APP_HEADERS }, site.sdk);
    if (path === '/_pachca/stand') return send(req, res, 302, { Location: '/_pachca/stand/' });
    if (path === '/_pachca/stand/') return send(req, res, 200, { 'Content-Type': TYPES.html!, 'Content-Security-Policy': STAND_CSP, ...APP_HEADERS }, standPage(site));
    if (path === '/_pachca/stand.js') return send(req, res, 200, { 'Content-Type': TYPES.js!, ...APP_HEADERS }, site.stand);
    if (path === '/_pachca/stand.css') return send(req, res, 200, { 'Content-Type': TYPES.css!, ...APP_HEADERS }, STAND_CSS);
    if (path === '/_pachca/shot/') {
      const to = url.searchParams.get('to') ?? '/';
      if (pathError(to)) return text(req, res, 400, 'to: адрес экрана с одной / в начале');
      const target = new URL(to, url.origin);
      if (theme) target.searchParams.set('theme', theme);
      if (controls) target.searchParams.set('controls', controlsParam(controls));
      return redirect(req, res, target.pathname + target.search + target.hash, '');
    }
    if (path.startsWith('/_pachca/shot/')) {
      let name = '';
      try {
        name = decodeURIComponent(path.slice('/_pachca/shot/'.length));
      } catch {
        name = '';
      }
      const shot = site.shots.find((s) => s.name === name);
      if (!shot) return text(req, res, 404, `Нет снимка ${name} в preview.ts`);
      const target = new URL(shot.path, url.origin);
      if (theme) target.searchParams.set('theme', theme);
      if (controls) target.searchParams.set('controls', controlsParam(controls));
      return redirect(req, res, target.pathname + target.search + target.hash, encodeURIComponent(shot.name));
    }
    if (path === '/_pachca/widget.js' && site.widgetPage) return send(req, res, 200, { 'Content-Type': TYPES.js!, ...APP_HEADERS }, site.widgetPage.js);
    if (path === '/_pachca/widget.css' && site.widgetPage) return send(req, res, 200, { 'Content-Type': TYPES.css!, ...APP_HEADERS }, site.widgetPage.css);
    if (path.startsWith('/_pachca/widget/')) {
      const name = path.slice('/_pachca/widget/'.length);
      const widget = site.widgets.find((w) => w.name === name);
      if (!widget) return text(req, res, 404, `Нет виджета ${name} в preview.ts`);
      return send(req, res, 200, { 'Content-Type': TYPES.html!, ...appHeaders }, documentFor(widgetPage(widget), theme, ` data-shot="${widget.name}"`));
    }
    const file = FILE.exec(path);
    if (file) {
      const name = url.searchParams.get('name') || file[1]!;
      const p = placeholder(name);
      const headers: Record<string, string> = { 'Content-Type': p.type, ...appHeaders };
      if (url.searchParams.get('dl') === '1') headers['Content-Disposition'] = `attachment; filename*=UTF-8''${encodeURIComponent(name)}`;
      return send(req, res, 200, headers, p.body);
    }
    if (path.startsWith('/_')) return text(req, res, 404, 'Не найдено');
    // Вкладка браузера сама просит /favicon.ico, фрейм приложения в Пачке его не просит: без своего файла пустой ответ
    if (path === '/favicon.ico' && !site.files.has('favicon.ico')) return send(req, res, 204, appHeaders);

    const last = path.slice(path.lastIndexOf('/') + 1);
    if (last.includes('.') && last !== 'index.html') {
      const rel = assetPath(path);
      const body = rel === null ? undefined : site.files.get(rel);
      if (!body) return text(req, res, 404, 'Не найдено', appHeaders);
      const ext = rel!.slice(rel!.lastIndexOf('.') + 1).toLowerCase();
      return send(req, res, 200, { 'Content-Type': TYPES[ext] ?? 'application/octet-stream', ...appHeaders }, body);
    }
    return send(req, res, 200, { 'Content-Type': TYPES.html!, ...appHeaders }, documentFor(site.files.get('index.html')!.toString('utf8'), theme));
  };

  const server = createServer((req, res) => {
    try {
      handle(req, res);
    } catch (e) {
      if (!res.headersSent) res.writeHead(500, { 'Content-Type': TYPES.txt!, 'Cache-Control': 'no-store' });
      res.end(`Ошибка сервера просмотра: ${(e as Error).message}\n`);
    }
  });
  const ports = options.ports?.length ? options.ports : [0];
  let bound = false;
  for (const p of ports) if ((bound = await listen(server, p))) break;
  if (!bound) throw new PortBusyError(ports);
  port = (server.address() as AddressInfo).port;
  const origin = `http://127.0.0.1:${port}`;
  return {
    port,
    origin,
    close: () =>
      new Promise<void>((done) => {
        server.close(() => done());
        server.closeAllConnections();
      }),
  };
}
