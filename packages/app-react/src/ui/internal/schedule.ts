// Общее у календарей и шкалы: разбор дат событий, дорожки, пересечения, тексты периодов.
// День здесь строка YYYY-MM-DD, момент считается в минутах от 1970-01-01 по часам устройства без пояса.
import type { IconName } from "../icons.js";
import type { Tone } from "./base.js";
import { addDays, isDate, isIsoDay, MONTHS_OF, MONTHS_OF_SHORT as MONTHS_SHORT, today, weekday, WEEKDAYS } from "./dates.js";
import { fromMinutes } from "./times.js";
import { warnOnce } from "./warn.js";

/** Событие календаря: встреча, бронь, отпуск, срок. */
export interface ScheduleEvent {
  /** Чем события отличаются */
  id: string | number;
  /** Название */
  title: string;
  /** Что написано на событии вместо `title` */
  text?: string;
  /** Значок перед надписью */
  icon?: IconName;
  /** Начало: `YYYY-MM-DD` на весь день или `YYYY-MM-DDTHH:MM` */
  start: string;
  /** Конец: для дней последний день включительно, для времени момент окончания. Без него день или 30 минут */
  end?: string;
  /** Цвет. @default "blue" */
  tone?: Tone;
  /** Ещё не решено: ждёт согласования, черновик. Событие штриховано, в подсказке и для диктора «ждёт согласования» */
  pending?: boolean;
}

export type ScheduleTone = Tone;

const TONES: readonly string[] = ["gray", "blue", "green", "yellow", "red", "purple"];
/** CSS-класс цвета события по `tone`: без цвета или с неизвестным цветом берётся `fallback`. @internal */
export const toneClass = (tone: string | undefined, fallback: ScheduleTone = "blue"): string =>
  `pui-sched-${tone && TONES.includes(tone) ? tone : fallback}`;

/** @internal */
export const DAY = 1440;
const MS_IN_DAY = 86_400_000;

/** Номер дня от 1970-01-01. @internal */
export function dayNumber(day: string): number {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  return Math.round(Date.UTC(y, m - 1, d) / MS_IN_DAY);
}
/** День по номеру. @internal */
export const dayOfNumber = (n: number): string => new Date(n * MS_IN_DAY).toISOString().slice(0, 10);

