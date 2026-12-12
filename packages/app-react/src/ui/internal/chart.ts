// Общее для графиков: цвета рядов, числа, деления оси, подписи дат, доли. Без React.
import type { Tone } from "./base.js";
import { isDate, MONTHS_OF, MONTHS_OF_SHORT, monthTitle } from "./dates.js";
import { formatGrouped } from "./numbers.js";
import { warnOnce } from "./warn.js";

/** Цвет ряда или части графика: пять тонов библиотеки, фиолетовый и бирюзовый. */
export type ChartTone = Tone | "purple" | "cyan";

/** Как печатать числа: `number` с разрядами, `currency` в рублях, `percent` (42 это «42%») или своя функция. */
export type ChartFormat = "number" | "currency" | "percent" | ((value: number) => string);

/** Ряд графика: что он показывает, где его значение в строке данных и какого он цвета. */
export interface ChartSeries<T> {
  /** Что показывает ряд: «Заявки», «Сумма» */
  label: string;
  /** Значение ряда в строке данных. `null` пропускает точку */
  value: (row: T) => number | null | undefined;
  /** Цвет. По умолчанию по порядку рядов: синий, зелёный, жёлтый, фиолетовый, красный, бирюзовый */
  tone?: ChartTone;
}

/** Порядок цветов: соседние различимы и при нарушениях цветового зрения. Дальше шести только серый. @internal */
export const CHART_TONES: readonly ChartTone[] = ["blue", "green", "yellow", "purple", "red", "cyan"];

/** Цвет по месту в списке: седьмой и дальше серые, автор получает предупреждение. @internal */
export function tonesOf(component: string, tones: readonly (ChartTone | undefined)[]): ChartTone[] {
  return tones.map((tone, index) => {
    if (tone) return tone;
    if (index < CHART_TONES.length) return CHART_TONES[index]!;
    warnOnce(`${component}: больше 6 рядов не различить: сложите остальное в «Другое»`);
    return "gray";
  });
}

/** Число или пропуск: `null`, `undefined` и `NaN` значения не имеют. @internal */
export const numberOf = (value: number | null | undefined): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;

let share: Intl.NumberFormat | undefined;
let short: Intl.NumberFormat | undefined;
const SHARE = () => (share ??= new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 1 }));
const SHORT = () => (short ??= new Intl.NumberFormat("ru-RU", { notation: "compact", maximumFractionDigits: 1 }));
const RUB = " ₽";
// Минус ноль печатается как «-0»
const clean = (value: number) => (Object.is(value, -0) ? 0 : value);

/** «12 500», «4 990 ₽», «42%», «—» для пропуска. @internal */
export function formatValue(value: number | null | undefined, format: ChartFormat = "number"): string {
  const number = numberOf(value);
  if (number === null) return "—";
  if (typeof format === "function") return format(number);
  if (format === "percent") return `${SHARE().format(clean(number))}%`;
  return formatGrouped(number) + (format === "currency" ? RUB : "");
}

/** Подпись деления оси: от 10 000 коротко, «10 тыс.», «1,2 млн». @internal */
export function formatTick(value: number, format: ChartFormat, compact: boolean): string {
  if (typeof format === "function" || format === "percent" || !compact) return formatValue(value, format);
  return SHORT().format(clean(value)) + (format === "currency" ? RUB : "");
}

/** Доля в процентах для подписи: «42%», «7,5%». @internal */
export const formatShare = (share: number): string => `${SHARE().format(share)}%`;

/** Ось значений: пределы, деления и место значения от 0 (низ) до 1 (верх). */
export interface ChartScale {
  lo: number;
  hi: number;
  ticks: number[];
  /** Делений не подписывать: данных нет или все нули */
  hidden: boolean;
  /** Подписи короткие: «10 тыс.» */
  compact: boolean;
}

const round = (value: number) => clean(Number(value.toPrecision(12)));

/** Деления с круглым шагом 1, 2, 2,5 или 5 на степень десяти, от трёх до шести. Ноль всегда на оси. @internal */
export function scaleOf(values: readonly number[]): ChartScale {
  const min = Math.min(0, ...values);
  const max = Math.max(0, ...values);
  // Без данных середина свободна для надписи «Нет данных»
  if (max - min <= 0) return { lo: 0, hi: 1, ticks: [0, 1 / 3, 2 / 3, 1], hidden: true, compact: false };
  const integers = values.every((value) => Number.isInteger(value));
  const raw = (max - min) / 4;
  const power = 10 ** Math.floor(Math.log10(raw));
  // У счётных величин дробных делений не бывает: «0,5 заявки» на оси странно
  const step =
    [1, 2, 2.5, 5, 10].map((nice) => round(nice * power)).find((nice) => nice >= raw && (!integers || Number.isInteger(nice))) ??
    1;
  let lo = round(Math.floor(min / step) * step);
  let hi = round(Math.ceil(max / step) * step);
  if (hi - lo < 2 * step) {
    if (max > 0) hi = round(lo + 2 * step);
    else lo = round(hi - 2 * step);
  }
  const count = Math.round((hi - lo) / step) + 1;
  const ticks = Array.from({ length: count }, (_, i) => round(lo + i * step));
  return { lo, hi, ticks, hidden: false, compact: Math.max(Math.abs(lo), Math.abs(hi)) >= 10000 };
}

