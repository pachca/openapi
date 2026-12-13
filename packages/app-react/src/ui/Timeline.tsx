import { useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import { Icon } from "./Icon.js";
import { Person } from "./Person.js";
import { Spinner } from "./Spinner.js";
import type { Base, Tone } from "./internal/base.js";
import { runReported } from "./internal/busy.js";
import { cx } from "./internal/cx.js";
import { addDays, addMonths, monthOf, monthTitle, today, weekday } from "./internal/dates.js";
import { ScheduleHead } from "./internal/scheduleHead.js";
import { dayNumber, dayText, lanes, monthProp, periodText, spanOf, toneClass, type ScheduleTone, type Span } from "./internal/schedule.js";
import { focusVisible, isTouch } from "./internal/touch.js";
import { warnOnce } from "./internal/warn.js";

/** Строка шкалы: сотрудник, переговорка, машина. */
export interface TimelineRow {
  /** Чем строки отличаются: id сотрудника, переговорки */
  id: string | number;
  /** Имя в начале строки */
  name: string;
  /** Адрес фото */
  src?: string | null;
}

/** Полоса на шкале: отпуск, командировка, бронь. */
export interface TimelineEvent {
  /** Чем полосы отличаются */
  id: string | number;
  /** Строка, в которой полоса: `id` строки */
  row: string | number;
  /** Первый день `YYYY-MM-DD` */
  start: string;
  /** Последний день включительно. Без него один день */
  end?: string;
  /** Надпись на полосе. Без неё период: «3–11 декабря» */
  title?: string;
  /** Цвет. По умолчанию свой у каждой строки */
  tone?: Tone | "purple";
}

export interface TimelineProps<E extends TimelineEvent, R extends TimelineRow = TimelineRow> extends Base<HTMLDivElement> {
  /** Название для экранного диктора: «Отпуска отдела» */
  label: string;
  /** Месяц `YYYY-MM` */
  month: string;
  /** Листают месяцы: загрузите полосы нового месяца */
  onMonthChange: (month: string) => unknown;
  /** Строки: сотрудники, переговорки, машины */
  rows: readonly R[];
  /** Полосы. Пока `undefined`, строки мигают заготовкой, а без строк видна загрузка */
  events: readonly E[] | undefined;
  /** Нажатие на полосу. На телефоне касание рядом с полосой уже 36 пикселей попадает в неё, если у шкалы нет `onDayClick`. Без onEventClick касание полосы показывает её надпись и период под строкой */
  onEventClick?: (event: E) => unknown;
  /** Нажатие на свободный день строки: например, добавить отпуск с этого дня. На телефоне первое касание показывает день, повторное касание того же дня выбирает его */
  onDayClick?: (cell: { row: R; date: string }) => unknown;
  /** Кнопки справа над шкалой */
  actions?: ReactNode;
  /** Что показать, когда строк нет. @default "Пока ничего нет" */
  empty?: ReactNode;
}

/** Цвета строк по порядку, когда у полосы своего нет: как на картинке отпусков. */
const ROW_TONES: readonly ScheduleTone[] = ["blue", "green", "yellow", "purple", "red"];
/** Числа над шкалой, которые видны и в узком месте. */
const MARKS = new Set([0, 7, 14, 21, 28]);
/** Полоса уже этого под пальцем ловит касание в такой ширине вокруг своей середины, как самый маленький день календаря под пальцем. */
const REACH = 36;

/** Полоса дорожки рядом с касанием: узкая ловит его в 36 пикселях вокруг середины, из нескольких ближайшая. */
function nearBar(track: HTMLElement, x: number, y: number): HTMLElement | undefined {
  let near: HTMLElement | undefined;
  let best = Infinity;
  for (const bar of track.querySelectorAll<HTMLElement>(".pui-timeline-bar")) {
    const rect = bar.getBoundingClientRect();
    // Плюс пиксель сверху и снизу: зазор 2 между дорожками
    if (y < rect.top - 1 || y > rect.bottom + 1) continue;
    const away = Math.abs(x - (rect.left + rect.width / 2));
    if (away <= Math.max(rect.width, REACH) / 2 && away < best) {
      near = bar;
      best = away;
    }
  }
  return near;
}

interface Bar<E> {
  event: E;
  span: Span;
  a: number;
  b: number;
  lane: number;
  clipped: "start" | "end" | "both" | undefined;
}

/** Строки сотрудников или ресурсов по дням месяца с полосами: отпуска, командировки, бронь. Выходные и сегодня отмечены. */
export function Timeline<E extends TimelineEvent, R extends TimelineRow = TimelineRow>({
  label,
  month: given,
  onMonthChange,
  rows,
  events,
  onEventClick,
  onDayClick,
  actions,
  empty = "Пока ничего нет",
  className,
  style,
  id,
  ref,
}: TimelineProps<E, R>) {
  const month = monthProp("Timeline", given);
  const now = today();
  const titleId = useId();
  const first = `${month}-01`;
  const days = useMemo(() => {
    const count = dayNumber(addMonths(first, 1)) - dayNumber(first);
    return Array.from({ length: count }, (_, index) => addDays(first, index));
  }, [first]);
  const count = days.length;
  const loading = events === undefined;
  const [hover, setHover] = useState<{ row: number; day: number; icon: boolean; touch?: boolean; x?: number } | null>(null);
  // Чем нажали дорожку: палец сначала показывает день, а выбирает повторным касанием
  const pointer = useRef("mouse");
  // Полоса, которую нажали пальцем: её надпись видна под строкой, на узкой шкале полосы без текста
  const [said, setSaid] = useState<E["id"] | null>(null);
  const [focus, setFocus] = useState<{ row: number; day: number; icon: boolean } | null>(null);
  const [touch] = useState(isTouch);

  const bars = useMemo(() => {
    const last = days[days.length - 1]!;
    const base = dayNumber(first);
    const known = new Set(rows.map((row) => row.id));
    const byRow = new Map<string | number, Bar<E>[]>();
    for (const event of events ?? []) {
      const span = spanOf("Timeline", event.title ?? String(event.id), event.start, event.end);
      if (!span || span.to < first || span.from > last) continue;
      if (!known.has(event.row)) {
        warnOnce(`Timeline: полоса ${event.id} стоит в строке ${event.row}, которой нет в rows. Полоса не показана`);
        continue;
      }
      const before = span.from < first;
      const after = span.to > last;
      const bar: Bar<E> = {
        event,
        span,
        a: Math.max(0, dayNumber(span.from) - base),
        b: Math.min(days.length - 1, dayNumber(span.to) - base),
        lane: 0,
        clipped: before && after ? "both" : before ? "start" : after ? "end" : undefined,
      };
      byRow.set(event.row, [...(byRow.get(event.row) ?? []), bar]);
    }
    for (const list of byRow.values()) {
      lanes(list, (bar) => [bar.a, bar.b]).forEach((lane, index) => (list[index]!.lane = lane));
      // Таб идёт по полосам строки слева направо
      list.sort((x, y) => x.a - y.a || x.lane - y.lane);
    }
    return byRow;
  }, [events, rows, days, first]);

  const todayIndex = monthOf(now) === month ? dayNumber(now) - dayNumber(first) : -1;
  const dayAt = (event: { clientX: number }, track: HTMLElement) => {
    const rect = track.getBoundingClientRect();
    const day = Math.floor(((event.clientX - rect.left) / Math.max(1, rect.width)) * count);
    return { day: Math.max(0, Math.min(count - 1, day)), icon: rect.width / count >= 16 };
  };
  const onBar = (target: EventTarget) => (target as Element).closest(".pui-timeline-bar");
  const pick = (row: R, day: number) => onDayClick && runReported(() => onDayClick({ row, date: days[day]! }));
  const open = (event: E) => onEventClick && runReported(() => onEventClick(event));

  const onPointerMove = (event: PointerEvent<HTMLDivElement>, row: number) => {
    if (!onDayClick) return;
    if (onBar(event.target)) return setHover(null);
    const at = dayAt(event, event.currentTarget);
    setHover((was) => (was?.row === row && was.day === at.day && was.icon === at.icon ? was : { row, ...at }));
  };
  const onTrackClick = (event: MouseEvent<HTMLDivElement>, row: R, index: number) => {
    if (!event.currentTarget.contains(event.target as Node) || onBar(event.target)) return;
    // С onDayClick касание рядом с узкой полосой отмечает день, а не открывает её: иначе свободные дни возле короткой полосы
    // (в узком месте день меньше 10 пикселей) пальцем было бы не выбрать. Промах безвреден: первое касание только отмечает день,
    // выбирает его второе, и отмеченный день видно, а полоса открывается касанием по ней
    if (!onDayClick) {
      // Палец промахнулся мимо узкой полосы: касание рядом с ней попадает в неё. Нажатие всплывёт обратно и остановится на onBar
      if (pointer.current === "touch") nearBar(event.currentTarget, event.clientX, event.clientY)?.click();
      return;
    }
    const at = dayAt(event, event.currentTarget);
    if (focus?.row === index) setFocus({ row: index, ...at });
    if (pointer.current === "touch") {
      // День шириной в несколько пикселей: выбирает касание того же дня или в том же месте, любое другое переносит отметку
      if (hover?.row === index && hover.touch && (hover.day === at.day || Math.abs(event.clientX - (hover.x ?? -99)) <= 6)) {
        setHover(null);
        pick(row, hover.day);
      } else setHover({ row: index, ...at, touch: true, x: event.clientX });
      return;
    }
    pick(row, at.day);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>, row: R, index: number) => {
    if (event.target !== event.currentTarget) return;
    // Дорожку нажали мышью или пальцем, а потом взялись за клавиатуру: отсчёт от сегодня
    const at = focus ?? { row: index, day: Math.max(0, todayIndex), icon: event.currentTarget.getBoundingClientRect().width / count >= 16 };
    const moves: Record<string, () => number> = {
      ArrowLeft: () => at.day - 1,
      ArrowRight: () => at.day + 1,
      Home: () => 0,
      End: () => count - 1,
    };
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (focus) pick(row, focus.day);
      else setFocus(at);
      return;
    }
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    setFocus({ ...at, row: index, day: Math.max(0, Math.min(count - 1, move())) });
  };

  const ghost = (day: number, icon: boolean, keyboard: boolean, touch = false) => (
    <span className="pui-timeline-ghost" data-focus={keyboard || undefined} data-touch={touch || undefined} style={{ gridColumn: day + 1 }} aria-hidden="true">
      {icon && <Icon name="plus" size={16} />}
    </span>
  );

  const shift = (months: number) => onMonthChange(monthOf(addMonths(first, months)));
  const live = focus ? `${rows[focus.row]?.name ?? ""}, ${dayText(days[focus.day]!)}` : "";

  return (
    <div
      ref={ref}
      id={id}
      style={style}
      className={cx("pui-sched", "pui-timeline-root", className)}
      role="group"
      aria-label={label}
      aria-busy={loading || undefined}
    >
      <ScheduleHead
        titleId={titleId}
        title={monthTitle(month)}
        steps={[{ prev: "Предыдущий месяц", next: "Следующий месяц", onPrev: () => shift(-1), onNext: () => shift(1) }]}
        today={todayIndex < 0 ? { onClick: () => onMonthChange(monthOf(now)) } : undefined}
        actions={actions}
      />
      <div className="pui-timeline" style={{ "--pui-timeline-days": count } as CSSProperties}>
        {rows.length === 0 ? (
          <div className="pui-timeline-empty">{loading ? <Spinner /> : empty}</div>
        ) : (
          <>
            <div className="pui-timeline-days" aria-hidden="true">
              <span className="pui-timeline-corner" />
              <div className="pui-timeline-numbers">
                {days.map((day, index) => (
                  <span
                    key={day}
                    data-weekend={weekday(day) > 4 || undefined}
                    data-today={index === todayIndex || undefined}
                    data-mark={
                      ((index === todayIndex || (MARKS.has(index) && (todayIndex < 0 || Math.abs(index - todayIndex) > 2))) &&
                        !(hover?.touch && index !== hover.day && Math.abs(index - hover.day) <= 2)) ||
                      undefined
                    }
                    data-hover={(hover?.touch && hover.day === index) || undefined}
                  >
                    {index + 1}
                  </span>
                ))}
              </div>
            </div>
            {rows.map((row, index) => {
              const list = bars.get(row.id) ?? [];
              const laneCount = list.reduce((most, bar) => Math.max(most, bar.lane + 1), 1);
              const tone = ROW_TONES[index % ROW_TONES.length];
              const tapped = list.find((bar) => bar.event.id === said);
              return (
                <div key={row.id} className="pui-timeline-row">
                  <Person className="pui-timeline-name" name={row.name} src={row.src} />
                  <div
                    className={cx("pui-timeline-track", loading && "pui-timeline-wait", onDayClick && "pui-timeline-free")}
                    style={{ "--pui-timeline-lanes": laneCount } as CSSProperties}
                    role="group"
                    aria-label={row.name}
                    tabIndex={onDayClick ? 0 : undefined}
                    onPointerDown={(event) => (pointer.current = event.pointerType)}
                    onPointerMove={onDayClick ? (event) => event.pointerType !== "touch" && onPointerMove(event, index) : undefined}
                    onPointerLeave={onDayClick ? (event) => event.pointerType !== "touch" && setHover(null) : undefined}
                    onClick={onDayClick || touch ? (event) => onTrackClick(event, row, index) : undefined}
                    onKeyDown={(event) => onKeyDown(event, row, index)}
                    onFocus={(event) => {
                      if (event.target !== event.currentTarget || !onDayClick || !focusVisible(event.currentTarget)) return;
                      const rect = event.currentTarget.getBoundingClientRect();
                      setFocus({ row: index, day: Math.max(0, todayIndex), icon: rect.width / count >= 16 });
                    }}
                    onBlur={(event) => event.target === event.currentTarget && setFocus(null)}
                  >
                    {days.map((day, d) =>
                      weekday(day) > 4 || d === todayIndex ? (
                        <i
                          key={day}
                          className="pui-timeline-cell"
                          data-weekend={weekday(day) > 4 || undefined}
                          data-today={d === todayIndex || undefined}
                          style={{ gridColumn: d + 1 }}
                        />
                      ) : null
                    )}
                    {hover?.row === index && !(focus?.row === index && focus.day === hover.day) && ghost(hover.day, hover.icon, false, hover.touch)}
                    {focus?.row === index && ghost(focus.day, focus.icon, true)}
                    {!loading &&
                      list.map((bar) => {
                        const { event, span } = bar;
                        const period = periodText(span.from, span.to);
                        const text = `${row.name}: ${event.title ? `${event.title}, ` : ""}${period}`;
                        const short = bar.b - bar.a < 3;
                        const props = {
                          className: cx("pui-timeline-bar", toneClass(event.tone, tone), short && "pui-timeline-short"),
                          style: { gridColumn: `${bar.a + 1} / ${bar.b + 2}`, gridRow: bar.lane + 1 },
                          "data-clipped": bar.clipped,
                          title: short ? text : undefined,
                        };
                        const words = event.title ?? period;
                        return onEventClick ? (
                          <button key={event.id} type="button" {...props} aria-label={text} onClick={() => open(event)}>
                            <span>{words}</span>
                          </button>
                        ) : (
                          <div key={event.id} {...props} onClick={() => pointer.current === "touch" && setSaid(said === event.id ? null : event.id)}>
                            <span aria-hidden="true">{words}</span>
                            <span className="pui-hidden">{text}</span>
                          </div>
                        );
                      })}
                  </div>
                  {tapped && (
                    <p className="pui-timeline-said" aria-hidden="true">
                      {tapped.event.title ? `${tapped.event.title}, ` : ""}
                      {periodText(tapped.span.from, tapped.span.to)}
                    </p>
                  )}
                </div>
              );
            })}
          </>
        )}
      </div>
      <span className="pui-hidden" aria-live="polite">
        {live}
      </span>
    </div>
  );
}
