import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import { Icon } from "./Icon.js";
import { Spinner } from "./Spinner.js";
import type { Base } from "./internal/base.js";
import { runReported } from "./internal/busy.js";
import { cx } from "./internal/cx.js";
import { addDays, today, WEEKDAYS_SHORT } from "./internal/dates.js";
import { ScheduleHead } from "./internal/scheduleHead.js";
import { SchedulePeek } from "./internal/schedulePeek.js";
import {
  DAY,
  dayNumber,
  dayProp,
  lanes,
  minuteIn,
  overlapColumns,
  spanLabel,
  spanOf,
  timeRange,
  timeText,
  toneClass,
  weekdayTitle,
  weekStart,
  weekTitle,
  type CalendarEvent,
  type Span,
} from "./internal/schedule.js";
import { fromMinutes } from "./internal/times.js";
import { focusVisible, isTouch } from "./internal/touch.js";
import { warnOnce } from "./internal/warn.js";

/** Свободное время, которое нажали. */
export interface CalendarSlot {
  /** День `YYYY-MM-DD` */
  date: string;
  /** Время начала `HH:MM` */
  time: string;
}

export interface CalendarWeekProps<E extends CalendarEvent> extends Base<HTMLDivElement> {
  /** Название календаря для экранного диктора: «Переговорка» */
  label: string;
  /** День `YYYY-MM-DD`: показана его неделя, в узком месте только он */
  date: string;
  /** Листают недели или дни. Загрузите события недели `weekStart(date)` */
  onDateChange: (date: string) => unknown;
  /** События. Пока `undefined`, календарь показывает загрузку */
  events: readonly E[] | undefined;
  /** Нажатие на событие. Без него на телефоне и планшете касание события показывает его название целиком и время в панели у события, мышью они видны в подсказке */
  onEventClick?: (event: E) => unknown;
  /** Нажатие на свободное время: например, забронировать с этого времени. На телефоне первое касание показывает время, повторное касание по нему выбирает его */
  onSlotClick?: (slot: CalendarSlot) => unknown;
  /** Рабочие часы: остальные затенены, прокрутка начинается с первого. @default [8, 20] */
  hours?: readonly [number, number];
  /** Шаг свободного времени в минутах. @default 30 */
  step?: 15 | 30 | 60;
  /** Высота прокручиваемой части в пикселях. @default 576 */
  height?: number;
  /** Кнопки справа над календарём */
  actions?: ReactNode;
}

/** Высота часа в пикселях: 0,8 пикселя на минуту. Под пальцем 64, чтобы получасовая бронь была 30 пикселей. */
const HOUR = 48;
const HOUR_TOUCH = 64;
/** Самое короткое событие всё равно не ниже этого, под пальцем не ниже получаса. */
const LOWEST = 20;
const LOWEST_TOUCH = 32;

interface Dated<E> {
  event: E;
  span: Span;
}
interface Piece<E> extends Dated<E> {
  /** Минуты внутри дня */
  from: number;
  to: number;
  cutTop: boolean;
  cutBottom: boolean;
  column: number;
  columns: number;
}

const nowMinute = () => {
  const date = new Date();
  return date.getHours() * 60 + date.getMinutes();
};

function workHours(hours: readonly [number, number]): readonly [number, number] {
  const [start, end] = hours;
  if (Number.isInteger(start) && Number.isInteger(end) && start >= 0 && end <= 24 && start < end) return hours;
  warnOnce(`CalendarWeek: hours принимает два целых часа от 0 до 24, первый меньше второго, а получил [${hours.join(", ")}]. Взяты 8 и 20`);
  return [8, 20];
}

