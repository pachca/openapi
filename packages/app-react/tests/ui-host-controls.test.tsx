import { readdirSync, readFileSync } from "node:fs";
import { afterEach, expect, test } from "vitest";
import { applyHostControls, hostCorner, parseControls, popupPadding } from "../src/ui/internal/hostControls.js";

const html = document.documentElement;

afterEach(() => {
  html.removeAttribute("data-pachca-controls");
  html.removeAttribute("style");
  history.replaceState(null, "", "/");
});

test("controls из адреса: четыре числа в CSS px, ширина и высота больше нуля", () => {
  expect(parseControls("14,16,80,32")).toEqual([14, 16, 80, 32]);
  expect(parseControls(" 0, 0, 1, 1")).toEqual([0, 0, 1, 1]);
  for (const bad of [null, "", "14,16,80", "14,16,80,32,1", "14,,80,32", "a,16,80,32", "-1,16,80,32", "14,16,0,32", "14,16,80,401"]) {
    expect(parseControls(bad), String(bad)).toBeNull();
  }
});

test("переменные --pachca-controls-* и атрибут на <html>, то, что уже поставила Пачка, не трогается", () => {
  history.replaceState(null, "", "/?theme=dark&controls=14,16,80,32");
  applyHostControls(document);
  expect(html.hasAttribute("data-pachca-controls")).toBe(true);
  expect(["top", "right", "width", "height"].map((k) => html.style.getPropertyValue(`--pachca-controls-${k}`))).toEqual(["14px", "16px", "80px", "32px"]);

  history.replaceState(null, "", "/?controls=1,2,3,4");
  applyHostControls(document);
  expect(html.style.getPropertyValue("--pachca-controls-top")).toBe("14px");
});

test("без параметра угол не занят: ни атрибута, ни переменных", () => {
  history.replaceState(null, "", "/?theme=light");
  applyHostControls(document);
  expect(html.hasAttribute("data-pachca-controls")).toBe(false);
  expect(html.getAttribute("style")).toBeNull();
});

test("угол для всплывающих: без кнопки Пачки ничего не оставляется, с ней сверху до её низа с запасом 8", () => {
  expect(hostCorner()).toBeNull();
  expect(popupPadding()).toBe(8);
  expect(popupPadding(5)).toBe(5);

  history.replaceState(null, "", "/?controls=12,20,60,36");
  applyHostControls(document);
  expect(hostCorner()).toEqual({ left: window.innerWidth - 88, bottom: 56 });
  expect(popupPadding()).toEqual({ top: 56, right: 8, bottom: 8, left: 8 });
  expect(popupPadding(5)).toEqual({ top: 56, right: 5, bottom: 5, left: 5 });
});

test("мобильное приложение без controls и неверный controls: угол не занят и у всплывающих", () => {
  for (const search of ["/?theme=light", "/?controls=1,2,0,4"]) {
    history.replaceState(null, "", search);
    applyHostControls(document);
    expect(hostCorner(), search).toBeNull();
    expect(popupPadding(), search).toBe(8);
  }
});

test("каждая всплывающая панель base-ui обходит угол: collisionPadding через popupPadding", () => {
  const dirs = ["src/ui", "src/ui/internal"];
  const tags: string[] = [];
  for (const dir of dirs) {
    for (const file of readdirSync(dir).filter((f) => f.endsWith(".tsx"))) {
      const source = readFileSync(`${dir}/${file}`, "utf8");
      for (const match of source.matchAll(/<\w+\.Positioner\b[^>]*>/g)) tags.push(`${file}: ${match[0]}`);
    }
  }
  expect(tags.length).toBeGreaterThanOrEqual(10);
  for (const tag of tags) expect(tag, tag).toMatch(/collisionPadding=\{popupPadding\((5)?\)\}/);
});

test("ничего не оставляется без кнопки Пачки: каждое правило с --pui-controls-* под :root[data-pachca-controls]", () => {
  const dir = "src/ui/css";
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".css"))) {
    for (const line of readFileSync(`${dir}/${file}`, "utf8").split("\n")) {
      if (line.includes("var(--pui-controls-")) expect(line.trim(), `${file}: ${line.trim()}`).toMatch(/^:root\[data-pachca-controls\]/);
    }
  }
});

