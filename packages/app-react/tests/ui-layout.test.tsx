import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { act, useEffect, useState, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { err } from "@pachca/app-sdk";
import { Banner } from "../src/ui/Banner.tsx";
import { Button } from "../src/ui/Button.tsx";
import { IconButton } from "../src/ui/IconButton.tsx";
import { Counter } from "../src/ui/Counter.tsx";
import { Card } from "../src/ui/Card.tsx";
import { Divider } from "../src/ui/Divider.tsx";
import { Empty } from "../src/ui/Empty.tsx";
import { Facts } from "../src/ui/Facts.tsx";
import { Grid } from "../src/ui/Grid.tsx";
import { Heading } from "../src/ui/Heading.tsx";
import { List } from "../src/ui/List.tsx";
import { Tabs } from "../src/ui/Tabs.tsx";
import { ListItem } from "../src/ui/ListItem.tsx";
import { LoadMore } from "../src/ui/LoadMore.tsx";
import { Page } from "../src/ui/Page.tsx";
import { Progress } from "../src/ui/Progress.tsx";
import { Row } from "../src/ui/Row.tsx";
import { SearchInput } from "../src/ui/SearchInput.tsx";
import { SettingsRow } from "../src/ui/SettingsRow.tsx";
import { Sheet } from "../src/ui/Sheet.tsx";
import { Tag } from "../src/ui/Tag.tsx";
import { Stack } from "../src/ui/Stack.tsx";
import { Stat } from "../src/ui/Stat.tsx";
import { Text } from "../src/ui/Text.tsx";
import { Toolbar } from "../src/ui/Toolbar.tsx";
import { Tooltip } from "../src/ui/Tooltip.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let el: HTMLElement;
let root: Root;
let errors: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  errors = vi.spyOn(console, "error").mockImplementation(() => {});
  el = document.createElement("div");
  document.body.append(el);
  root = createRoot(el);
});
afterEach(async () => {
  await act(async () => root.unmount());
  el.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const show = (node: ReactNode) => act(async () => root.render(node));
const $ = <E extends HTMLElement = HTMLElement>(selector: string): E => {
  const found = el.querySelector<E>(selector);
  assert.ok(found, selector);
  return found;
};
const click = (target: HTMLElement) =>
  act(async () => {
    target.click();
  });
const deferred = () => {
  let resolve!: () => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<void>((ok, no) => {
    resolve = ok;
    reject = no;
  });
  return { promise, resolve, reject };
};
const toasts = () => [...document.querySelectorAll(".pui-toast")].map((toast) => toast.textContent).join(" ");

test("Page: вкладки и кнопки в верхней строке, содержимое в main", async () => {
  await show(
    <Page tabs={<b>вкладки</b>} actions={<Button>Заявка</Button>} width="narrow">
      <p>содержимое</p>
    </Page>
  );
  expect($("main").textContent).toBe("содержимое");
  expect($(".pui-page-tabs").textContent).toBe("вкладки");
  expect($(".pui-page-actions button").textContent).toBe("Заявка");
  expect(el.querySelector(".pui-page-narrow")).not.toBeNull();
});

test("Page: без вкладок и кнопок верхней строки нет, экран внутри экрана не рисует второй main", async () => {
  await show(
    <Page>
      <Page actions={<Button>Заявка</Button>}>внутри</Page>
    </Page>
  );
  expect(el.querySelectorAll("main")).toHaveLength(1);
  expect(el.querySelectorAll(".pui-page-head")).toHaveLength(1);
  expect(el.querySelectorAll(".pui-page-inside")).toHaveLength(1);
  // По умолчанию во всю ширину: предела 1120 нет
  expect(el.querySelectorAll(".pui-page-full")).toHaveLength(2);
  const css = readFileSync("src/ui/css/20-layout.css", "utf8");
  expect(css).not.toContain("pui-page-wide");
  expect(css).not.toContain("1120px");
});

test("Button: narrowIcon добавляет скрытый значок для узкой шапки, вместе с icon не действует", async () => {
  await show(
    <>
      <Button narrowIcon="plus">Добавить</Button>
      <Button icon="settings" narrowIcon="plus">Настройки</Button>
      <Button>Закрыть</Button>
    </>
  );
  const [compact, both, plain] = [...el.querySelectorAll("button")];
  expect(compact.classList.contains("pui-button-compact")).toBe(true);
  expect(compact.querySelector(".pui-compact-icon")).not.toBeNull();
  expect(compact.textContent).toBe("Добавить");
  expect(both.classList.contains("pui-button-compact")).toBe(false);
  expect(both.classList.contains("pui-button-with-icon")).toBe(true);
  expect(both.querySelector(".pui-compact-icon")).toBeNull();
  expect(plain.querySelector("svg")).toBeNull();
});

test("Page: с title две строки (заголовок, поиск и кнопки сверху, вкладки ниже), без title вкладки, поиск и кнопки в одной", async () => {
  await show(
    <Page title="Участники" search={<i>поиск</i>} tabs={<b>вкладки</b>} actions={<Button>Добавить</Button>}>
      тело
    </Page>
  );
  expect(el.querySelectorAll(".pui-page-head")).toHaveLength(1);
  expect($(".pui-page-head").classList.contains("pui-page-head-rows")).toBe(true);
  expect([...$(".pui-page-bar").children].map((c) => `${c.className}:${c.textContent}`)).toEqual([
    "pui-page-title:Участники",
    "pui-page-search:поиск",
    "pui-page-actions:Добавить",
  ]);
  expect($(".pui-page-head-rows").lastElementChild?.className).toBe("pui-page-tabs");

  await show(
    <Page search={<i>поиск</i>} tabs={<b>вкладки</b>} actions={<Button>Добавить</Button>}>
      тело
    </Page>
  );
  expect(el.querySelector(".pui-page-bar")).toBeNull();
  expect([...$(".pui-page-head").children].map((c) => c.className)).toEqual(["pui-page-tabs", "pui-page-search", "pui-page-actions"]);
  expect($(".pui-page-head").classList.contains("pui-page-head-search")).toBe(true);

  await show(<Page title="Только заголовок">тело</Page>);
  expect(el.querySelector(".pui-page-tabs")).toBeNull();
  expect($(".pui-page-title").textContent).toBe("Только заголовок");
  expect($(".pui-page-head").classList.contains("pui-page-head-search")).toBe(false);
});

test("Page: back ставит стрелку «Назад» перед заголовком, многоточие остаётся у текста", async () => {
  await show(
    <Page title="Опрос" back={<a href="/polls" />}>
      тело
    </Page>
  );
  const title = $(".pui-page-title");
  expect(title.classList.contains("pui-page-title-back")).toBe(true);
  expect([...title.children].map((c) => c.className)).toEqual(["pui-icon-button pui-icon-button-md", "pui-page-title-text"]);
  const arrow = $<HTMLAnchorElement>(".pui-page-title > .pui-icon-button");
  expect(arrow.tagName).toBe("A");
  expect(arrow.getAttribute("href")).toBe("/polls");
  expect(arrow.getAttribute("aria-label")).toBe("Назад");
  expect($(".pui-page-title-text").textContent).toBe("Опрос");
  const css = readFileSync("src/ui/css/20-layout.css", "utf8");
  expect(css).toContain(".pui-page-title-back { display: flex; align-items: center; gap: 12px; overflow: visible; }");
  // Кнопка стоит на 20 пикселях от края, как текст заголовка без стрелки: отрицательного отступа у неё нет
  expect(css).not.toContain(".pui-page-back");

  // Без стрелки заголовок остаётся простым текстом
  await show(<Page title="Опросы">тело</Page>);
  expect(el.querySelector(".pui-page-title > .pui-icon-button")).toBeNull();
  expect($(".pui-page-title").children).toHaveLength(0);
});

test("Page: дорожка поиска в шапке с заголовком только при поиске, кнопки в предпоследней дорожке, в узкой шапке заголовку не меньше 96", () => {
  const css = readFileSync("src/ui/css/20-layout.css", "utf8");
  // Пустая дорожка поиска забирала до 372 пикселей у заголовка: сетка растит её раньше 1fr
  expect(css).toContain(".pui-page-head-rows { --pui-bar-end: 0px; display: grid; grid-template-columns: minmax(160px, 1fr) max-content var(--pui-bar-end);");
  expect(css).toContain(".pui-page-head-rows.pui-page-head-search { grid-template-columns: minmax(160px, 1fr) minmax(172px, 372px) max-content var(--pui-bar-end); }");
  expect(css).toContain(".pui-page-head-rows > .pui-page-bar > .pui-page-actions { grid-row: 1; grid-column: -3;");
  expect(css).toContain(".pui-page-head-rows, .pui-page-head-rows.pui-page-head-search { grid-template-columns: minmax(min(96px, 100%), 1fr) minmax(0, max-content) var(--pui-bar-end); }");
});

test("Page: шапка без заголовка с поиском в узком окне: кнопки перед углом Пачки, вкладки при тесноте ниже, поиск последней строкой во всю ширину", () => {
  const css = readFileSync("src/ui/css/20-layout.css", "utf8");
  const block = css.slice(css.indexOf("Шапка без заголовка с поиском"));
  // Шапка оставляет угол всем строкам, кроме поиска под ними: он один заходит в место угла
  expect(block).toMatch(/@container pui \(max-width: 700px\) \{\s+:root\[data-pachca-controls\] \.pui-page:not\(\.pui-page-inside\) > \.pui-page-head-search:not\(\.pui-page-head-rows\) > \.pui-page-search:not\(:only-child\) \{ margin-right: calc\(-1 \* var\(--pui-controls-end\)\); \}/);
  // Вкладки и кнопки: кнопки всегда в верхней строке и несут отступ под угол сами, шапка без отступа, поиску заходить некуда
  const both = ":not(.pui-page-head-rows):has(> .pui-page-tabs):has(> .pui-page-actions)";
  expect(block).toContain(`> .pui-page-head${both} > .pui-page-search { margin-right: 0; }`);
  expect(block).toContain(`> .pui-page-head${both} > .pui-page-actions { padding-right: var(--pui-controls-end); }`);
  // Кнопки со значками под вкладки не уходят, вкладки не опускаются: одна строка, вкладки прокручиваются, поиск в узком окне своей строкой.
  // Кнопки без значка в узком окне уходят под вкладки, когда рядом им тесно (тест «кнопка без значка» ниже)
  expect(css).not.toContain("уходят под вкладки: угол");
  expect(css).toContain(".pui-page-head:not(.pui-page-head-rows):has(> .pui-page-tabs):has(> :is(.pui-page-actions, .pui-page-search)) { flex-wrap: nowrap; }");
  expect(css).not.toContain("row-reverse");
  // Кнопки-значки в верхней строке рядом со сжатыми вкладками, как в шапке без поиска
  expect(css).toContain(
    ".pui-page-head.pui-page-head-search:not(.pui-page-head-rows):has(> .pui-page-actions):not(:has(> .pui-page-actions > :not(.pui-icon-button, .pui-button-with-icon, .pui-button-compact, [data-base-ui-focus-guard], [aria-owns]))) > .pui-page-tabs { flex-basis: 0; }"
  );
});

test("Page: вкладки и поиск без кнопок в узком окне: вкладки занимают верхнюю строку, поиск под ними, а не под кнопкой Пачки", async () => {
  await show(<Page tabs={<span>Моя техника</span>} search={<SearchInput value="" onChange={() => {}} />} actions={false} />);
  expect($(".pui-page-head").matches(".pui-page-head-search:not(.pui-page-head-rows, :has(> .pui-page-actions))")).toBe(true);
  const css = readFileSync("src/ui/css/20-layout.css", "utf8");
  expect(css).toContain(".pui-page-head.pui-page-head-search:not(.pui-page-head-rows, :has(> .pui-page-actions)) > .pui-page-tabs { flex-basis: 100%; }");
});

test("Page: общие вкладки без кнопок и поиск раздела в широком окне одной строкой, как вкладки, кнопки и поиск; в узком поиск второй строкой", async () => {
  await show(
    <Page tabs={<span>Заявки</span>}>
      <SearchInput head value="" onChange={() => {}} />
    </Page>
  );
  const head = $(".pui-page-head");
  expect(head.className).toBe("pui-page-head pui-page-head-search");
  expect([...head.children].map((c) => c.className)).toEqual(["pui-page-tabs", "pui-page-search"]);
  const css = readFileSync("src/ui/css/20-layout.css", "utf8");
  // Одна строка и без кнопок: прежде правило требовало кнопок, и поиск переносился без оформления, по 360 с отступом 12 слева
  const row = ".pui-page-head:not(.pui-page-head-rows):has(> .pui-page-tabs):has(> :is(.pui-page-actions, .pui-page-search))";
  expect(css).toContain(`${row} { flex-wrap: nowrap; }`);
  // Поиск сжимается первым и не уже 160, вкладки следом и прокручиваются. С весом 4 поиск и вкладки сжимались вместе: на 701–820
  // последняя вкладка обрезалась, пока поиск был шире 250
  expect(css).toContain(`${row} > .pui-page-search { flex: 0 1000 360px; min-width: 160px; }`);
  expect(css).not.toContain("flex: 0 4 360px");
  expect(css).toContain(".pui-page-tabs { display: flex; flex: 1 1 auto; align-items: center; min-width: 0;");
  // Последний в строке поиск держит справа край 20, как кнопки, а с углом Пачки место оставляет отступ шапки
  const wide = css.slice(css.indexOf("Без кнопок поиск последний в строке"));
  expect(wide).toMatch(/^[^\n]*\n  @container pui \(min-width: 700\.02px\) \{\n    \.pui-page-head:not\(\.pui-page-head-rows\):has\(> \.pui-page-tabs\) > \.pui-page-search:last-child \{ margin-right: 20px; \}/);
  expect(css).toContain(":root[data-pachca-controls] .pui-page:not(.pui-page-inside) > .pui-page-head:not(.pui-page-head-rows):has(> .pui-page-tabs) > .pui-page-search:last-child { margin-right: 0; }");
  // Узкое окно (до 700): строка переносится, вкладки занимают верхнюю строку, поиск под ними во всю ширину
  const narrow = css.slice(css.indexOf("@container pui (max-width: 700px)"));
  expect(narrow).toContain(`.pui-page-head.pui-page-head-search${row.slice(".pui-page-head".length)} { flex-wrap: wrap; }`);
  expect(narrow).toContain(`${row} > .pui-page-search { flex: 1 1 100%; min-width: 0; }`);
  expect(narrow).toContain(".pui-page-head.pui-page-head-search:not(.pui-page-head-rows, :has(> .pui-page-actions)) > .pui-page-tabs { flex-basis: 100%; }");
  // Вкладки без поиска и кнопок прежние: правило одной строки их не касается
  await show(<Page tabs={<span>Заявки</span>} />);
  expect($(".pui-page-head").className).toBe("pui-page-head");
  expect($(".pui-page-head").children).toHaveLength(1);
});

test("Toolbar: длинный переключатель уже 700 встаёт под числом записей, а не поверх него", () => {
  const css = readFileSync("src/ui/css/20-layout.css", "utf8");
  expect(css).toContain(".pui-toolbar-start:has(> .pui-text:first-child:not(:only-child)) { display: contents; }");
});

test("Toolbar: строка не ниже 60, фильтры прижаты влево, одна кнопка или меню справа остаётся в первой строке", () => {
  const css = readFileSync("src/ui/css/20-layout.css", "utf8");
  // С одним числом записей или переключателем строка той же высоты, что с фильтрами: список под ней не прыгает
  expect(css).toContain(".pui-toolbar { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-start; gap: 12px; min-width: 0; }");
  expect(css).toMatch(/\.pui-toolbar-start \{ [^}]*min-height: 36px; \}/);
  expect(css).toMatch(/\.pui-toolbar-actions \{ [^}]*min-height: 36px; [^}]*\}/);
  // Одна вещь справа: стражи фокуса открытого меню не в счёт, иначе по нажатию строка перестраивается и меню закрывается
  const guard = ":not([data-base-ui-focus-guard], [aria-owns])";
  expect(css).toContain(
    `.pui-toolbar:has(> .pui-toolbar-actions > :is(.pui-field, .pui-button, .pui-icon-button, .pui-tooltip)):not(:has(> .pui-toolbar-actions > ${guard} ~ ${guard})) { flex-wrap: nowrap; align-items: flex-start; }`
  );
});

test("Page: вкладки, которые доходят до правого края шапки, отступают от него на 20, как слева", () => {
  const css = readFileSync("src/ui/css/20-layout.css", "utf8");
  expect(css).toContain(".pui-page-head-rows > .pui-page-tabs { grid-row: 2; grid-column: 1 / -1; margin-inline: -20px; padding-inline: 10px;");
  expect(css).toContain(".pui-page-head:not(.pui-page-head-rows) > .pui-page-tabs:last-child { padding-right: 10px; }");
  expect(css).toContain(".pui-page-head.pui-page-head-search:not(.pui-page-head-rows):not(:has(> .pui-page-actions)) > .pui-page-tabs { padding-right: 10px; }");
  // У угла Пачки справа отступает сама шапка
  expect(css).toContain(":root[data-pachca-controls] .pui-page:not(.pui-page-inside) > .pui-page-head:not(.pui-page-head-rows) > .pui-page-tabs { padding-right: 0; }");
});

test("Page: шапка из поиска и кнопок, без заголовка и вкладок, в узком окне не переносится", async () => {
  await show(<Page search={<SearchInput value="" onChange={() => {}} />} actions={<Button icon="plus">Заявка</Button>} />);
  expect($(".pui-page-head").classList.contains("pui-page-head-solo")).toBe(true);
  const css = readFileSync("src/ui/css/20-layout.css", "utf8");
  expect(css).toContain(".pui-page-head.pui-page-head-solo { flex-wrap: nowrap; }");
  expect(css).toContain(".pui-page-head.pui-page-head-solo > .pui-page-search { margin-left: 20px; }");
  expect(css).not.toContain(".pui-page-head.pui-page-head-solo > .pui-page-search { margin-left: 12px; }");
});

test("Page: шапка из одного поиска без угла Пачки оставляет по краям 20, как у страницы", async () => {
  await show(<Page search={<SearchInput value="" onChange={() => {}} />} />);
  expect($(".pui-page-head").classList.contains("pui-page-head-solo")).toBe(true);
  expect($(".pui-page-search:only-child")).not.toBeNull();
  const css = readFileSync("src/ui/css/20-layout.css", "utf8");
  expect(css).toContain(".pui-page-head.pui-page-head-solo > .pui-page-search:only-child { margin-right: 20px; }");
  // Края страницы 20 при любой ширине: до 12 сжимается только промежуток в Grid
  expect(css).not.toMatch(/pui-page-head-solo > \.pui-page-search[^{]*\{ margin-(left|right): 12px/);
});

test("Page: шапка из поиска и кнопок шире 700 одной строкой: поиск сжимается первым до 160, кнопки уходят своей строкой, только когда не помещаются и рядом с ним", async () => {
  await show(<Page search={<SearchInput value="" onChange={() => {}} />} actions={<Button icon="plus">Заявка</Button>} />);
  const head = $(".pui-page-head");
  expect(head.className).toBe("pui-page-head pui-page-head-search pui-page-head-solo");
  expect([...head.children].map((c) => c.className)).toEqual(["pui-page-search", "pui-page-actions"]);
  const css = readFileSync("src/ui/css/20-layout.css", "utf8");
  const wide = [...css.matchAll(/@container pui \(min-width: 700\.02px\) \{\n([\s\S]*?)\n {2}\}/g)].map((m) => m[1]!).find((rules) => rules.includes(".pui-page-head-solo"));
  assert.ok(wide, "правила шапки из поиска и кнопок шире 700");
  // Строку делят по поиску в 160, растёт он до 360. Прежде делили по 360: на 701–760 с углом Пачки кнопки уходили второй строкой,
  // а строка поиска без кнопок была высотой 36 и поле упиралось в верхний край
  expect(wide).toContain(
    ".pui-page-head.pui-page-head-solo > .pui-page-search { display: flex; flex: 1 0 160px; align-self: stretch; align-items: center; min-width: 160px; max-width: 360px; min-height: 59px; margin-left: 0; }"
  );
  // Край 20 у шапки, 12 между поиском и кнопками это промежуток строки: у перенесённых кнопок слева тоже 20, а не 12
  expect(wide).toContain(".pui-page-head.pui-page-head-solo { column-gap: 12px; padding-left: 20px; }");
  expect(wide).toContain(".pui-page-head.pui-page-head-solo > .pui-page-actions { padding-left: 0; }");
  // Шире 700 перенос не запрещён: кнопкам, которым мало места и рядом с поиском в 160, нужна своя строка, иначе они уйдут за край экрана.
  // Запрет переноса только в узком окне, где кнопки становятся значками
  expect(wide).not.toContain("nowrap");
  const solo = ".pui-page-head.pui-page-head-solo { flex-wrap: nowrap; }";
  expect(css.split(solo)).toHaveLength(2);
  expect(css.slice(0, css.indexOf(solo)).match(/@container pui \([^)]+\)/g)!.at(-1)).toBe("@container pui (max-width: 700px)");
});

test("Facts: без значка значение отступает от подписи, со значком стоит вплотную", () => {
  const css = readFileSync("src/ui/css/20-layout.css", "utf8");
  expect(css).toContain(".pui-fact:not(.pui-fact-with-icon, .pui-fact-nameless) > dd { margin-top: 6px; }");
});

test("Первая на экране строка Toolbar стоит в 12 от шапки", () => {
  const css = readFileSync("src/ui/css/20-layout.css", "utf8");
  expect(css).toContain(".pui-page-column > :is(.pui-toolbar, .pui-field:has(> .pui-segments)):first-child { margin-top: calc(12px - var(--pui-gutter)); }");
});

test("Календарь экраном: наименьшая высота не оставляет пустого места под короткой шкалой", () => {
  const css = readFileSync("src/ui/css/20-layout.css", "utf8");
  const screen = ".pui-page-column:has(> .pui-events:last-child):not(:has(> :not(.pui-toolbar, .pui-heading, .pui-tabs, .pui-banner, .pui-events)))";
  expect(css).toContain(`${screen} > .pui-events { flex: 0 1 auto; }`);
  expect(css).toContain(`${screen} > .pui-events:is(:not(:has(.pui-timeline)), :has(.pui-timeline-row ~ .pui-timeline-row ~ .pui-timeline-row)) { min-height: 240px; }`);
});

test("Page и Toolbar: отступы колонки 20 на любой ширине; поиска в строке фильтров нет, и раскладки для него тоже", () => {
  const css = readFileSync("src/ui/css/20-layout.css", "utf8");
  expect(css).toContain(".pui-page-column { --pui-gutter: 20px;");
  expect(css).not.toContain("--pui-gutter: 12px");
  // Поиск раздела стоит в шапке: строка фильтров его не раскладывает, и строка у угла Пачки не делает для него исключений
  expect(css).not.toMatch(/\.pui-toolbar[^{]*\.pui-search/);
  expect(css).not.toContain("С поиском строка переносится");
  expect(readFileSync("src/ui/css/40-fields.css", "utf8")).toContain("/* Ширину задаёт место: в широкой шапке не больше 360, в узкой строке и в колонке во всю ширину */");
  // Содержимое рядом с Sidebar меряет свою колонку, а не рамку с меню
  expect(css).toContain(".pui-sidebar-content { container: pui / inline-size;");
});

test("Page: узкий экран внутри общего экрана с вкладками остаётся узким", async () => {
  await show(
    <Page>
      <Page width="narrow">настройки</Page>
    </Page>
  );
  expect($(".pui-page-inside > .pui-page-body > .pui-page-narrow").textContent).toBe("настройки");
  const css = readFileSync("src/ui/css/20-layout.css", "utf8");
  const reset = css.indexOf(".pui-page-inside > .pui-page-body > .pui-page-column { max-width: none;");
  expect(css.indexOf(".pui-page-inside > .pui-page-body > .pui-page-narrow { max-width: 800px; }")).toBeGreaterThan(reset);
});

test("Row: поле с текстом в начале и в конце или с кнопкой внутри не делит строку с соседом, пока самому значению тесно", () => {
  const css = readFileSync("src/ui/css/20-layout.css", "utf8");
  expect(css).toContain(".pui-row > :is(.pui-stack, .pui-field) { flex: 1 1 160px; min-width: 0; }");
  // Дата и время со значком и крестиком сюда не попадают: им хватает 160
  expect(css).toContain(".pui-row > .pui-field:has(.pui-control-has-start.pui-control-has-end:not(.pui-date, .pui-time), .pui-control-end > .pui-button) { flex-basis: 240px; }");
});

test("Toolbar: без фильтров и кнопок строки нет", async () => {
  await show(
    <Page>
      <Toolbar actions={false}>{null}</Toolbar>
      <Text>Список</Text>
    </Page>
  );
  expect(document.querySelector(".pui-toolbar")).toBeNull();
});

test("Toolbar: первая на экране остаётся наверху; вторая и в карточке нет", async () => {
  const css = readFileSync("src/ui/css/20-layout.css", "utf8");
  const rule = css.match(/\n  (:is\([^\n]*\) > \.pui-toolbar:first-child) \{ position: sticky; top: 0; z-index: 10;[^\n]*\}/);
  expect(rule).not.toBeNull();
  expect(rule![0]).toContain("background: var(--pui-background-secondary);");
  // happy-dom не разбирает сложные селекторы внутри :is: каждый путь проверяется отдельно
  const paths = rule![1]!.slice(":is(".length, -") > .pui-toolbar:first-child".length).split(/, (?=\.pui-page:not)/);
  expect(paths).toHaveLength(2);
  const sticky = paths.map((path) => `${path} > .pui-toolbar:first-child`).join(", ");
  await show(
    <Page>
      <Toolbar>
        <Text>первая</Text>
      </Toolbar>
      <Toolbar>
        <Text>вторая</Text>
      </Toolbar>
      <Card title="Карточка">
        <Toolbar>
          <Text>в карточке</Text>
        </Toolbar>
      </Card>
    </Page>
  );
  const toolbars = [...el.querySelectorAll<HTMLElement>(".pui-toolbar")];
  expect(toolbars.map((toolbar) => toolbar.matches(sticky))).toEqual([true, false, false]);
  // Вложенный узкий экран без шапки первым: его первая строка тоже липкая
  await show(
    <Page>
      <Page width="narrow">
        <Toolbar>
          <Text>фильтры</Text>
        </Toolbar>
      </Page>
    </Page>
  );
  expect($(".pui-toolbar").matches(sticky)).toBe(true);
  // На экране без шапки под кнопкой Пачки в углу строка остаётся наверху и отступает от неё справа, вниз экран не сдвигается
  expect(css).toMatch(/:root\[data-pachca-controls\] [^\n]*> \.pui-toolbar:first-child \{ padding-right: max\(var\(--pui-gutter\), min\(var\(--pui-controls-end\), /);
});

test("экран без шапки: первая строка не сдвигается вниз под кнопкой Пачки, остальное начинается ниже неё", async () => {
  const css = readFileSync("src/ui/css/20-layout.css", "utf8");
  // Правило сдвига колонки берётся из стилей как есть: что под него подпадает, то и начинается ниже кнопки
  const shifted = css.match(/\n  :root\[data-pachca-controls\] ([^\n]*> \.pui-page-full:not\([^\n]*\)) \{ padding-top: /)![1]!;
  const shiftedDown = async (screen: ReactNode) => {
    await show(screen);
    return $(".pui-page-column").matches(shifted);
  };
  expect(await shiftedDown(<Page><Toolbar><Text>фильтры</Text></Toolbar></Page>)).toBe(false);
  expect(await shiftedDown(<Page><Heading>Раздел</Heading></Page>)).toBe(false);
  expect(await shiftedDown(<Page><Card title="Вопрос">текст</Card></Page>)).toBe(false);
  expect(await shiftedDown(<Page><Page><Toolbar><Text>фильтры</Text></Toolbar></Page></Page>)).toBe(false);
  // Своя первая строка с data-pachca-row ведёт себя как строки набора
  expect(await shiftedDown(<Page><div data-pachca-row>своя строка</div></Page>)).toBe(false);
  // Карточку без шапки сюда не поставить: happy-dom неверно читает цепочки внутри :has, в браузере она начинается ниже кнопки
  expect(await shiftedDown(<Page><Text>своя вёрстка</Text><Toolbar><Text>фильтры</Text></Toolbar></Page>)).toBe(true);
});

test("Toolbar: липкая строка пишет экрану свою высоту, меню прилипает под ней", async () => {
  const style = document.createElement("style");
  style.textContent = ".pui-toolbar { position: sticky; }";
  document.head.append(style);
  await show(
    <Page>
      <Toolbar>
        <Text>фильтры</Text>
      </Toolbar>
    </Page>
  );
  expect($(".pui-page-body").style.getPropertyValue("--pui-sticky-top")).toMatch(/^\d+px$/);
  await show(<Page>пусто</Page>);
  expect($(".pui-page-body").style.getPropertyValue("--pui-sticky-top")).toBe("");
  // Во вложенном экране высоту получает прокрутка внешнего: её scroll-padding-top не прячет фокус под строкой
  await show(
    <Page>
      <Page width="narrow">
        <Toolbar>
          <Text>фильтры</Text>
        </Toolbar>
      </Page>
    </Page>
  );
  const [outer, inner] = [...el.querySelectorAll<HTMLElement>(".pui-page-body")];
  expect(outer!.style.getPropertyValue("--pui-sticky-top")).toMatch(/^\d+px$/);
  expect(inner!.style.getPropertyValue("--pui-sticky-top")).toBe("");
  // Липкая только первая в колонке: блок выше делает её обычной, и высота снимается; вторая нелипкая чужое не трогает
  style.textContent = ".pui-page-column > .pui-toolbar:first-child { position: sticky; }";
  function Screen({ banner }: { banner: boolean }) {
    return (
      <Page>
        {banner && <Banner tone="blue" title="Сверху" />}
        <Toolbar>
          <Text>первая</Text>
        </Toolbar>
        <Toolbar>
          <Text>вторая</Text>
        </Toolbar>
      </Page>
    );
  }
  await show(<Screen banner={false} />);
  expect($(".pui-page-body").style.getPropertyValue("--pui-sticky-top")).toMatch(/^\d+px$/);
  await show(<Screen banner />);
  await act(() => new Promise((done) => setTimeout(done, 0)));
  expect($(".pui-page-body").style.getPropertyValue("--pui-sticky-top")).toBe("");
  style.remove();
  expect(readFileSync("src/ui/css/20-layout.css", "utf8")).toContain(".pui-sidebar { position: sticky; top: var(--pui-sticky-top, 0px);");
  // Переход по якорю не прячет блок под липкой строкой
  expect(readFileSync("src/ui/css/20-layout.css", "utf8")).toContain(".pui-page-body { scroll-padding-top: var(--pui-sticky-top, 0px); }");
});

test("раскладка принимает класс, стиль и ref, свой стиль сильнее", async () => {
  const refs: Record<string, HTMLElement | null> = {};
  const keep = (name: string) => (node: HTMLElement | null) => void (refs[name] = node);
  await show(
    <Page ref={keep("page")} className="mine">
      <Toolbar ref={keep("toolbar")} actions={<Button>Главная</Button>}>
        фильтры
      </Toolbar>
      <Stack ref={keep("stack")} gap={8} style={{ gap: 1 }} />
      <Row ref={keep("row")} justify="between" align="end" wrap={false} />
      <Grid ref={keep("grid")} min={300} gap={4} />
      <Heading ref={keep("heading")}>Часть</Heading>
      <Text ref={keep("text")} />
      <Divider ref={keep("line")} />
      <Divider ref={keep("word")} label="или" />
      <Card ref={keep("card")} />
      <SettingsRow ref={keep("settings")} title="Строка" />
      <List ref={keep("list")}>
        <ListItem ref={keep("item")} title="Запись" />
      </List>
      <Facts ref={keep("facts")} items={[]} />
      <Stat ref={keep("stat")} label="Всего" value={1} />
      <Progress ref={keep("progress")} ariaLabel="Готово" value={1} />
      <LoadMore ref={keep("more")} hasMore onLoadMore={() => {}} />
    </Page>
  );
  for (const [name, node] of Object.entries(refs)) assert.ok(node instanceof HTMLElement, name);
  expect(refs["page"]?.classList.contains("mine")).toBe(true);
  expect(refs["stack"]?.style.gap).toBe("1px");
  expect(refs["row"]?.className).toBe("pui-row pui-row-between pui-row-align-end");
  expect(refs["grid"]?.style.getPropertyValue("--pui-grid-min")).toBe("300px");
  expect(refs["more"]?.className).toBe("pui-load-more");
  expect(errors.mock.calls).toEqual([]);
});

test("Heading: уровень это тег, id у самого заголовка", async () => {
  await show(
    <Heading id="open" level={3} actions={<Button>Прочитать</Button>}>
      Открытые
    </Heading>
  );
  expect($("h3").id).toBe("open");
  expect($("h3").textContent).toBe("Открытые");
});

test("Heading: пояснение за значком «i» стоит рядом с названием, а не в нём", async () => {
  await show(
    <Heading level={3} info="По очереди">
      Согласование
    </Heading>
  );
  expect($("h3").textContent).toBe("Согласование");
  const info = $<HTMLButtonElement>(".pui-heading-line > button.pui-info");
  expect(info.getAttribute("aria-label")).toBe("Пояснение «Согласование»");
  expect(document.querySelector(".pui-info-tip")).toBeNull();
  await act(async () => info.click());
  expect(document.querySelector(".pui-info-tip")?.textContent).toBe("По очереди");
  // Строка это тёмная подсказка, разметка с абзацами светлая панель
  await show(<Heading key="panel" info={<p>Что это</p>}>Вызовы</Heading>);
  expect($(".pui-info").className).toContain("pui-info-more");
  await act(async () => $<HTMLButtonElement>(".pui-info").click());
  expect(document.querySelector(".pui-popup.pui-info-panel")?.textContent).toBe("Что это");
  // `условие && текст` без пояснения не рисует пустой значок
  await show(<Heading info={false}>Согласование</Heading>);
  expect(el.querySelector(".pui-info")).toBeNull();
});

test("Text: абзац или span, ограничение строк", async () => {
  await show(
    <>
      <Text tone="red" size="sm" strong lines={2}>
        текст
      </Text>
      <Text as="span">внутри</Text>
    </>
  );
  expect($("p").className).toBe("pui-text pui-text-red pui-text-sm pui-text-strong pui-lines");
  expect($("span").textContent).toBe("внутри");
});

test("Card: заголовок подписывает карточку, без содержимого тела нет", async () => {
  await show(<Card title="Доступ" description="Кто видит" actions={<Button>Изменить</Button>} />);
  const card = $("section");
  expect(el.querySelector(`#${CSS.escape(card.getAttribute("aria-labelledby")!)}`)?.textContent).toBe("Доступ");
  expect(el.querySelector(".pui-card-body")).toBeNull();
  await show(<Card>текст</Card>);
  expect(el.querySelector("section")).toBeNull();
  expect($(".pui-card-body").textContent).toBe("текст");
});

test("Card с onClick: открывает кнопка с названием, кнопка внутри работает сама", async () => {
  const open = vi.fn();
  const like = vi.fn();
  await show(
    <Card title="Идея" onClick={open}>
      <Button onClick={like}>Нравится</Button>
    </Card>
  );
  const [title, inner] = [...el.querySelectorAll("button")];
  expect(title!.textContent).toBe("Идея");
  expect(title!.type).toBe("button");
  await click(inner!);
  expect(like).toHaveBeenCalledTimes(1);
  expect(open).not.toHaveBeenCalled();
  await click(title!);
  expect(open).toHaveBeenCalledTimes(1);
  expect(open).toHaveBeenCalledWith();
});

test("Card: onClick и render без title предупреждают автора, карточка не делает вид, что открывается", async () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const open = vi.fn();
  await show(<Card onClick={open}>Текст</Card>);
  expect(el.querySelector("button")).toBeNull();
  expect(el.querySelector(".pui-card-opens")).toBeNull();
  expect(warn.mock.calls).toEqual([["@pachca/app-react/ui: Card: onClick и render работают только вместе с title. Без заголовка карточка не открывается"]]);
});

test("Card: стрелки «Назад» у карточки нет, назад ведёт шапка экрана", async () => {
  await show(<Card title="Заявка" description="№ 14" actions={<Button>Изменить</Button>} />);
  expect($(".pui-card-head > .pui-card-heading").textContent).toBe("Заявка№ 14");
  expect(el.querySelector(".pui-card-head a, .pui-card-head .pui-icon-button")).toBeNull();
  const css = readFileSync("src/ui/css/20-layout.css", "utf8");
  expect(css).not.toContain(".pui-card-back");
  expect(css).not.toContain(".pui-card-lead");
});

test("Page: экран раздела с заголовком занимает шапку приложения вместо вкладок", async () => {
  const Screen = ({ record }: { record: boolean }) => (
    <Page tabs={<Tabs ariaLabel="Разделы" value="a" onChange={() => {}} items={[{ value: "a", label: "Заявки" }]} />} actions={<Button>Новая заявка</Button>}>
      {record ? (
        <Page width="narrow" title="Отпуск" back={<a href="/settings" />} actions={<Button>Удалить тип</Button>}>
          настройки типа
        </Page>
      ) : (
        "список"
      )}
    </Page>
  );
  await show(<Screen record />);
  // Шапка одна, у внешнего экрана: в ней стрелка, заголовок и кнопки записи, вкладок приложения нет
  expect(el.querySelectorAll(".pui-page-head").length).toBe(1);
  const head = $(".pui-page:not(.pui-page-inside) > .pui-page-head");
  expect(head.classList.contains("pui-page-head-rows")).toBe(true);
  expect(head.querySelector(".pui-page-title-text")?.textContent).toBe("Отпуск");
  expect(head.querySelector<HTMLAnchorElement>(".pui-page-title > a.pui-icon-button")?.getAttribute("href")).toBe("/settings");
  expect(head.querySelector(".pui-page-actions")?.textContent).toBe("Удалить тип");
  expect(el.querySelector(".pui-tabs")).toBeNull();
  expect(el.textContent).not.toContain("Новая заявка");
  expect($(".pui-page-inside .pui-page-narrow").textContent).toBe("настройки типа");
  // Запись закрыли: вкладки и кнопки приложения вернулись
  await show(<Screen record={false} />);
  expect(el.querySelectorAll(".pui-page-head").length).toBe(1);
  expect($(".pui-page-head").classList.contains("pui-page-head-rows")).toBe(false);
  expect($(".pui-page-head .pui-tabs").textContent).toBe("Заявки");
  expect($(".pui-page-actions").textContent).toBe("Новая заявка");
});

test("Page: вложенный экран с заголовком не в колонке, а глубже, остаётся блоком на месте", async () => {
  await show(
    <Page tabs={<Tabs ariaLabel="Разделы" value="a" onChange={() => {}} items={[{ value: "a", label: "Компоненты" }]} />}>
      <Card title="Пример">
        <Page title="Шапка в примере">тело</Page>
      </Card>
    </Page>
  );
  expect($(".pui-page:not(.pui-page-inside) > .pui-page-head .pui-tabs").textContent).toBe("Компоненты");
  expect($(".pui-card .pui-page-inside > .pui-page-head .pui-page-title").textContent).toBe("Шапка в примере");
});

test("SearchInput: head ставит поиск раздела в шапку экрана, без него поле на месте", async () => {
  const tabs = <Tabs ariaLabel="Разделы" value="a" onChange={() => {}} items={[{ value: "a", label: "Все заявки" }]} />;
  await show(
    <Page tabs={tabs} actions={<Button>Новая заявка</Button>}>
      <SearchInput head value="" onChange={() => {}} ariaLabel="Поиск заявок" />
      <div className="rows">строки</div>
    </Page>
  );
  const head = $(".pui-page-head");
  expect(head.classList.contains("pui-page-head-search")).toBe(true);
  expect([...head.children].map((c) => c.className)).toEqual(["pui-page-tabs", "pui-page-search", "pui-page-actions"]);
  expect(head.querySelector(".pui-page-search > .pui-search input")?.getAttribute("aria-label")).toBe("Поиск заявок");
  expect(el.querySelector(".pui-page-body .pui-search")).toBeNull();
  // Раздел без поиска: место в шапке убрано
  await show(
    <Page tabs={tabs} actions={<Button>Новая заявка</Button>}>
      <div className="rows">строки</div>
    </Page>
  );
  expect(el.querySelector(".pui-page-search")).toBeNull();
  expect($(".pui-page-head").classList.contains("pui-page-head-search")).toBe(false);
  // Поиск записи со своей шапкой встаёт в неё же
  await show(
    <Page tabs={tabs}>
      <Page title="Участники" back={<a href="/x" />}>
        <SearchInput head value="" onChange={() => {}} />
      </Page>
    </Page>
  );
  expect($(".pui-page:not(.pui-page-inside) > .pui-page-head").className).toBe("pui-page-head pui-page-head-rows pui-page-head-search");
  expect(el.querySelector(".pui-page-head .pui-page-bar > .pui-page-search > .pui-search")).not.toBeNull();
});

test("Tabs: второй ряд вкладок под вкладками шапки предупреждает автора, вкладки шапки и экрана без них молчат", async () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const tabs = (label: string) => <Tabs ariaLabel={label} value="a" onChange={() => {}} items={[{ value: "a", label }]} />;
  await show(<Page tabs={tabs("Разделы")}>список</Page>);
  await show(<Page title="Заявки">{tabs("Ждут решения")}</Page>);
  // Вкладки внутри карточки второй шапкой не выглядят
  await show(
    <Page key="card" tabs={tabs("Разделы")}>
      <Card title="Участники">{tabs("Все")}</Card>
    </Page>
  );
  expect(warn).not.toHaveBeenCalled();
  // Проверка идёт, когда вкладки встают на экран: новый экран, а не прежний с другими свойствами
  await show(<Page key="second" tabs={tabs("Разделы")}>{tabs("Ждут решения")}</Page>);
  // Совет ведёт в `Toolbar`: голый `Segments` на экране не закрепляется наверху при прокрутке
  expect(warn.mock.calls).toEqual([
    ["@pachca/app-react/ui: Tabs: второй ряд вкладок под вкладками шапки. Ряд вкладок у экрана один: списки внутри раздела переключает `Segments` в `Toolbar` первой строкой экрана, `<Toolbar actions={<Segments hideLabel … />} />`"],
  ]);
});

// Предупреждение звучит один раз на модуль: каждый случай со свежей копией компонентов, чтобы услышать его заново и только его.
// `Page` тоже свежий, когда случаю нужна его шапка: со статическим `Page` контекст шапки из другой копии модуля, и `head` ничего не поднимет.
// `look` смотрит на страницу, пока она ещё отрисована
type Fresh = typeof import("../src/ui/SearchInput.tsx") & typeof import("../src/ui/Tabs.tsx") & typeof import("../src/ui/Sheet.tsx") & typeof import("../src/ui/Dialog.tsx") & typeof import("../src/ui/Page.tsx") & typeof import("../src/ui/Toolbar.tsx") & typeof import("../src/ui/Select.tsx") & typeof import("../src/ui/Segments.tsx");
async function heard(render: (ui: Fresh) => ReactNode, look?: () => void): Promise<string[]> {
  vi.resetModules();
  const ui = {
    ...(await import("../src/ui/SearchInput.tsx")),
    ...(await import("../src/ui/Tabs.tsx")),
    ...(await import("../src/ui/Sheet.tsx")),
    ...(await import("../src/ui/Dialog.tsx")),
    ...(await import("../src/ui/Page.tsx")),
    ...(await import("../src/ui/Toolbar.tsx")),
    ...(await import("../src/ui/Select.tsx")),
    ...(await import("../src/ui/Segments.tsx")),
  };
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  await show(render(ui));
  await act(() => new Promise((resolve) => setTimeout(resolve, 30)));
  look?.();
  await show(null);
  const said = warn.mock.calls.map(([text]) => String(text).replace("@pachca/app-react/ui: ", ""));
  warn.mockRestore();
  return said;
}

test("Toolbar: выпадающий список и сегменты в строке фильтров называет предупреждением, сегменты справа как вид проходят", async () => {
  const said = (text: string) => text.startsWith("Toolbar: в строке фильтров и выпадающий список, и `Segments`");
  const teams = { a: "Поддержка", b: "Инфраструктура" };
  const months = { dec: "Декабрь 2026", jan: "Январь 2027" };
  expect(
    (
      await heard((ui) => (
        <ui.Toolbar>
          <ui.Segments hideLabel label="Команда" value="a" onChange={() => {}} options={teams} />
          <ui.Select label="Месяц" value="dec" onChange={() => {}} options={months} />
        </ui.Toolbar>
      ))
    ).filter(said)
  ).toHaveLength(1);
  expect(
    (
      await heard((ui) => (
        <ui.Toolbar actions={<ui.Segments hideLabel label="Вид" value="a" onChange={() => {}} options={teams} />}>
          <ui.Select label="Месяц" value="dec" onChange={() => {}} options={months} />
        </ui.Toolbar>
      ))
    ).filter(said)
  ).toEqual([]);
});

test("Sheet: вкладки ниже сведений называет предупреждением, вкладки сразу под названием проходят", async () => {
  const said = (text: string) => text.startsWith("Sheet: вкладки стоят ниже других блоков");
  const items = [
    { value: "info", label: "Инфо" },
    { value: "comments", label: "Комментарии" },
  ];
  expect(
    (
      await heard((ui) => (
        <ui.Sheet title="Сделка" heading="Клиника «Улыбка»" onClose={() => {}}>
          <p>Сумма 96 000 ₽</p>
          <ui.Tabs ariaLabel="Сделка" value="info" onChange={() => {}} items={items} />
        </ui.Sheet>
      ))
    ).filter(said)
  ).toHaveLength(1);
  expect(
    (
      await heard((ui) => (
        <ui.Sheet title="Сделка" heading="Клиника «Улыбка»" onClose={() => {}}>
          <ui.Tabs ariaLabel="Сделка" value="info" onChange={() => {}} items={items} />
          <p>Сумма 96 000 ₽</p>
        </ui.Sheet>
      ))
    ).filter(said)
  ).toEqual([]);
});

test("Page: значок без кнопки в шапке называет предупреждением, кнопка со значком проходит", async () => {
  const said = (text: string) => text.startsWith("Page: в шапке значок без кнопки");
  expect((await heard((ui) => <ui.Page actions={<IconButton icon="download" label="Выгрузить задачи" />} />)).filter(said)).toHaveLength(1);
  // И у экрана с title: его кнопки стоят в своей шапке или в шапке внешнего Page
  expect((await heard((ui) => <ui.Page title="Общий план" actions={<IconButton icon="ellipsis" label="Действия с шаблоном" />} />)).filter(said)).toHaveLength(1);
  expect(
    (
      await heard((ui) => (
        <ui.Page
          actions={
            <Button icon="download" onClick={() => {}}>
              Выгрузить
            </Button>
          }
        />
      ))
    ).filter(said)
  ).toEqual([]);
});
const search = (ui: Fresh) => <ui.SearchInput value="" onChange={() => {}} />;
const tabs = (ui: Fresh, field?: ReactNode) => <ui.Tabs ariaLabel="Разделы" value="a" onChange={() => {}} items={[{ value: "a", label: "Заявки" }]} search={field} />;

test("SearchInput: в шапке, прямо в карточке и под вкладками карточки, окна и колонки молчит", async () => {
  expect(
    await heard((ui) => (
      <Page tabs={tabs(ui)} search={search(ui)}>
        <Card title="Участники">{search(ui)}</Card>
      </Page>
    ))
  ).toEqual([]);
  // Вкладки и поле в столбце: тело карточки и окна раскладывает их строками, поле под вкладками своей строкой
  expect(
    await heard((ui) => (
      <Page title="Участники">
        <Card title="Карточка">
          {tabs(ui)}
          {search(ui)}
          <Text>строки</Text>
        </Card>
      </Page>
    ))
  ).toEqual([]);
  expect(
    await heard((ui) => (
      <ui.Dialog title="Участники" onClose={() => {}}>
        {tabs(ui)}
        {search(ui)}
      </ui.Dialog>
    ))
  ).toEqual([]);
  // Своя колонка flex тоже столбец
  expect(
    await heard((ui) => (
      <Page title="Участники">
        <Card title="Карточка">
          <div style={{ display: "flex", flexDirection: "column" }}>
            {tabs(ui)}
            {search(ui)}
          </div>
        </Card>
      </Page>
    ))
  ).toEqual([]);
  // Поиск вкладок панели в своей обёртке под ними
  expect(
    await heard((ui) => (
      <ui.Sheet title="Чат" onClose={() => {}}>
        {tabs(ui, search(ui))}
      </ui.Sheet>
    ))
  ).toEqual([]);
  // Поиск прямо в панели, без вкладок над ним: совет «передайте его вкладкам» тут ложный
  expect(
    await heard((ui) => (
      <ui.Sheet title="Чат" onClose={() => {}}>
        {search(ui)}
        <Text>строки</Text>
      </ui.Sheet>
    ))
  ).toEqual([]);
});

test("SearchInput: в строке фильтров, в строке вкладок, сразу под вкладками панели и на фоне экрана предупреждает, совет по месту", async () => {
  const screenToolbar = "SearchInput: поиск в строке фильтров `Toolbar`. Поиск раздела стоит в шапке: `search` у `Page` или `head` у самого `SearchInput`, а поиск по карточке прямо в `Card`, без `Toolbar`";
  // Строка фильтров на экране: о строке фильтров, а не о фоне экрана
  expect(
    await heard((ui) => (
      <Page>
        <Toolbar>{search(ui)}</Toolbar>
      </Page>
    ))
  ).toEqual([screenToolbar]);
  // Строка фильтров в карточке: прежде карточка считалась подложкой, и поиск в её Toolbar проходил молча
  expect(
    await heard((ui) => (
      <Page>
        <Card title="Участники">
          <Toolbar>{search(ui)}</Toolbar>
        </Card>
      </Page>
    ))
  ).toEqual([screenToolbar]);
  // В панели и окне шапки нет, а `head` унёс бы поле в шапку экрана за ними: совет свой
  expect(
    await heard((ui) => (
      <ui.Sheet title="Чат" onClose={() => {}}>
        <Toolbar>{search(ui)}</Toolbar>
      </ui.Sheet>
    ))
  ).toEqual(["SearchInput: поиск в строке фильтров `Toolbar` панели. Поиск по панели стоит прямо в ней, без `Toolbar`, а под вкладками панели это `search` у `Tabs`"]);
  expect(
    await heard((ui) => (
      <ui.Dialog title="Участники" onClose={() => {}}>
        <Toolbar>{search(ui)}</Toolbar>
      </ui.Dialog>
    ))
  ).toEqual(["SearchInput: поиск в строке фильтров `Toolbar` окна. Поиск в окне стоит прямо в нём, без `Toolbar`"]);
  // Поиск, вписанный в строку вкладок шапки
  expect(
    await heard((ui) => (
      <Page
        tabs={
          <>
            {tabs(ui)}
            {search(ui)}
          </>
        }
      />
    ))
  ).toEqual(["SearchInput: поиск в строке вкладок. Поиск раздела стоит в шапке справа от вкладок: `search` у `Page` или `head` у самого `SearchInput`"]);
  // Своя строка из вкладок и поиска: `Row` или flex в ряд
  const card = "SearchInput: поиск в строке вкладок карточки. Поиск по карточке стоит под вкладками своей строкой. Поиск раздела стоит в шапке: `search` у `Page` или `head` у самого `SearchInput`";
  expect(
    await heard((ui) => (
      <Page>
        <Card title="Заявки">
          <Row>
            {tabs(ui)}
            {search(ui)}
          </Row>
        </Card>
      </Page>
    ))
  ).toEqual([card]);
  expect(
    await heard((ui) => (
      <Page>
        <Card title="Заявки">
          <div style={{ display: "flex" }}>
            {tabs(ui)}
            {search(ui)}
          </div>
        </Card>
      </Page>
    ))
  ).toEqual([card]);
  expect(
    await heard((ui) => (
      <ui.Sheet title="Чат" onClose={() => {}}>
        <Row>
          {tabs(ui)}
          {search(ui)}
        </Row>
      </ui.Sheet>
    ))
  ).toEqual(["SearchInput: поиск в строке вкладок панели. Под вкладками панели поиск это `search` у `Tabs`"]);
  expect(
    await heard((ui) => (
      <ui.Dialog title="Участники" onClose={() => {}}>
        <Row>
          {tabs(ui)}
          {search(ui)}
        </Row>
      </ui.Dialog>
    ))
  ).toEqual(["SearchInput: поиск в строке вкладок окна. В окне поиск стоит под вкладками своей строкой"]);
  // Своё поле сразу под вкладками панели ниже и уже поиска вкладок
  expect(
    await heard((ui) => (
      <ui.Sheet title="Чат" onClose={() => {}}>
        {tabs(ui)}
        {search(ui)}
      </ui.Sheet>
    ))
  ).toEqual(["SearchInput: поиск под вкладками панели отдельным полем. Передайте его вкладкам, `search` у `Tabs`: поле встанет вплотную под ними"]);
  expect(await heard((ui) => <Page>{search(ui)}</Page>)).toEqual([
    "SearchInput: поиск стоит на фоне экрана без подложки. Поставьте его в шапку: `search` у `Page` или `head` у самого `SearchInput`, либо внутрь `Card`",
  ]);
});

test("SearchInput: head в панели и окне оставляет поле в них и предупреждает: шапка экрана за ними не видна", async () => {
  const said = "SearchInput: head в окне или панели. Шапка экрана за ними не видна: поиск стоит прямо в них, уберите `head`";
  const field = (ui: Fresh) => <ui.SearchInput head value="" onChange={() => {}} />;
  // Прежде поле уходило порталом в шапку экрана под затемнением, а панель оставалась без поиска, и никто об этом не говорил
  expect(
    await heard(
      (ui) => (
        <ui.Page tabs={tabs(ui)}>
          <ui.Sheet title="Чат" onClose={() => {}}>
            {field(ui)}
          </ui.Sheet>
        </ui.Page>
      ),
      () => {
        expect(document.querySelector(".pui-sheet .pui-search")).not.toBeNull();
        expect(document.querySelector(".pui-page-head .pui-search")).toBeNull();
        expect(document.querySelector(".pui-page-head-search")).toBeNull();
      }
    )
  ).toEqual([said]);
  expect(
    await heard(
      (ui) => (
        <ui.Page tabs={tabs(ui)}>
          <ui.Dialog title="Участники" onClose={() => {}}>
            {field(ui)}
          </ui.Dialog>
        </ui.Page>
      ),
      () => {
        expect(document.querySelector(".pui-dialog .pui-search")).not.toBeNull();
        expect(document.querySelector(".pui-page-head .pui-search")).toBeNull();
      }
    )
  ).toEqual([said]);
  // На экране тот же `head` ставит поле в шапку молча: шапку раздаёт свежий Page, проверка выше не пустая
  expect(
    await heard(
      (ui) => <ui.Page tabs={tabs(ui)}>{field(ui)}</ui.Page>,
      () => expect(document.querySelector(".pui-page-head > .pui-page-search > .pui-search")).not.toBeNull()
    )
  ).toEqual([]);
});

test("SearchInput: вкладки, вставшие рядом позже поля (после загрузки данных), тоже предупреждают", async () => {
  function Later({ ui }: { ui: Fresh }) {
    const [ready, setReady] = useState(false);
    useEffect(() => {
      const timer = setTimeout(() => setReady(true), 5);
      return () => clearTimeout(timer);
    }, []);
    return (
      <Row>
        {ready && tabs(ui)}
        {search(ui)}
      </Row>
    );
  }
  // Прежде место проверялось один раз, когда поле встало, и вкладки после него проходили молча
  expect(
    await heard((ui) => (
      <Page>
        <Card title="Заявки">
          <Later ui={ui} />
        </Card>
      </Page>
    ))
  ).toEqual(["SearchInput: поиск в строке вкладок карточки. Поиск по карточке стоит под вкладками своей строкой. Поиск раздела стоит в шапке: `search` у `Page` или `head` у самого `SearchInput`"]);
});

test("Page: в шапке со вкладками без title кнопка без значка не сжимает вкладки до нуля: в узком окне кнопки уходят под них, автор слышит совет", async () => {
  const said =
    "Page: в шапке со вкладками и без title не у каждой кнопки есть значок. В узком окне (до 700 пикселей) кнопки тогда остаются с подписью и уходят строкой под вкладки. Дайте каждой `icon` или `narrowIcon`, редкие уберите в `Menu`";
  const mixed = (
    <>
      <Button>Выгрузить</Button>
      <Button variant="primary" icon="plus">
        Заявка
      </Button>
    </>
  );
  expect(await heard((ui) => <ui.Page tabs={tabs(ui)} actions={mixed} />)).toEqual([said]);
  expect(await heard((ui) => <ui.Page tabs={tabs(ui)} search={search(ui)} actions={mixed} />)).toEqual([said]);
  // Значок у каждой: в узком окне значки рядом с вкладками. С title кнопки стоят рядом с заголовком, без вкладок рядом с поиском: совет не о них
  const iconic = (
    <>
      <Button icon="download">Выгрузить</Button>
      <Button narrowIcon="settings">Настроить</Button>
      <Button variant="primary" icon="plus">
        Заявка
      </Button>
    </>
  );
  expect(await heard((ui) => <ui.Page tabs={tabs(ui)} actions={iconic} />)).toEqual([]);
  expect(await heard((ui) => <ui.Page title="Заявки" tabs={tabs(ui)} actions={mixed} />)).toEqual([]);
  expect(await heard((ui) => <ui.Page search={search(ui)} actions={mixed} />)).toEqual([]);

  const css = readFileSync("src/ui/css/20-layout.css", "utf8");
  const head = ".pui-page-head:not(.pui-page-head-rows):has(> .pui-page-tabs):has(> .pui-page-actions > :not(.pui-icon-button, .pui-button-with-icon, .pui-button-compact, [data-base-ui-focus-guard], [aria-owns]))";
  const narrowBefore = (rule: string) => {
    const at = css.indexOf(rule);
    assert.ok(at > 0, rule);
    return css.slice(0, at).match(/@container pui \([^)]+\)/g)!.at(-1);
  };
  // Узкое окно: строка переносится, вкладки не сжимаются ниже своей ширины (длинные занимают строку и прокручиваются), кнопки уходят
  // строкой под них и переносятся в ней. Прежде nowrap и кнопки без сжатия оставляли вкладкам 16–26 пикселей на 350
  const wrap = `${head} { flex-wrap: wrap; }`;
  const tabsRule = `${head} > .pui-page-tabs { flex: 1 0 auto; max-width: 100%; }`;
  const buttonsRule = `${head} > .pui-page-actions { flex: 0 1 auto; flex-wrap: wrap; }`;
  for (const rule of [wrap, tabsRule, buttonsRule]) expect(narrowBefore(rule)).toBe("@container pui (max-width: 700px)");
  // Та же сила селектора, что у правила вкладок шапки с поиском и значками (flex-basis: 0): побеждает тем, что стоит позже
  expect(css.indexOf(tabsRule)).toBeGreaterThan(css.indexOf(".pui-page-head.pui-page-head-search:not(.pui-page-head-rows):has(> .pui-page-tabs):has(> .pui-page-actions) > .pui-page-tabs { flex-basis: 0; }"));
  // С кнопкой Пачки вкладки одни в верхней строке кончаются левее неё, черта под ними во всю ширину
  const corner = `:root[data-pachca-controls] .pui-page:not(.pui-page-inside) > ${head}`;
  for (const rule of [
    `${corner} { background: linear-gradient(var(--pui-border), var(--pui-border)) 0 59px / 100% 1px no-repeat var(--pui-background); }`,
    `${corner} > .pui-page-tabs { max-width: calc(100% - var(--pui-controls-end)); }`,
  ])
    expect(narrowBefore(rule)).toBe("@container pui (max-width: 700px)");
});

test("Page: кнопки шапки с title, ушедшие строкой ниже, предупреждают; в одной строке молчат", async () => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      #measure: () => void;
      constructor(measure: () => void) {
        this.#measure = measure;
      }
      // Сразу меряет только кнопки шапки: полоса под выбранной вкладкой следит за размером сама и звала бы себя без конца
      observe(target: Element) {
        if (target.classList.contains("pui-page-actions")) this.#measure();
      }
      unobserve() {}
      disconnect() {}
    }
  );
  // Место кнопки задаёт сам случай: data-top и data-height
  vi.spyOn(HTMLElement.prototype, "offsetTop", "get").mockImplementation(function (this: HTMLElement) {
    return Number(this.dataset.top ?? 0);
  });
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(function (this: HTMLElement) {
    return Number(this.dataset.height ?? 36);
  });
  const said =
    "Page: кнопки шапки не помещаются в строку рядом с title и переносятся. В узком окне рядом с заголовком помещаются две кнопки с `narrowIcon` (кнопка с `icon` остаётся с подписью): остальное уберите в `Menu` с `trigger={<Button>Ещё</Button>}`";
  // В одной строке кнопки выровнены по середине: кнопка 28 начинается на 4 ниже кнопки 36, это не перенос
  expect(
    await heard((ui) => (
      <ui.Page
        title="Участники"
        actions={
          <>
            <Button narrowIcon="download">Выгрузить</Button>
            <Button narrowIcon="settings" data-top="4" data-height="28">
              Настроить
            </Button>
          </>
        }
      />
    ))
  ).toEqual([]);
  // Третья кнопка ушла строкой ниже: прежде шапка молча вырастала до 107
  expect(
    await heard((ui) => (
      <ui.Page
        title="Участники"
        actions={
          <>
            <Button narrowIcon="settings">Настроить</Button>
            <Button narrowIcon="download">Выгрузить</Button>
            <Button variant="primary" narrowIcon="plus" data-top="48">
              Заявка
            </Button>
          </>
        }
      />
    ))
  ).toEqual([said]);
  // Экран раздела под общими вкладками рисует кнопки в шапке внешнего экрана: проверка идёт и там
  expect(
    await heard((ui) => (
      <ui.Page tabs={tabs(ui)}>
        <ui.Page
          title="Отпуск"
          actions={
            <>
              <Button icon="download">Выгрузить</Button>
              <Button variant="primary" icon="plus" data-top="48">
                Заявка
              </Button>
            </>
          }
        />
      </ui.Page>
    ))
  ).toEqual([said]);
});

test("Tabs: search вне панели не рисуется, совет по месту: на экране шапка, в окне и карточке поле под вкладками", async () => {
  const below = "Tabs: search рисуется только в панели `Sheet`. В окне и карточке поиск стоит прямо под вкладками своей строкой, `<SearchInput />` после `Tabs`";
  expect(
    await heard((ui) => (
      <ui.Dialog title="Участники" onClose={() => {}}>
        {tabs(ui, search(ui))}
      </ui.Dialog>
    ))
  ).toEqual([below]);
  expect(
    await heard((ui) => (
      <Page>
        <Card title="Участники">{tabs(ui, search(ui))}</Card>
      </Page>
    ))
  ).toEqual([below]);
  expect(await heard((ui) => <Page>{tabs(ui, search(ui))}</Page>)).toEqual(["Tabs: search рисуется только в панели `Sheet`. На экране поиск раздела стоит в шапке: `search` у `Page` или `head` у `SearchInput`"]);
});

test("Card: footer под телом под чертой, кнопки внутри работают сами", async () => {
  const remove = vi.fn();
  await show(
    <Card title="Удаление бота" footer={<Button variant="ghost" icon="trash" danger onClick={remove}>Удалить бота</Button>}>
      <Text>Бот исчезнет из всех чатов.</Text>
    </Card>
  );
  const card = $("section");
  expect([...card.children].map((child) => child.className)).toEqual(["pui-card-head", "pui-card-body", "pui-card-footer"]);
  const button = $<HTMLButtonElement>(".pui-card-footer > button");
  expect(button.className).toContain("pui-button-ghost pui-button-danger");
  await click(button);
  expect(remove).toHaveBeenCalledTimes(1);
  // Без тела строки сразу под шапкой: черту рисует шапка
  await show(<Card title="Помощь" footer={<Button variant="ghost" icon="book-open">Перейти в базу знаний</Button>} />);
  expect([...$("section").children].map((child) => child.className)).toEqual(["pui-card-head", "pui-card-footer"]);
  await show(<Card title="Помощь" />);
  expect(el.querySelector(".pui-card-footer")).toBeNull();
  const css = readFileSync("src/ui/css/20-layout.css", "utf8");
  expect(css).toContain(".pui-card-footer { display: flex; flex-direction: column; padding: 8px 0; border-top: 1px solid var(--pui-border); }");
  expect(css).toContain(".pui-card-footer:first-child, .pui-card-head + .pui-card-footer { border-top: 0; }");
  expect(css).toContain(".pui-card-footer > .pui-button { width: 100%; justify-content: flex-start; padding-inline: 19px; border-radius: 0; }");
  expect(css).toContain('.pui-card-footer > .pui-button[aria-busy="true"] > .pui-button-label { opacity: 1; }');
});

test("ListItem: без обработчика это не кнопка", async () => {
  await show(
    <List ariaLabel="Заявки">
      <ListItem title="Кресло" description="Иван" meta="02.12.2026" />
    </List>
  );
  expect(el.querySelector("button, a")).toBeNull();
  expect($("ul").getAttribute("aria-label")).toBe("Заявки");
  expect($("li").textContent).toBe("КреслоИван02.12.2026");
});

test("ListItem: строка открывается, кнопка справа не открывает строку, вложенных кнопок нет", async () => {
  const open = vi.fn();
  const approve = vi.fn();
  await show(
    <List>
      <ListItem title="Кресло" onClick={open} end={<Button onClick={approve}>Одобрить</Button>} />
    </List>
  );
  expect(el.querySelector("button button, a button, button a")).toBeNull();
  const [row, button] = [...el.querySelectorAll("button")];
  expect(row!.textContent).toBe("Кресло");
  await click(button!);
  expect(approve).toHaveBeenCalledTimes(1);
  expect(open).not.toHaveBeenCalled();
  await click(row!);
  expect(open).toHaveBeenCalledTimes(1);
  expect(open).toHaveBeenCalledWith();
});

test("ListItem: пока промис идёт, второй раз не открыть", async () => {
  const wait = deferred();
  const open = vi.fn(() => wait.promise);
  await show(
    <List>
      <ListItem title="Кресло" onClick={open} />
    </List>
  );
  await click($("button"));
  expect($("button").getAttribute("aria-busy")).toBe("true");
  expect(el.querySelector(".pui-spinner")).not.toBeNull();
  await click($("button"));
  expect(open).toHaveBeenCalledTimes(1);
  await act(async () => wait.resolve());
  expect($("button").getAttribute("aria-busy")).toBeNull();
  expect(el.querySelector(".pui-spinner")).toBeNull();
});

test("ListItem: отказ показывает уведомление, строку можно нажать снова", async () => {
  const open = vi.fn(() => Promise.reject(new Error("секрет")));
  await show(
    <List>
      <ListItem title="Кресло" onClick={open} />
    </List>
  );
  await click($("button"));
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
  expect(toasts()).toContain("Не получилось. Повторите");
  expect(toasts()).not.toContain("секрет");
  await click($("button"));
  expect(open).toHaveBeenCalledTimes(2);
});

test("ListItem: render отдаёт вид ссылке роутера, её свойства и обработчик на месте", async () => {
  const own = vi.fn((event: { preventDefault(): void }) => event.preventDefault());
  const open = vi.fn();
  await show(
    <List>
      <ListItem title="Кресло" onClick={open} render={<a href="/items/1" className="router" aria-current="page" onClick={own} />} />
    </List>
  );
  const link = $<HTMLAnchorElement>("a");
  expect(link.textContent).toBe("Кресло");
  expect(link.getAttribute("href")).toBe("/items/1");
  expect(link.getAttribute("aria-current")).toBe("page");
  expect(link.classList.contains("router") && link.classList.contains("pui-open")).toBe(true);
  expect(el.querySelector("button")).toBeNull();
  await click(link);
  expect(own).toHaveBeenCalledTimes(1);
  expect(open).toHaveBeenCalledTimes(1);
});

test("List: undefined это загрузка, пустой массив это пусто", async () => {
  const rows: string[] | undefined = undefined;
  await show(<List empty="Заявок нет">{(rows as string[] | undefined)?.map((row) => <ListItem key={row} title={row} />)}</List>);
  expect($("ul").getAttribute("aria-busy")).toBe("true");
  expect(el.textContent).toBe("");
  await show(<List empty="Заявок нет">{[]}</List>);
  expect(el.textContent).toBe("Заявок нет");
  expect($("ul").getAttribute("aria-busy")).toBeNull();
  await show(<List>{[]}</List>);
  expect(el.querySelector("ul")).toBeNull();
  await show(<List empty="Заявок нет">{["Кресло"].map((row) => <ListItem key={row} title={row} />)}</List>);
  expect(el.textContent).toBe("Кресло");
});

test("List: Empty стоит внутри карточки списка, вторая обводка не нужна", async () => {
  await show(<List empty={<Empty title="Заявок нет" />}>{[]}</List>);
  expect($(".pui-list > .pui-list-empty > .pui-empty").textContent).toBe("Заявок нет");
  const css = readFileSync("src/ui/css/60-data.css", "utf8");
  expect(css).toContain(":is(.pui-table-none, .pui-list-empty) .pui-empty { border: 0; }");
});

test("кнопка в столбце не растягивается и под подсказкой", async () => {
  await show(
    <Stack>
      <Tooltip content="Раз в час">
        <Button>Обновить</Button>
      </Tooltip>
    </Stack>
  );
  expect(el.querySelector(".pui-stack > .pui-tooltip > .pui-button:not(.pui-wide)")).not.toBeNull();
  // Класс и стиль получает обёртка, id и ref элемент внутри: обёртка сама места не занимает
  const inner = { current: null as HTMLElement | null };
  await show(
    <Tooltip content="Раз в час" className="mine" style={{ color: "red" }} id="refresh" ref={inner}>
      <Button>Обновить</Button>
    </Tooltip>
  );
  expect([$(".pui-tooltip").className, $(".pui-tooltip").style.color, $(".pui-button").id, inner.current]).toEqual(["pui-tooltip mine", "red", "refresh", $(".pui-button")]);
  const css = readFileSync("src/ui/css/20-layout.css", "utf8");
  expect(css).toMatch(/ > \.pui-tooltip\) > :is\(\.pui-button:not\(\.pui-wide\),.*\{ align-self: flex-start; \}/);
});

function Toggles({ kind }: { kind: "native" | "role" | "two" }) {
  const [on, setOn] = useState(false);
  return (
    <SettingsRow title="Уведомлять" description={<a href="#help">Подробнее</a>} start={<b>У</b>}>
      {kind === "role" ? (
        <span role="switch" aria-checked={on} tabIndex={0} onClick={() => setOn(!on)} />
      ) : (
        <input type="checkbox" role="switch" checked={on} onChange={() => setOn(!on)} />
      )}
      {kind === "two" && <input type="checkbox" />}
      <output>{String(on)}</output>
    </SettingsRow>
  );
}

test("SettingsRow: start встаёт слева от текста, below кладёт значение под текст", async () => {
  await show(
    <SettingsRow title="Бот" start={<b>Б</b>} below>
      <button type="button">Изменить</button>
    </SettingsRow>
  );
  const row = el.querySelector(".pui-settings-row")!;
  expect(row.classList.contains("pui-settings-row-below")).toBe(true);
  expect(row.firstElementChild!.className).toBe("pui-settings-start");
  expect(row.firstElementChild!.textContent).toBe("Б");
});

test("SettingsRow: в узком окне кнопка всегда под текстом, переключатель и ссылка справа", () => {
  const css = readFileSync("src/ui/css/20-layout.css", "utf8");
  const narrow = css.slice(css.indexOf("/* Узкое окно (до 512): кнопка всегда под текстом"));
  expect(narrow).toMatch(
    /^[^\n]*\n[^\n]*\n  @container pui \(max-width: 511\.98px\) \{\n    \.pui-settings-row:has\(> \.pui-settings-control > \.pui-button:not\(\.pui-button-link\), > \.pui-settings-control > \.pui-tooltip > \.pui-button:not\(\.pui-button-link\), > \.pui-settings-control > \.pui-button-group\) > \.pui-settings-control \{ flex-basis: 100%; \}\n  \}/
  );
});

test("SettingsRow: строка с единственным переключателем нажимается целиком, ссылка в пояснении нет", async () => {
  for (const kind of ["native", "role"] as const) {
    await show(<Toggles key={kind} kind={kind} />);
    // Указатель над строкой говорит, что она нажимается
    expect($(".pui-settings-row").hasAttribute("data-toggle")).toBe(true);
    await click($(".pui-settings-title"));
    expect($("output").textContent).toBe("true");
    await click($("a"));
    expect($("output").textContent).toBe("true");
    await click($(".pui-settings-description"));
    expect($("output").textContent).toBe("false");
    // Поля строки и значок слева тоже переключают, место вокруг самого переключателя нет: там нажимают его
    await click($(".pui-settings-row"));
    expect($("output").textContent).toBe("true");
    await click($(".pui-settings-start"));
    expect($("output").textContent).toBe("false");
    await click($(".pui-settings-control"));
    expect($("output").textContent).toBe("false");
  }
  const css = readFileSync("src/ui/css/20-layout.css", "utf8");
  expect(css).toContain(".pui-settings-row[data-toggle] { cursor: pointer; }");
});

test("SettingsRow: выключенный переключатель строку не делает нажимаемой", async () => {
  const change = vi.fn();
  await show(
    <SettingsRow title="Свои варианты">
      <input type="checkbox" role="switch" disabled checked={false} onChange={change} />
    </SettingsRow>
  );
  expect($(".pui-settings-row").hasAttribute("data-toggle")).toBe(false);
  await click($(".pui-settings-title"));
  expect(change).not.toHaveBeenCalled();
});

test("SettingsRow: двух переключателей и кнопки нажатие на текст не трогает", async () => {
  await show(<Toggles kind="two" />);
  expect($(".pui-settings-row").hasAttribute("data-toggle")).toBe(false);
  await click($(".pui-settings-title"));
  expect($("output").textContent).toBe("false");
  const remove = vi.fn();
  await show(
    <SettingsRow title="Архив">
      <Button onClick={remove}>Удалить</Button>
    </SettingsRow>
  );
  await click($(".pui-settings-title"));
  expect(remove).not.toHaveBeenCalled();
});

test("Facts: название и значение парами, пустое значение тире, ноль это значение", async () => {
  await show(
    <Facts
      items={[
        { label: "Сотрудник", value: <b>Анна</b> },
        { label: "Срок", value: "" },
        { label: "Чат", value: null },
        { label: "Дней", value: 0 },
      ]}
    />
  );
  expect([...el.querySelectorAll("dt")].map((dt) => dt.textContent)).toEqual(["Сотрудник", "Срок", "Чат", "Дней"]);
  expect([...el.querySelectorAll("dd")].map((dd) => dd.textContent)).toEqual(["Анна", "—", "—", "0"]);
});

test("Tag: с emoji вместо кружка эмодзи, диктор читает только название", async () => {
  await show(<Tag emoji="🎨">Design</Tag>);
  const tag = el.querySelector(".pui-tag")!;
  expect(tag.querySelector(".pui-dot")).toBeNull();
  expect(tag.querySelector(".pui-tag-emoji")!.getAttribute("aria-hidden")).toBe("true");
  expect(tag.querySelector(".pui-tag-text")!.textContent).toBe("Design");
});

test("Facts: значок у подписи, копируемое поле это кнопка со значением, пустое не копируется", async () => {
  await show(
    <Facts
      items={[
        { label: "Телефон", value: "7 911 000 00 00", icon: "phone", copy: true },
        { label: "Почта", value: "", copy: true },
      ]}
    />
  );
  const [phone, mail] = [...el.querySelectorAll<HTMLElement>(".pui-fact")];
  expect(phone!.querySelector("dt > svg")).not.toBeNull();
  expect(phone!.querySelector("dd > button")!.textContent).toBe("7 911 000 00 00, скопировать");
  expect(mail!.querySelector("button")).toBeNull();
  expect(mail!.querySelector("dd")!.textContent).toBe("—");
});

test("Stat: число с разрядами, текст как есть, полоса подписана названием", async () => {
  await show(<Stat label="Бюджет" value={12500} hint="за месяц" progress={{ value: 3, max: 12 }} />);
  expect($(".pui-stat-value").textContent!.replace(/\s/g, " ")).toBe("12 500");
  const bar = $('[role="progressbar"]');
  expect(bar.getAttribute("aria-label")).toBe("Бюджет");
  expect(bar.getAttribute("aria-valuenow")).toBe("3");
  expect(bar.getAttribute("aria-valuemax")).toBe("12");
  await show(<Stat label="Итог" value="12 / 20" />);
  expect($(".pui-stat-value").textContent).toBe("12 / 20");
  // undefined это загрузка: на месте числа заготовка. Без свойства value совсем и пустые значения дают прочерк
  await show(<Stat label="Итог" value={undefined} />);
  expect($(".pui-stat-value").classList.contains("pui-stat-wait")).toBe(true);
  await show(<Stat label="Итог" />);
  expect($(".pui-stat-value").textContent).toBe("—");
  for (const empty of ["", null, false]) {
    await show(<Stat label="Итог" value={empty} />);
    expect($(".pui-stat-value").textContent).toBe("—");
  }
  await show(<Stat label="Итог" value={0} />);
  expect($(".pui-stat-value").textContent).toBe("0");
});

test("Counter: больше max показано как «max+»", async () => {
  await show(<Counter value={150} max={9} />);
  expect($(".pui-counter").textContent).toBe("9+");
});

test("Progress: значение в пределах от нуля до max", async () => {
  const at = async (value: number, max?: number) => {
    await show(<Progress ariaLabel="Готово" value={value} {...(max !== undefined && { max })} />);
    return `${$(".pui-progress-fill").style.width} ${$('[role="progressbar"]').getAttribute("aria-valuenow")}`;
  };
  expect(await at(42)).toBe("42% 42");
  expect(await at(1, 4)).toBe("25% 1");
  expect(await at(20, 10)).toBe("100% 10");
  expect(await at(-1, 10)).toBe("0% 0");
  expect(await at(5, 0)).toBe("0% 0");
  expect(await at(NaN, 10)).toBe("0% 0");
});

class FakeObserver {
  static all: FakeObserver[] = [];
  open = false;
  constructor(
    readonly callback: (entries: { isIntersecting: boolean }[]) => void,
    readonly options: IntersectionObserverInit = {}
  ) {
    FakeObserver.all.push(this);
  }
  observe() {
    this.open = true;
    queueMicrotask(() => this.open && this.callback([{ isIntersecting: FakeObserver.visible }]));
  }
  disconnect() {
    this.open = false;
  }
  static visible = true;
  /** Конец ушёл из вида или вернулся: колбэк открытых наблюдателей */
  static set(visible: boolean) {
    FakeObserver.visible = visible;
    return act(async () => {
      for (const one of FakeObserver.all) if (one.open) one.callback([{ isIntersecting: visible }]);
    });
  }
  static last() {
    return FakeObserver.all.at(-1);
  }
}

const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20));
  });

