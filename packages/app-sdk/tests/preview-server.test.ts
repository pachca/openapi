// Сервер просмотра на сайте в памяти: документ со скриптом и темой, CSP как у платформы, снимки, заглушки файлов, защита.
import { request } from 'node:http';
import { afterAll, describe, expect, test } from 'vitest';
import { spaceColorCss } from '../src/preview/space-color.js';
import type { PreviewEvent } from '../src/preview/bridge.ts';
import { appCsp } from '../src/preview/csp.ts';
import { PortBusyError, previewServer, themed, withScript, type PreviewServer } from '../src/preview/server.ts';
import type { PreviewSite } from '../src/preview/site.ts';
import { WIDGET_CSS, WIDGET_ENTRY, widgetPage } from '../src/preview/widget-page.ts';

const HTML = `<!doctype html>
<html lang="ru">
  <head>
    <meta charset="utf-8" />
    <title>Заметки</title>
    <script type="module" crossorigin src="/assets/app.js"></script>
  </head>
  <body><div id="root"></div></body>
</html>
`;

const site: PreviewSite = {
  dir: '/tmp/notes', mode: 'production', title: 'Заметки', hasPreview: true,
  shots: [{ name: 'notes', path: '/notes', click: [] }, { name: 'home', path: '/?tab=1', click: ['Добавить'] }],
  widgets: [{ name: 'card', fn: 'notes.card', args: { id: 1 }, height: 320, path: '/notes/1' }],
  widgetPage: { js: '/* widget */', css: '/* css */' },
  kinds: { 'notes.list': 'query' }, audiences: {}, functions: 1, browserHosts: ['tiles.example.com'], devices: [],
  sdk: '/* sdk */', stand: '/* stand */',
  files: new Map([['index.html', Buffer.from(HTML)], ['assets/app.js', Buffer.from('console.log(1)')], ['logo.svg', Buffer.from('<svg/>')]]),
  maps: new Map([['assets/app.js.map', '{}']]),
};

type Reply = { status: number; headers: Record<string, string | string[] | undefined>; body: string };

function call(port: number, path: string, o: { method?: string; headers?: Record<string, string>; body?: string } = {}): Promise<Reply> {
  return new Promise((done, fail) => {
    const req = request(
      { host: '127.0.0.1', port, path, method: o.method ?? 'GET', headers: { Host: `127.0.0.1:${port}`, ...o.headers } },
      (res) => {
        let body = '';
        res.setEncoding('utf8').on('data', (c: string) => (body += c));
        res.on('end', () => done({ status: res.statusCode ?? 0, headers: res.headers, body }));
      }
    );
    req.on('error', fail);
    req.end(o.body);
  });
}

const servers: PreviewServer[] = [];
const start = async (mode: 'serve' | 'shots', onEvent?: (e: PreviewEvent) => void, ports?: number[]) => {
  const s = await previewServer(site, { mode, onEvent, ports });
  servers.push(s);
  return s;
};
afterAll(async () => {
  for (const s of servers) await s.close();
});

const CSP =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://tiles.example.com; " +
  "img-src 'self' data: blob: https://tiles.example.com; font-src 'self' data: https://tiles.example.com; " +
  "media-src 'self' blob: https://tiles.example.com; connect-src 'self' https://tiles.example.com; worker-src 'self' blob:; " +
  "frame-src 'none'; child-src 'none'; object-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'self'";

