import { shiftMonth } from "./dates";

const DAY = 24 * 60 * 60 * 1000;

/** Месяцы периода: с 2026-11-25 по 2027-01-08 это 2026-11, 2026-12 и 2027-01. */
export function monthsIn(from: string, to: string): string[] {
  const months: string[] = [];
  for (let month = from.slice(0, 7); month <= to.slice(0, 7); month = shiftMonth(month, 1)) months.push(month);
  return months;
}

/** Пояс, когда устройство его не назвало: Москва. */
export const MOSCOW = -180;
/** Начало и конец дня по часам сотрудника. `offset` это `getTimezoneOffset()` его устройства. */
export const startOf = (date: string, offset: number): number => Date.parse(`${date}T00:00:00Z`) + offset * 60_000;
export const endOf = (date: string, offset: number): number => startOf(date, offset) + DAY - 1000;

/** Отпуск уже идёт, а статус в Пачке не стоит: согласовали его после первого дня, когда задание о статусе прошло. */
export const needsStatus = (x: { from: string; to: string; offset?: number; state?: string; statusSet?: boolean }): boolean =>
  !x.state && !x.statusSet && startOf(x.from, x.offset ?? MOSCOW) <= Date.now() && Date.now() < endOf(x.to, x.offset ?? MOSCOW);
