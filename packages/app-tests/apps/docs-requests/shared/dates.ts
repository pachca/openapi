/** Пояс, в котором живёт команда: по нему считаются «сегодня» и время напоминаний. */
const OFFSET_HOURS = 3;
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

const midnight = (date: string) => Date.parse(`${date}T00:00:00Z`);

/** Дата в виде ГГГГ-ММ-ДД, которая есть в календаре. */
export function isDate(date: string): boolean {
  const ms = /^\d{4}-\d{2}-\d{2}$/.test(date) ? midnight(date) : NaN;
  return !Number.isNaN(ms) && new Date(ms).toISOString().startsWith(date);
}

/** Сегодняшняя дата в поясе команды. */
export const today = (): string => new Date(Date.now() + OFFSET_HOURS * HOUR).toISOString().slice(0, 10);

/** Час по времени команды, `ГГГГ-ММ-ДДTЧЧ`: по нему список сотрудников сверяют с Пачкой раз в час */
export const hour = (): string => new Date(Date.now() + OFFSET_HOURS * HOUR).toISOString().slice(0, 13);

export const addDays = (date: string, days: number): string => new Date(midnight(date) + days * DAY).toISOString().slice(0, 10);

export const isWeekend = (date: string): boolean => new Date(midnight(date)).getUTCDay() % 6 === 0;

/** Метка времени: такой-то час этой даты в поясе команды. */
export const at = (date: string, hour: number): number => midnight(date) + (hour - OFFSET_HOURS) * HOUR;

/** Дней в периоде, считая первый и последний. */
export const daysIn = (startsOn: string, endsOn: string): number => (midnight(endsOn) - midnight(startsOn)) / DAY + 1;

/** Для людей: 14.07.2027 или 14.07.2027 – 27.07.2027. */
export function period(startsOn: string, endsOn: string): string {
  const show = (date: string) => date.split("-").reverse().join(".");
  return startsOn === endsOn ? show(startsOn) : `${show(startsOn)} – ${show(endsOn)}`;
}
