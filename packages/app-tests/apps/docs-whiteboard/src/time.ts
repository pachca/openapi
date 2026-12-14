import { useEffect, useState } from "react";
import { count } from "../shared/words";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const date = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long" });

/** Сейчас, обновляется раз в полминуты: по нему считается «5 минут назад». */
export function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

/** Когда доску меняли: «только что», «5 минут назад», «вчера», «12 декабря». */
export function ago(ms: number, now: number): string {
  const passed = Math.max(0, now - ms);
  if (passed < MINUTE) return "только что";
  if (passed < HOUR) return `${count(Math.floor(passed / MINUTE), "минуту", "минуты", "минут")} назад`;
  if (passed < DAY) return `${count(Math.floor(passed / HOUR), "час", "часа", "часов")} назад`;
  if (passed < 2 * DAY) return "вчера";
  return date.format(ms);
}
