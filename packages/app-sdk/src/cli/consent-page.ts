// Отчёт `ship --html`: список, который ждёт согласия, одной страницей для человека. Файл открывают с диска и пересылают,
// поэтому в нём всё своё: ни скриптов, ни внешних адресов (их закрывает и CSP), темы по настройке системы.
import type { AppEntry, AppEntryDiff, AppEntryRights, AppPermissionItem } from '../generated/pachca.js';
import { KIND_TEXT, rightsRows } from './report.js';
import { esc } from './text.js';

export interface ConsentPage {
  name: string;
  app: string;
  mode: string;
  /** Версий ещё нет: сравнивать не с чем, пометки «новая» у точек входа лишние. */
  first: boolean;
  at: Date;
  items: AppPermissionItem[];
  entries?: AppEntry[];
  diff?: AppEntryDiff[];
  migrations?: string[];
  /** `docs` функций из объявлений: в ответе Пачки описаний нет. */
  docs: Record<string, string | undefined>;
  /** Где согласиться в Пачке. Нет, если Пачка адрес не прислала. */
  url?: string;
  command: string;
}

const mark = (tone: 'new' | 'gone' | 'warn', text: string) => ` <span class="mark ${tone}">${text}</span>`;
const list = (rows: string[]) => (rows.length ? `<ul>\n${rows.join('\n')}\n</ul>` : '<p class="hint">Без изменений.</p>');

const item = (i: AppPermissionItem) => {
  const badge = i.removed ? mark('gone', 'убрано') : i.new ? mark('new', 'новое') : '';
  const scope = i.scope && i.kind !== 'net' ? ` <code>${esc(i.scope)}</code>` : '';
  return `<li>${esc(i.text)}${scope}${badge}${i.kind === 'warn' ? mark('warn', 'обратите внимание') : ''}</li>`;
};

const rights = (r: AppEntryRights | undefined, title?: string) => {
  const rows = rightsRows(r).map(([label, value]) => `<div><dt>${label}</dt><dd>${esc(value)}</dd></div>`);
  return rows.length ? `${title ? `<p class="part">${title}</p>` : ''}<dl>${rows.join('')}</dl>` : '';
};

export function consentPage(p: ConsentPage): string {
  const kinds = new Map(p.entries?.map((e) => [e.fn, e.kind]));
  const card = (fn: string, body: string, badge = '') => {
    const kind = kinds.get(fn);
    const docs = p.docs[fn];
    return `<li><h3><code>${esc(fn)}</code>${kind ? ` <span class="kind">${esc(KIND_TEXT[kind] ?? kind)}</span>` : ''}${badge}</h3>${docs ? `<p>${esc(docs)}</p>` : ''}${body}</li>`;
  };
  const change = (d: AppEntryDiff) => {
    if (d.status === 'removed') return card(d.fn, '', mark('gone', 'убрана'));
    if (d.status === 'added') return card(d.fn, rights(d.added), p.first ? '' : mark('new', 'новая'));
    return card(d.fn, rights(d.added, 'Добавлено') + rights(d.removed, 'Убрано'), mark('new', 'изменена'));
  };
  const same = !p.first && !p.items.some((i) => i.new || i.removed);
  const all = p.first || !p.entries?.length ? '' : `
<details><summary>Все точки входа: ${p.entries.length}</summary>
${list(p.entries.map((e) => card(e.fn, rights(e.rights))))}
</details>`;
  const entries = p.diff && p.entries ? `
<section>
<h2>Точки входа</h2>
<p class="hint">Открытые функции, задания, вебхуки и обработчики событий: кто их запускает и к чему они обращаются вместе с функциями, которые вызывают.</p>
${list(p.diff.map(change))}${all}
</section>` : '';
  const base = p.migrations ? `
<section>
<h2>База</h2>
${list(p.migrations.map((m) => `<li>${esc(m)}</li>`))}
</section>` : '';
  return `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>Согласие на права · ${esc(p.name)}</title>
<style>
${CSS}</style>
</head>
<body>
<main>
<header>
<p class="hint">Согласие на права приложения</p>
<h1>${esc(p.name)}</h1>
<p>Версия ещё не загружена. Она загрузится, когда человек согласится со списком ниже.</p>
<dl><div><dt>приложение</dt><dd><code>${esc(p.app)}</code></dd></div><div><dt>режим</dt><dd>${p.mode === 'production' ? 'рабочее приложение' : `копия ${esc(p.mode)}`}</dd></div><div><dt>составлен</dt><dd>${p.at.toLocaleString('ru-RU', { dateStyle: 'long', timeStyle: 'long' })}</dd></div></dl>
</header>
<section>
<h2>Что приложение сможет</h2>
${same ? '<p class="hint">Права прежние, изменилось другое.</p>\n' : ''}${list(p.items.map(item))}
</section>${entries}${base}
<section>
<h2>Как согласиться</h2>
${p.url ? `<p>Владелец или администратор соглашается в Пачке: <a href="${esc(p.url)}">открыть права новой версии</a>, кнопка «Разрешить эти права».</p>
<p>Или ответьте` : '<p>Ответьте'} согласием тому, кто прислал отчёт, или выполните команду в папке приложения:</p>
<pre>${esc(p.command)}</pre>
<p class="hint">Согласие действует только для приложения <code>${esc(p.app)}</code> и только на права из этого списка. У рабочего приложения и каждой его копии оно своё. Изменения базы и код команда второй раз не сверяет, поэтому до загрузки папку не меняют.</p>
</section>
</main>
</body>
</html>
`;
}

