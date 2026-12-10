import { readFileSync } from "node:fs";
import { afterEach, expect, test } from "vitest";
import { applyHostControls, parseControls } from "../src/ui/internal/hostControls.js";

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

test("стили: шапка экрана, шапка панели, окно и палитра во весь экран оставляют угол по --pui-controls-*", () => {
  const css = ["00-tokens", "20-layout", "30-overlays", "72-panels"].map((f) => readFileSync(`src/ui/css/${f}.css`, "utf8")).join("\n");
  expect(css).toContain(":root[data-pachca-controls] {");
  expect(css).toMatch(/:root\[data-pachca-controls\] \.pui-page:not\(\.pui-page-inside\) > \.pui-page-head \{ padding-right: var\(--pui-controls-end\); \}/);
  expect(css).toMatch(/:root\[data-pachca-controls\] \.pui-sheet-header \{ padding-right: max\(12px, var\(--pui-controls-end\)\); \}/);
  // Низкое широкое окно начинается ниже кнопок, во весь экран (уже 720) шапка окна и строка крестика палитры тоже: свой крестик не рядом с крестиком Пачки
  expect(css).toMatch(/@media \(min-width: 720px\) and \(max-height: 560px\) \{\s*:root\[data-pachca-controls\] \.pui-dialog \{ top: max\(16px, env\(safe-area-inset-top\), var\(--pui-controls-bottom\)\);/);
  expect(css).toMatch(/@media \(max-width: 719\.98px\) \{\s*:root\[data-pachca-controls\] \.pui-dialog-header \{ padding-top: max\(20px, var\(--pui-controls-bottom\)\); \}/);
  expect(css).toMatch(/:root\[data-pachca-controls\] \.pui-command-close \{ padding-top: max\(10px, var\(--pui-controls-bottom\)\); \}/);
});

test("сборка приложения не вырезает чтение controls: в sideEffects и сам модуль, и точка входа, которая его подключает", () => {
  // Сборщик (rolldown в vite 8) выбрасывает голый import из модуля, которого нет в sideEffects, и тогда в боевой сборке
  // нет ни атрибута, ни переменных, а вкладки заходят под кнопки Пачки. Одного hostControls.js в списке мало.
  const { sideEffects } = JSON.parse(readFileSync("package.json", "utf8")) as { sideEffects: string[] };
  expect(sideEffects).toEqual(expect.arrayContaining(["./dist/ui/index.js", "./dist/ui/internal/hostControls.js"]));
  expect(readFileSync("src/ui/index.ts", "utf8")).toContain('import "./internal/hostControls.js";');
});