class FunctionError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string
  ) {
    super(message);
  }
}

const rows = (count: number) => Array.from({ length: count }, (_, index) => <ListItem key={index} title={`Заявка ${index + 1}`} />);

test("List: hasMore и onLoadMore ставят последней строку-заготовку, она сама просит продолжение один раз", async () => {
  vi.stubGlobal("IntersectionObserver", FakeObserver);
  FakeObserver.visible = true;
  const load = vi.fn();
  const list = (count: number, hasMore = true) => (
    <List ariaLabel="Заявки" hasMore={hasMore} onLoadMore={load}>
      {rows(count)}
    </List>
  );
  await show(list(2));
  await settle();
  const last = $("ul > li:last-child");
  expect(last.matches(".pui-list-more.pui-list-skeleton")).toBe(true);
  expect(last.getAttribute("aria-hidden")).toBe("true");
  expect(el.querySelectorAll(".pui-list-item")).toHaveLength(3);
  expect(load).toHaveBeenCalledTimes(1);
  // Обработчик без промиса (setLimit): ждём новых строк, второй раз не просим
  expect($("ul").getAttribute("aria-busy")).toBe("true");
  expect(FakeObserver.last()?.options).toMatchObject({ root: null, rootMargin: "250px 0px", threshold: 0.01 });
  await settle();
  expect(load).toHaveBeenCalledTimes(1);
  // Новые строки пришли, конец ниже экрана: не просим
  FakeObserver.visible = false;
  await show(list(6));
  await settle();
  expect($("ul").getAttribute("aria-busy")).toBeNull();
  expect(load).toHaveBeenCalledTimes(1);
  // Долистали: просим следующую часть
  await FakeObserver.set(true);
  expect(load).toHaveBeenCalledTimes(2);
  await show(list(6, false));
  expect(el.querySelector(".pui-list-more")).toBeNull();
  expect($("ul").getAttribute("aria-busy")).toBeNull();
});