describe('документ', () => {
  test('скрипт подмены первым после doctype, до модуля приложения; CSP как у платформы', async () => {
    const s = await start('shots');
    expect(s.origin).toBe(`http://127.0.0.1:${s.port}`);
    const r = await call(s.port, '/');
    expect(r.status).toBe(200);
    expect(r.body.startsWith('<!doctype html><script src="/_pachca/sdk.js" data-mode="shots"></script>\n<html lang="ru">')).toBe(true);
    expect(r.body.indexOf('/_pachca/sdk.js')).toBeLessThan(r.body.indexOf('/assets/app.js'));
    expect(r.headers['content-security-policy']).toBe(CSP);
    expect(appCsp(['tiles.example.com'])).toBe(CSP);
    expect(r.headers['cache-control']).toBe('no-store');
    expect(r.headers['x-content-type-options']).toBe('nosniff');
    expect(r.headers['permissions-policy']).toContain('camera=()');
    expect(r.headers['permissions-policy']).toContain('microphone=()');
    expect(r.headers['permissions-policy']).toContain('geolocation=()');
  });

  test('камера, микрофон и геолокация открыты только объявленным: заголовок документа и allow фрейма', async () => {
    const open = await previewServer({ ...site, devices: ['microphone', 'geolocation', 'camera'] }, { mode: 'serve' });
    servers.push(open);
    const doc = await call(open.port, '/');
    expect(doc.headers['permissions-policy']).toContain('camera=(self)');
    expect(doc.headers['permissions-policy']).toContain('microphone=(self)');
    expect(doc.headers['permissions-policy']).toContain('geolocation=(self)');
    const stand = await call(open.port, '/_pachca/stand/');
    expect(stand.body).toContain('allow="camera; geolocation; microphone"');
    const closed = await call((await start('serve')).port, '/_pachca/stand/');
    expect(closed.body).not.toContain('allow=');
  });

  test('цвет пространства: стиль сразу за sdk.js, раньше стилей приложения, как его ставит Пачка', async () => {
    // Стиль из расчёта пакета, тот же, что пишет sdk.js Пачки
    const css = spaceColorCss({ hue: 155, chroma: 0.15, lightness: 0.56 });
    expect(css).toMatch(/^@layer theme, base, pachca, components, utilities;@layer pachca\{:root\{--pui-space-primary-l:0\.56;--pui-space-primary-c:[^;]+;--pui-space-primary-h:155\}\}$/);
    const s = await previewServer(site, { mode: 'shots', spaceCss: css });
    servers.push(s);
    const r = await call(s.port, '/');
    expect(r.body.startsWith(`<!doctype html><script src="/_pachca/sdk.js" data-mode="shots"></script><style id="pachca-space-color">${css}</style>`)).toBe(true);
    const plain = await start('shots');
    expect((await call(plain.port, '/')).body).not.toContain('pachca-space-color');
  });

  test('?theme=dark: атрибут на <html> и color-scheme после <head>', async () => {
    const s = await start('serve');
    const r = await call(s.port, '/notes/1?theme=dark');
    expect(r.body).toContain('<script src="/_pachca/sdk.js" data-mode="serve"></script>');
    expect(r.body).toContain('<html lang="ru" data-pachca-theme="dark">\n  <head><meta name="color-scheme" content="dark">');
    const light = await call(s.port, '/?theme=sepia');
    expect(light.body).not.toContain('data-pachca-theme');
  });

  test('themed и withScript как у платформы: замена темы, документ без <html>, BOM', () => {
    expect(themed('<html data-pachca-theme="light"><head></head></html>', 'dark')).toBe(
      '<html data-pachca-theme="dark"><head><meta name="color-scheme" content="dark"></head></html>'
    );
    expect(themed('<!doctype html><title>x</title>', 'light')).toBe(
      '<!doctype html><html data-pachca-theme="light"><meta name="color-scheme" content="light"><title>x</title>'
    );
    expect(withScript('﻿<!DOCTYPE html><p>', '<s>')).toBe('﻿<!DOCTYPE html><s><p>');
    expect(withScript('<p>', '<s>')).toBe('<s><p>');
  });

  test('адрес без точки отдаёт документ, файл только из сборки, карты исходников и /_… не отдаются', async () => {
    const s = await start('shots');
    expect((await call(s.port, '/notes/1')).headers['content-type']).toBe('text/html; charset=utf-8');
    expect((await call(s.port, '/index.html')).body).toContain('/_pachca/sdk.js');
    const js = await call(s.port, '/assets/app.js');
    expect([js.status, js.headers['content-type'], js.body]).toEqual([200, 'text/javascript; charset=utf-8', 'console.log(1)']);
    expect((await call(s.port, '/logo.svg')).headers['content-type']).toBe('image/svg+xml');
    expect((await call(s.port, '/assets/nope.js')).status).toBe(404);
    expect((await call(s.port, '/assets/app.js.map')).status).toBe(404);
    expect((await call(s.port, '/assets/..%2Findex.html')).status).toBe(404);
    expect((await call(s.port, '/_x')).status).toBe(404);
    expect((await call(s.port, '/.env')).status).toBe(404);
    expect((await call(s.port, '/_pachca/sdk.js')).body).toBe('/* sdk */');
  });

  test('/favicon.ico: без своего файла пустой ответ 204, свой файл отдаётся', async () => {
    const s = await start('shots');
    const none = await call(s.port, '/favicon.ico');
    expect([none.status, none.body]).toEqual([204, '']);
    const own = await previewServer({ ...site, files: new Map([...site.files, ['favicon.ico', Buffer.from('ico')]]) }, { mode: 'shots' });
    servers.push(own);
    const ico = await call(own.port, '/favicon.ico');
    expect([ico.status, ico.headers['content-type'], ico.body]).toEqual([200, 'image/x-icon', 'ico']);
  });
});

