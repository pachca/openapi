import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { test } from "vitest";

// Цвет пространства: платформа пишет --pachca-space-l, -c, -h, -tint до первого кадра, токены выводятся из них.
// Без входов каждый токен обязан дать прежний цвет, а сам ui.css входы не объявляет.

const CSS_DIR = "src/ui/css";
const sheets = readdirSync(CSS_DIR)
  .filter((name) => name.endsWith(".css"))
  .sort()
  .map((name) => ({ name, css: readFileSync(`${CSS_DIR}/${name}`, "utf8") }));
const uncommented = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "");
const sdk = createRequire(import.meta.url);
const fixture = JSON.parse(readFileSync(sdk.resolve("@pachca/app-sdk/contract/space-color/cases.json"), "utf8")) as {
  cases: { inputs: { l: number; c: number; h: number; tint: number } | null }[];
};

/** Все объявления `имя: значение;` в файлах, с селектором вокруг. */
const declarations = sheets.flatMap(({ name, css }) =>
  [...uncommented(css).matchAll(/([^{};]+)\{([^{}]*)\}/g)].flatMap((rule) =>
    [...rule[2]!.matchAll(/(--?[a-z][a-z0-9-]*)\s*:\s*([^;]+)/g)].map((d) => ({
      file: name,
      selector: rule[1]!.trim(),
      prop: d[1]!,
      value: d[2]!.trim(),
    })),
  ),
);

/** Переменные :root: из них выводятся цвета. */
const rootDefs = new Map(declarations.filter((d) => d.selector === ":root" && d.prop.startsWith("--")).map((d) => [d.prop, d.value]));