test("List: пока useQuery с новым limit отдаёт undefined, прежние строки стоят, последней заготовка, прокрутка не уезжает", async () => {
  vi.stubGlobal("IntersectionObserver", FakeObserver);
  FakeObserver.visible = true;
  const load = vi.fn();
  let answer: (count?: number) => void = () => {};
  let filter: () => void = () => {};
  // Как useQuery(api.items.page, { status, limit }): с новыми аргументами undefined, пока не пришёл ответ
  function App() {
    const [args, setArgs] = useState({ status: "open", limit: 2 });
    const [page, setPage] = useState<{ key: string; count: number } | null>({ key: "open:2", count: 2 });
    answer = (count = args.limit) => setPage({ key: `${args.status}:${args.limit}`, count });
    filter = () => setArgs({ status: "done", limit: 2 });
    const items = page?.key === `${args.status}:${args.limit}` ? rows(page.count) : undefined;
    return (
      <List ariaLabel="Заявки" hasMore={items ? true : undefined} onLoadMore={() => (load(), setArgs({ ...args, limit: args.limit + 2 }))}>
        {items}
      </List>
    );
  }
  await show(<App />);
  await settle();
  expect(load).toHaveBeenCalledTimes(1);
  // Строки на время стали undefined: не три заготовки, а прежние две и заготовка последней
  expect([...el.querySelectorAll("ul > li")].map((li) => li.textContent)).toEqual(["Заявка 1", "Заявка 2", ""]);
  expect($("ul > li:last-child").matches(".pui-list-more.pui-list-skeleton")).toBe(true);
  expect(el.querySelectorAll(".pui-list-skeleton")).toHaveLength(1);
  expect($("ul").getAttribute("aria-busy")).toBe("true");
  await settle();
  expect(load).toHaveBeenCalledTimes(1);
  // Ответ пришёл, конец ниже экрана: четыре строки, второй раз не просим
  FakeObserver.visible = false;
  await act(async () => answer());
  await settle();
  expect(el.querySelectorAll(".pui-list-item:not(.pui-list-skeleton)")).toHaveLength(4);
  expect($("ul").getAttribute("aria-busy")).toBeNull();
  expect(load).toHaveBeenCalledTimes(1);
  // Ответ без новых строк: ждать больше нечего, сам не просит, пока конец не уйдёт из вида и не вернётся
  await FakeObserver.set(true);
  expect(load).toHaveBeenCalledTimes(2);
  await act(async () => answer(4));
  await settle();
  expect($("ul").getAttribute("aria-busy")).toBeNull();
  expect(load).toHaveBeenCalledTimes(2);
  // Сменился отбор без просьбы о продолжении: это новый список, три заготовки
  await act(async () => filter());
  expect(el.querySelectorAll(".pui-list-skeleton")).toHaveLength(3);
  expect(el.textContent).not.toContain("Заявка");
});

