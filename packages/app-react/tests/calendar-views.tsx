// Сетки `Calendar` по отдельности: тесты месяца, недели по часам и строк по дням ходят через сам компонент.
import { Calendar, type CalendarEvent, type CalendarProps } from "../src/ui/Calendar.tsx";
import type { CalendarRow } from "../src/ui/internal/Timeline.tsx";

type Own = "date" | "onDateChange" | "view" | "rows" | "onDayClick";

export type MonthProps<E extends CalendarEvent> = Omit<CalendarProps<E>, Own> & {
  month: string;
  onMonthChange: (month: string) => unknown;
  onDayClick?: (date: string) => unknown;
};

export function CalendarMonth<E extends CalendarEvent>({ month, onMonthChange, onDayClick, ...props }: MonthProps<E>) {
  return (
    <Calendar<E>
      {...props}
      view="month"
      date={`${month}-01`}
      onDateChange={(next) => onMonthChange(next.slice(0, 7))}
      {...(onDayClick && { onDayClick: (cell: { date: string }) => onDayClick(cell.date) })}
    />
  );
}

export type WeekProps<E extends CalendarEvent> = Omit<CalendarProps<E>, "view" | "rows">;

export function CalendarWeek<E extends CalendarEvent>(props: WeekProps<E>) {
  return <Calendar<E> {...props} view="week" />;
}

export type LineProps<E extends CalendarEvent, R extends CalendarRow = CalendarRow> = CalendarProps<E, R> & { rows: readonly R[] };

export function Timeline<E extends CalendarEvent, R extends CalendarRow = CalendarRow>({ view = "month", ...props }: LineProps<E, R>) {
  return <Calendar<E, R> {...props} view={view} />;
}
