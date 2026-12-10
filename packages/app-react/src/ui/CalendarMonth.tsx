import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import { Popover } from "./Popover.js";
import { Spinner } from "./Spinner.js";
import type { Base } from "./internal/base.js";
import { runReported } from "./internal/busy.js";
import { cx } from "./internal/cx.js";
import { addDays, addMonths, longDate, monthOf, monthTitle, today, weekday, WEEKDAYS, WEEKDAYS_SHORT, weeksOf } from "./internal/dates.js";
import { plural } from "./internal/plural.js";
import { ScheduleHead } from "./internal/scheduleHead.js";
import { SchedulePeek } from "./internal/schedulePeek.js";
import { isTouch } from "./internal/touch.js";
import {
  agendaDay,
  dayNumber,
  lanes,
  minuteIn,
  monthProp,
  shortDay,
  spanLabel,
  spanMeta,
  spanOf,
  timeText,
  toneClass,
  weekdayTitle,
  type CalendarEvent,
  type Span,
} from "./internal/schedule.js";

export interface CalendarMonthProps<E extends CalendarEvent> extends Base<HTMLDivElement> {
  /** Название календаря для экранного диктора: «Отпуска» */
  label: string;
  /** Месяц `YYYY-MM` */
  month: string;
  /** Листают месяцы: загрузите события нового месяца */
  onMonthChange: (month: string) => unknown;
  /** События. Пока `undefined`, календарь показывает загрузку */
  events: readonly E[] | undefined;
  /** Нажатие на событие. Без него на телефоне и планшете касание события показывает его название целиком и время в панели у события, мышью они видны в подсказке */
  onEventClick?: (event: E) => unknown;
  /** Нажатие на день: например, создать событие на эту дату. В узком месте и на телефоне день выбирают в маленьком месяце над списком */
  onDayClick?: (date: string) => unknown;
  /** Кнопки справа над календарём */
  actions?: ReactNode;
}

/** Сколько строк событий видно в дне. Если событий больше, последняя строка становится «ещё N». */
const LANES = 3;

interface Dated<E> {
  event: E;
  span: Span;
  /** Полоса: на весь день или на несколько дней */
  bar: boolean;
}
interface Placed<E> extends Dated<E> {
  /** Столбцы недели, 0…6 */
  a: number;
  b: number;
  lane: number;
  shown: boolean;
  cont: "start" | "end" | "both" | undefined;
}

/** Внутри дня: многодневные первыми, длинные выше, потом на весь день, потом по времени. */
const inDay = <E extends CalendarEvent>(x: Dated<E>, y: Dated<E>) =>
  Number(y.bar) - Number(x.bar) ||
  dayNumber(y.span.to) - dayNumber(y.span.from) - (dayNumber(x.span.to) - dayNumber(x.span.from)) ||
  Number(y.span.allDay) - Number(x.span.allDay) ||
  x.span.start - y.span.start ||
  x.event.title.localeCompare(y.event.title, "ru");

function placeWeek<E extends CalendarEvent>(week: readonly string[], dated: readonly Dated<E>[]) {
  const first = week[0]!;
  const last = week[6]!;
  const base = dayNumber(first);
  const items: Placed<E>[] = dated
    .filter(({ span }) => span.to >= first && span.from <= last)
    .map((item) => {
      const before = item.span.from < first;
      const after = item.span.to > last;
      return {
        ...item,
        a: Math.max(0, dayNumber(item.span.from) - base),
        b: Math.min(6, dayNumber(item.span.to) - base),
        lane: 0,
        shown: true,
        cont: before && after ? "both" : before ? "start" : after ? "end" : undefined,
      };
    });
  lanes(items, (item) => [item.a, item.b], inDay).forEach((lane, index) => (items[index]!.lane = lane));
  // День, где событий больше, чем строк: его третья строка уходит под «ещё N», и полоса на ней тоже
  const crowded = week.map((_, column) => items.some((item) => item.lane >= LANES && item.a <= column && column <= item.b));
  for (const item of items) item.shown = item.lane < LANES - 1 || (item.lane === LANES - 1 && !crowded.slice(item.a, item.b + 1).some(Boolean));
  const days = week.map((_, column) => items.filter((item) => item.a <= column && column <= item.b).sort((x, y) => x.lane - y.lane));
  return { items, days };
}