test("List more=\"button\": после ответа без новых строк кнопка «Показать ещё» снова нажимается", async () => {
  vi.stubGlobal("IntersectionObserver", FakeObserver);
  let answer: () => void = () => {};
  function App() {
    const [limit, setLimit] = useState(2);
    const [loaded, setLoaded] = useState(2);
    answer = () => setLoaded(limit);
    return (
      <List ariaLabel="Заявки" hasMore={loaded === limit || undefined} onLoadMore={() => setLimit(limit + 2)} more="button">
        {loaded === limit ? rows(2) : undefined}
      </List>
    );
  }
  await show(<App />);
  await click($(".pui-more-button"));
  // Пока ждём ответа, прежние строки на месте, а строка «Показать ещё» занята: та же подпись, кружок справа
  expect([...el.querySelectorAll("ul > li")].map((li) => li.textContent)).toEqual(["Заявка 1", "Заявка 2", "Показать ещё"]);
  expect($<HTMLButtonElement>(".pui-more-button").disabled).toBe(true);
  await act(async () => answer());
  expect($(".pui-more-button").textContent).toBe("Показать ещё");
  expect($<HTMLButtonElement>(".pui-more-button").disabled).toBe(false);
});

test("List: ответ без новых строк больше не просит, пока конец не уйдёт из вида и не вернётся", async () => {
  vi.stubGlobal("IntersectionObserver", FakeObserver);
  FakeObserver.visible = true;
  const load = vi.fn(() => Promise.resolve());
  await show(
    <List ariaLabel="Заявки" hasMore onLoadMore={load}>
      {rows(2)}
    </List>
  );
  for (let i = 0; i < 4; i++) await settle();
  expect(load).toHaveBeenCalledTimes(1);
  expect($("ul").getAttribute("aria-busy")).toBeNull();
  await FakeObserver.set(false);
  await FakeObserver.set(true);
  await settle();
  expect(load).toHaveBeenCalledTimes(2);
});

