/** Пояс, в котором живёт команда: по нему считается, какой сегодня день. */
const OFFSET_HOURS = 3;
const DAY = 86_400_000;
const ms = (date: string) => Date.parse(`${date}T00:00:00Z`);

export const today = (): string => new Date(Date.now() + OFFSET_HOURS * 3_600_000).toISOString().slice(0, 10);

/** Настоящая дата в виде ГГГГ-ММ-ДД: 2026-02-31 не подходит. */
export function isDate(text: string): boolean {
  const time = /^\d{4}-\d{2}-\d{2}$/.test(text) ? ms(text) : NaN;
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === text;
}

export const addDays = (date: string, days: number): string => new Date(ms(date) + days * DAY).toISOString().slice(0, 10);

const WEEKDAYS = ["воскресенья", "понедельника", "вторника", "среды", "четверга", "пятницы", "субботы"];
const MONTHS = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];

/** До какого дня: «до пятницы» на ближайшей неделе, дальше «до 25 декабря». */
export function until(date: string, now: string): string {
  if (date === now) return "до конца дня";
  if (date < addDays(now, 7)) return `до ${WEEKDAYS[new Date(ms(date)).getUTCDay()]}`;
  return `до ${Number(date.slice(8))} ${MONTHS[Number(date.slice(5, 7)) - 1]}`;
}