/** Месяц сеткой с событиями: понедельник первым, сегодня в обводке, лишнее под «ещё N». В узком месте превращается в список по дням, с `onDayClick` над списком маленький месяц для выбора дня. */
export function CalendarMonth<E extends CalendarEvent>({
  label,
  month: given,
  onMonthChange,
  events,
  onEventClick,
  onDayClick,
  actions,
  className,
  style,
  id,
  ref,
}: CalendarMonthProps<E>) {
  const month = monthProp("CalendarMonth", given);
  const now = today();
  const titleId = useId();
  const grid = useRef<HTMLDivElement>(null);
  const focusing = useRef(false);
  // Сетка, где листают стрелками: большая или маленький месяц узкого места
  const keysIn = useRef<HTMLElement | null>(null);
  const [cursor, setCursor] = useState(now);
  const [touch] = useState(isTouch);
  const active = monthOf(cursor) === month ? cursor : monthOf(now) === month ? now : `${month}-01`;

  const dated = useMemo(
    () =>
      (events ?? []).flatMap((event): Dated<E>[] => {
        const span = spanOf("CalendarMonth", event.title, event.start, event.end);
        return span ? [{ event, span, bar: span.allDay || span.from !== span.to }] : [];
      }),
    [events]
  );
  const weeks = useMemo(() => weeksOf(month).filter((week) => week.some((day) => monthOf(day) === month)), [month]);
  const placed = useMemo(() => weeks.map((week) => placeWeek(week, dated)), [weeks, dated]);

  useEffect(() => {
    if (!focusing.current) return;
    focusing.current = false;
    (keysIn.current ?? grid.current)?.querySelector<HTMLElement>(`[data-date="${active}"]`)?.focus();
  }, [active, month]);

  const go = (next: string) => {
    setCursor(next);
    focusing.current = true;
    if (monthOf(next) !== month) runReported(() => onMonthChange(monthOf(next)));
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    if (!event.currentTarget.contains(target) || !(target.classList.contains("pui-month-day") || target.classList.contains("pui-month-mini-day"))) return;
    const moves: Record<string, () => string> = {
      ArrowLeft: () => addDays(active, -1),
      ArrowRight: () => addDays(active, 1),
      ArrowUp: () => addDays(active, -7),
      ArrowDown: () => addDays(active, 7),
      Home: () => addDays(active, -weekday(active)),
      End: () => addDays(active, 6 - weekday(active)),
      PageUp: () => addMonths(active, -1),
      PageDown: () => addMonths(active, 1),
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    keysIn.current = event.currentTarget;
    go(move());
  };
  const onCellClick = (event: MouseEvent<HTMLDivElement>, day: string) => {
    const target = event.target as Element;
    // Нажатие в окне «ещё N» всплывает сюда через портал: это не нажатие на день
    if (!onDayClick || !event.currentTarget.contains(target) || target.closest(".pui-month-event, .pui-month-more, .pui-month-day")) return;
    setCursor(day);
    runReported(() => onDayClick(day));
  };

  const open = (event: E) => onEventClick && runReported(() => onEventClick(event));
  const loading = events === undefined;
  const shift = (months: number) => onMonthChange(monthOf(addMonths(`${month}-01`, months)));

  const chip = (item: Placed<E>, tabbable: boolean) => {
    const { event, span } = item;
    const text = spanLabel(event.title, span);
    const look = (
      <>
        {!item.bar && <span className="pui-month-dot" />}
        {!item.bar && <span className="pui-month-time">{timeText(minuteIn(span.start, span.from))}</span>}
        <span className="pui-month-name">{event.title}</span>
      </>
    );
    const props = {
      className: cx("pui-month-event", item.bar ? "pui-month-bar" : "pui-month-timed", toneClass(event.tone)),
      style: { "--pui-month-col": item.a, "--pui-month-span": item.b - item.a + 1, "--pui-month-lane": item.lane } as CSSProperties,
      "data-cont": item.cont,
    };
    return onEventClick ? (
      <button key={event.id} type="button" {...props} tabIndex={tabbable ? 0 : -1} aria-label={text} onClick={() => open(event)}>
        {look}
      </button>
    ) : touch ? (
      <SchedulePeek key={event.id} {...props} tabIndex={tabbable ? 0 : -1} name={event.title} span={span} tone={event.tone}>
        {look}
      </SchedulePeek>
    ) : (
      <div key={event.id} {...props} title={text}>
        <span aria-hidden="true" className="pui-month-look">
          {look}
        </span>
        <span className="pui-hidden">{text}</span>
      </div>
    );
  };

  const more = (day: string, column: number, list: readonly Placed<E>[], hidden: number) => (
    <Popover
      key="more"
      width={280}
      title={weekdayTitle(day)}
      trigger={
        <button
          type="button"
          className="pui-month-more"
          style={{ "--pui-month-col": column, "--pui-month-lane": LANES - 1 } as CSSProperties}
          tabIndex={day === active ? 0 : -1}
          aria-label={`${weekdayTitle(day)}: ещё ${plural(hidden, "событие", "события", "событий")}`}
        >
          ещё {hidden}
        </button>
      }
    >
      {(close) => (
        <div className="pui-month-list">
          {list.map(({ event, span, bar }) => {
            const look = (
              <>
                <span className={cx("pui-month-swatch", bar && "pui-month-swatch-bar", toneClass(event.tone))} />
                {!bar && <span className="pui-month-list-time">{timeText(minuteIn(span.start, span.from))}</span>}
                <span className="pui-month-list-name">{event.title}</span>
              </>
            );
            return onEventClick ? (
              <button
                key={event.id}
                type="button"
                className="pui-month-list-row"
                aria-label={spanLabel(event.title, span)}
                onClick={() => {
                  close();
                  open(event);
                }}
              >
                {look}
              </button>
            ) : (
              <div key={event.id} className="pui-month-list-row">
                <span aria-hidden="true" className="pui-month-look">
                  {look}
                </span>
                <span className="pui-hidden">{spanLabel(event.title, span)}</span>
              </div>
            );
          })}
        </div>
      )}
    </Popover>
  );

  // Список по дням для узкого места: событие стоит в первый свой день внутри месяца
  const agenda = useMemo(() => {
    const start = `${month}-01`;
    const end = addDays(addMonths(start, 1), -1);
    const days = new Map<string, Dated<E>[]>();
    for (const item of dated) {
      if (item.span.to < start || item.span.from > end) continue;
      const day = item.span.from < start ? start : item.span.from;
      days.set(day, [...(days.get(day) ?? []), item]);
    }
    return [...days].sort(([x], [y]) => x.localeCompare(y)).map(([day, list]) => [day, list.sort(inDay)] as const);
  }, [dated, month]);

  return (
    <div
      ref={ref}
      id={id}
      style={style}
      className={cx("pui-sched", "pui-month-root", className)}
      role="group"
      aria-label={label}
      aria-busy={loading || undefined}
    >
      <ScheduleHead
        titleId={titleId}
        title={monthTitle(month)}
        steps={[{ prev: "Предыдущий месяц", next: "Следующий месяц", onPrev: () => shift(-1), onNext: () => shift(1) }]}
        today={monthOf(now) === month ? undefined : { onClick: () => onMonthChange(monthOf(now)) }}
        actions={actions}
      />
      <div ref={grid} className="pui-month" role="grid" aria-labelledby={titleId} onKeyDown={onKeyDown}>
        <div className="pui-month-weekdays" role="row">
          {WEEKDAYS_SHORT.map((name, index) => (
            <span key={name} role="columnheader" aria-label={WEEKDAYS[index]}>
              {name}
            </span>
          ))}
        </div>
        {weeks.map((week, row) => {
          const { items, days } = placed[row]!;
          return (
            <div key={week[0]} className="pui-month-week" role="row">
              {week.map((day, column) => {
                const list = days[column]!;
                const hidden = list.filter((item) => !item.shown).length;
                const number = Number(day.slice(8));
                const dayProps = {
                  className: "pui-month-day",
                  "data-date": day,
                  tabIndex: day === active ? 0 : -1,
                  "aria-label": `${longDate(day)}${list.length ? `, ${plural(list.length, "событие", "события", "событий")}` : ""}`,
                  "aria-current": day === now ? ("date" as const) : undefined,
                  children: number === 1 ? shortDay(day) : number,
                };
                return (
                  <div
                    key={day}
                    role="gridcell"
                    className={cx("pui-month-cell", onDayClick && "pui-month-clickable")}
                    data-weekend={column > 4 || undefined}
                    data-outside={monthOf(day) !== month || undefined}
                    onClick={onDayClick ? (event) => onCellClick(event, day) : undefined}
                  >
                    {onDayClick ? (
                      <button
                        type="button"
                        {...dayProps}
                        onClick={() => {
                          setCursor(day);
                          runReported(() => onDayClick(day));
                        }}
                      />
                    ) : (
                      <span {...dayProps} />
                    )}
                    {items.filter((item) => item.a === column && item.shown).map((item) => chip(item, day === active))}
                    {hidden > 0 && more(day, column, list, hidden)}
                  </div>
                );
              })}
            </div>
          );
        })}
        {loading && <Spinner className="pui-sched-spinner" />}
      </div>
      <div className="pui-month-agenda">
        {onDayClick && (
          <div className="pui-month-mini" role="grid" aria-labelledby={titleId} onKeyDown={onKeyDown}>
            <div className="pui-month-mini-row" role="row">
              {WEEKDAYS_SHORT.map((name, index) => (
                <span key={name} role="columnheader" aria-label={WEEKDAYS[index]}>
                  {name}
                </span>
              ))}
            </div>
            {weeks.map((week, row) => (
              <div key={week[0]} className="pui-month-mini-row" role="row">
                {week.map((day, column) => {
                  const count = placed[row]!.days[column]!.length;
                  return (
                    <span key={day} role="gridcell">
                      <button
                        type="button"
                        className="pui-month-mini-day"
                        data-date={day}
                        tabIndex={day === active ? 0 : -1}
                        data-outside={monthOf(day) !== month || undefined}
                        aria-current={day === now ? "date" : undefined}
                        aria-label={`${longDate(day)}${count ? `, ${plural(count, "событие", "события", "событий")}` : ""}`}
                        onClick={() => {
                          setCursor(day);
                          runReported(() => onDayClick(day));
                        }}
                      >
                        {Number(day.slice(8))}
                        {count > 0 && <i className="pui-month-mini-dot" aria-hidden="true" />}
                      </button>
                    </span>
                  );
                })}
              </div>
            ))}
          </div>
        )}
        {agenda.map(([day, list]) => {
          const heading = agendaDay(day);
          return (
            <section key={day} className="pui-month-group">
              <h3 className="pui-month-group-title">
                {heading.label} <span className="pui-month-group-date">{heading.date}</span>
              </h3>
              {list.map(({ event, span }) => {
                const look = (
                  <>
                    <span className={cx("pui-month-mark", toneClass(event.tone))} />
                    <span className="pui-month-item-text">
                      <span className="pui-month-item-title">{event.title}</span>
                      <span className="pui-month-item-meta">{spanMeta(span)}</span>
                    </span>
                  </>
                );
                return onEventClick ? (
                  <button key={event.id} type="button" className="pui-month-item" onClick={() => open(event)}>
                    {look}
                  </button>
                ) : (
                  <div key={event.id} className="pui-month-item">
                    {look}
                  </div>
                );
              })}
            </section>
          );
        })}
        {!loading && agenda.length === 0 && <p className="pui-month-none">В этом месяце ничего нет</p>}
        {loading && <Spinner className="pui-sched-spinner" />}
      </div>
    </div>
  );
}