test("List: после другого отбора с тем же числом строк продолжение просится снова", async () => {
  vi.stubGlobal("IntersectionObserver", FakeObserver);
  FakeObserver.visible = true;
  const load = vi.fn();
  const list = (count: number, hasMore: boolean) => (
    <List ariaLabel="Заявки" hasMore={hasMore} onLoadMore={load}>
      {rows(count)}
    </List>
  );
  await show(list(2, true));
  await settle();
  expect(load).toHaveBeenCalledTimes(1);
  // Отбор на три строки без продолжения и обратно на две: прежняя просьба при двух строках не считается
  await show(list(3, false));
  await show(list(2, true));
  await settle();
  expect(load).toHaveBeenCalledTimes(2);
  // То же, когда число строк не менялось, а пропадало только продолжение
  await show(list(2, false));
  await show(list(2, true));
  await settle();
  expect(load).toHaveBeenCalledTimes(3);
});

test("List: more=\"button\" сам не просит, строка «Показать ещё» просит один раз, пока ждём, она занята и той же высоты", async () => {
  vi.stubGlobal("IntersectionObserver", FakeObserver);
  FakeObserver.visible = true;
  const wait = deferred();
  const load = vi.fn(() => wait.promise);
  await show(
    <List ariaLabel="Заявки" hasMore onLoadMore={load} more="button">
      {rows(2)}
    </List>
  );
  await settle();
  expect(load).not.toHaveBeenCalled();
  const button = $<HTMLButtonElement>("ul > li.pui-list-more > button.pui-more-button");
  expect(button.textContent).toBe("Показать ещё");
  expect(button.type).toBe("button");
  await click(button);
  expect(load).toHaveBeenCalledTimes(1);
  // Не заготовка в две строки, а та же строка: блоки ниже не прыгают
  const busy = $<HTMLButtonElement>("ul > li.pui-list-more > button.pui-more-button");
  expect(el.querySelector(".pui-list-skeleton")).toBeNull();
  expect(busy.disabled).toBe(true);
  expect(busy.getAttribute("aria-busy")).toBe("true");
  expect(busy.querySelector(".pui-spinner")).not.toBeNull();
  await click(busy);
  expect(load).toHaveBeenCalledTimes(1);
  expect($("ul").getAttribute("aria-busy")).toBe("true");
  await act(async () => wait.resolve());
  expect($(".pui-more-button").textContent).toBe("Показать ещё");
  expect(el.querySelector(".pui-more-button .pui-spinner")).toBeNull();
  expect($("ul").getAttribute("aria-busy")).toBeNull();
});

