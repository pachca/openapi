import { addDays, at, OFFSET_HOURS, overlap, shiftMonth, today } from "./dates";

/** Дежурство не длиннее четырёх недель, поэтому кончается не позже следующего месяца. */
export const LONGEST = 28;

/** Месяцы, в которых начинаются дежурства, задевающие период: от месяца до его первого дня. */
export function monthsOf(from: string, to: string): string[] {
  const months: string[] = [];
  for (let month = shiftMonth(from.slice(0, 7), -1); month <= to.slice(0, 7); month = shiftMonth(month, 1)) months.push(month);
  return months;
}

const OF_MONTH = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];

/** Период для людей: 3–11 декабря, 29 дек – 4 янв или 4 декабря. */
export function periodName(from: string, to: string): string {
  const day = (date: string) => Number(date.slice(8));
  const month = (date: string) => OF_MONTH[Number(date.slice(5, 7)) - 1]!;
  if (from.slice(0, 7) !== to.slice(0, 7)) return `${day(from)} ${month(from).slice(0, 3)} – ${day(to)} ${month(to).slice(0, 3)}`;
  return `${from === to ? day(from) : `${day(from)}–${day(to)}`} ${month(from)}`;
}

/** Час, когда бот напоминает дежурному о завтрашнем дне. */
export const REMIND_HOUR = 10;

/** Ближайшие 10 утра, которые ещё не наступили. */
export function nextMorning(): number {
  const day = today();
  return at(day, REMIND_HOUR) > Date.now() ? at(day, REMIND_HOUR) : at(addDays(day, 1), REMIND_HOUR);
}

/** Время ЧЧ:ММ, которое бывает на часах: 08:00, 23:59. */
export const isTime = (time: string): boolean => /^([01]\d|2[0-3]):[0-5]\d$/.test(time);

/** Минуты от полуночи. Конец «00:00» это полночь в конце дня: 1440, иначе дежурство 16:00–00:00 кончилась бы раньше, чем началась. */
const minutes = (time: string, end = false): number => {
  const [hours, mins] = time.split(":").map(Number);
  const value = hours! * 60 + mins!;
  return end && value === 0 ? 1440 : value;
};

type Hours = { start?: string; end?: string };

/** Часы дежурства в каждый его день, в минутах от полуночи. Без часов дежурство занимает сутки. */
export function hoursOf(shift: Hours): { from: number; to: number } {
  return shift.start && shift.end ? { from: minutes(shift.start), to: minutes(shift.end, true) } : { from: 0, to: 1440 };
}

/** Сколько часов дежурство занимает в один день: 8 у 08:00–16:00. У дежурства без часов `null`: это не рабочие часы, а день на связи. */
export const hoursPerDay = (shift: Hours): number | null => (shift.start && shift.end ? (hoursOf(shift).to - hoursOf(shift).from) / 60 : null);

/** Дежурства пересекаются: есть общий день, и в нём общие часы. */
export function clash(a: { from: string; to: string } & Hours, b: { from: string; to: string } & Hours): boolean {
  const x = hoursOf(a);
  const y = hoursOf(b);
  return overlap(a, b) && x.from < y.to && y.from < x.to;
}

/** Часы для людей: «08:00–16:00», а без часов «весь день». */
export const hoursName = (shift: Hours): string => (shift.start && shift.end ? `${shift.start}–${shift.end}` : "весь день");

/** Минута суток сейчас по времени команды: по ней видно, чьё дежурство идёт. */
export const minuteNow = (): number => Math.floor((Date.now() + OFFSET_HOURS * 3_600_000) / 60_000) % 1440;

/** Идёт ли дежурство в эту минуту сегодняшнего дня. */
export function onNow(shift: Hours): boolean {
  const { from, to } = hoursOf(shift);
  const now = minuteNow();
  return from <= now && now < to;
}
