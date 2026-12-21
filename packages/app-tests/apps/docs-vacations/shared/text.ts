import { addDays } from "./dates";

const OF_MONTH = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];

const ofMonth = (month: string): string => OF_MONTH[Number(month.slice(5)) - 1]!;

/** Период для людей: 3–11 декабря, 21 дек – 3 янв или 4 декабря. */
export function periodName(from: string, to: string): string {
  const day = (date: string) => Number(date.slice(8));
  const short = (date: string) => `${day(date)} ${ofMonth(date.slice(0, 7)).slice(0, 3)}`;
  if (from.slice(0, 7) !== to.slice(0, 7)) return `${short(from)} – ${short(to)}`;
  return `${from === to ? day(from) : `${day(from)}–${day(to)}`} ${ofMonth(from.slice(0, 7))}`;
}

const DAYS: Partial<Record<Intl.LDMLPluralRule, string>> = { one: "день", few: "дня" };
/** 1 день, 3 дня, 12 дней. */
export const daysName = (days: number): string => `${days} ${DAYS[new Intl.PluralRules("ru").select(days)] ?? "дней"}`;