/** Нынешние значения токенов, которые теперь считаются из цвета пространства (до этого изменения они были записаны так). */
const TODAY: Record<string, string> = {
  "--pachca-primary": "light-dark(oklch(54.82% 0.2498 270.55), oklch(53.91% 0.19 278))",
  "--pachca-primary-fg": "light-dark(#fff, oklch(98% 0.005 240))",
  "--pui-background": "light-dark(oklch(100% 0.003 274.97), oklch(22.7% 0.0063 240))",
  "--pui-background-secondary": "light-dark(oklch(97.95% 0.0054 274.97), oklch(22.7% 0.0063 240))",
  "--pui-background-search": "light-dark(oklch(95.85% 0.005 274.97), oklch(26.7% 0.01 240))",
  "--pui-foreground": "light-dark(oklch(32.81% 0.006 274.97), oklch(95% 0.005 240))",
  "--pui-foreground-primary": "light-dark(var(--pachca-primary), color-mix(in oklab, var(--pachca-primary) 70%, white))",
  "--pui-foreground-disabled": "light-dark(oklch(64.98% 0.007 274.97), oklch(50% 0.01 240))",
  "--pui-muted": "light-dark(oklch(56.38% 0.011 274.97), oklch(75% 0.01 240))",
  "--pui-muted-icon": "light-dark(oklch(64.98% 0.007 274.97), oklch(62.84% 0.01 240))",
  "--pui-card": "light-dark(oklch(100% 0 274.97), oklch(28.7% 0.01 240))",
  "--pui-card-low": "light-dark(oklch(99.1% 0.002 274.97), oklch(25.7% 0.008 240))",
  "--pui-card-high": "light-dark(oklch(100% 0.003 274.97), oklch(32.7% 0.015 240))",
  "--pui-card-accent": "light-dark(oklch(97.5% 0.003 274.97), oklch(90% 0.01 240 / 8%))",
  "--pui-accent": "light-dark(oklch(97.95% 0.0054 274.97), oklch(27.77% 0.0068 240))",
  "--pui-accent-elevated": "light-dark(oklch(95.85% 0.005 274.97), oklch(32.49% 0.0078 240))",
  "--pui-button": "light-dark(oklch(100% 0 274.97), oklch(90% 0.01 240 / 8%))",
  "--pui-button-accent": "light-dark(oklch(97.5% 0.003 274.97), oklch(90% 0.01 240 / 14%))",
  "--pui-button-disabled": "light-dark(oklch(95.85% 0.005 274.97), oklch(25.35% 0.0048 240))",
  "--pui-border": "light-dark(oklch(91.92% 0.006 274.97), oklch(34% 0.0077 240))",
  "--pui-border-accent": "light-dark(oklch(87.31% 0.0042 274.97), oklch(39.32% 0.015 240))",
  "--pui-border-elevated": "light-dark(oklch(82.87% 0.004 274.97), oklch(45% 0.02 240))",
  "--pui-tooltip": "light-dark(oklch(32.81% 0.006 274.97), oklch(32.62% 0.0077 240))",
  "--pui-tooltip-foreground": "light-dark(#fff, oklch(98% 0.005 240))",
  "--pui-primary-soft": "light-dark(color-mix(in oklab, var(--pachca-primary) 10%, transparent), color-mix(in oklab, var(--pachca-primary) 26%, transparent))",
  "--pui-primary-banner": "color-mix(in oklab, var(--pachca-primary) 12%, transparent)",
  "--pui-chart-blue": "light-dark(var(--pachca-primary), color-mix(in oklab, var(--pachca-primary) 85%, white))",
  "--pui-chart-green": "light-dark(oklch(62% 0.14 170), oklch(66% 0.137 163))",
  "--pui-chart-yellow": "light-dark(oklch(65% 0.15 64), oklch(67% 0.15 65))",
  "--pui-chart-purple": "light-dark(oklch(54% 0.24 298), oklch(66% 0.17 298))",
  "--pui-chart-red": "light-dark(oklch(60% 0.16 22), oklch(66% 0.16 22))",
  "--pui-chart-cyan": "light-dark(oklch(60% 0.11 215), oklch(66% 0.11 210))",
  // Полоса вкладок, точки, переключатель, шкалы: раньше var(--pachca-primary) прямо в правиле
  "--pui-primary-mark": "var(--pachca-primary)",
  // Синий тон меток, точек, плашек и календарей: раньше основной цвет и его производные прямо в правилах
  "--pui-tone-blue": "var(--pachca-primary)",
  "--pui-tone-blue-mark": "var(--pachca-primary)",
  "--pui-tone-blue-text": "light-dark(var(--pachca-primary), color-mix(in oklab, var(--pachca-primary) 70%, white))",
  "--pui-tone-blue-soft": "light-dark(color-mix(in oklab, var(--pachca-primary) 10%, transparent), color-mix(in oklab, var(--pachca-primary) 26%, transparent))",
  "--pui-tone-blue-banner": "color-mix(in oklab, var(--pachca-primary) 12%, transparent)",
  "--pui-sched-blue": "light-dark(color-mix(in oklab, var(--pachca-primary) 14%, var(--pui-card)), color-mix(in oklab, var(--pachca-primary) 30%, var(--pui-card)))",
  "--pui-sched-blue-bar": "light-dark(color-mix(in oklab, var(--pachca-primary) 22%, var(--pui-card)), color-mix(in oklab, var(--pachca-primary) 32%, var(--pui-card)))",
};

/** Аргументы вызова, открытого скобкой в `open`: части по запятым верхнего уровня и индекс закрывающей скобки. */
function callArgs(s: string, open: number) {
  const parts: string[] = [];
  let depth = 0;
  let start = open + 1;
  for (let i = open; i < s.length; i++) {
    if (s[i] === "(") depth++;
    else if (s[i] === ")" && --depth === 0) return { parts: [...parts, s.slice(start, i)], end: i };
    else if (s[i] === "," && depth === 1) {
      parts.push(s.slice(start, i));
      start = i + 1;
    }
  }
  throw new Error(`нет закрывающей скобки: ${s}`);
}

/** Подставляет var() как браузер: известная переменная раскрывается, иначе запасное значение, иначе null (значение недействительно). */
function expand(value: string, defs: Map<string, string>): string | null {
  let out = "";
  let i = 0;
  for (;;) {
    const at = value.indexOf("var(", i);
    if (at < 0) return out + value.slice(i);
    out += value.slice(i, at);
    const { parts, end } = callArgs(value, at + 3);
    const own = defs.get(parts[0]!.trim());
    let sub = own === undefined ? null : expand(own, defs);
    if (sub === null && parts.length > 1) sub = expand(parts.slice(1).join(",").trim(), defs);
    if (sub === null) return null;
    out += sub;
    i = end + 1;
  }
}

