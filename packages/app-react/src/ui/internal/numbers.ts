/** Сколько цифр после запятой: 0.01 это две. */
export function decimals(value: number): number {
  const text = String(value);
  const [head = "", power] = text.split("e-");
  return (head.split(".")[1]?.length ?? 0) + (power ? Number(power) : 0);
}

/** «1234,5», от пяти цифр с пробелами: «12 500». */
export function formatNumber(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "";
  const digits = decimals(value);
  const [whole = "", fraction] = value.toFixed(Math.min(digits, 20)).split(".");
  const grouped = whole.replace("-", "").length > 4 ? whole.replace(/\B(?=(\d{3})+$)/g, " ") : whole;
  return fraction ? `${grouped},${fraction}` : grouped;
}

let grouped: Intl.NumberFormat | undefined;

/** Для показа, не для поля: «4 990», «1 234,5», разряды через неразрывный пробел. Нет числа: «—». */
export function formatGrouped(value: number | null | undefined): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return "—";
  grouped ??= new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 });
  return grouped.format(Object.is(value, -0) ? 0 : value);
}

/** Оставить в тексте то, из чего состоит число. Последняя точка или запятая отделяет дробную часть. */
export function keepNumberChars(text: string, negative: boolean): string {
  return cleanNumber(text, negative, text.length).text;
}

/**
 * То же и место курсора в новом тексте: перед ним остаются те же знаки, что стояли перед ним в набранном.
 * Минус встаёт в начало, точка становится запятой, остальные разделители и буквы пропадают.
 */
export function cleanNumber(text: string, negative: boolean, caret: number): { text: string; caret: number } {
  let sign = -1;
  for (let i = 0; negative && i < text.length; i++) {
    const char = text[i]!;
    if (/\s/.test(char) || !/[\d.,-]/.test(char)) continue;
    if (char === "-") sign = i;
    break;
  }
  const separator = Math.max(text.lastIndexOf("."), text.lastIndexOf(","));
  let out = sign < 0 ? "" : "-";
  let at = sign >= 0 && caret > sign ? 1 : 0;
  for (let i = 0; i < text.length; i++) {
    const char = text[i]!;
    if (!/[\d\s]/.test(char) && i !== separator) continue;
    out += i === separator ? "," : char;
    if (i < caret) at++;
  }
  return { text: out, caret: at };
}

/** Число из набранного текста, `null` когда его ещё нет. */
export function parseNumber(text: string): number | null {
  const clean = text.replace(/\s/g, "").replace(",", ".");
  if (!/\d/.test(clean)) return null;
  const value = Number(clean);
  return Number.isFinite(value) ? value : null;
}