test("List: отказ строкой с «Повторить» без уведомления, отказ по правилу приложения своим текстом без кнопки", async () => {
  vi.stubGlobal("IntersectionObserver", FakeObserver);
  vi.stubGlobal("pachca", { FunctionError });
  FakeObserver.visible = true;
  // Уведомления прежних тестов остаются в документе: новых быть не должно
  const before = toasts();
  let error: unknown = new FunctionError(500, "function_error", "boom at line 3");
  const load = vi.fn(() => Promise.reject(error));
  const list = () => (
    <List ariaLabel="Заявки" hasMore onLoadMore={load}>
      {rows(2)}
    </List>
  );
  await show(list());
  for (let i = 0; i < 4; i++) await settle();
  expect(load).toHaveBeenCalledTimes(1);
  const alert = $("ul > li.pui-list-more [role=alert]");
  expect(alert.textContent).toBe("Не удалось загрузить списокПовторить");
  expect(toasts()).toBe(before);
  expect(errors).toHaveBeenCalledWith(error);
  // Пока отказ на экране, сам не просит
  await FakeObserver.set(false);
  await FakeObserver.set(true);
  expect(load).toHaveBeenCalledTimes(1);
  error = new FunctionError(403, "forbidden", "Список доступен только руководителям");
  await click($("[role=alert] button"));
  for (let i = 0; i < 2; i++) await settle();
  expect(load).toHaveBeenCalledTimes(2);
  expect($("[role=alert]").textContent).toBe("Список доступен только руководителям");
  expect(el.querySelector("[role=alert] button")).toBeNull();
});