/** Место значения на оси: 0 внизу, 1 вверху. @internal */
export const placeOf = (scale: ChartScale, value: number): number => (value - scale.lo) / (scale.hi - scale.lo);

const MONTHS_SHORT = ["янв", "фев", "мар", "апр", "май", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];
const isMonth = (text: string) => /^\d{4}-\d\d$/.test(text) && isDate(`${text}-01`);

/** Подпись под осью: дата `YYYY-MM-DD` как «2 дек», месяц `YYYY-MM` как «дек», остальное как есть. @internal */
export function axisText(category: string): string {
  if (isDate(category)) return `${Number(category.slice(8))} ${MONTHS_OF_SHORT[Number(category.slice(5, 7)) - 1]}`;
  if (isMonth(category)) return MONTHS_SHORT[Number(category.slice(5)) - 1]!;
  return category;
}

/** Подпись в подсказке и таблице: «2 декабря 2026», «Декабрь 2026», остальное как есть. @internal */
export function fullText(category: string): string {
  if (isDate(category)) return `${Number(category.slice(8))} ${MONTHS_OF[Number(category.slice(5, 7)) - 1]} ${category.slice(0, 4)}`;
  if (isMonth(category)) return monthTitle(category);
  return category;
}

/** Доли в процентах с одной цифрой после запятой, вместе ровно 100. @internal */
export function sharesOf(values: readonly number[]): number[] {
  const total = values.reduce((sum, value) => sum + value, 0);
  if (total <= 0) return values.map(() => 0);
  const exact = values.map((value) => (value / total) * 1000);
  const tenths = exact.map(Math.floor);
  let rest = 1000 - tenths.reduce((sum, value) => sum + value, 0);
  const order = exact.map((value, index) => ({ index, part: value - Math.floor(value) })).sort((a, b) => b.part - a.part);
  for (const { index } of order) {
    if (rest <= 0) break;
    tenths[index]! += 1;
    rest -= 1;
  }
  return tenths.map((value) => value / 10);
}

/** Ширина текста на глаз в пикселях при размере шрифта `size`: кириллица шире цифр. @internal */
export function textWidth(text: string, size = 12): number {
  let width = 0;
  for (const char of text) width += /[А-ЯЁA-Z]/.test(char) ? 0.72 : /[а-яёa-z]/.test(char) ? 0.6 : char === " " || char === "\u00a0" ? 0.3 : 0.56;
  return Math.max(size / 2, width * size);
}

/** Как подпись стоит под своей точкой: по центру или прижата к краю, чтобы не вылезти. */
export type LabelAlign = "start" | "middle" | "end";

/**
 * Какие подписи оси показать, чтобы между ними оставалось 8 px: каждую n-ю с первой и последнюю, если влезает.
 * `centers` в пикселях от левого края, `width` вся ширина.
 * @internal
 */
export function thinLabels(texts: readonly string[], centers: readonly number[], width: number): Map<number, LabelAlign> {
  const shown = new Map<number, LabelAlign>();
  const count = texts.length;
  if (!count) return shown;
  const box = (index: number) => {
    const size = Math.min(textWidth(texts[index]!), width);
    const left = centers[index]! - size / 2;
    if (left < 0) return { index, left: 0, right: size, align: "start" as const };
    if (left + size > width) return { index, left: width - size, right: width, align: "end" as const };
    return { index, left, right: left + size, align: "middle" as const };
  };
  type Box = ReturnType<typeof box>;
  const fits = (list: readonly Box[]) => list.every((place, at) => at === 0 || place.left >= list[at - 1]!.right + 8);
  const pitch = count > 1 ? Math.abs(centers[1]! - centers[0]!) : width;
  const widest = Math.max(...texts.map((text) => Math.min(textWidth(text), width)));
  // Шаг поровну: первая подпись прижата к краю и может потребовать шаг больше
  let picked: Box[] = [box(0)];
  for (let every = Math.max(1, Math.ceil((widest + 8) / Math.max(pitch, 0.01))); every < count; every += 1) {
    const list = Array.from({ length: Math.ceil(count / every) }, (_, at) => box(at * every));
    if (fits(list)) {
      picked = list;
      break;
    }
  }
  const last = box(count - 1);
  if (picked[picked.length - 1]!.index !== last.index) {
    // Последняя подпись про самое свежее: встаёт после остальных или вместо предпоследней
    if (fits([picked[picked.length - 1]!, last])) picked.push(last);
    else if (picked.length > 1 && fits([picked[picked.length - 2]!, last])) picked[picked.length - 1] = last;
  }
  for (const { index, align } of picked) shown.set(index, align);
  return shown;
}
