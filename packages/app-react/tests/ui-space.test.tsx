import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { test } from "vitest";

// Цвет пространства: платформа пишет --pui-space-primary-l, -c, -h (основной цвет) до первого кадра, токены выводятся из них
// по формулам веба Пачки. С входами каждый токен равен цвету веба в схеме цвета пространства, без них цвету веба в стандартной
// схеме, а сам ui.css входы не объявляет. Браузер с относительным цветом считает те же формулы от --pachca-primary,
// поэтому свой основной цвет автора меняет все зависимые цвета.

const CSS_DIR = "src/ui/css";
const sheets = readdirSync(CSS_DIR)
  .filter((name) => name.endsWith(".css"))
  .sort()
  .map((name) => ({ name, css: readFileSync(`${CSS_DIR}/${name}`, "utf8") }));
const uncommented = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "");
const sdk = createRequire(import.meta.url);
const fixture = JSON.parse(readFileSync(sdk.resolve("@pachca/app-sdk/contract/space-color/cases.json"), "utf8")) as {
  cases: { name: string; color: { hue: number; chroma: number; lightness: number | null } | null; inputs: { l: number; c: number; h: number } | null; css: string }[];
};

/** Места блоков `@supports` в тексте: внутри них цвета для браузера с относительным цветом. */
function supportsBlocks(css: string) {
  return [...css.matchAll(/@supports[^{]*\{/g)].map((m) => {
    let depth = 1;
    let i = m.index + m[0].length;
    for (; depth > 0 && i < css.length; i++) depth += css[i] === "{" ? 1 : css[i] === "}" ? -1 : 0;
    return [m.index, i] as const;
  });
}

/** Все объявления `имя: значение;` в файлах, с селектором вокруг и пометкой, внутри ли `@supports`. */
const declarations = sheets.flatMap(({ name, css }) => {
  const text = uncommented(css);
  const blocks = supportsBlocks(text);
  return [...text.matchAll(/([^{};]+)\{([^{}]*)\}/g)].flatMap((rule) =>
    [...rule[2]!.matchAll(/(--?[a-z][a-z0-9-]*)\s*:\s*([^;]+)/g)].map((d) => ({
      file: name,
      selector: rule[1]!.trim(),
      prop: d[1]!,
      value: d[2]!.trim(),
      modern: blocks.some(([from, to]) => rule.index >= from && rule.index < to),
    })),
  );
});

/** Переменные :root, из которых выводятся цвета: в браузере без относительного цвета и с ним. */
const rootOf = (modern: boolean) =>
  new Map(declarations.filter((d) => d.selector === ":root" && d.prop.startsWith("--") && (modern || !d.modern)).map((d) => [d.prop, d.value]));
const rootDefs = rootOf(false);
const modernDefs = rootOf(true);
const BRANCHES = [
  ["без относительного цвета", rootDefs],
  ["с относительным цветом", modernDefs],
] as const;
/** Токены, которые браузер с относительным цветом считает иначе: без него у них приближения. */
const approximate = new Set(declarations.filter((d) => d.modern && d.selector === ":root" && !d.prop.startsWith("--pui-space-")).map((d) => d.prop));

/** Входы из css случая: числа записаны без экспоненты, как их пишет платформа. */
const inputsOf = (css: string) => new Map([...css.matchAll(/--pui-space-primary-([lch]):([^;}]+)/g)].map((m) => [m[1]!, m[2]!]));
const spaceCases = fixture.cases.filter((c) => c.inputs).map((c) => inputsOf(c.css));
function withInputs(defs: Map<string, string>, inputs: Map<string, string>) {
  const out = new Map(defs);
  for (const [k, v] of inputs) out.set(`--pui-space-primary-${k}`, v);
  return out;
}

/** Подкраска серых веба из светлоты и насыщенности основного цвета (spaceThemeColorEngine.ts веба). */
function tintOf(L: number, C: number) {
  const c = C <= 0.00008 ? 0 : C;
  return Math.min(1, Math.max(0, (L - 0.11) / 0.34)) * Math.min(1, c / 0.055);
}

/** Числа, которые веб ставит своим переменным темы, из основного цвета: насыщенность настройки `chroma`, если она известна,
 *  иначе c / 1.15, как её восстанавливает кит. */
function webTheme(inputs: Map<string, string>, chroma?: number) {
  const [l, c] = ["l", "c"].map((k) => Number(inputs.get(k)));
  return new Map([["l", inputs.get("l")!], ["c", inputs.get("c")!], ["h", inputs.get("h")!], ["tint", plain(tintOf(l!, c!))], ["chroma", plain(chroma ?? c! / 1.15)]]);
}

/** Цвета веба Пачки: стандартная схема светлая и тёмная, схема цвета пространства светлая и тёмная. Только токены, у которых
 *  есть пара в компонентах, и переменные, из которых они считаются. */
const WEB = {
  standard: `
    --color-background: oklch(100% 0.003 274.97);
    --color-background-secondary: oklch(97.95% 0.0054 274.97);
    --color-background-search: oklch(95.85% 0.005 274.97);
    --color-foreground: oklch(32.81% 0.006 274.97);
    --color-foreground-primary: oklch(54.82% 0.2498 270.55);
    --color-foreground-disabled: oklch(64.98% 0.007 274.97);
    --color-primary: oklch(54.82% 0.2498 270.55);
    --color-primary-foreground: oklch(100% 0 240);
    --color-primary-accent: oklch(49.82% 0.2498 270.55);
    --color-primary-soft: oklch(54.82% 0.2498 270.55 / 0.1);
    --color-card: oklch(100% 0 274.97);
    --color-card-low: oklch(99.1% 0.002 274.97);
    --color-card-high: oklch(100% 0.003 274.97);
    --color-card-accent: oklch(97.5% 0.003 274.97);
    --color-muted: oklch(56.38% 0.011 274.97);
    --color-muted-icon: oklch(64.98% 0.007 274.97);
    --color-accent: oklch(97.95% 0.0054 274.97);
    --color-accent-elevated: oklch(95.85% 0.005 274.97);
    --color-destructive: oklch(60% 0.16 22);
    --color-destructive-accent: oklch(55% 0.16 22);
    --color-destructive-foreground: oklch(100% 0 0);
    --color-border: oklch(91.92% 0.006 274.97);
    --color-border-accent: oklch(87.31% 0.0042 274.97);
    --color-border-elevated: oklch(82.87% 0.004 274.97);
    --color-button: oklch(100% 0 274.97);
    --color-button-accent: oklch(97.5% 0.003 274.97);
    --color-button-disabled: oklch(95.85% 0.005 274.97);
    --color-tooltip: oklch(32.81% 0.006 274.97);
    --color-tooltip-foreground: oklch(100% 0 240);
    --color-yellow: oklch(85% 0.14 85);
    --color-foreground-yellow: oklch(62% 0.15 70);
    --color-green: oklch(75% 0.12 160);
    --color-purple: oklch(54% 0.24 298);
    --color-yellow-banner: oklch(85% 0.14 85 / 12%);
    --color-green-banner: oklch(75% 0.12 160 / 12%);
    --color-purple-banner: oklch(54% 0.24 298 / 0.12);
    --color-destructive-banner: oklch(60% 0.16 22 / 12%);
    --color-primary-banner: oklch(54.82% 0.2498 270.55 / 12%);
  `,
  standardDark: `
    --color-background: oklch(22.7% 0.0063 240);
    --color-background-secondary: oklch(22.7% 0.0063 240);
    --color-background-search: oklch(26.7% 0.01 240);
    --color-foreground: oklch(95% 0.005 240);
    --color-foreground-primary: oklch(67.8% 0.16 278);
    --color-foreground-disabled: oklch(50% 0.01 240);
    --color-primary: oklch(53.91% 0.19 278);
    --color-primary-foreground: oklch(98% 0.005 240);
    --color-primary-accent: oklch(59.32% 0.179 278);
    --color-primary-soft: oklch(30.92% 0.062 278);
    --color-card: oklch(28.7% 0.01 240);
    --color-card-low: oklch(25.7% 0.008 240);
    --color-card-high: oklch(32.7% 0.015 240);
    --color-card-accent: oklch(90% 0.01 240 / 0.08);
    --color-muted: oklch(75% 0.01 240);
    --color-muted-icon: oklch(62.84% 0.01 240);
    --color-accent: oklch(27.77% 0.0068 240);
    --color-accent-elevated: oklch(32.49% 0.0078 240);
    --color-destructive: oklch(69.02% 0.16 22.2);
    --color-destructive-accent: oklch(64% 0.16 22.2);
    --color-destructive-foreground: oklch(98% 0.005 240);
    --color-border: oklch(34% 0.0077 240);
    --color-border-accent: oklch(39.32% 0.015 240);
    --color-border-elevated: oklch(45% 0.02 240);
    --color-button: oklch(90% 0.01 240 / 0.08);
    --color-button-accent: oklch(90% 0.01 240 / 0.14);
    --color-button-disabled: oklch(25.35% 0.0048 240);
    --color-tooltip: oklch(32.62% 0.0077 240);
    --color-tooltip-foreground: oklch(94% 0.01 240);
    --color-yellow: oklch(81.1% 0.154 70.7);
    --color-foreground-yellow: oklch(81.1% 0.154 70.7);
    --color-green: oklch(72.95% 0.137 163.3);
    --color-purple: oklch(72% 0.17 290);
    --color-yellow-banner: oklch(81.1% 0.154 70.7 / 12%);
    --color-green-banner: oklch(72.95% 0.137 163.3 / 12%);
    --color-purple-banner: oklch(72% 0.17 290 / 0.12);
    --color-destructive-banner: oklch(69.02% 0.16 22.2 / 12%);
    --color-primary-banner: oklch(53.91% 0.19 278 / 12%);
  `,
  space: `
    --_th: var(--theme-hue);
    --_tc: var(--theme-chroma);
    --_nc: clamp(0, calc(var(--_tc) * 0.015), 0.005);
    --_pL: var(--theme-primary-l, 0.5482);
    --_pC: var(--theme-primary-c, min(calc(var(--_tc) * 1.15), 0.5));
    --_pH: var(--theme-primary-h, var(--_th));
    --_pfgL: clamp(20%, calc((0.75 - var(--_pL)) * 100000%), 100%);
    --color-background: oklch(100% calc(var(--_nc) * 0.9) var(--_th));
    --color-background-secondary: oklch(97.95% min(calc(var(--_nc) * 1.55), 0.022) var(--_th));
    --color-background-search: oklch(95.85% min(calc(var(--_nc) * 1.75), 0.024) var(--_th));
    --color-foreground: oklch(32.81% 0.006 var(--_th));
    --color-foreground-primary: oklch(calc(var(--_pL) * 100%) var(--_pC) var(--_pH));
    --color-foreground-disabled: oklch(64.98% calc(var(--_pC) * 0.05) var(--_th));
    --color-primary: oklch(calc(var(--_pL) * 100%) var(--_pC) var(--_pH));
    --color-primary-foreground: oklch(var(--_pfgL) 0 var(--_th));
    --color-primary-accent: oklch(calc((var(--_pL) - 0.05) * 100%) var(--_pC) var(--_pH));
    --color-primary-soft: oklch(calc(var(--_pL) * 100%) var(--_pC) var(--_pH) / 0.1);
    --color-primary-banner: oklch(calc(var(--_pL) * 100%) var(--_pC) var(--_pH) / 12%);
    --color-card: oklch(100% 0 var(--_th));
    --color-card-low: oklch(99.1% 0 var(--_th));
    --color-card-high: oklch(100% 0 var(--_th));
    --color-muted: oklch(56.38% 0.011 var(--_th));
    --color-muted-icon: oklch(64.98% 0.007 var(--_th));
    --color-accent: oklch(98.22% 0.004 var(--_th));
    --color-accent-elevated: oklch(95.85% 0.005 var(--_th));
    --color-card-accent: oklch(97.5% 0.003 var(--_th));
    --color-border: oklch(91.92% 0.006 var(--_th));
    --color-border-accent: oklch(87.31% 0.0042 var(--_th));
    --color-border-elevated: oklch(82.87% 0.004 var(--_th));
    --color-button: oklch(100% 0 var(--_th));
    --color-button-accent: oklch(97.5% 0.003 var(--_th));
    --color-button-disabled: oklch(95.85% calc(var(--_pC) * 0.04) var(--_th));
    --color-tooltip: oklch(32.81% 0.006 var(--_th));
    --color-tooltip-foreground: oklch(100% 0 var(--_th));
    --color-yellow: oklch(81.1% 0.154 70.7);
    --color-foreground-yellow: oklch(62% 0.15 70);
    --color-green: oklch(72.95% 0.137 163.3);
    --color-purple: oklch(54% 0.24 298);
    --color-destructive: oklch(60% 0.16 22);
    --color-destructive-accent: oklch(55% 0.16 22);
    --color-yellow-banner: oklch(81.1% 0.154 70.7 / 12%);
    --color-green-banner: oklch(72.95% 0.137 163.3 / 12%);
    --color-purple-banner: oklch(54% 0.24 298 / 0.12);
    --color-destructive-banner: oklch(69.02% 0.16 22.2 / 12%);
  `,
  spaceDark: `
    --_nc: clamp(0, calc(var(--_tc) * 0.03), 0.012);
    --_tw: var(--theme-surface-tint, 1);
    --_pCt: calc(var(--_pC) * var(--_tw));
    --_pL: var(--theme-primary-l, 0.54);
    --_dh: var(--_pH);
    --_dcs: clamp(calc(0.0028 * var(--_tw)), calc(var(--_nc) + var(--_pCt) * 0.032), 0.042);
    --_dcs-plus: clamp(calc(0.004 * var(--_tw)), calc(var(--_nc) + var(--_pCt) * 0.032 + 0.004), 0.048);
    --_dcm: clamp(calc(0.0065 * var(--_tw)), calc(var(--_nc) * 1.65 + var(--_pCt) * 0.072), 0.036);
    --_dcb: clamp(calc(0.008 * var(--_tw)), calc(var(--_nc) * 2.1 + var(--_pCt) * 0.095), 0.044);
    --_dc-strong: clamp(calc(0.011 * var(--_tw)), calc(var(--_nc) * 2.5 + var(--_pCt) * 0.12), 0.052);
    --color-foreground-yellow: oklch(81.1% 0.154 70.7);
    --color-foreground-primary: oklch(min(calc((var(--_pL) + 0.14) * 100%), 85%) calc(var(--_pC) * 0.84) var(--_pH));
    --color-primary-accent: oklch(min(calc((var(--_pL) + 0.054) * 100%), 75%) calc(var(--_pC) * 0.94) var(--_pH));
    --color-primary-soft: oklch(calc(var(--_pL) * 57.3%) calc(var(--_pC) * 0.326) var(--_pH));
    --color-primary-foreground: oklch(98% clamp(calc(0.003 * var(--_tw)), calc(var(--_pCt) * 0.028 + var(--_nc) * 0.35), 0.012) var(--_dh));
    --color-background: oklch(23.5% var(--_nc) var(--_dh));
    --color-background-secondary: oklch(23.5% var(--_nc) var(--_dh));
    --color-background-search: oklch(27.5% var(--_dcs-plus) var(--_dh));
    --color-foreground: oklch(95% clamp(calc(0.004 * var(--_tw)), calc(var(--_pCt) * 0.042 + var(--_nc) * 0.45), 0.014) var(--_dh));
    --color-foreground-disabled: oklch(50% calc(var(--_pC) * 0.08) var(--_dh));
    --color-card: oklch(28.7% var(--_dcs-plus) var(--_dh));
    --color-card-low: oklch(25.7% var(--_dcs) var(--_dh));
    --color-card-high: oklch(32.7% clamp(calc(0.0055 * var(--_tw)), calc(var(--_nc) + var(--_pCt) * 0.038 + calc(0.005 * var(--_tw))), 0.052) var(--_dh));
    --color-muted: oklch(75% var(--_dcm) var(--_dh));
    --color-muted-icon: oklch(62.84% var(--_dcb) var(--_dh));
    --color-accent: oklch(27.77% var(--_dcs) var(--_dh));
    --color-accent-elevated: oklch(36.7% var(--_dc-strong) var(--_dh));
    --color-card-accent: oklch(90% var(--_dcm) var(--_dh) / 0.1);
    --color-border: oklch(32.62% var(--_dcb) var(--_dh));
    --color-border-accent: oklch(39.32% var(--_dc-strong) var(--_dh));
    --color-border-elevated: oklch(45% clamp(calc(0.014 * var(--_tw)), calc(var(--_nc) * 2.8 + var(--_pCt) * 0.14), 0.058) var(--_dh));
    --color-button: oklch(90% var(--_dcm) var(--_dh) / 0.08);
    --color-button-accent: oklch(90% var(--_dcm) var(--_dh) / 0.14);
    --color-button-disabled: oklch(25.35% calc(var(--_pC) * 0.05) var(--_dh));
    --color-tooltip: oklch(32.62% var(--_dcb) var(--_dh));
    --color-tooltip-foreground: oklch(94% var(--_dcm) var(--_dh));
    --color-destructive: oklch(69.02% 0.16 22.2);
    --color-destructive-accent: oklch(64% 0.16 22.2);
    --color-purple: oklch(72% 0.17 290);
    --color-purple-banner: oklch(72% 0.17 290 / 0.12);
  `,
};
const webDecls = (text: string) => [...text.matchAll(/(--[a-zA-Z_][a-zA-Z0-9_-]*)\s*:\s*([^;]+);/g)].map((m) => [m[1]!, m[2]!.trim()] as const);

/** Переменные веба в схеме и теме: схема пространства перекрывает стандартную, тёмная тема светлую, как в каскаде веба. */
function webDefs(space: Map<string, string> | null, dark: boolean) {
  const blocks = [WEB.standard, ...(dark ? [WEB.standardDark] : []), ...(space ? [WEB.space, ...(dark ? [WEB.spaceDark] : [])] : [])];
  const defs = new Map(blocks.flatMap(webDecls));
  if (space) {
    const theme = { hue: "h", chroma: "chroma", "primary-l": "l", "primary-c": "c", "primary-h": "h", "surface-tint": "tint" };
    for (const [k, v] of Object.entries(theme)) defs.set(`--theme-${k}`, space.get(v)!);
  }
  return defs;
}

/** Токен компонентов и токен веба, которому он равен. */
const PAIRS: [string, string][] = [
  ["--pachca-primary", "--color-primary"],
  ["--pachca-primary-fg", "--color-primary-foreground"],
  ["--pui-focus", "--color-primary"],
  ...[
    "background", "background-secondary", "background-search", "foreground", "foreground-primary", "foreground-disabled",
    "foreground-yellow", "muted", "muted-icon", "primary-accent", "primary-soft", "primary-banner", "card", "card-low", "card-high",
    "card-accent", "accent", "accent-elevated", "button", "button-accent", "button-disabled", "border", "border-accent",
    "border-elevated", "destructive", "destructive-accent", "destructive-foreground", "destructive-banner", "yellow", "yellow-banner",
    "green", "green-banner", "purple", "purple-banner", "tooltip", "tooltip-foreground",
  ].map((k): [string, string] => [`--pui-${k}`, `--color-${k}`]),
];

/** Значения токенов без цвета пространства в браузере без относительного цвета: цвета стандартной схемы веба, а у ссылок
 *  и наведения на главную кнопку приближения. */
const STANDARD: Record<string, string> = {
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
  "--pui-tooltip-foreground": "light-dark(#fff, oklch(94% 0.01 240))",
  "--pui-primary-soft": "light-dark(color-mix(in oklab, var(--pachca-primary) 10%, transparent), color-mix(in oklab, var(--pachca-primary) 32.63157895%, oklch(19.78421875% 0 0)))",
  "--pui-primary-banner": "color-mix(in oklab, var(--pachca-primary) 12%, transparent)",
  "--pui-foreground-yellow": "light-dark(oklch(62% 0.15 70), oklch(81.1% 0.154 70.7))",
  "--pui-yellow": "light-dark(oklch(85% 0.14 85), oklch(81.1% 0.154 70.7))",
  "--pui-yellow-banner": "light-dark(oklch(85% 0.14 85 / 12%), oklch(81.1% 0.154 70.7 / 12%))",
  "--pui-green": "light-dark(oklch(75% 0.12 160), oklch(72.95% 0.137 163.3))",
  "--pui-green-banner": "color-mix(in oklab, var(--pui-green) 12%, transparent)",
  "--pui-destructive-banner": "color-mix(in oklab, var(--pui-destructive) 12%, transparent)",
  "--pui-chart-blue": "light-dark(var(--pachca-primary), color-mix(in oklab, var(--pachca-primary) 85%, white))",
  "--pui-chart-green": "light-dark(oklch(62% 0.14 170), oklch(66% 0.137 163))",
  "--pui-chart-yellow": "light-dark(oklch(65% 0.15 64), oklch(67% 0.15 65))",
  "--pui-chart-purple": "light-dark(oklch(54% 0.24 298), oklch(66% 0.17 298))",
  "--pui-chart-red": "light-dark(oklch(60% 0.16 22), oklch(66% 0.16 22))",
  "--pui-chart-cyan": "light-dark(oklch(60% 0.11 215), oklch(66% 0.11 210))",
  // Обводка фокуса основным цветом, как у веба
  "--pui-focus": "var(--pachca-primary)",
  // Синий событий календаря: раньше var(--pachca-primary) прямо в правилах
  "--pui-sched-tone": "var(--pachca-primary)",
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

/** Число без экспоненты: так его разберёт arithmetic. */
const plain = (v: number) => (v !== 0 && Math.abs(v) < 1e-6 ? v.toFixed(24) : String(v));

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
    value = value.slice(0, m.index) + plain(v) + value.slice(m.index! + m[0].length);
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

/** Проценты числами: светлота и прозрачность 50% это 0.5, в calc() так же. */
const percents = (value: string) => value.replace(/(-?\d*\.?\d+)%/g, (_, n: string) => plain(Number(n) / 100));

/** Тот же цвет одной записью: смесь цвета с прозрачным это цвет с прозрачностью, смесь с серым в oklab меняет светлоту
 *  и насыщенность в той же доле, у серого тон не важен, #fff это белый. */
function canonical(value: string) {
  return value
    .replace(/color-mix\(in oklab, (oklch\([^()/]*)\) ([\d.]+), transparent\)/g, "$1 / $2)")
    .replace(/color-mix\(in oklab, oklch\(([-\d.]+) ([-\d.]+) ([-\d.]+)\) ([\d.]+), oklch\(([-\d.]+) 0 [-\d.]+\)\)/g, (_, l: string, c: string, h: string, p: string, gray: string) =>
      `oklch(${plain(Number(p) * Number(l) + (1 - Number(p)) * Number(gray))} ${plain(Number(p) * Number(c))} ${h})`)
    .replace(/#fff\b/g, "oklch(1 0 0)")
    .replace(/oklch\(([-\d.]+) 0 [-\d.]+(\)| \/)/g, "oklch($1 0 0$2");
}

/** Относительный цвет из числового oklch(): каналы l, c, h подставляются в формулу. */
function relative(value: string): string {
  for (let at = value.indexOf("oklch(from "); at >= 0; at = value.indexOf("oklch(from ", at + 1)) {
    const { parts, end } = callArgs(value, at + "oklch".length);
    const origin = /^from oklch\(([-\d.]+) ([-\d.]+) ([-\d.]+)\) (.*)$/s.exec(parts.join(",").trim());
    if (!origin) continue;
    const channel: Record<string, string> = { l: origin[1]!, c: origin[2]!, h: origin[3]! };
    const sub = arithmetic(`oklch(${origin[4]!.replace(/\b[lch]\b/g, (k) => channel[k]!)})`);
    value = value.slice(0, at) + sub + value.slice(end + 1);
  }
  return value;
}

/** Значение токена в теме числами, как его посчитает браузер. Пробелы у скобок как в одну строку. */
function evaluate(value: string, dark: boolean) {
  const tidy = value.replace(/\s+/g, " ").replace(/\(\s+/g, "(").replace(/\s+\)/g, ")");
  return canonical(relative(arithmetic(percents(pick(tidy, dark)))));
}

function resolved(name: string, defs: Map<string, string>, dark: boolean) {
  const value = expand(`var(${name})`, defs);
  assert.notEqual(value, null, `${name} недействителен`);
  return evaluate(value!, dark);
}

test("ui.css не объявляет входы цвета пространства: то же правило слоя стёрло бы значения платформы", () => {
  for (const { name, css } of sheets) assert.doesNotMatch(css, /--pui-space-primary-[lch]\s*:/, name);
});

test("каждый вход цвета пространства с запасным значением, кроме переменных --pui-space-*, которые сами берутся с запасным", () => {
  for (const d of declarations) {
    if (d.prop.startsWith("--pui-space-")) continue;
    for (const m of d.value.matchAll(/var\(--(pachca|pui)-space-[a-z-]+\s*([,)])/g)) {
      assert.equal(m[2], ",", `${d.file}: ${d.prop}: ${d.value}`);
    }
  }
  for (const [, branch] of BRANCHES) {
    const spaceOnly = [...branch.keys()].filter((k) => k.startsWith("--pui-space-"));
    assert.ok(spaceOnly.length >= 5, spaceOnly.join(" "));
    for (const k of spaceOnly) assert.equal(expand(`var(${k})`, branch), null, `${k} без входов должен быть недействителен`);
  }
});

test("без цвета пространства и без относительного цвета каждый токен стандартный в обеих темах", () => {
  const before = new Map(rootDefs);
  for (const [name, value] of Object.entries(STANDARD)) {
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
  for (const [, branch] of BRANCHES) {
    for (const inputs of spaceCases) {
      const defs = withInputs(branch, inputs);
      for (const name of branch.keys()) assert.notEqual(expand(`var(${name})`, defs), null, `${name} при ${[...inputs]}`);
    }
  }
});

test("с цветом пространства каждый токен равен цвету веба в схеме цвета пространства, в обеих темах", () => {
  for (const [branchName, branch] of BRANCHES) {
    for (const inputs of spaceCases) {
      const kit = withInputs(branch, inputs);
      for (const dark of [false, true]) {
        const web = webDefs(webTheme(inputs), dark);
        for (const [k, w] of PAIRS) same(resolved(k, kit, dark), resolved(w, web, dark), `${k} ${dark ? "dark" : "light"} ${branchName} при ${[...inputs]}`);
      }
    }
  }
});

test("без цвета пространства каждый токен равен цвету веба в стандартной схеме, в обеих темах", () => {
  for (const [branchName, branch] of BRANCHES) {
    for (const dark of [false, true]) {
      const web = webDefs(null, dark);
      for (const [k, w] of PAIRS) {
        if (branch === rootDefs && approximate.has(k)) continue;
        same(resolved(k, branch, dark), resolved(w, web, dark), `${k} ${dark ? "dark" : "light"} ${branchName}`);
      }
    }
  }
  assert.deepEqual([...approximate].sort(), ["--pui-foreground-primary", "--pui-primary-accent"]);
});

test("насыщенность серых c / 1.15 отличается от веба только у цвета, ужатого в sRGB, и только насыщенностью", () => {
  const withColor = fixture.cases.filter((c) => c.inputs && c.color);
  const worst = new Map<string, number>();
  let exact = 0;
  for (const k of withColor) {
    const inputs = inputsOf(k.css);
    const chroma = Math.min(Math.max(k.color!.chroma, 0), 1);
    const clipped = Math.abs(k.inputs!.c - Math.min(chroma * 1.15, 0.5)) > 1e-12;
    const kit = withInputs(modernDefs, inputs);
    for (const dark of [false, true]) {
      const web = webDefs(webTheme(inputs, chroma), dark);
      for (const [name, w] of PAIRS) {
        const a = normal(resolved(name, kit, dark));
        const e = normal(resolved(w, web, dark));
        assert.equal(a.length, e.length, `${name} ${k.name}`);
        const diff = Math.max(0, ...a.map((t, i) => (Number.isNaN(Number.parseFloat(t)) ? 0 : Math.abs(Number.parseFloat(t) - Number.parseFloat(e[i]!)))));
        if (!clipped) assert.ok(diff < 1e-9, `${name} ${dark ? "dark" : "light"} ${k.name}: ${diff}`);
        else worst.set(k.name, Math.max(worst.get(k.name) ?? 0, diff));
      }
    }
    if (!clipped) exact++;
  }
  // В пределах ползунка веба (насыщенность до 0.37) серые отличаются насыщенностью меньше чем на 0.003, глазом это не видно.
  // Выше ползунка настройку даёт только API, там разница доходит до предела насыщенности серых
  for (const k of withColor) {
    const d = worst.get(k.name);
    if (d !== undefined) assert.ok(d < (k.color!.chroma <= 0.37 ? 0.003 : 0.035), `${k.name}: ${d}`);
  }
  assert.ok(exact >= 4 && worst.size >= 4, `${exact} ${worst.size}`);
});

test("свой стиль вне слоя меняет текст на главной кнопке парой с основным цветом", () => {
  const primary = declarations.find((d) => d.prop === "--pachca-primary")!;
  const fg = declarations.find((d) => d.prop === "--pachca-primary-fg")!;
  assert.equal(primary.file, "00-tokens.css");
  assert.match(fg.value, /^var\(--pui-space-on-primary, light-dark\(/);
  // Компоненты берут цвет через переменные: в правилах компонентов нет входов напрямую
  for (const d of declarations.filter((x) => !x.prop.startsWith("--"))) assert.doesNotMatch(d.value, /--pui-space-primary-[lch]\b/, `${d.file}: ${d.selector}`);
});

/** Свой основной цвет автора парой для двух тем. */
const OWN = { light: { l: 0.5, c: 0.15, h: 30 }, dark: { l: 0.62, c: 0.12, h: 33 } };
const ownPrimary = `light-dark(oklch(${OWN.light.l} ${OWN.light.c} ${OWN.light.h}), oklch(${OWN.dark.l} ${OWN.dark.c} ${OWN.dark.h}))`;

test("свой --pachca-primary в цвете пространства: каждый токен как у веба с этим цветом пространства", () => {
  for (const inputs of spaceCases) {
    const kit = withInputs(modernDefs, inputs);
    kit.set("--pachca-primary", ownPrimary);
    for (const dark of [false, true]) {
      const own = dark ? OWN.dark : OWN.light;
      const web = webDefs(webTheme(new Map([["l", String(own.l)], ["c", String(own.c)], ["h", String(own.h)]])), dark);
      for (const [k, w] of PAIRS) same(resolved(k, kit, dark), resolved(w, web, dark), `${k} ${dark ? "dark" : "light"} при ${[...inputs]}`);
    }
  }
});

test("свой --pachca-primary в стандартной схеме: серые стандартные, акценты от своего цвета", () => {
  const kit = new Map(modernDefs);
  kit.set("--pachca-primary", ownPrimary);
  for (const dark of [false, true]) {
    for (const name of kit.keys()) if (!name.startsWith("--pui-space-")) assert.notEqual(expand(`var(${name})`, kit), null, name);
    same(resolved("--pui-background", kit, dark), resolved("--pui-background", modernDefs, dark), "--pui-background");
    same(resolved("--pui-border", kit, dark), resolved("--pui-border", modernDefs, dark), "--pui-border");
    assert.notEqual(resolved("--pui-primary-soft", kit, dark), resolved("--pui-primary-soft", modernDefs, dark));
  }
});

test("заготовка и дока не сбрасывают входы: свой цвет это одна строка --pachca-primary", () => {
  const styles = readFileSync(join(dirname(sdk.resolve("@pachca/app-sdk/package.json")), "template/src/styles.css"), "utf8");
  assert.match(styles, /--pachca-primary:/);
  assert.doesNotMatch(styles, /--pachca-space-|--pui-/);
});

test("без любого из трёх входов все токены стандартные: платформа с двумя входами не красит наполовину", () => {
  const colors = [...rootDefs.keys()].filter((k) => !/radius|shadow|ease|font|mono|skeleton|chart-height/.test(k) && !k.startsWith("--pui-space-"));
  const inputs = spaceCases[0]!;
  for (const [branchName, branch] of BRANCHES) {
    for (const missing of inputs.keys()) {
      const defs = withInputs(branch, new Map([...inputs].filter(([k]) => k !== missing)));
      for (const dark of [false, true]) for (const name of colors) same(resolved(name, defs, dark), resolved(name, branch, dark), `${name} ${branchName} без ${missing}`);
    }
  }
});
