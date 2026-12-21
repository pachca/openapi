import { addDays, today } from "@pachca/app-react/ui";
import { timeAt } from "../shared/time";

const day = new Intl.DateTimeFormat("ru-RU", { weekday: "short", day: "numeric", month: "long", timeZone: "UTC" });

/** «Сегодня», «Завтра» или «пн, 22 декабря». */
export function dayName(date: string): string {
  if (date === today()) return "Сегодня";
  if (date === addDays(today(), 1)) return "Завтра";
  return day.format(new Date(`${date}T00:00:00Z`));
}

/** «Сегодня, 10:00–11:00». */
export const when = (b: { date: string; start: string; end: string }): string => `${dayName(b.date)}, ${b.start}–${b.end}`;

/** Ближайшие полчаса, а вечером десять утра завтра: с них начинается поиск свободной переговорки. */
export function nextSlot(): { date: string; start: string } {
  const now = new Date();
  const next = Math.ceil((now.getHours() * 60 + now.getMinutes() + 1) / 30) * 30;
  return next < 20 * 60 ? { date: today(), start: timeAt(next)! } : { date: addDays(today(), 1), start: "10:00" };
}