/** Неделя по дням и часам для бронирований и встреч: пересекающиеся события рядом, линия текущего времени, нажатие на свободное время. В узком месте один день. Под пальцем час выше, 64 пикселя вместо 48, и событие не ниже получаса. */
export function CalendarWeek<E extends CalendarEvent>({
  label,
  date: given,
  onDateChange,
  events,
  onEventClick,
  onSlotClick,
  hours = [8, 20],
  step = 30,
  height = 576,
  actions,
  className,
  style,
  id,
  ref,
}: CalendarWeekProps<E>) {
  const date = dayProp("CalendarWeek", "date", given);
  const now = today();
  const first = weekStart(date);
  const days = useMemo(() => Array.from({ length: 7 }, (_, index) => addDays(first, index)), [first]);
  const [workStart, workEnd] = workHours(hours);
  const slotStep = step === 15 || step === 60 ? step : 30;
  const titleId = useId();
  const body = useRef<HTMLDivElement>(null);
  const focusing = useRef(false);
  const scrolledFor = useRef("");
  const [hover, setHover] = useState<{ day: string; minute: number; touch?: boolean } | null>(null);
  // Чем нажали колонку: палец сначала показывает время, а выбирает повторным касанием
  const pointer = useRef("mouse");
  const [slot, setSlot] = useState(workStart * 60);
  const [focused, setFocused] = useState(false);
  const [minuteNow, setMinuteNow] = useState(nowMinute);
  const showsToday = days.includes(now);
  const loading = events === undefined;
  const [touch] = useState(isTouch);
  const hour = touch ? HOUR_TOUCH : HOUR;
  const lowest = touch ? LOWEST_TOUCH : LOWEST;
  // Сначала умножение: места событий в целых пикселях
  const toPx = (minute: number) => (minute * hour) / 60;
  const toMinute = (px: number) => (px * 60) / hour;
  const shortest = toMinute(lowest);

  const dated = useMemo(
    () =>
      (events ?? []).flatMap((event): Dated<E>[] => {
        const span = spanOf("CalendarWeek", event.title, event.start, event.end);
        return span ? [{ event, span }] : [];
      }),
    [events]
  );

  const { allDay, pieces } = useMemo(() => {
    const last = days[6]!;
    const base = dayNumber(first);
    const whole = dated
      .filter(({ span }) => span.allDay && span.to >= first && span.from <= last)
      .map((item) => ({
        ...item,
        a: Math.max(0, dayNumber(item.span.from) - base),
        b: Math.min(6, dayNumber(item.span.to) - base),
        before: item.span.from < first,
        after: item.span.to > last,
      }));
    const laneOf = lanes(whole, (item) => [item.a, item.b], (x, y) => x.event.title.localeCompare(y.event.title, "ru"));
    const byDay = days.map((_, index): Piece<E>[] => {
      const start = (base + index) * DAY;
      const end = start + DAY;
      const cut = dated
        .filter(({ span }) => !span.allDay && span.start < end && span.end > start)
        .map((item) => ({
          ...item,
          from: Math.max(item.span.start, start) - start,
          to: Math.min(item.span.end, end) - start,
          cutTop: item.span.start < start,
          cutBottom: item.span.end > end,
        }));
      // Короткое событие рисуется не ниже 20 пикселей (под пальцем получаса): соседей по рисунку ставим рядом, а не друг на друга
      const columns = overlapColumns(cut.map((item) => ({ start: item.from, end: Math.max(item.to, item.from + shortest) })));
      return cut.map((item, k) => ({ ...item, ...columns[k]! })).sort((x, y) => x.from - y.from || x.column - y.column);
    });
    return { allDay: whole.map((item, index) => ({ ...item, lane: laneOf[index]! })), pieces: byDay };
  }, [dated, days, first, shortest]);

  // Прокрутка к началу рабочего дня или к раннему событию: при открытии, на новой неделе и когда события пришли
  useEffect(() => {
    const key = `${first}|${loading}`;
    if (!body.current || scrolledFor.current === key) return;
    scrolledFor.current = key;
    const starts = pieces.flat().filter((piece) => !piece.cutTop).map((piece) => Math.floor(piece.from / 60) * 60);
    body.current.scrollTop = Math.max(0, (Math.min(workStart * 60, ...starts) * hour) / 60 - 8);
  }, [first, loading, pieces, workStart, hour]);

  useEffect(() => {
    if (!showsToday) return;
    setMinuteNow(nowMinute());
    const timer = setInterval(() => setMinuteNow(nowMinute()), 60_000);
    return () => clearInterval(timer);
  }, [showsToday]);

  useEffect(() => {
    if (!focusing.current) return;
    focusing.current = false;
    body.current?.querySelector<HTMLElement>(`.pui-week-col[data-day="${date}"]`)?.focus();
  }, [date]);

  // Время под фокусом всегда в видимой части
  useEffect(() => {
    const scroller = body.current;
    if (!focused || !scroller) return;
    const top = (slot * hour) / 60;
    const bottom = top + (slotStep * hour) / 60;
    if (top < scroller.scrollTop) scroller.scrollTop = top - 8;
    else if (bottom > scroller.scrollTop + scroller.clientHeight) scroller.scrollTop = bottom - scroller.clientHeight + 8;
  }, [slot, focused, slotStep, hour]);

  const clampSlot = (minute: number) => Math.max(0, Math.min(DAY - slotStep, minute));
  const slotAt = (event: { clientY: number }, column: HTMLElement) =>
    clampSlot(Math.floor(toMinute(event.clientY - column.getBoundingClientRect().top) / slotStep) * slotStep);
  const pick = (day: string, minute: number) => onSlotClick && runReported(() => onSlotClick({ date: day, time: fromMinutes(minute) }));
  const open = (event: E) => onEventClick && runReported(() => onEventClick(event));
  const onEvent = (target: EventTarget) => (target as Element).closest(".pui-week-event");

  const onPointerMove = (event: PointerEvent<HTMLDivElement>, day: string) => {
    // Указатель над панелью события: она в портале, но событие всплывает сюда по дереву React
    if (!onSlotClick || !event.currentTarget.contains(event.target as Node)) return;
    if (onEvent(event.target)) return setHover(null);
    const minute = slotAt(event, event.currentTarget);
    setHover((was) => (was?.day === day && was.minute === minute ? was : { day, minute }));
  };
  const onColumnClick = (event: MouseEvent<HTMLDivElement>, day: string) => {
    if (!onSlotClick || !event.currentTarget.contains(event.target as Node) || onEvent(event.target)) return;
    const minute = slotAt(event, event.currentTarget);
    setSlot(minute);
    if (pointer.current === "touch") {
      // Выбирает касание внутри показанного времени, любое другое переносит его
      const y = event.clientY - event.currentTarget.getBoundingClientRect().top;
      if (hover?.touch && hover.day === day && y >= toPx(hover.minute) && y <= toPx(hover.minute) + Math.max(lowest, toPx(slotStep))) {
        setHover(null);
        pick(day, hover.minute);
      } else setHover({ day, minute, touch: true });
      return;
    }
    pick(day, minute);
  };
  const goDay = (next: string) => {
    focusing.current = true;
    runReported(() => onDateChange(next));
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return;
    // Колонку нажали мышью или пальцем, а потом взялись за клавиатуру: сначала показать, где время
    if (!focused) {
      setFocused(true);
      if (event.key === "Enter" || event.key === " ") return event.preventDefault();
    }
    const moves: Record<string, () => void> = {
      ArrowLeft: () => goDay(addDays(date, -1)),
      ArrowRight: () => goDay(addDays(date, 1)),
      ArrowUp: () => setSlot(clampSlot(slot - slotStep)),
      ArrowDown: () => setSlot(clampSlot(slot + slotStep)),
      PageUp: () => setSlot(clampSlot(slot - 60)),
      PageDown: () => setSlot(clampSlot(slot + 60)),
      Home: () => setSlot(clampSlot(workStart * 60)),
      End: () => setSlot(clampSlot(workEnd * 60 - slotStep)),
      Enter: () => pick(date, slot),
      " ": () => pick(date, slot),
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    move();
  };

  const ghost = (minute: number, keyboard: boolean, tapped = false) => (
    <span
      className="pui-week-ghost"
      data-focus={keyboard || undefined}
      data-touch={tapped || undefined}
      style={{ top: toPx(minute) + 1, height: Math.max(lowest, toPx(slotStep)) - 1 }}
      aria-hidden="true"
    >
      {tapped && <Icon name="plus" size={12} />}
      {timeText(minute)}
    </span>
  );

  const piece = (item: Piece<E>) => {
    const { event, span } = item;
    const top = toPx(item.from) + 1;
    // Сверху событие под линией часа, снизу доходит до следующей линии
    const tall = Math.max(lowest, toPx(item.to - item.from)) - 1;
    const roomy = tall >= 40;
    const range = timeRange(minuteIn(span.start, span.from), minuteIn(span.end, span.to));
    const look = roomy ? (
      <>
        <span className="pui-week-name">{event.title}</span>
        <span className="pui-week-time">{range}</span>
      </>
    ) : (
      <span className="pui-week-line">
        <span className="pui-week-name">{event.title}</span>
        <span className="pui-week-time">{timeText(minuteIn(span.start, span.from))}</span>
      </span>
    );
    const props = {
      className: cx("pui-week-event", toneClass(event.tone), roomy && "pui-week-roomy"),
      style: {
        top,
        height: tall,
        left: `calc((100% - 6px) * ${item.column} / ${item.columns})`,
        width: `calc((100% - 6px) / ${item.columns} - 2px)`,
        "--pui-week-lines": Math.max(1, Math.floor((tall - 4 - (roomy ? 16 : 0)) / 16)),
      } as CSSProperties,
      "data-cut": item.cutTop && item.cutBottom ? "both" : item.cutTop ? "top" : item.cutBottom ? "bottom" : undefined,
    };
    const key = `${event.id}`;
    return onEventClick ? (
      <button key={key} type="button" {...props} aria-label={spanLabel(event.title, span)} onClick={() => open(event)}>
        {look}
      </button>
    ) : touch ? (
      <SchedulePeek key={key} {...props} name={event.title} span={span} tone={event.tone}>
        {look}
      </SchedulePeek>
    ) : (
      <div key={key} {...props} title={spanLabel(event.title, span)}>
        <span aria-hidden="true" className="pui-week-look">
          {look}
        </span>
        <span className="pui-hidden">{spanLabel(event.title, span)}</span>
      </div>
    );
  };

  const laneCount = allDay.reduce((most, item) => Math.max(most, item.lane + 1), 0);
  const live = focused ? `${weekdayTitle(date)}, ${timeText(slot)}` : "";

  return (
    <div
      ref={ref}
      id={id}
      style={style}
      className={cx("pui-sched", "pui-week-root", className)}
      role="group"
      aria-label={label}
      aria-busy={loading || undefined}
    >
      <ScheduleHead
        titleId={titleId}
        title={
          <>
            <span className="pui-week-only-wide">{weekTitle(days[0]!, days[6]!)}</span>
            <span className="pui-week-only-narrow">{weekdayTitle(date)}</span>
          </>
        }
        steps={[
          {
            prev: "Предыдущая неделя",
            next: "Следующая неделя",
            onPrev: () => onDateChange(addDays(date, -7)),
            onNext: () => onDateChange(addDays(date, 7)),
            className: "pui-week-only-wide",
          },
          {
            prev: "Предыдущий день",
            next: "Следующий день",
            onPrev: () => onDateChange(addDays(date, -1)),
            onNext: () => onDateChange(addDays(date, 1)),
            className: "pui-week-only-narrow",
          },
        ]}
        today={!showsToday ? { onClick: () => onDateChange(now) } : date !== now ? { onClick: () => onDateChange(now), className: "pui-week-only-narrow" } : undefined}
        actions={actions}
      />
      <div className="pui-week" style={{ "--pui-week-hour": `${hour}px` } as CSSProperties}>
        <div className="pui-week-days pui-week-only-wide" aria-hidden="true">
          <span />
          {days.map((day, index) => (
            <span key={day} className="pui-week-day" data-today={day === now || undefined} data-weekend={index > 4 || undefined}>
              <span className="pui-week-weekday">{WEEKDAYS_SHORT[index]}</span>
              <span className="pui-week-number">{Number(day.slice(8))}</span>
            </span>
          ))}
        </div>
        <div className="pui-week-strip pui-week-only-narrow" role="group" aria-label="Дни недели">
          {days.map((day, index) => (
            <button
              key={day}
              type="button"
              className="pui-week-pick"
              aria-pressed={day === date}
              aria-label={weekdayTitle(day)}
              data-today={day === now || undefined}
              onClick={() => runReported(() => onDateChange(day))}
            >
              <span className="pui-week-weekday">{WEEKDAYS_SHORT[index]}</span>
              <span className="pui-week-pick-number">{Number(day.slice(8))}</span>
            </button>
          ))}
        </div>
        {laneCount > 0 && (
          // Строка над часами без подписи: «Весь день» не помещается в столбец часов, остаётся именем для диктора
          <div
            className="pui-week-allday"
            role="group"
            aria-label="Весь день"
            data-none={allDay.every((item) => item.span.to < date || item.span.from > date) || undefined}
          >
            <div className="pui-week-bars">
              {allDay.map((item) => {
                const props = {
                  className: cx("pui-week-bar", toneClass(item.event.tone)),
                  style: { "--pui-week-col": `${item.a + 1} / ${item.b + 2}`, "--pui-week-lane": item.lane + 1 } as CSSProperties,
                  "data-off": item.span.to < date || item.span.from > date || undefined,
                  "data-cont": item.before && item.after ? "both" : item.before ? "start" : item.after ? "end" : undefined,
                };
                const text = spanLabel(item.event.title, item.span);
                return onEventClick ? (
                  <button key={item.event.id} type="button" {...props} aria-label={text} onClick={() => open(item.event)}>
                    {item.event.title}
                  </button>
                ) : touch ? (
                  <SchedulePeek key={item.event.id} {...props} name={item.event.title} span={item.span} tone={item.event.tone}>
                    {item.event.title}
                  </SchedulePeek>
                ) : (
                  <div key={item.event.id} {...props} title={text}>
                    <span aria-hidden="true" className="pui-week-look">
                      {item.event.title}
                    </span>
                    <span className="pui-hidden">{text}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
        <div ref={body} className="pui-week-body" style={{ height }}>
          <div className="pui-week-grid">
            <div className="pui-week-hours" aria-hidden="true">
              {Array.from({ length: 23 }, (_, index) => (
                <span key={index} style={{ top: (index + 1) * hour }}>
                  {fromMinutes((index + 1) * 60)}
                </span>
              ))}
            </div>
            {days.map((day, index) => {
              const weekend = index > 4;
              return (
                <div
                  key={day}
                  className={cx("pui-week-col", onSlotClick && "pui-week-free")}
                  role="group"
                  aria-label={weekdayTitle(day)}
                  data-day={day}
                  data-chosen={day === date || undefined}
                  tabIndex={onSlotClick ? (day === date ? 0 : -1) : undefined}
                  onPointerDown={onSlotClick ? (event) => (pointer.current = event.pointerType) : undefined}
                  onPointerMove={onSlotClick ? (event) => event.pointerType !== "touch" && onPointerMove(event, day) : undefined}
                  onPointerLeave={onSlotClick ? (event) => event.pointerType !== "touch" && setHover(null) : undefined}
                  onClick={onSlotClick ? (event) => onColumnClick(event, day) : undefined}
                  onKeyDown={onKeyDown}
                  onFocus={(event) => event.target === event.currentTarget && focusVisible(event.currentTarget) && setFocused(true)}
                  onBlur={(event) => event.target === event.currentTarget && setFocused(false)}
                >
                  {weekend ? (
                    <span className="pui-week-off" style={{ top: 0, bottom: 0 }} />
                  ) : (
                    <>
                      {workStart > 0 && <span className="pui-week-off" style={{ top: 0, height: workStart * hour }} />}
                      {workEnd < 24 && <span className="pui-week-off" style={{ top: workEnd * hour, bottom: 0 }} />}
                    </>
                  )}
                  {hover?.day === day && !(focused && day === date && hover.minute === slot) && ghost(hover.minute, false, hover.touch)}
                  {focused && day === date && ghost(slot, true)}
                  {day === now && <span className="pui-week-now" style={{ top: toPx(minuteNow) }} />}
                  {pieces[index]!.map(piece)}
                </div>
              );
            })}
          </div>
        </div>
        {loading && <Spinner className="pui-sched-spinner" />}
      </div>
      <span className="pui-hidden" aria-live="polite">
        {live}
      </span>
    </div>
  );
}