describe('снимки и файлы', () => {
  test('/_pachca/shot/<имя>: cookie снимка с портом сервера и переход на его адрес с темой; без имени cookie стирается', async () => {
    const s = await start('shots');
    const r = await call(s.port, '/_pachca/shot/notes?theme=dark');
    expect(r.status).toBe(302);
    expect(r.headers.location).toBe('/notes?theme=dark');
    expect(r.headers['set-cookie']).toEqual([`pachca-preview-shot-${s.port}=notes; Path=/; SameSite=Lax`]);
    expect((await call(s.port, '/_pachca/shot/home')).headers.location).toBe('/?tab=1');
    const clear = await call(s.port, '/_pachca/shot/?to=%2Fx%2Fy&theme=light');
    expect(clear.headers.location).toBe('/x/y?theme=light');
    expect(clear.headers['set-cookie']).toEqual([`pachca-preview-shot-${s.port}=; Path=/; SameSite=Lax; Max-Age=0`]);
    expect((await call(s.port, '/_pachca/shot/?to=%2F%2Fevil.example')).status).toBe(400);
    expect((await call(s.port, '/_pachca/shot/nope')).status).toBe(404);
  });

  test('/_files/<uuid>: картинка-заглушка с именем, текст для остального, dl=1 даёт attachment', async () => {
    const s = await start('shots');
    const uuid = '0b6f7c1e-8d2a-4c3b-9e4f-5a6b7c8d9e0f';
    const img = await call(s.port, `/_files/${uuid}?exp=1&sig=preview&name=a.png`);
    expect(img.headers['content-type']).toBe('image/svg+xml');
    expect(img.body).toContain('a.png');
    expect(img.headers['content-disposition']).toBeUndefined();
    const doc = await call(s.port, `/_files/${uuid}?name=${encodeURIComponent('Договор.pdf')}&dl=1`);
    expect(doc.headers['content-type']).toBe('text/plain; charset=utf-8');
    expect(doc.body).toBe('Пример файла Договор.pdf\n');
    expect(doc.headers['content-disposition']).toBe(`attachment; filename*=UTF-8''${encodeURIComponent('Договор.pdf')}`);
  });

  test('стенд: три фрейма из видов снимков, список снимков, свой CSP', async () => {
    const s = await start('serve');
    const r = await call(s.port, '/_pachca/stand/');
    expect(r.headers['content-security-policy']).toBe("default-src 'self'; frame-src 'self'");
    expect([...r.body.matchAll(/<iframe data-frame[^>]*width="(\d+)" height="(\d+)"/g)].map((m) => `${m[1]}x${m[2]}`)).toEqual(['350x720', '390x844', '1100x760']);
    expect(r.body).toContain('<option value="notes">notes · /notes</option>');
    // шаги снимка стенд не нажимает: подсказка в списке
    expect(r.body).toContain('<option value="home">home · /?tab=1 · нажмите «Добавить»</option>');
    expect(r.body).not.toMatch(/<script>|style="/);
    expect((await call(s.port, '/_pachca/stand')).headers.location).toBe('/_pachca/stand/');
    expect((await call(s.port, '/_pachca/stand.js')).body).toBe('/* stand */');
    expect((await call(s.port, '/_pachca/stand.css')).headers['content-type']).toBe('text/css; charset=utf-8');
  });
});

describe('защита', () => {
  test('/_pachca/widget/<имя>: карточка с функцией и высотой, имя снимка у скрипта подмены, чужое имя 404; на стенде ползунок ширины', async () => {
    const s = await start('serve');
    const r = await call(s.port, '/_pachca/widget/card?theme=dark');
    expect(r.status).toBe(200);
    expect(r.headers['content-security-policy']).toBe(CSP);
    expect(r.body).toContain('<script src="/_pachca/sdk.js" data-mode="serve" data-shot="card"></script>');
    expect(r.body).toContain('data-pachca-theme="dark"');
    expect(r.body).toContain('{&#34;fn&#34;:&#34;notes.card&#34;,&#34;args&#34;:{&#34;id&#34;:1},&#34;height&#34;:320}');
    expect((await call(s.port, '/_pachca/widget.js')).body).toBe('/* widget */');
    expect((await call(s.port, '/_pachca/widget.css')).headers['content-type']).toContain('text/css');
    expect((await call(s.port, '/_pachca/widget/nope')).status).toBe(404);
    const stand = (await call(s.port, '/_pachca/stand/')).body;
    expect(stand).toContain('id="widget-width" type="range" min="260" max="380"');
    expect(stand).toContain('data-widget="card" title="card" width="412" height="352"');
  });

  test('виджет вне аудитории сотрудника снимка: страница просит заглушку той же высоты, функцию не зовёт', () => {
    const page = widgetPage({ name: 'card', fn: 'notes.card', args: {}, height: 320, path: '/', closed: { audiences: ['voters'], actor: [] } });
    expect(page).toContain('{&#34;fn&#34;:&#34;notes.card&#34;,&#34;args&#34;:{},&#34;height&#34;:320,&#34;closed&#34;:true}');
    expect(WIDGET_ENTRY).toContain('if (closed) {');
    expect(WIDGET_CSS).toContain('#widget[data-closed]');
  });

  test('405 на PUT, 421 на чужой Host, слушает только 127.0.0.1', async () => {
    const s = await start('shots');
    expect((await call(s.port, '/', { method: 'PUT' })).status).toBe(405);
    expect((await call(s.port, '/', { headers: { Host: `evil.example:${s.port}` } })).status).toBe(421);
    expect((await call(s.port, '/', { headers: { Host: `localhost:${s.port}` } })).status).toBe(200);
    await expect(call(s.port, '/', { headers: { Host: '127.0.0.1' } })).resolves.toMatchObject({ status: 421 });
  });

  test('события страницы: только serve, только свой Origin, до 64 КБ', async () => {
    const got: PreviewEvent[] = [];
    const s = await start('serve', (e) => got.push(e));
    const body = JSON.stringify({ events: [{ kind: 'missing', name: 'notes.list', args: {} }, { nope: 1 }] });
    const own = await call(s.port, '/_pachca/events', { method: 'POST', headers: { Origin: s.origin }, body });
    expect(own.status).toBe(204);
    expect(got).toEqual([{ kind: 'missing', name: 'notes.list', args: {} }]);
    expect((await call(s.port, '/_pachca/events', { method: 'POST', headers: { Origin: 'http://evil.example' }, body })).status).toBe(403);
    expect((await call(s.port, '/_pachca/events', { method: 'POST', body })).status).toBe(403);
    const big = JSON.stringify({ events: [{ kind: 'error', message: 'x'.repeat(70_000) }] });
    expect((await call(s.port, '/_pachca/events', { method: 'POST', headers: { Origin: s.origin }, body: big })).status).toBe(413);
    const shots = await start('shots');
    expect((await call(shots.port, '/_pachca/events', { method: 'POST', headers: { Origin: shots.origin }, body })).status).toBe(404);
  });

  test('порты по порядку: занятый пропускается, все заняты дают PortBusyError', async () => {
    const first = await start('shots');
    const second = await start('shots', undefined, [first.port, 0]);
    expect(second.port).not.toBe(first.port);
    await expect(previewServer(site, { mode: 'shots', ports: [first.port] })).rejects.toBeInstanceOf(PortBusyError);
  });
});
