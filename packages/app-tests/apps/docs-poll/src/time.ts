import { useEffect, useState } from "react";
import { left } from "../shared/terms";

const format = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
const DAY = 86_400_000;

/** Момент по часам сотрудника: «14 декабря в 18:00». */
export const moment = (ms: number): string => format.format(ms);

/** Сейчас, обновляется раз в полминуты: по нему идёт обратный отсчёт. */
export function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

interface Timed {
  closed: boolean;
  closesAt?: number;
  closedAt?: number;
}

/** Что сказать про срок: сколько осталось или когда закончился. */
export function deadline(poll: Timed, now: number): string {
  if (poll.closed) {
    const at = poll.closedAt ?? poll.closesAt;
    return at ? `Завершён ${moment(at)}` : "Завершён";
  }
  return poll.closesAt ? left(poll.closesAt, now).replace(/^./, (c) => c.toUpperCase()) : "Без срока";
}

/** Срок для плашки: коротко и цветом. Меньше суток до конца жёлтая, у опроса без срока её нет. */
export function term(poll: Timed, now: number): { text: string; tone: "gray" | "yellow"; icon: "clock" | "circle-check" } | undefined {
  if (poll.closed) return { text: "Завершён", tone: "gray", icon: "circle-check" };
  if (!poll.closesAt) return undefined;
  return { text: left(poll.closesAt, now).replace(/^остал\S+ /, ""), tone: poll.closesAt - now < DAY ? "yellow" : "gray", icon: "clock" };
}