const two = (n: number) => String(n).padStart(2, "0");
const localDay = (date: Date) => `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;

const LOCAL = /^(\d{4}-\d\d-\d\d)[T ](\d\d):(\d\d)(?::\d\d(?:\.\d+)?)?$/;
const ZONED = /^\d{4}-\d\d-\d\d[T ]\d\d:\d\d(?::\d\d(?:\.\d+)?)?(?:Z|[+-]\d\d:?\d\d)$/i;

/** День и минута из текста: `YYYY-MM-DD`, `YYYY-MM-DDTHH:MM`, а момент с `Z` или поясом переводится в часы устройства. @internal */
export function parseWhen(text: unknown, validDay = isDate): { day: string; minute: number | null } | undefined {
  if (typeof text !== "string") return undefined;
  const value = text.trim();
  if (validDay(value)) return { day: value, minute: null };
  const local = LOCAL.exec(value);
  if (local) {
    const [, day, hours, minutes] = local as unknown as [string, string, string, string];
    if (!validDay(day) || Number(hours) > 23 || Number(minutes) > 59) return undefined;
    return { day, minute: Number(hours) * 60 + Number(minutes) };
  }
  if (!ZONED.test(value)) return undefined;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return undefined;
  return { day: localDay(date), minute: date.getHours() * 60 + date.getMinutes() };
}

const FORMATS = "«YYYY-MM-DD» или «YYYY-MM-DDTHH:MM»";

/** День из свойства-даты компонента. Время отбрасывается, другое заменяется сегодняшним днём с предупреждением. @internal */
export function dayProp(component: string, name: string, value: string): string {
  const when = parseWhen(value);
  if (when) return when.day;
  warnOnce(`${component}: ${name} принимает ${FORMATS}, а получил «${value}». Показан сегодняшний день`);
  return today();
}

/** Месяц `YYYY-MM` из свойства компонента. Другое заменяется текущим месяцем с предупреждением. @internal */
export function monthProp(component: string, value: string): string {
  if (typeof value === "string" && isDate(`${value}-01`)) return value;
  const when = parseWhen(value);
  if (when) return when.day.slice(0, 7);
  warnOnce(`${component}: month принимает «YYYY-MM», а получил «${value}». Показан текущий месяц`);
  return today().slice(0, 7);
}

/** Понедельник недели, в которой эта дата: `weekStart("2026-12-02")` это `"2026-11-30"`. */
export function weekStart(date: string): string {
  const day = parseWhen(date)?.day;
  if (!day) {
    warnOnce(`weekStart принимает ${FORMATS}, а получил «${date}». Взята текущая неделя`);
    return weekStart(today());
  }
  return addDays(day, -weekday(day));
}

/** Где событие на шкале времени. `start` и `end` в минутах, конец не включается. */
export interface Span {
  /** Первый день */
  from: string;
  /** Последний день включительно */
  to: string;
  start: number;
  end: number;
  /** На весь день: даты без времени */
  allDay: boolean;
}

/**
 * Разобрать начало и конец события. Неверное начало пропускает событие с предупреждением, неверный конец
 * считается отсутствующим. Событие со временем, которое кончается в 00:00, кончается в предыдущий день.
 * @internal
 */
export function spanOf(component: string, title: string, start: string, end: string | undefined): Span | undefined {
  const first = parseWhen(start);
  if (!first) {
    warnOnce(`${component}: start события «${title}» принимает ${FORMATS}, а получил «${start}». Событие пропущено`);
    return undefined;
  }
  let last = end === undefined || end === "" ? undefined : parseWhen(end);
  if (end && !last) warnOnce(`${component}: end события «${title}» принимает ${FORMATS}, а получил «${end}». Конец не учтён`);
  const startDay = dayNumber(first.day);
  if (first.minute === null) {
    let to = last ? last.day : first.day;
    if (to < first.day) {
      warnOnce(`${component}: end события «${title}» раньше start. Событие показано одним днём`);
      to = first.day;
    }
    return { from: first.day, to, start: startDay * DAY, end: (dayNumber(to) + 1) * DAY, allDay: true };
  }
  const at = startDay * DAY + first.minute;
  let finish = last ? dayNumber(last.day) * DAY + (last.minute ?? DAY) : at + 30;
  if (finish <= at) {
    if (finish < at) warnOnce(`${component}: end события «${title}» раньше start. Событие показано на 30 минут`);
    finish = at + 30;
    last = undefined;
  }
  return { from: first.day, to: dayOfNumber(Math.floor((finish - 1) / DAY)), start: at, end: finish, allDay: false };
}

/** Минута внутри дня `day`: 0…1440. @internal */
export const minuteIn = (abs: number, day: string): number => abs - dayNumber(day) * DAY;

/**
 * Дорожки для полос: каждая получает самую верхнюю свободную на всём своём отрезке.
 * Порядок: раньше начало, потом длиннее, потом `tie`. Ответ: номер дорожки для каждого элемента по порядку входа.
 * @internal
 */
export function lanes<T>(items: readonly T[], range: (item: T) => readonly [number, number], tie?: (a: T, b: T) => number): number[] {
  const order = items.map((_, index) => index);
  order.sort((x, y) => {
    const [a1, b1] = range(items[x]!);
    const [a2, b2] = range(items[y]!);
    return a1 - a2 || b2 - a2 - (b1 - a1) || (tie ? tie(items[x]!, items[y]!) : 0) || x - y;
  });
  const taken: (readonly [number, number])[][] = [];
  const result: number[] = new Array<number>(items.length).fill(0);
  for (const index of order) {
    const [a, b] = range(items[index]!);
    let lane = taken.findIndex((used) => used.every(([c, d]) => d < a || c > b));
    if (lane < 0) lane = taken.push([]) - 1;
    taken[lane]!.push([a, b]);
    result[index] = lane;
  }
  return result;
}

/**
 * Колонки для событий одного дня, которые пересекаются: пересекающиеся собираются в группу, каждое встаёт в первую
 * свободную колонку, `columns` это ширина группы.
 * @internal
 */
export function overlapColumns(items: readonly { start: number; end: number }[]): { column: number; columns: number }[] {
  const order = items.map((_, index) => index).sort((x, y) => items[x]!.start - items[y]!.start || items[y]!.end - items[x]!.end);
  const result = items.map(() => ({ column: 0, columns: 1 }));
  let group: number[] = [];
  let groupEnd = -Infinity;
  const ends: number[] = [];
  const close = () => {
    for (const index of group) result[index]!.columns = ends.length;
    group = [];
    ends.length = 0;
  };
  for (const index of order) {
    const { start, end } = items[index]!;
    if (start >= groupEnd) {
      close();
      groupEnd = -Infinity;
    }
    let column = ends.findIndex((last) => last <= start);
    if (column < 0) column = ends.push(end) - 1;
    else ends[column] = end;
    result[index]!.column = column;
    group.push(index);
    groupEnd = Math.max(groupEnd, end);
  }
  close();
  return result;
}

// ---------------------------------------------------------------- Тексты

const ymd = (day: string) => day.split("-").map(Number) as [number, number, number];
const thisYear = () => Number(today().slice(0, 4));
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** «2 декабря», в другом году «2 декабря 2025 г.» @internal */
export function dayText(day: string): string {
  const [y, m, d] = ymd(day);
  return `${d} ${MONTHS_OF[m - 1]}${y === thisYear() ? "" : ` ${y} г.`}`;
}

/** «1 дек»: первое число месяца в сетке. @internal */
export function shortDay(day: string): string {
  const [, m, d] = ymd(day);
  return `${d} ${MONTHS_SHORT[m - 1]}`;
}

/** «09:30» @internal */
export const timeText = (minute: number): string => fromMinutes(Math.max(0, Math.min(DAY, minute)));

/** «09:30–10:00» @internal */
export const timeRange = (start: number, end: number): string => `${timeText(start)}–${timeText(end)}`;

/** «2 декабря в 14:30» @internal */
export const momentText = (day: string, minute: number): string => `${dayText(day)} в ${timeText(minute)}`;

/** Дата и время или только дата: для шагов и подписей. Неверный текст даёт пустую строку. @internal */
export function whenText(text: string): string {
  const when = parseWhen(text, isIsoDay);
  if (!when) return "";
  return when.minute === null ? dayText(when.day) : momentText(when.day, when.minute);
}

/** «3–11 декабря», «21 ноя – 3 дек», через Новый год «21 дек – 3 янв», далеко «28 дек 2024 – 3 янв 2025» @internal */
export function periodText(from: string, to: string): string {
  if (from === to) return dayText(from);
  const [fy, fm, fd] = ymd(from);
  const [ty, tm, td] = ymd(to);
  const now = thisYear();
  if (fy === ty) {
    const year = fy === now ? "" : ` ${fy} г.`;
    return fm === tm ? `${fd}–${td} ${MONTHS_OF[fm - 1]}${year}` : `${fd} ${MONTHS_SHORT[fm - 1]} – ${td} ${MONTHS_SHORT[tm - 1]}${year}`;
  }
  if (ty - fy === 1 && (fy === now || ty === now)) return `${fd} ${MONTHS_SHORT[fm - 1]} – ${td} ${MONTHS_SHORT[tm - 1]}`;
  return `${fd} ${MONTHS_SHORT[fm - 1]} ${fy} – ${td} ${MONTHS_SHORT[tm - 1]} ${ty}`;
}

/** Заголовок недели: «30 ноября – 6 декабря 2026», «1–7 декабря 2026», «28 дек 2026 – 3 янв 2027» @internal */
export function weekTitle(from: string, to: string): string {
  const [fy, fm, fd] = ymd(from);
  const [ty, tm, td] = ymd(to);
  if (fy !== ty) return `${fd} ${MONTHS_SHORT[fm - 1]} ${fy} – ${td} ${MONTHS_SHORT[tm - 1]} ${ty}`;
  if (fm !== tm) return `${fd} ${MONTHS_OF[fm - 1]} – ${td} ${MONTHS_OF[tm - 1]} ${ty}`;
  return `${fd}–${td} ${MONTHS_OF[fm - 1]} ${ty}`;
}

/** «Среда, 2 декабря». @internal */
export function weekdayTitle(day: string): string {
  return `${capital(WEEKDAYS[weekday(day)]!)}, ${dayText(day)}`;
}

/** Заголовок дня в списке по дням: «Сегодня» и «среда, 2 декабря», «Завтра» и «четверг, 3 декабря»,
 * @internal
 *  в другие дни день недели и дата: «Вторник» и «1 декабря». */
export function agendaDay(day: string): { label: string; date: string } {
  const now = today();
  const near = day === now ? "Сегодня" : day === addDays(now, 1) ? "Завтра" : "";
  const name = WEEKDAYS[weekday(day)]!;
  return near ? { label: near, date: `${name}, ${dayText(day)}` } : { label: capital(name), date: dayText(day) };
}

/** Когда событие, для строки списка: «09:30–10:00», «Весь день», «3–11 декабря». @internal */
export function spanMeta(span: Span): string {
  if (span.allDay) return span.from === span.to ? "Весь день" : periodText(span.from, span.to);
  const start = minuteIn(span.start, span.from);
  const end = minuteIn(span.end, span.to);
  return span.from === span.to ? timeRange(start, end) : `${momentText(span.from, start)} – ${momentText(span.to, end)}`;
}

/** Когда событие, для панели события: «Среда, 2 декабря, 09:30–10:00», «Среда, 2 декабря, весь день», «3–11 декабря». @internal */
export function peekMeta(span: Span): string {
  return span.from !== span.to ? spanMeta(span) : `${weekdayTitle(span.from)}, ${span.allDay ? "весь день" : spanMeta(span)}`;
}

/** Имя события для экранного диктора: «Планёрка, 2 декабря, 09:30–10:00», «Отпуск, 3–11 декабря», «Сдача отчёта, 2 декабря, весь день». @internal */
export function spanLabel(title: string, span: Span): string {
  if (span.allDay) return span.from === span.to ? `${title}, ${dayText(span.from)}, весь день` : `${title}, ${periodText(span.from, span.to)}`;
  if (span.from !== span.to) return `${title}, ${spanMeta(span)}`;
  return `${title}, ${dayText(span.from)}, ${spanMeta(span)}`;
}