test("стили: шапка экрана, шапка панели, окно и палитра во весь экран оставляют угол по --pui-controls-*", () => {
  const css = ["00-tokens", "20-layout", "30-overlays", "72-panels"].map((f) => readFileSync(`src/ui/css/${f}.css`, "utf8")).join("\n");
  expect(css).toContain(":root[data-pachca-controls] {");
  expect(css).toMatch(/:root\[data-pachca-controls\] \.pui-page:not\(\.pui-page-inside\) > \.pui-page-head \{ padding-right: var\(--pui-controls-end\); \}/);
  expect(css).toMatch(/:root\[data-pachca-controls\] \.pui-sheet-header \{ padding-right: max\(12px, var\(--pui-controls-end\)\); \}/);
  // Низкое широкое окно начинается ниже кнопки. Во весь экран (уже 720) шапка окна и поиск палитры стоят в строке кнопки Пачки и кончаются левее неё,
  // закрывает стрелка «Назад» слева: своего крестика в углу нет, там кнопка Пачки
  expect(css).toMatch(/@media \(min-width: 720px\) and \(max-height: 560px\) \{\s*:root\[data-pachca-controls\] \.pui-dialog \{ top: max\(16px, env\(safe-area-inset-top\), var\(--pui-controls-bottom\)\);/);
  expect(css).toMatch(/@media \(max-width: 719\.98px\) \{\s*:root\[data-pachca-controls\] \.pui-dialog-header \{ justify-content: flex-start; padding: max\(10px, calc\(var\(--pachca-controls-top, 0px\) \+ var\(--pachca-controls-height, 0px\) \/ 2 - 13px\)\) max\(20px, var\(--pui-controls-end\)\) 17px 20px; \}\s*:root\[data-pachca-controls\] \.pui-dialog-back \{ display: inline-flex; margin-top: -1px; \}\s*:root\[data-pachca-controls\] \.pui-dialog-close \{ display: none; \}/);
  expect(css).toMatch(/:root\[data-pachca-controls\] \.pui-command-top \{ padding: max\(10px, var\(--pachca-controls-top, 0px\)\) var\(--pui-controls-end\) 0 16px; \}\s*:root\[data-pachca-controls\] \.pui-command-back \{ display: inline-flex; \}\s*:root\[data-pachca-controls\] \.pui-command-close \{ display: none; \}/);
  // Без кнопки Пачки, как на телефоне, стрелки нет: у окна крестик справа от заголовка, у палитры во весь экран справа от поиска
  expect(css).toMatch(/\n  \.pui-dialog-back \{ display: none; \}/);
  expect(css).toMatch(/\n  \.pui-command-back, \.pui-command-close \{ display: none; \}/);
  expect(css).toMatch(/@media \(max-width: 719\.98px\) \{\s*\.pui-command \{[^}]*\}\s*\.pui-command-top \{ padding-right: 16px; \}\s*\.pui-command-close \{ display: inline-flex; \}/);
  // Панель снизу в низком окне не заходит крестиком под кнопку Пачки, строка дней Timeline на экране без шапки прилипает ниже них
  expect(css).toMatch(/:root\[data-pachca-controls\] \.pui-drawer \{ max-height: min\(85dvh, 640px, calc\(100dvh - var\(--pui-controls-bottom\)\)\); \}/);
});

test("узкая колонка без шапки начинается ниже кнопки Пачки, только пока доходит до неё: порог это 840 и два отступа по right + width + 8 − 20", () => {
  const [, right, width] = parseControls("12,20,60,36")!;
  const threshold = 800 + 2 * 20 + 2 * (right + width + 8 - 20);
  const css = readFileSync("src/ui/css/20-layout.css", "utf8");
  expect(css).toContain(
    `@container pui (max-width: ${threshold - 1}.98px) {\n    :root[data-pachca-controls] .pui-page:not(.pui-page-inside):not(:has(> .pui-page-head)) > .pui-page-body > .pui-page-narrow:not(`
  );
  expect(css).toContain(`два отступа по ${(threshold - 840) / 2} px (${right} + ${width} + 8 − 20)`);
});

test("узкая первая строка рядом с кнопкой Пачки: метка по центру ряда, переключатель в рамке целиком ниже, значок календаря в ряду", () => {
  const css = readFileSync("src/ui/css/20-layout.css", "utf8");
  // Правила первой строки экрана без шапки, без повторяющегося начала селектора
  const rules = css
    .split("\n")
    .filter((line) => line.includes(":root[data-pachca-controls] .pui-page:not(.pui-page-inside):not(:has(> .pui-page-head)) > .pui-page-body >"))
    .map((line) => line.slice(line.search(/> \.pui-(toolbar|events):first-child/)));
  expect(rules.filter((r) => /> \.pui-toolbar-start \{ flex: 1 1 0; align-content: center; min-height: 36px; \}$/.test(r))).toHaveLength(1);

  const framed = rules.filter((r) => r.includes(":has(> .pui-toolbar-start > .pui-field:not(:first-child) > .pui-segments:not(.pui-segments-chips))"));
  expect(framed.map((r) => r.slice(r.lastIndexOf(".pui-segments-chips))") + 22).trim())).toEqual([
    "{ flex-wrap: wrap; align-items: center; }",
    "> .pui-toolbar-start { display: contents; }",
    "> .pui-toolbar-actions { order: 1; }",
    "> .pui-toolbar-start > :not(:first-child) { order: 2; }",
  ]);

  expect(rules).toEqual(
    expect.arrayContaining([
      "> .pui-events:first-child > .pui-sched-head { column-gap: 8px; }",
      "> .pui-events:first-child > .pui-sched-head > .pui-sched-nav { gap: 0; }",
    ])
  );
});

test("сборка приложения не вырезает чтение controls: в sideEffects и сам модуль, и точка входа, которая его подключает", () => {
  // Сборщик (rolldown в vite 8) выбрасывает голый import из модуля, которого нет в sideEffects, и тогда в боевой сборке
  // нет ни атрибута, ни переменных, а вкладки заходят под кнопку Пачки. Одного hostControls.js в списке мало.
  const { sideEffects } = JSON.parse(readFileSync("package.json", "utf8")) as { sideEffects: string[] };
  expect(sideEffects).toEqual(expect.arrayContaining(["./dist/ui/index.js", "./dist/ui/internal/hostControls.js"]));
  expect(readFileSync("src/ui/index.ts", "utf8")).toContain('import "./internal/hostControls.js";');
});
