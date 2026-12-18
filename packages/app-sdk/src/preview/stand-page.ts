// Стенд `/_pachca/stand/` показывает приложение сразу в сайдбаре, в мобильном приложении и в основном окне Пачки.
// Без inline-кода, скрипт и стили отдельными файлами (CSP стенда только свои).
import type { PreviewSite } from './site.js';
import { deviceAllow } from './csp.js';
import { controlsParam, DESKTOP_CONTROLS } from './host-controls.js';
import { VIEWS, WIDGET_VIEWS } from './views.js';
import { WIDGET_MARGIN } from './widget-page.js';

const esc = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const FRAMES = [
  { view: VIEWS.panel, caption: 'Сайдбар' },
  { view: VIEWS.phone, caption: 'Мобильное приложение' },
  { view: VIEWS.window, caption: 'Основное окно' },
] as const;

export function standPage(site: Pick<PreviewSite, 'title' | 'shots' | 'widgets' | 'hasPreview' | 'stub' | 'devices'>): string {
  const allow = deviceAllow(site.devices);
  const allowAttr = allow ? ` allow="${allow}"` : '';
  // Стенд берёт у снимка ответы и сотрудника, а шаги click нажимают руками: подсказка в списке
  const options = site.shots
    .map((s) => {
      const steps = s.click.length ? ` · нажмите ${s.click.map((c) => `«${c}»`).join(', ')}` : '';
      return `<option value="${esc(s.name)}">${esc(`${s.name} · ${s.path}${steps}`)}</option>`;
    })
    .join('');
  const frames = FRAMES.map(
    (f) =>
      `<figure><figcaption>${f.caption} · ${f.view.width}</figcaption>` +
      `<iframe${allowAttr} data-frame${f.view.touch ? '' : ` data-controls="${controlsParam(DESKTOP_CONTROLS)}"`} title="${f.caption}" width="${f.view.width}" height="${f.view.height}"></iframe></figure>`
  ).join('\n    ');
  const wide = WIDGET_VIEWS.widget.width;
  const narrow = WIDGET_VIEWS['widget-narrow'].width;
  const widgets = site.widgets.length
    ? `
  <section class="widgets">
    <label>Виджеты в сообщениях, ширина <input id="widget-width" type="range" min="${narrow}" max="${wide}" value="${wide}"> <output id="widget-size">${wide}</output></label>
    <div class="frames">
    ${site.widgets
      .map(
        (w) =>
          `<figure><figcaption>${esc(`${w.name} · height ${w.height} · нажатие открывает ${w.path}`)}</figcaption>` +
          `<iframe data-widget="${esc(w.name)}" title="${esc(w.name)}" width="${wide + WIDGET_MARGIN * 2}" height="${w.height + WIDGET_MARGIN * 2}"></iframe></figure>`
      )
      .join('\n    ')}
    </div>
  </section>`
    : '';
  const noPreview = site.hasPreview || site.stub
    ? ''
    : '\n  <p class="note warn">preview.ts нет: экраны без примеров ответов, пример в AGENTS.md («Проверка и отладка»).</p>';
  return `<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${esc(site.title)} · просмотр</title>
  <link rel="stylesheet" href="/_pachca/stand.css">
  <script src="/_pachca/stand.js" defer></script>
</head>
<body>
  <header class="bar">
    <strong class="name">${esc(site.title)}</strong>
    <span class="theme" role="radiogroup" aria-label="Тема">
      <label><input type="radio" name="theme" value="light"> Светлая</label>
      <label><input type="radio" name="theme" value="dark"> Тёмная</label>
    </span>
    <label>Снимок <select id="shot"><option value="">без снимка</option>${options}</select></label>
    <form id="go"><label>Адрес экрана <input id="path" value="/" spellcheck="false" autocomplete="off"></label> <button type="submit">Открыть</button></form>
  </header>
  <p class="note">Функции не выполняются: ответы из preview.ts. В Пачку ничего не уходит. После правок остановите просмотр и запустите снова.</p>
  <p class="note">Касание без наведения, как в мобильном приложении Пачки, видно на снимках <code>--shots</code> и в копии приложения на телефоне. В браузере компьютера мышь остаётся мышью. У каждого фрейма свои примеры, и добавленное в одном не появится в другом.</p>${noPreview}
  <main class="frames">
    ${frames}
  </main>${widgets}
</body>
</html>
`;
}

export const STAND_CSS = `:root { color-scheme: light dark; --bg: #f4f5f7; --fg: #1f2329; --muted: #6b6f7a; --line: #d9dce3; --frame: #ffffff; }
@media (prefers-color-scheme: dark) { :root { --bg: #17191d; --fg: #e8eaee; --muted: #9aa0ab; --line: #343842; --frame: #1f2227; } }
* { box-sizing: border-box; }
body { margin: 0; padding: 16px 24px 32px; background: var(--bg); color: var(--fg); font: 14px/1.45 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
.bar { display: flex; flex-wrap: wrap; gap: 12px 20px; align-items: center; margin-bottom: 8px; }
.name { font-size: 16px; margin-right: 8px; }
.theme { display: inline-flex; gap: 12px; }
form { display: inline-flex; gap: 8px; align-items: center; margin: 0; }
input[type="text"], input:not([type]), select { font: inherit; color: inherit; background: var(--frame); border: 1px solid var(--line); border-radius: 6px; padding: 4px 8px; }
input:not([type]) { width: 220px; }
button { font: inherit; color: inherit; background: var(--frame); border: 1px solid var(--line); border-radius: 6px; padding: 4px 12px; cursor: pointer; }
.note { margin: 4px 0; color: var(--muted); max-width: 960px; }
.note.warn { color: #b26b00; }
code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 13px; }
.widgets { margin-top: 24px; }
.widgets label { display: inline-flex; gap: 8px; align-items: center; }
.frames { display: flex; gap: 24px; align-items: flex-start; overflow-x: auto; padding: 16px 0 8px; }
figure { margin: 0; flex: none; }
figcaption { color: var(--muted); margin-bottom: 6px; }
iframe { display: block; border: 1px solid var(--line); border-radius: 8px; background: var(--frame); }
`;