/** Значение в одной теме: light-dark(A, B) даёт A или B, вложенные тоже. */
function pick(value: string, dark: boolean): string {
  const at = value.indexOf("light-dark(");
  if (at < 0) return value;
  const { parts, end } = callArgs(value, at + "light-dark".length);
  assert.equal(parts.length, 2, value);
  return value.slice(0, at) + pick(parts[dark ? 1 : 0]!.trim(), dark) + pick(value.slice(end + 1), dark);
}

/** Считает числовые calc(), min(), max(), clamp() и скобки, где остались только числа. */
function arithmetic(value: string): string {
  const NUM = String.raw`-?\d*\.?\d+`;
  const evalExpr = (expr: string): number => {
    const tokens = expr.match(new RegExp(`${NUM}|[-+*/]`, "g")) ?? [];
    let pos = 0;
    const factor = (): number => Number(tokens[pos++]);
    const term = (): number => {
      let v = factor();
      while (tokens[pos] === "*" || tokens[pos] === "/") v = tokens[pos++] === "*" ? v * factor() : v / factor();
      return v;
    };
    let v = term();
    while (tokens[pos] === "+" || tokens[pos] === "-") v = tokens[pos++] === "+" ? v + term() : v - term();
    assert.equal(pos, tokens.length, expr);
    return v;
  };
  const group = /(?:(calc|min|max|clamp)|(?<![a-z-]))\(([-+*/.,\d\s]*)\)/;
  for (let m = value.match(group); m; m = value.match(group)) {
    const args = m[2]!.split(",").map(evalExpr);
    const v = m[1] === "min" ? Math.min(...args) : m[1] === "max" ? Math.max(...args) : m[1] === "clamp" ? Math.min(Math.max(args[1]!, args[0]!), args[2]!) : args[0]!;
    value = value.slice(0, m.index) + String(v) + value.slice(m.index! + m[0].length);
  }
  return value;
}

