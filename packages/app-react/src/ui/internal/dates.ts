// Дата здесь строка YYYY-MM-DD без часового пояса. Счёт идёт в UTC, чтобы день не съезжал.
import { warnOnce } from "./warn.js";

const MONTHS = ["Январь", "Февраль", "Март", "Апрель", "Май", "Июнь", "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"];
/** Месяцы в родительном падеже: «2 декабря» @internal */
export const MONTHS_OF = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
/** Коротко в родительном падеже: «2 дек», «1 мая» @internal */
export const MONTHS_OF_SHORT = ["янв", "фев", "мар", "апр", "мая", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];
/** @internal */
export const WEEKDAYS = ["понедельник", "вторник", "среда", "четверг", "пятница", "суббота", "воскресенье"];
/** @internal */
export const WEEKDAYS_SHORT = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];

const two = (n: number) => String(n).padStart(2, "0");
const parts = (iso: string) => iso.split("-").map(Number) as [number, number, number];
const utc = (iso: string) => {
  const [y, m, d] = parts(iso);
  return new Date(Date.UTC(y, m - 1, d));
};
const iso = (date: Date) => date.toISOString().slice(0, 10);

/** Календарная дата ISO. Date.UTC трактует годы 0–99 как 1900–1999, поэтому разбираем строку. @internal */
export function isIsoDay(text: string): boolean {
  if (!/^\d{4}-\d\d-\d\d$/.test(text)) return false;
  const date = new Date(text + "T00:00:00Z");
  return !Number.isNaN(date.getTime()) && iso(date) === text;
}

/** Дата в диапазоне календарей и полей ввода, годы 1000–9999. @internal */
export const isDate = (text: string): boolean => isIsoDay(text) && text[0] !== "0";

/** Сегодня у сотрудника, `YYYY-MM-DD` по часам его устройства: `<DateInput min={today()} … />`. */
export function today(): string {
  const now = new Date();
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

/** Дата `YYYY-MM-DD` через столько-то дней, назад с минусом: `addDays(today(), 7)` это через неделю. */
export function addDays(date: string, days: number): string {
  const result = utc(date);
  result.setUTCDate(result.getUTCDate() + days);
  return iso(result);
}

/** Через сколько-то месяцев в тот же день, а если его нет, в последний день месяца. @internal */
export function addMonths(date: string, months: number): string {
  const [y, m, d] = parts(date);
  const first = new Date(Date.UTC(y, m - 1 + months, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  first.setUTCDate(Math.min(d, last));
  return iso(first);
}

/** День недели, понедельник это 0. @internal */
export const weekday = (date: string): number => (utc(date).getUTCDay() + 6) % 7;

/** @internal */
export const monthOf = (date: string): string => date.slice(0, 7);

/** Шесть недель календаря для месяца YYYY-MM. @internal */
export function weeksOf(month: string): string[][] {
  const first = `${month}-01`;
  const start = addDays(first, -weekday(first));
  return Array.from({ length: 6 }, (_, week) => Array.from({ length: 7 }, (_, day) => addDays(start, week * 7 + day)));
}

/** «Декабрь 2026» @internal */
export function monthTitle(month: string): string {
  const [y, m] = parts(`${month}-01`);
  return `${MONTHS[m - 1]} ${y}`;
}

/** «2 декабря 2026, среда» @internal */
export function longDate(date: string): string {
  const [y, m, d] = parts(date);
  return `${d} ${MONTHS_OF[m - 1]} ${y}, ${WEEKDAYS[weekday(date)]}`;
}

/** «02.12.2026» @internal */
export const toText = (date: string): string => (isDate(date) ? date.split("-").reverse().join(".") : "");

/**
 * Дата из того, что набрали: «02.12.2026», «2.12.26», «2026-12-02». Год из двух цифр это 20yy, если он не дальше
 * двадцати лет вперёд и не за пределами, иначе 19yy: «15.03.85» это 1985 год.
 * @internal
 */
export function fromText(text: string, min?: string, max?: string): string | undefined {
  const clean = text.trim();
  if (isDate(clean)) return clean;
  const found = /^(\d{1,2})[./\- ](\d{1,2})[./\- ](\d{4}|\d\d)$/.exec(clean) ?? /^(\d\d)(\d\d)(\d{4}|\d\d)$/.exec(clean);
  if (!found) return undefined;
  const [, d, m, y] = found as unknown as [string, string, string, string];
  const day = (year: string) => `${year}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  if (y.length === 4) return isDate(day(y)) ? day(y) : undefined;
  const [now, before] = [day(`20${y}`), day(`19${y}`)];
  if (!isDate(now)) return undefined;
  const soon = Number(`20${y}`) <= new Date().getFullYear() + 20;
  if (min || max) {
    if (within(now, min, max) && (soon || !within(before, min, max))) return now;
    if (within(before, min, max)) return before;
  }
  return soon ? now : before;
}

/** Расставить точки по мере набора: «02122026», «5122026» и «2.12.2026» превращаются в дату с нулями и точками. @internal */
export function maskDate(text: string): string {
  if (isDate(text.trim())) return toText(text.trim());
  const out = [""];
  for (const char of text) {
    const last = out.length - 1;
    const full = out[last]!.length === (last < 2 ? 2 : 4);
    if (/\d/.test(char)) {
      // День не начинается с 4, месяц с 2: впереди пропущен ноль
      if (!out[last] && ((last === 0 && char > "3") || (last === 1 && char > "1"))) out.splice(last, 1, `0${char}`, "");
      else if (!full) out[last] += char;
      else if (last === 0) out.push(...(char > "1" ? [`0${char}`, ""] : [char]));
      else if (last === 1) out.push(char);
    } else if (/[./,\- ]/.test(char) && last < 2 && out[last]) {
      out[last] = out[last]!.padStart(2, "0");
      out.push("");
    }
  }
  if (out.length < 3 && out[out.length - 1]!.length === 2) out.push("");
  return out.join(".");
}

/** @internal */
export const within = (date: string, min: string | undefined, max: string | undefined): boolean => !(min && date < min) && !(max && date > max);

/** Ближайшая дата внутри пределов. @internal */
export const clamp = (date: string, min: string | undefined, max: string | undefined): string => (min && date < min ? min : max && date > max ? max : date);

/** Предел поля даты. У даты со временем, например `new Date().toISOString()`, берётся её день. Другое не предел. @internal */
export function limitOf(component: string, name: string, value: string | undefined): string | undefined {
  if (!value) return undefined;
  const day = value.slice(0, 10);
  if (isDate(day)) return day;
  warnOnce(`${component}: ${name} принимает дату YYYY-MM-DD, а получил «${value}». Предел не действует`);
  return undefined;
}

/** Значение поля даты должно быть `YYYY-MM-DD` или пустой строкой. День из даты со временем зависит от часового пояса, поэтому другое поле не угадывает. @internal */
export function checkValue(component: string, name: string, value: string): void {
  if (value && !isDate(value)) warnOnce(`${component}: ${name} принимает дату YYYY-MM-DD или пустую строку, а получил «${value}». Поле показано пустым`);
}
