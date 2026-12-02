// Когда сотрудник был в сети, словами веба Пачки: «Был(а) в сети 5 мин назад».
import { WEEKDAYS_SHORT } from "./dates.js";
import { parseWhen } from "./schedule.js";
import { fromMinutes } from "./times.js";
import { warnOnce } from "./warn.js";

const MINUTE = 60_000;
const two = (n: number) => String(n).padStart(2, "0");
const time = (date: Date) => fromMinutes(date.getHours() * 60 + date.getMinutes());
/** Полночь того же дня по часам устройства */
const day = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

/**
 * Момент `YYYY-MM-DDTHH:MM` по часам устройства или строка ISO с поясом. Без времени или с непонятной датой `undefined` и предупреждение.
 * Только что, минуты, часы до четырёх, сегодня во столько, вчера, день недели за последние шесть дней, потом дата.
 */
export function lastSeenText(moment: string, now: Date = new Date()): string | undefined {
  const parsed = parseWhen(moment);
  if (!parsed || parsed.minute === null) {
    warnOnce(`PersonCard: lastSeen принимает «YYYY-MM-DDTHH:MM» или ISO с поясом, а получил «${moment}»`);
    return;
  }
  const [y, m, d] = parsed.day.split("-").map(Number) as [number, number, number];
  const date = new Date(y, m - 1, d, Math.floor(parsed.minute / 60), parsed.minute % 60);
  const minutes = Math.max(0, Math.floor((now.getTime() - date.getTime()) / MINUTE));
  const days = Math.round((day(now) - day(date)) / 86_400_000);
  let when: string;
  if (minutes === 0) when = "только что";
  else if (minutes < 60) when = `${minutes} мин назад`;
  else if (minutes < 240) when = `${Math.floor(minutes / 60)} ч назад`;
  else if (days <= 0) when = `в ${time(date)}`;
  else if (days === 1) when = `вчера, в ${time(date)}`;
  else if (days < 7) when = `${WEEKDAYS_SHORT[(date.getDay() + 6) % 7]}, ${time(date)}`;
  else when = `${two(date.getDate())}.${two(date.getMonth() + 1)}.${date.getFullYear()}`;
  return `Был(а) в сети ${when}`;
}