/** Сравнимый вид: светлота oklch() числом, числа отдельно от текста. */
function normal(value: string) {
  const text = value.replace(/oklch\(\s*(-?[\d.]+)%/g, (_, n: string) => `oklch(${Number(n) / 100}`).replace(/\s+/g, " ");
  return text.split(/(-?\d*\.?\d+%?)/).filter((t) => t.trim() !== "");
}

function same(actual: string, expected: string, at: string) {
  const a = normal(actual);
  const e = normal(expected);
  assert.equal(a.length, e.length, `${at}: ${actual} ≠ ${expected}`);
  a.forEach((t, i) => {
    const x = Number.parseFloat(t);
    const y = Number.parseFloat(e[i]!);
    if (Number.isNaN(x) || Number.isNaN(y) || t.endsWith("%") !== e[i]!.endsWith("%")) assert.equal(t.trim(), e[i]!.trim(), `${at}: ${actual} ≠ ${expected}`);
    else assert.ok(Math.abs(x - y) < 1e-9, `${at}: ${actual} ≠ ${expected}`);
  });
}

function resolved(name: string, defs: Map<string, string>, dark: boolean) {
  const value = expand(`var(${name})`, defs);
  assert.notEqual(value, null, `${name} недействителен`);
  return arithmetic(pick(value!, dark));
}

test("ui.css не объявляет входы цвета пространства: то же правило слоя стёрло бы значения платформы", () => {
  for (const { name, css } of sheets) assert.doesNotMatch(css, /--pachca-space-[a-z]+\s*:/, name);
});

test("каждый вход цвета пространства с запасным значением, кроме переменных --pui-space-*, которые сами берутся с запасным", () => {
  for (const d of declarations) {
    if (d.prop.startsWith("--pui-space-")) continue;
    for (const m of d.value.matchAll(/var\(--(pachca|pui)-space-[a-z-]+\s*([,)])/g)) {
      assert.equal(m[2], ",", `${d.file}: ${d.prop}: ${d.value}`);
    }
  }
  const spaceOnly = [...rootDefs.keys()].filter((k) => k.startsWith("--pui-space-"));
  assert.ok(spaceOnly.length >= 5, spaceOnly.join(" "));
  for (const k of spaceOnly) assert.equal(expand(`var(${k})`, rootDefs), null, `${k} без входов должен быть недействителен`);
});

test("без цвета пространства каждый токен равен прежнему значению в обеих темах", () => {
  const before = new Map(rootDefs);
  for (const [name, value] of Object.entries(TODAY)) {
    assert.ok(rootDefs.has(name), `${name} нет в :root`);
    before.set(name, value);
  }
  // Токены, которые от изменения не зависят, тоже сверяются: раскрываются через изменённые
  const colors = [...rootDefs.keys()].filter((k) => !/radius|shadow|ease|font|mono|skeleton|chart-height/.test(k) && !k.startsWith("--pui-space-"));
  assert.ok(colors.length > 60, String(colors.length));
  for (const dark of [false, true]) {
    for (const name of colors) {
      same(resolved(name, rootDefs, dark), resolved(name, before, dark), `${name} ${dark ? "dark" : "light"}`);
    }
  }
});

test("с цветом пространства ни один токен не становится недействительным", () => {
  for (const { inputs } of fixture.cases) {
    if (!inputs) continue;
    const defs = new Map(rootDefs);
    for (const [k, v] of Object.entries(inputs)) defs.set(`--pachca-space-${k}`, String(v));
    for (const name of rootDefs.keys()) assert.notEqual(expand(`var(${name})`, defs), null, `${name} при ${JSON.stringify(inputs)}`);
  }
});

test("свой стиль вне слоя меняет текст на главной кнопке парой с основным цветом", () => {
  const primary = declarations.find((d) => d.prop === "--pachca-primary")!;
  const fg = declarations.find((d) => d.prop === "--pachca-primary-fg")!;
  assert.equal(primary.file, "00-tokens.css");
  assert.match(fg.value, /^var\(--pui-space-on-primary, light-dark\(/);
  // Компоненты берут цвет через переменные, свой :root вне слоя pachca сильнее: в правилах компонентов нет входов напрямую
  for (const d of declarations.filter((x) => !x.prop.startsWith("--"))) assert.doesNotMatch(d.value, /--pachca-space-/, `${d.file}: ${d.selector}`);
});

test("свой цвет из заготовки выключает цвет пространства: каждый токен как без входов", () => {
  const styles = readFileSync(join(dirname(sdk.resolve("@pachca/app-sdk/package.json")), "template/src/styles.css"), "utf8");
  const block = /:root \{([^{}]*)\}/.exec(styles)?.[1] ?? "";
  const own = [...block.matchAll(/(--[a-z][a-z0-9-]*)\s*:\s*([^;]+);/g)].map((m) => [m[1]!, m[2]!.trim()] as const);
  for (const k of ["l", "c", "h", "tint"]) assert.ok(own.some(([prop, value]) => prop === `--pachca-space-${k}` && value === "initial"), `нет --pachca-space-${k}: initial`);
  assert.ok(own.some(([prop]) => prop === "--pachca-primary"), block);
  // initial делает переменную недействительной, как будто её нет: var() берёт запасное значение
  const apply = (defs: Map<string, string>) => {
    for (const [prop, value] of own) {
      if (value === "initial") defs.delete(prop);
      else defs.set(prop, value);
    }
    return defs;
  };
  const alone = apply(new Map(rootDefs));
  const colors = [...rootDefs.keys()].filter((k) => !/radius|shadow|ease|font|mono|skeleton|chart-height/.test(k) && !k.startsWith("--pui-space-"));
  for (const { inputs } of fixture.cases) {
    if (!inputs) continue;
    const defs = new Map(rootDefs);
    for (const [k, v] of Object.entries(inputs)) defs.set(`--pachca-space-${k}`, String(v));
    apply(defs);
    for (const dark of [false, true]) {
      for (const name of colors) same(resolved(name, defs, dark), resolved(name, alone, dark), `${name} ${dark ? "dark" : "light"} при ${JSON.stringify(inputs)}`);
    }
  }
});
