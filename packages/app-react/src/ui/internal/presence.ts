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

/** Точка «в сети» на аватаре, как UserAvatar веба: `online` и `away`, иначе точки нет. */
export function presenceOf(presence: string | undefined): "online" | "away" | undefined {
  return presence === "online" || presence === "away" ? presence : undefined;
}

/** Что точка значит для экранного диктора: «в сети», «нет на месте». */
export const presenceText = (dot: "online" | "away"): string => (dot === "online" ? "в сети" : "нет на месте");

/**
 * Срок статуса словами веба (UserStatus.tsx: formatUntilDateWithTime, isStatusExpiresEndOfDay): «Сегодня», если статус кончается
 * в ближайшую полночь, «до 18:00» в тот же день, «до 12.12 18:00» позже. Прошедший срок `undefined`, непонятный тоже, с предупреждением.
 */
export function statusUntilText(until: string, now: Date = new Date()): string | undefined {
  const parsed = parseWhen(until);
  if (!parsed || parsed.minute === null) {
    warnOnce(`Статус: until принимает «YYYY-MM-DDTHH:MM» или ISO с поясом, а получил «${until}»`);
    return;
  }
  const [y, m, d] = parsed.day.split("-").map(Number) as [number, number, number];
  const date = new Date(y, m - 1, d, Math.floor(parsed.minute / 60), parsed.minute % 60);
  if (date.getTime() <= now.getTime()) return;
  const days = Math.round((day(date) - day(now)) / 86_400_000);
  if (days === 1 && parsed.minute === 0) return "Сегодня";
  return days === 0 ? `до ${time(date)}` : `до ${two(date.getDate())}.${two(date.getMonth() + 1)} ${time(date)}`;
}

/**
 * Статус строкой рядом с именем, как getUserStatusTitle веба (UserStatus.tsx): название и «до 18:00», если срок сегодня,
 * «до 12.12» без времени, если позже. Без названия строки нет, прошедший или непонятный срок не пишется.
 */
export function statusLineText(title: string | undefined, until: string | undefined, now: Date = new Date()): string | undefined {
  const base = title?.trim();
  if (!base) return;
  const parsed = until ? parseWhen(until) : undefined;
  if (!parsed || parsed.minute === null) return base;
  const [y, m, d] = parsed.day.split("-").map(Number) as [number, number, number];
  const date = new Date(y, m - 1, d, Math.floor(parsed.minute / 60), parsed.minute % 60);
  if (date.getTime() <= now.getTime()) return base;
  return day(date) === day(now) ? `${base} до ${time(date)}` : `${base} до ${two(date.getDate())}.${two(date.getMonth() + 1)}`;
}
