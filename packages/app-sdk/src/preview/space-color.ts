// Цвет пространства для `npx pachca-app preview --space-color`: тот же расчёт, что делает sdk.js Пачки, когда клиент передаёт
// приложению три числа настройки пространства (оттенок, насыщенность, светлота) параметром `space_color`. Основной цвет
// считается как в Пачке, остальные цвета компоненты выводят сами (`src/ui/css/00-tokens.css` пакета @pachca/app-react).
// Модуль не экспортируется из пакета. Эталон для обеих сторон: `contract/space-color/cases.json`.

/** Настройка цвета пространства: оттенок 0..360, насыщенность 0..1, светлота 0..1, как их выбирает администратор. */
export interface SpaceColor {
  hue: number;
  chroma: number;
  lightness?: number | null;
}

/** Три числа настройки, как в параметре `space_color`. */
export interface SpaceColorValue {
  hue: number;
  chroma: number;
  lightness: number;
}

/** Основной цвет пространства для CSS: светлота 0..1, насыщенность в пределах sRGB, оттенок 0..360. */
export interface SpaceColorInputs {
  l: number;
  c: number;
  h: number;
}

/** Стандартный цвет пространства Пачки. Стандартная схема значит «цвет не передавать», а не эти числа. */
export const DEFAULT_SPACE_COLOR: Readonly<SpaceColorValue> = Object.freeze({ hue: 271, chroma: 0.22, lightness: 0.5482 });

/** Порядок слоёв, как в начале `ui.css`: первое упоминание слоя задаёт его место, поэтому стиль платформы начинается с него. */
export const LAYER_ORDER = '@layer theme, base, pachca, components, utilities;';

/** Предел насыщенности в настройке пространства: столько принимает API, Пачка берёт число как есть. */
const CHROMA_MAX = 1;

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Число для CSS: та же запись, что у `String`, но без экспоненты (`1.5e-7` становится `0.00000015`), значение то же. */
function plain(n: number): string {
  const s = String(n);
  const m = /^(-?)(\d)(?:\.(\d+))?e([+-]\d+)$/.exec(s);
  if (!m) return s;
  const [, sign, lead, rest = '', exp] = m;
  const digits = lead! + rest;
  const point = 1 + Number(exp);
  if (point <= 0) return `${sign}0.${'0'.repeat(-point)}${digits}`;
  if (point >= digits.length) return sign + digits + '0'.repeat(point - digits.length);
  return `${sign}${digits.slice(0, point)}.${digits.slice(point)}`;
}

function insideSrgb(L: number, C: number, H: number): boolean {
  const a = C * Math.cos((H * Math.PI) / 180);
  const b = C * Math.sin((H * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const EPS = 0.001;
  const ok = (v: number) => v >= -EPS && v <= 1 + EPS;
  return (
    ok(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s) &&
    ok(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s) &&
    ok(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)
  );
}

/** Наибольшая насыщенность не выше `C`, при которой `oklch(L C H)` остаётся в sRGB (поиск делением пополам, шаг 0.0001), как в самой Пачке. */
export function gamutMapChroma(L: number, C: number, H: number): number {
  if (insideSrgb(L, C, H)) return C;
  let lo = 0;
  let hi = C;
  while (hi - lo > 0.0001) {
    const mid = (lo + hi) / 2;
    if (insideSrgb(L, mid, H)) lo = mid;
    else hi = mid;
  }
  return lo;
}

/**
 * Значение параметра `space_color`: `оттенок,насыщенность,светлота` из настройки пространства как есть, например `271,0.22,0.5482`.
 * Хост передаёт сырые числа, приводит их к пределам `spaceColorInputs`. Здесь проверяется только запись: три конечных числа
 * через запятую, пробелы вокруг можно. Иначе `null`.
 */
export function parseSpaceColor(value: string): SpaceColorValue | null {
  const NUM = String.raw`\s*([-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?)\s*`;
  const m = new RegExp(`^${NUM},${NUM},${NUM}$`).exec(value);
  if (!m) return null;
  const [hue, chroma, lightness] = [Number(m[1]), Number(m[2]), Number(m[3])];
  return finite(hue) && finite(chroma) && finite(lightness) ? { hue, chroma, lightness } : null;
}

/**
 * Основной цвет из настройки пространства, как его считает Пачка: насыщенность ×1.15 (не больше 0.5) в пределах sRGB.
 * `null` для пустой или неверной настройки. Числа не округляются. Оттенок приводится к [0, 360), светлота к [0, 1]
 * (без неё 0.5482), насыщенность настройки к [0, 1].
 */
export function spaceColorInputs(color: SpaceColor | null | undefined): SpaceColorInputs | null {
  if (color == null || typeof color !== 'object') return null;
  if (!finite(color.hue) || !finite(color.chroma)) return null;
  if (color.lightness != null && !finite(color.lightness)) return null;
  let h = color.hue % 360;
  if (h < 0) h += 360;
  if (h === 360 || Object.is(h, -0)) h = 0;
  const l = Math.min(Math.max(color.lightness ?? DEFAULT_SPACE_COLOR.lightness, 0), 1);
  const chroma = Math.min(Math.max(color.chroma, 0), CHROMA_MAX);
  const c = gamutMapChroma(l, Math.min(chroma * 1.15, 0.5), h);
  return { l, c, h };
}

/**
 * Текст элемента `<style>`, который платформа ставит первым в `<head>`: порядок слоёв и три числа основного цвета
 * в слое `pachca`. В слое правило `:root` автора приложения с `--pachca-primary` сильнее цвета пространства, а тема
 * Tailwind слабее. Пустая строка для пустой или неверной настройки. Числа без экспоненты.
 */
export function spaceColorCss(color: SpaceColor | null | undefined): string {
  const v = spaceColorInputs(color);
  if (!v) return '';
  return `${LAYER_ORDER}@layer pachca{:root{--pui-space-primary-l:${plain(v.l)};--pui-space-primary-c:${plain(v.c)};--pui-space-primary-h:${plain(v.h)}}}`;
}
