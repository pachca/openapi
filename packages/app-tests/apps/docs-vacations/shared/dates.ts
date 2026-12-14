const DAY = 86_400_000;
const ms = (date: string) => Date.parse(`${date}T00:00:00Z`);

/** Настоящая дата 2000–2099 годов в виде ГГГГ-ММ-ДД. 2026-02-31 и год из двух цифр не подходят. */
export function isDate(text: string): boolean {
  const time = /^20\d{2}-\d{2}-\d{2}$/.test(text) ? ms(text) : NaN;
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === text;
}

export const isMonth = (text: string): boolean => isDate(`${text}-01`);

/** Дней в периоде вместе с первым и последним. */
export const daysIn = (from: string, to: string): number => (ms(to) - ms(from)) / DAY + 1;

export const overlap = (a: { from: string; to: string }, b: { from: string; to: string }): boolean => a.from <= b.to && b.from <= a.to;

/** Месяц через столько-то месяцев: для 2026-12 и 1 это 2027-01. */
export function shiftMonth(month: string, by: number): string {
  const [year, number] = month.split("-").map(Number);
  return new Date(Date.UTC(year!, number! - 1 + by, 1)).toISOString().slice(0, 7);
}

/** Месяцы периода: с 2026-11-25 по 2027-01-08 это 2026-11, 2026-12 и 2027-01. */
export function monthsIn(from: string, to: string): string[] {
  const months: string[] = [];
  for (let month = from.slice(0, 7); month <= to.slice(0, 7); month = shiftMonth(month, 1)) months.push(month);
  return months;
}

/** Пояс, когда устройство его не назвало: Москва. */
export const MOSCOW = -180;
/** Начало и конец дня по часам сотрудника. `offset` это `getTimezoneOffset()` его устройства. */
export const startOf = (date: string, offset: number): number => ms(date) + offset * 60_000;
export const endOf = (date: string, offset: number): number => startOf(date, offset) + DAY - 1000;
