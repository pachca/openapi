// Страницы команд для человека (`ship --html`, `audit --html`): файл открывают с диска и пересылают, поэтому в нём всё своё.
// Ни скриптов, ни внешних адресов (их закрывает и CSP), темы по настройке системы. Текст приложения вставляют через `esc`.
import { esc } from './text.js';

/** Документ целиком. `css` добавляет стили страницы к общим. */
export const page = (title: string, body: string, css = '') => `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>${esc(title)}</title>
<style>
${CSS}${css}</style>
</head>
<body>
<main>
${body}
</main>
</body>
</html>
`;

export const mark = (tone: 'new' | 'gone' | 'warn', text: string) => `<span class="mark ${tone}">${esc(text)}</span>`;
/** Строки «название: значение». Значение уже размечено. */
export const facts = (rows: readonly (readonly [label: string, html: string])[]) =>
  rows.length ? `<dl>${rows.map(([label, html]) => `<div><dt>${esc(label)}</dt><dd>${html}</dd></div>`).join('')}</dl>` : '';
export const when = (at: Date) => at.toLocaleString('ru-RU', { dateStyle: 'long', timeStyle: 'long' });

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
