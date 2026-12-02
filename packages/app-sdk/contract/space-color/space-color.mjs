// Цвет пространства для компонентов @pachca/app-react/ui: три числа настройки пространства (тон, насыщенность, светлота, как
// их выбирает администратор) дают пять входов CSS. Платформа пишет их на страницу приложения до первого кадра и переписывает
// при смене цвета, компоненты выводят из них свои цвета (`src/ui/css/00-tokens.css` пакета @pachca/app-react).
// Входы те же числа, что веб Пачки ставит своим переменным цвета пространства, без округления: с ними компоненты выглядят
// так же, как Пачка вокруг приложения. Насыщенность в пределах sRGB и подкраска серых перенесены из веба строка в строку.
// Эталон: cases.json рядом.

/** Стандартный цвет пространства Пачки. Стандартная схема значит «цвета не передавать», а не эти числа. */
export const DEFAULT_SPACE_THEME = Object.freeze({ hue: 271, chroma: 0.22, lightness: 0.5482 });

/** Предел насыщенности в настройке пространства: столько принимает API, веб берёт число как есть. */
const CHROMA_MAX = 1;

const finite = (v) => typeof v === 'number' && Number.isFinite(v);

/** Число для CSS: та же запись, что у `String`, но без экспоненты (`1.5e-7` становится `0.00000015`), значение то же. */
function plain(n) {
  const s = String(n);
  const m = /^(-?)(\d)(?:\.(\d+))?e([+-]\d+)$/.exec(s);
  if (!m) return s;
  const [, sign, lead, rest = '', exp] = m;
  const digits = lead + rest;
  const point = 1 + Number(exp);
  if (point <= 0) return `${sign}0.${'0'.repeat(-point)}${digits}`;
  if (point >= digits.length) return sign + digits + '0'.repeat(point - digits.length);
  return `${sign}${digits.slice(0, point)}.${digits.slice(point)}`;
}

function oklchToLinearRgb(L, C, H) {
  const a = C * Math.cos((H * Math.PI) / 180);
  const b_ = C * Math.sin((H * Math.PI) / 180);
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b_;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b_;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b_;
  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;
  const r = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const b = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s;
  return { r, g, b };
}

function isOklchInsideSrgbGamut(L, C, H) {
  const { r, g, b } = oklchToLinearRgb(L, C, H);
  const EPS = 0.001;
  return r >= -EPS && r <= 1 + EPS && g >= -EPS && g <= 1 + EPS && b >= -EPS && b <= 1 + EPS;
}

/**
 * Наибольшая насыщенность не выше `C`, при которой `oklch(L C H)` остаётся в sRGB (поиск делением пополам, шаг 0.0001).
 * @param {number} L светлота 0..1
 * @param {number} C насыщенность
 * @param {number} H тон в градусах
 * @returns {number}
 */
export function gamutMapChroma(L, C, H) {
  if (isOklchInsideSrgbGamut(L, C, H)) return C;
  let lo = 0;
  let hi = C;
  while (hi - lo > 0.0001) {
    const mid = (lo + hi) / 2;
    if (isOklchInsideSrgbGamut(L, mid, H)) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return lo;
}

/**
 * Насколько серые берут оттенок основного цвета, 0..1: у серого и очень тёмного цвета 0.
 * @param {number} L светлота основного цвета 0..1
 * @param {number} C его насыщенность после gamutMapChroma
 * @returns {number}
 */
export function primarySurfaceTintInfluence(L, C) {
  const c = C <= 0.00008 ? 0 : C;
  const lightnessStep = Math.min(1, Math.max(0, (L - 0.11) / 0.34));
  const chromaStep = Math.min(1, c / 0.055);
  return lightnessStep * chromaStep;
}

/**
 * Пять входов CSS из настройки пространства. `null` для пустой или неверной настройки: тогда компоненты в стандартных цветах.
 * Числа не округляются. Тон в [0, 360) остаётся как есть, остальной приводится к [0, 360). Светлота приводится к [0, 1]
 * (без неё 0.5482), насыщенность настройки к [0, 1]. `c` это насыщенность основного цвета в sRGB, `chroma` насыщенность
 * настройки: от неё подкраска серых.
 * @param {{ hue: number, chroma: number, lightness?: number | null } | null | undefined} theme
 * @returns {{ l: number, c: number, h: number, tint: number, chroma: number } | null}
 */
export function spaceColorInputs(theme) {
  if (theme == null || typeof theme !== 'object') return null;
  if (!finite(theme.hue) || !finite(theme.chroma)) return null;
  if (theme.lightness != null && !finite(theme.lightness)) return null;
  let h = theme.hue % 360;
  if (h < 0) h += 360;
  if (h === 360 || Object.is(h, -0)) h = 0;
  const l = Math.min(Math.max(theme.lightness ?? DEFAULT_SPACE_THEME.lightness, 0), 1);
  const chroma = Math.min(Math.max(theme.chroma, 0), CHROMA_MAX);
  const c = gamutMapChroma(l, Math.min(chroma * 1.15, 0.5), h);
  return { l, c, h, tint: primarySurfaceTintInfluence(l, c), chroma };
}

/**
 * Правило CSS с пятью входами, без слоя:
 * `:root{--pachca-space-l:…;--pachca-space-c:…;--pachca-space-h:…;--pachca-space-tint:…;--pachca-space-chroma:…}`.
 * Пустая строка для пустой или неверной настройки. Числа как у `String`, но без экспоненты.
 * @param {{ hue: number, chroma: number, lightness?: number | null } | null | undefined} theme
 * @returns {string}
 */
export function spaceColorCss(theme) {
  const v = spaceColorInputs(theme);
  if (!v) return '';
  return `:root{--pachca-space-l:${plain(v.l)};--pachca-space-c:${plain(v.c)};--pachca-space-h:${plain(v.h)};--pachca-space-tint:${plain(v.tint)};--pachca-space-chroma:${plain(v.chroma)}}`;
}