test("List: строка отказа выше заготовки и ушла концом за край прокрутки: доезжает в вид, ушедшую целиком не трогает", async () => {
  vi.stubGlobal("IntersectionObserver", FakeObserver);
  FakeObserver.visible = true;
  const into = vi.fn();
  const place = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect");
  vi.stubGlobal("innerHeight", 700);
  try {
    HTMLElement.prototype.scrollIntoView = into;
    let top = 660;
    place.mockImplementation(function (this: HTMLElement) {
      return (this.classList.contains("pui-more-error") ? { top, bottom: top + 88 } : { top: 0, bottom: 0 }) as DOMRect;
    });
    const load = vi.fn(() => Promise.reject(new Error("Сервер не ответил")));
    await show(
      <List ariaLabel="Заявки" hasMore onLoadMore={load}>
        {rows(2)}
      </List>
    );
    for (let i = 0; i < 4; i++) await settle();
    expect(into).toHaveBeenCalledTimes(1);
    expect(into).toHaveBeenCalledWith({ block: "nearest", inline: "nearest" });
    // Сотрудник ушёл прокруткой выше, пока грузилось: строку не видно, экран не дёргаем
    top = 900;
    await click($("[role=alert] button"));
    for (let i = 0; i < 4; i++) await settle();
    expect(load).toHaveBeenCalledTimes(2);
    expect(into).toHaveBeenCalledTimes(1);
  } finally {
    place.mockRestore();
    delete (HTMLElement.prototype as Partial<HTMLElement>).scrollIntoView;
  }
});

test("List: пока строк нет или список пуст, продолжения нет", async () => {
  vi.stubGlobal("IntersectionObserver", FakeObserver);
  const load = vi.fn();
  await show(<List ariaLabel="Заявки" hasMore onLoadMore={load} />);
  expect(el.querySelectorAll(".pui-list-skeleton")).toHaveLength(3);
  expect(el.querySelector(".pui-list-more")).toBeNull();
  await show(
    <List ariaLabel="Заявки" hasMore onLoadMore={load} empty="Пусто">
      {[]}
    </List>
  );
  expect(el.querySelector(".pui-list-more")).toBeNull();
  await settle();
  expect(load).not.toHaveBeenCalled();
});

