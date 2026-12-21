/** Пояс, в котором живёт команда: по нему считаются «сегодня», день записи и час напоминаний. */
export const OFFSET_HOURS = 3;
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

const midnight = (date: string) => Date.parse(`${date}T00:00:00Z`);

/** Дата в виде ГГГГ-ММ-ДД, которая есть в календаре: 2026-02-31 не подходит. */
export function isDate(date: string): boolean {
  const ms = /^\d{4}-\d{2}-\d{2}$/.test(date) ? midnight(date) : NaN;
  return !Number.isNaN(ms) && new Date(ms).toISOString().startsWith(date);
}

/** День метки времени в поясе команды. */
export const dayOf = (ms: number): string => new Date(ms + OFFSET_HOURS * HOUR).toISOString().slice(0, 10);

/** Сегодняшняя дата в поясе команды. */
export const today = (): string => dayOf(Date.now());

/** Час по времени команды, `ГГГГ-ММ-ДДTЧЧ`: по нему список сотрудников сверяют с Пачкой раз в час. */
export const hour = (): string => new Date(Date.now() + OFFSET_HOURS * HOUR).toISOString().slice(0, 13);

/** День через столько-то дней: для 2026-12-30 и 3 это 2027-01-02. */
export const addDays = (date: string, days: number): string => new Date(midnight(date) + days * DAY).toISOString().slice(0, 10);

/** Суббота или воскресенье. */
export const isWeekend = (date: string): boolean => new Date(midnight(date)).getUTCDay() % 6 === 0;

/** Метка времени: такой-то час этой даты в поясе команды. */
export const at = (date: string, hour: number): number => midnight(date) + (hour - OFFSET_HOURS) * HOUR;

/** Дней в периоде вместе с первым и последним. */
export const daysIn = (from: string, to: string): number => (midnight(to) - midnight(from)) / DAY + 1;

/** Периоды пересекаются: каждый начинается не позже, чем кончается другой. */
export const overlap = (a: { from: string; to: string }, b: { from: string; to: string }): boolean => a.from <= b.to && b.from <= a.to;

/** Месяц через столько-то месяцев: для 2026-12 и 1 это 2027-01. */
export function shiftMonth(month: string, by: number): string {
  const [year, number] = month.split("-").map(Number);
  return new Date(Date.UTC(year!, number! - 1 + by, 1)).toISOString().slice(0, 7);
}
