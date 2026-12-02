// Когда сотрудник был в сети, словами веба Пачки: «Был(а) в сети 5 мин назад».
import { WEEKDAYS_SHORT } from "./dates.js";

const MINUTE = 60_000;
const two = (n: number) => String(n).padStart(2, "0");
const time = (date: Date) => `${two(date.getHours())}:${two(date.getMinutes())}`;
/** Полночь того же дня по часам устройства */
const day = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

/**
 * Момент `YYYY-MM-DDTHH:MM` по часам устройства или строка ISO с поясом. Без даты или с непонятной датой `undefined`.
 * Только что, минуты, часы до четырёх, сегодня во столько, вчера, день недели за последние шесть дней, потом дата.
 */
export function lastSeenText(moment: string, now: Date = new Date()): string | undefined {
  const date = new Date(moment);
  if (!moment || Number.isNaN(date.getTime())) return;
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