test("LoadMore после сетки: кружок, пока грузит сам, кнопка без самостоятельной загрузки, следит ближайшая прокрутка", async () => {
  vi.stubGlobal("IntersectionObserver", FakeObserver);
  FakeObserver.visible = true;
  const wait = deferred();
  const load = vi.fn(() => wait.promise);
  await show(<LoadMore hasMore={false} onLoadMore={load} />);
  expect(el.innerHTML).toBe("");
  await show(
    <>
      <Grid>
        <Card title="Идея" />
      </Grid>
      <LoadMore hasMore onLoadMore={load} />
    </>
  );
  await settle();
  expect(load).toHaveBeenCalledTimes(1);
  expect($(".pui-load-more").getAttribute("aria-busy")).toBe("true");
  expect(el.querySelector(".pui-load-more .pui-spinner")).not.toBeNull();
  await act(async () => wait.resolve());
  expect($(".pui-load-more").getAttribute("aria-busy")).toBeNull();
  expect(el.querySelector(".pui-load-more .pui-spinner")).toBeNull();
  expect(FakeObserver.last()?.options).toMatchObject({ root: null, rootMargin: "250px 0px", threshold: 0.01 });

  // Кнопкой: сама не просит, кнопка обычного размера
  const press = vi.fn(() => Promise.resolve());
  await show(<LoadMore hasMore onLoadMore={press} more="button" />);
  await settle();
  expect(press).not.toHaveBeenCalled();
  const button = $(".pui-load-more > button");
  expect(button.textContent).toBe("Показать ещё");
  expect(button.classList.contains("pui-button-md")).toBe(true);
  await click(button);
  expect(press).toHaveBeenCalledTimes(1);
});

test("LoadMore: следит ближайшая прокрутка по высоте, которая прокручивается", async () => {
  vi.stubGlobal("IntersectionObserver", FakeObserver);
  FakeObserver.visible = false;
  const scroller = document.createElement("div");
  scroller.style.overflowY = "auto";
  Object.defineProperty(scroller, "scrollHeight", { value: 1000 });
  Object.defineProperty(scroller, "clientHeight", { value: 500 });
  const still = document.createElement("div");
  still.style.overflowY = "auto";
  scroller.append(still);
  el.append(scroller);
  const inner = createRoot(still);
  await act(async () => inner.render(<LoadMore hasMore onLoadMore={() => {}} />));
  expect(FakeObserver.last()?.options.root).toBe(scroller);
  await act(async () => inner.unmount());
});

test("LoadMore: синхронный onLoadMore не зацикливается", async () => {
  vi.stubGlobal("IntersectionObserver", FakeObserver);
  FakeObserver.visible = true;
  const load = vi.fn();
  function App() {
    const [limit, setLimit] = useState(20);
    return (
      <LoadMore
        hasMore
        onLoadMore={() => {
          load();
          setLimit(limit + 20);
        }}
      />
    );
  }
  await show(<App />);
  for (let i = 0; i < 4; i++) await settle();
  expect(load).toHaveBeenCalledTimes(1);
});

test("LoadMore: грузит сам, пока записи добавляются, и останавливается, когда перестали", async () => {
  vi.stubGlobal("IntersectionObserver", FakeObserver);
  FakeObserver.visible = true;
  let added = 1;
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(() => ({ top: added * 100 }) as DOMRect);
  const load = vi.fn();
  function App() {
    const [count, setCount] = useState(1);
    added = count;
    return (
      <LoadMore
        hasMore
        onLoadMore={async () => {
          load();
          await new Promise((resolve) => setTimeout(resolve, 5));
          if (count < 3) setCount(count + 1);
        }}
      />
    );
  }
  await show(<App />);
  for (let i = 0; i < 6; i++) await settle();
  expect(load).toHaveBeenCalledTimes(3);
});

test("LoadMore: карточки в той же строке сетки конец не сдвигают, но ожидание кончается, и кнопка снова нажимается", async () => {
  vi.stubGlobal("IntersectionObserver", FakeObserver);
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(() => ({ top: 500 }) as DOMRect);
  let answer: () => void = () => {};
  const load = vi.fn();
  function App() {
    const [limit, setLimit] = useState(2);
    const [shown, setShown] = useState(2);
    answer = () => setShown(limit);
    return (
      <>
        <Grid>
          {Array.from({ length: shown }, (_, index) => (
            <Card key={index} title={`Идея ${index + 1}`} />
          ))}
        </Grid>
        <LoadMore hasMore onLoadMore={() => (load(), setLimit(limit + 2))} more="button" />
      </>
    );
  }
  await show(<App />);
  await click($(".pui-load-more > button"));
  expect(load).toHaveBeenCalledTimes(1);
  expect($(".pui-load-more > button").getAttribute("aria-busy")).toBe("true");
  await act(async () => answer());
  await settle();
  expect(el.querySelectorAll(".pui-card")).toHaveLength(4);
  expect($(".pui-load-more > button").hasAttribute("aria-busy")).toBe(false);
  await click($(".pui-load-more > button"));
  expect(load).toHaveBeenCalledTimes(2);
});

test("ListItem в узком месте: сумма под описанием, кнопки в конце остаются справа", () => {
  const css = readFileSync("src/ui/css/20-layout.css", "utf8");
  expect(css).not.toContain(".pui-list-item:has(> .pui-list-item-end .pui-button)");
  expect(css).toMatch(/@container pui \(max-width: 511\.98px\) \{\s*\.pui-list-item-start \{ align-self: flex-start; \}\s*\.pui-list-item-main \{ flex-direction: column;/);
  // Конец строки переносится, только когда тексту меньше 120
  expect(css).toContain(".pui-list-item-main { display: flex; flex: 1 1 120px;");
  expect(css).toContain(".pui-list-item-end { display: flex; flex: none; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 12px; max-width: 100%; margin-left: auto; }");
});

test("продолжение списка: строка «Показать ещё», заготовка не держит прокрутку, заготовки без появления", () => {
  const css = readFileSync("src/ui/css/20-layout.css", "utf8");
  expect(css).toContain(".pui-list-more, .pui-load-more { overflow-anchor: none; }");
  expect(css).toMatch(/\.pui-more-button \{[^}]*padding: 8px 16px;[^}]*color: var\(--pui-foreground-primary\);[^}]*font-size: 14px; line-height: 20px; font-weight: 500; text-align: left;/);
  expect(css).toMatch(/\.pui-more-label \{[^}]*overflow: hidden; text-overflow: ellipsis;/);
  expect(css).toContain(".pui-list-skeleton > .pui-skeleton-line { width: 144px; max-width: 100%; }");
  expect(css).toContain(".pui-load-more { display: flex; align-items: center; justify-content: center; min-height: 48px; padding: 16px; }");
});

test("под указателем и под пальцем нигде нет синей подложки", () => {
  const dir = "src/ui/css";
  const css = readdirSync(dir).map((name) => readFileSync(`${dir}/${name}`, "utf8")).join("\n");
  const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, selector]) => /:hover|:active|\[aria-expanded/.test(selector!));
  expect(rules.length).toBeGreaterThan(20);
  expect(rules.filter(([, , body]) => body!.includes("--pui-primary-banner")).map(([, selector]) => selector!.trim())).toEqual([]);
});

test("Heading с картинкой: всё по центру, кнопки под названием, подпись под ним", async () => {
  await show(
    <Heading media={<span data-testid="picture" />} description="Открытая беседа" actions={<button type="button">Добавить</button>}>
      Релизы
    </Heading>
  );
  const heading = $(".pui-heading");
  expect(heading.classList.contains("pui-heading-media")).toBe(true);
  expect(heading.classList.contains("pui-heading-below")).toBe(true);
  expect([...heading.children].map((child) => child.className)).toEqual(["pui-heading-picture", "pui-heading-main", "pui-heading-actions"]);
  expect($(".pui-heading-main").textContent).toBe("РелизыОткрытая беседа");
});

test("Sheet: вкладки при прокрутке остаются вверху", () => {
  expect(readFileSync("src/ui/css/72-panels.css", "utf8")).toContain(".pui-sheet-body > .pui-tabs { position: sticky; top: -20px;");
});

test("Tabs с поиском и фильтром внутри: в панели поиск после вкладок, выбранный отбор на кнопке, список без карточки; на экране поиска под вкладками нет", async () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const tabs = (
    <Tabs
      ariaLabel="Разделы"
      value="members"
      onChange={() => {}}
      items={[{ value: "members", label: "Участники" }]}
      search={<SearchInput value="" onChange={() => {}} filter={{ ariaLabel: "Кого показать", value: "all", onChange: () => {}, options: [{ value: "all", label: "Все" }, { value: "bots", label: "Боты" }] }} />}
    />
  );
  const list = (
    <List plain>
      <li>строка</li>
    </List>
  );
  await show(
    <Sheet title="Чат" onClose={() => {}}>
      {tabs}
      {list}
    </Sheet>
  );
  await act(() => new Promise((resolve) => setTimeout(resolve, 30)));
  const body = document.querySelector(".pui-sheet-body")!;
  expect([...body.children].map((child) => child.classList[0])).toEqual(["pui-tabs", "pui-tabs-search", "pui-list"]);
  expect(body.querySelector(".pui-search-filter")?.textContent).toBe("Все");
  expect(body.querySelector(".pui-search-filter")?.getAttribute("aria-label")).toBe("Кого показать: Все");
  expect(body.querySelector("ul")?.classList.contains("pui-list-plain")).toBe(true);
  expect(warn).not.toHaveBeenCalled();
  // Вне панели поле не рисуется: на экране поиск раздела стоит в шапке, а не под вкладками
  await show(
    <Page>
      {tabs}
      {list}
    </Page>
  );
  expect([...$(".pui-page-column").children].map((child) => child.classList[0])).toEqual(["pui-tabs", "pui-list"]);
  expect(el.querySelector(".pui-search")).toBeNull();
  expect(warn.mock.calls).toEqual([["@pachca/app-react/ui: Tabs: search рисуется только в панели `Sheet`. На экране поиск раздела стоит в шапке: `search` у `Page` или `head` у `SearchInput`"]]);
});

test("List onReorder: ручка у каждой строки, стрелки переставляют сразу и зовут onReorder, отказ возвращает порядок", async () => {
  const gate = deferred();
  const onReorder = vi.fn<() => PromiseLike<unknown>>(() => gate.promise);
  const names = ["Новые", "На согласовании", "Оплачено"];
  await show(
    <List ariaLabel="Этапы" onReorder={onReorder}>
      {names.map((name) => (
        <ListItem key={name} title={name} />
      ))}
    </List>
  );
  const titles = () => [...document.querySelectorAll(".pui-list-item-name")].map((el) => el.textContent);
  const grips = () => [...document.querySelectorAll<HTMLButtonElement>(".pui-list-grip")];
  const named = (g: HTMLElement) => g.getAttribute("aria-labelledby")!.split(" ").map((id) => document.getElementById(id)!.textContent!.trim()).join(" ");
  expect(grips().map(named)).toEqual(names.map((n) => `Переставить стрелками вверх и вниз: ${n}`));
  await act(async () => void grips()[0]!.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true })));
  expect(onReorder).toHaveBeenCalledWith(0, 1);
  expect(titles()).toEqual(["На согласовании", "Новые", "Оплачено"]);
  expect(grips().every((g) => g.disabled)).toBe(true);
  await act(async () => gate.reject(new Error("нет")));
  await act(async () => {});
  expect(titles()).toEqual(names);
  expect(toasts()).toContain("Не получилось");
  onReorder.mockResolvedValueOnce(err({ code: "changed", message: "Этапы уже поменяли" }));
  await act(async () => void grips()[0]!.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true })));
  expect(titles()).toEqual(names);
  expect(toasts()).toContain("Этапы уже поменяли");
});

test("List onReorder: тянут указателем, строка едет за ним, отпускание где угодно зовёт onReorder", async () => {
  const onReorder = vi.fn();
  const names = ["Новые", "На согласовании", "Оплачено"];
  await show(
    <List ariaLabel="Этапы" onReorder={onReorder}>
      {names.map((name) => (
        <ListItem key={name} title={name} />
      ))}
    </List>
  );
  const rows = [...document.querySelectorAll<HTMLElement>(".pui-list > .pui-list-item")];
  rows.forEach((row, i) => (row.getBoundingClientRect = () => ({ top: i * 50, bottom: i * 50 + 50 }) as DOMRect));
  const titles = () => [...document.querySelectorAll(".pui-list-item-name")].map((el) => el.textContent);
  const grip = document.querySelector<HTMLButtonElement>(".pui-list-grip")!;
  await act(async () => void grip.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, button: 0 })));
  await act(async () => void window.dispatchEvent(Object.assign(new MouseEvent("pointermove", { clientY: 140 }))));
  expect(titles()).toEqual(["На согласовании", "Оплачено", "Новые"]);
  expect(document.querySelector(".pui-list-item[data-dragged] .pui-list-item-name")!.textContent).toBe("Новые");
  await act(async () => void window.dispatchEvent(new MouseEvent("pointerup")));
  expect(onReorder).toHaveBeenCalledWith(0, 2);
  expect(document.querySelector(".pui-list-item[data-dragged]")).toBeNull();
});

test("List onAdd: последняя строка «+ подпись» через черту от строк, без onAdd её нет", async () => {
  const onAdd = vi.fn();
  await show(
    <List ariaLabel="Этапы" onAdd={onAdd} addLabel="Добавить этап">
      <ListItem title="Новые" />
    </List>
  );
  const add = document.querySelector<HTMLButtonElement>(".pui-list > .pui-list-add > button")!;
  expect(add.textContent).toBe("Добавить этап");
  await click(add);
  expect(onAdd).toHaveBeenCalledTimes(1);
  await show(
    <List ariaLabel="Этапы">
      <ListItem title="Новые" />
    </List>
  );
  expect(document.querySelector(".pui-list-add")).toBeNull();
});