const CSS = `:root { color-scheme: light dark; --bg: #f4f5f7; --card: #ffffff; --fg: #1f2329; --muted: #626773; --line: #e1e4ea; --new: #0b6b3a; --new-bg: #dff3e6; --gone: #a1262c; --gone-bg: #fbe5e6; --warn: #7a4b00; --warn-bg: #fdeecb; }
@media (prefers-color-scheme: dark) { :root { --bg: #17191d; --card: #1f2227; --fg: #e8eaee; --muted: #9aa0ab; --line: #343842; --new: #7ddba0; --new-bg: #163524; --gone: #ff9a9e; --gone-bg: #43201f; --warn: #f2c46d; --warn-bg: #3d2f12; } }
* { box-sizing: border-box; }
body { margin: 0; padding: 32px 16px 48px; background: var(--bg); color: var(--fg); font: 15px/1.5 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; overflow-wrap: anywhere; }
main { max-width: 760px; margin: 0 auto; }
h1, h2, h3, p, ul, dl, dd, pre { margin: 0; padding: 0; }
h1 { font-size: 26px; line-height: 1.25; margin-bottom: 8px; }
h2 { font-size: 18px; margin-bottom: 8px; }
h3 { font-size: 15px; }
header, section { background: var(--card); border: 1px solid var(--line); border-radius: 12px; padding: 20px; margin-bottom: 16px; }
ul { list-style: none; }
li { padding: 10px 0; border-top: 1px solid var(--line); }
li:first-child { border-top: 0; }
li:last-child { padding-bottom: 0; }
code, pre { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 13px; }
section p + p { margin-top: 8px; }
a { color: inherit; }
pre { margin: 12px 0; padding: 12px; border-radius: 8px; background: var(--bg); white-space: pre-wrap; }
dl { margin-top: 8px; font-size: 14px; }
dl div { display: grid; grid-template-columns: 180px 1fr; gap: 12px; padding: 2px 0; }
dt, .hint, .kind { color: var(--muted); }
dt::first-letter { text-transform: uppercase; }
.hint, .part { font-size: 14px; }
.part { margin-top: 8px; font-weight: 600; }
.kind { font-weight: 400; }
.mark { display: inline-block; padding: 0 8px; border-radius: 6px; font-size: 13px; font-weight: 500; white-space: nowrap; }
.new { color: var(--new); background: var(--new-bg); }
.gone { color: var(--gone); background: var(--gone-bg); }
.warn { color: var(--warn); background: var(--warn-bg); }
details { margin-top: 12px; border-top: 1px solid var(--line); padding-top: 12px; }
summary { cursor: pointer; font-weight: 600; }
@media (max-width: 520px) { dl div { grid-template-columns: 1fr; gap: 0; padding: 4px 0; } }
`;
