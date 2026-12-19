// Страница виджета в просмотре `/_pachca/widget/<имя>`: карточка сообщения той же ширины и высоты, что в чате Пачки.
// Блоки рисует `Widget` из @pachca/app-react/ui, стили приложения сюда не попадают, как и в чат.
import type { PreviewWidget } from './site.js';

/** Отступ карточки от края страницы: на снимке видна её рамка. */
export const WIDGET_MARGIN = 16;

/** Имена сотрудников в просмотре: в чате их подставляет Пачка по `userId`. Среди них длинное, оно ломает узкую вёрстку. */
const PEOPLE = ['Мария Белова', 'Константин Преображенский-Оболенский', 'Лев Ковалёв', 'Анна Смирнова', 'Тимур Галиев', 'Вера Никитина'];

/** Текст заглушки на месте виджета, когда он закрыт сотруднику. */
export const STUB_TEXT = 'Виджет недоступен';

/** Точка входа страницы: собирается из папки приложения, поэтому React и набор компонентов те же, что у экранов. */
export const WIDGET_ENTRY = `import { createElement } from "react";
import { createRoot } from "react-dom/client";
import { Widget } from "@pachca/app-react/ui";
import "@pachca/app-react/ui.css";
const people = ${JSON.stringify(PEOPLE)};
const person = (id) => ({ name: people[(Number(id) || 0) % people.length] });
const card = document.getElementById("widget");
const { fn, args, height, closed } = JSON.parse(card.dataset.widget);
card.style.height = height + "px";
// Сотрудник вне аудиторий функции: Пачка не зовёт её и рисует заглушку той же высоты
if (closed) {
  card.dataset.closed = "";
  card.textContent = ${JSON.stringify(STUB_TEXT)};
} else createRoot(card).render(createElement(Widget, { fn: { _name: fn, _kind: "widget" }, args, person }));
`;

/** Карточка в чате Пачки: рамка, отступ 12 и обрезка. Высота вместе с рамкой, ширина от места, но не больше 380. */
export const WIDGET_CSS = `body { margin: 0; padding: ${WIDGET_MARGIN}px; background: var(--pui-background); }
#widget { box-sizing: border-box; width: 100%; max-width: 380px; overflow: clip; padding: 12px; border: 1px solid var(--pui-border); border-radius: 8px; background: var(--pui-card); }
#widget[data-closed] { display: flex; align-items: center; justify-content: center; font: 14px/20px system-ui, sans-serif; color: var(--pui-muted); }
`;

const esc = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function widgetPage(w: PreviewWidget): string {
  return `<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${esc(w.name)}</title>
  <link rel="stylesheet" href="/_pachca/widget.css">
  <script src="/_pachca/widget.js" type="module"></script>
</head>
<body><div id="widget" data-widget="${esc(JSON.stringify({ fn: w.fn, args: w.args, height: w.height, ...(w.closed ? { closed: true } : {}) }))}"></div></body>
</html>
`;
}
