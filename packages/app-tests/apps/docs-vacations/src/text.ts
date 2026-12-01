import { isWeekend } from "../shared/dates";

const MONTHS = ["Январь", "Февраль", "Март", "Апрель", "Май", "Июнь", "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"];
const OF_MONTH = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
const MANY = ["", "", "двое", "трое", "четверо", "пятеро", "шестеро", "семеро"];

export const monthName = (month: string): string => `${MONTHS[Number(month.slice(5)) - 1]} ${month.slice(0, 4)}`;
export const ofMonth = (month: string): string => OF_MONTH[Number(month.slice(5)) - 1]!;

/** Период для людей: 3–11 декабря, 21 дек – 3 янв или 4 декабря. */
export function periodName(from: string, to: string): string {
  const day = (date: string) => Number(date.slice(8));
  const short = (date: string) => `${day(date)} ${ofMonth(date.slice(0, 7)).slice(0, 3)}`;
  if (from.slice(0, 7) !== to.slice(0, 7)) return `${short(from)} – ${short(to)}`;
  return `${from === to ? day(from) : `${day(from)}–${day(to)}`} ${ofMonth(from.slice(0, 7))}`;
}

const EMPLOYEES: Partial<Record<Intl.LDMLPluralRule, string>> = { one: "сотрудник", few: "сотрудника" };
const plural = new Intl.PluralRules("ru");

/** Рабочие дни месяца, в которые отсутствуют сразу несколько: «С 7 по 10 июля в отпуске сразу двое». */
export function crowded(month: string, days: number, count: (date: string) => number): string[] {
  const at = (day: number) => {
    const date = `${month}-${String(day).padStart(2, "0")}`;
    return isWeekend(date) ? null : count(date);
  };
  const notes: string[] = [];
  for (let day = 1; day <= days; day++) {
    const many = at(day);
    if (many === null || many < 2) continue;
    const first = day;
    for (let next = day + 1; next <= days && (at(next) === null || at(next) === many); next++) if (at(next) === many) day = next;
    const when = first === day ? `${day} ${ofMonth(month)}` : `${first === 2 ? "Со" : "С"} ${first} по ${day} ${ofMonth(month)}`;
    notes.push(`${when} в отпуске сразу ${MANY[many] ?? `${many} ${EMPLOYEES[plural.select(many)] ?? "сотрудников"}`}`);
  }
  return notes;
}
