import { weekday, WEEKDAYS_SHORT } from "./dates.js";

/** Полоса дней над сеткой, одна у строк по дням и у недели по часам: «Пн 7», выходные бледнее, сегодня чёрным кружком.
 *  `names` убирает день недели там, где на него нет места (месяц строками), `hover` отмечает день под пальцем. */
export function DayStrip({ days, names, today, hover, warn }: { days: readonly string[]; names: boolean; today: string; hover?: number | undefined; warn?: ReadonlySet<string> | undefined }) {
  return (
    <div className="pui-sched-days" aria-hidden="true">
      {days.map((day, index) => (
        <span key={day} data-weekend={weekday(day) > 4 || undefined} data-today={day === today || undefined} data-hover={hover === index || undefined} data-warn={warn?.has(day) || undefined}>
          {names && <small>{WEEKDAYS_SHORT[weekday(day)]} </small>}
          <b>{Number(day.slice(8))}</b>
        </span>
      ))}
    </div>
  );
}
