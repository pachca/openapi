import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Icon } from "../Icon.js";
import type { IconName } from "../icons.js";
import { addDays, addMonths, clamp, isDate, longDate, monthOf, monthTitle, today, WEEKDAYS, WEEKDAYS_SHORT, weekday, weeksOf, within } from "./dates.js";

interface CalendarProps {
  value: string;
  min?: string | undefined;
  max?: string | undefined;
  /** Отрезок, который подсветить вместе с выбранной датой */
  range?: { from: string; to: string } | undefined;
  /** Забрать фокус на день, где стоит курсор */
  focused: boolean;
  /** Стрелки на год по краям месяца, как withYearControl у DatePicker веба */
  years?: boolean | undefined;
  onSelect: (date: string) => void;
}

/** Месяц с днями: стрелки, Home и End, PageUp и PageDown, с Shift на год. */
export function Calendar({ value, min, max, range, focused, years = true, onSelect }: CalendarProps) {
  const start = () => clamp(isDate(value) ? value : today(), min, max);
  const [cursor, setCursor] = useState(start);
  const [month, setMonth] = useState(() => monthOf(cursor));
  const [shownValue, setShownValue] = useState(value);
  const title = useId();
  const grid = useRef<HTMLDivElement>(null);
  const move = useRef(false);

  // Дату набрали руками или её поменяло приложение: календарь открывается на ней
  if (shownValue !== value) {
    setShownValue(value);
    if (isDate(value)) {
      setCursor(clamp(value, min, max));
      setMonth(monthOf(clamp(value, min, max)));
    }
  }

  const focusCursor = () => grid.current?.querySelector<HTMLElement>('[tabindex="0"]')?.focus();
  useEffect(() => {
    if (focused) focusCursor();
  }, [focused]);
  useEffect(() => {
    if (move.current) focusCursor();
    move.current = false;
  }, [cursor, month]);

  const go = (date: string) => {
    const next = clamp(date, min, max);
    move.current = true;
    setCursor(next);
    setMonth(monthOf(next));
  };
  const show = (months: number) => {
    const next = clamp(addMonths(cursor, months), min, max);
    setCursor(next);
    setMonth(monthOf(next));
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const steps: Record<string, () => string> = {
      ArrowLeft: () => addDays(cursor, -1),
      ArrowRight: () => addDays(cursor, 1),
      ArrowUp: () => addDays(cursor, -7),
      ArrowDown: () => addDays(cursor, 7),
      Home: () => addDays(cursor, -weekday(cursor)),
      End: () => addDays(cursor, 6 - weekday(cursor)),
      PageUp: () => addMonths(cursor, event.shiftKey ? -12 : -1),
      PageDown: () => addMonths(cursor, event.shiftKey ? 12 : 1),
    };
    const step = steps[event.key];
    if (!step) return;
    event.preventDefault();
    go(step());
  };

  const now = today();
  const atMin = !!min && month <= monthOf(min);
  const atMax = !!max && month >= monthOf(max);
  const arrow = (icon: IconName, label: string, months: number) => (
    <button type="button" className="pui-calendar-arrow" aria-label={label} disabled={months < 0 ? atMin : atMax} onClick={() => show(months)}>
      <Icon name={icon} size={20} />
    </button>
  );

  return (
    <div className="pui-calendar">
      <div className="pui-calendar-head">
        {years && arrow("chevrons-left", "Предыдущий год", -12)}
        {arrow("chevron-left", "Предыдущий месяц", -1)}
        <span id={title} className="pui-calendar-title" aria-live="polite">
          {monthTitle(month)}
        </span>
        {arrow("chevron-right", "Следующий месяц", 1)}
        {years && arrow("chevrons-right", "Следующий год", 12)}
      </div>
      <div ref={grid} role="grid" aria-labelledby={title} onKeyDown={onKeyDown}>
        <div role="row" className="pui-calendar-weekdays">
          {WEEKDAYS_SHORT.map((name, i) => (
            <span key={name} role="columnheader" aria-label={WEEKDAYS[i]}>
              {name}
            </span>
          ))}
        </div>
        {weeksOf(month).map((week) => (
          <div key={week[0]} role="row" className="pui-calendar-week">
            {week.map((date) => {
              const selected = date === value || (!!range && (date === range.from || date === range.to));
              const between = !!range && date > range.from && date < range.to;
              return (
                <span
                  key={date}
                  role="gridcell"
                  className="pui-calendar-cell"
                  aria-selected={selected}
                  data-today={date === now || undefined}
                  data-between={between || undefined}
                  data-outside={monthOf(date) !== month || undefined}
                >
                  <button
                    type="button"
                    className="pui-calendar-day"
                    tabIndex={date === cursor ? 0 : -1}
                    aria-label={longDate(date)}
                    aria-current={date === now ? "date" : undefined}
                    disabled={!within(date, min, max)}
                    onClick={() => onSelect(date)}
                  >
                    {Number(date.slice(8))}
                  </button>
                </span>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
