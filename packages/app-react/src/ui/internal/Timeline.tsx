import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import { Icon } from "../Icon.js";
import type { IconName } from "../icons.js";
import { Person } from "../Person.js";
import type { Base, Tone } from "./base.js";
import { runReported } from "./busy.js";
import { cx } from "./cx.js";
import { addDays, addMonths, monthOf, monthTitle, today, weekday, WEEKDAYS_SHORT } from "./dates.js";
import { dayNumber, dayProp, dayText, lanes, periodText, spanOf, toneClass, weekStart, type ScheduleTone, type Span } from "./schedule.js";
import { focusVisible, isTouch } from "./touch.js";
import { warnOnce } from "./warn.js";

/** Строка календаря: сотрудник, переговорка, машина. */
export interface CalendarRow {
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
  /** Надпись на полосе, например вид отсутствия. Без неё период: «3–11 декабря». На узкой полосе остаётся значок, а без значка числа дней */
  title?: string;
  /** Что написано на полосе вместо `title`: комментарий, тема брони. `title` тогда остаётся в подсказке и для диктора, а вид на полосе показывает значок. С пустой строкой на полосе один значок */
  text?: string;
  /** Значок перед надписью */
  icon?: IconName;
  /** Цвет. По умолчанию свой у каждой строки */
  tone?: Tone | "purple";
}

/** Сколько дней на шкале: месяц, две недели или одна. */
export type TimelineView = "month" | "2weeks" | "week";

/** Первый и последний день шкалы: по ним загружают полосы. Недели начинаются с понедельника. */
export function timelineRange(date: string, view: TimelineView = "month"): { from: string; to: string } {
  const day = dayProp("calendarRange", "date", date);
  if (view === "month") {
    const from = `${monthOf(day)}-01`;
    return { from, to: addDays(addMonths(from, 1), -1) };
  }
  const from = weekStart(day);
  return { from, to: addDays(from, view === "week" ? 6 : 13) };
}

export interface TimelineProps<E extends TimelineEvent, R extends CalendarRow = CalendarRow> extends Base<HTMLDivElement> {
  /** Название для экранного диктора: «Отпуска отдела» */
  label: string;
  /** День `YYYY-MM-DD`: показан его месяц или недели */
  date: string;
  /** Листают месяцы или недели: загрузите полосы дней `calendarRange(date, view)` */
  onDateChange: (date: string) => unknown;
  /** Что видно. @default "month" */
  view?: TimelineView;
  /** Название столбца с именами для чтения с экрана: «Сотрудник», «Переговорка». На экране угол над именами пустой */
  rowsLabel?: string;
  /** Строки: сотрудники, переговорки, машины */
  rows: readonly R[];
  /** Полосы. Пока `undefined`, строки мигают заготовкой, а без строк видна загрузка */
  events: readonly E[] | undefined;
  /** Нажатие на имя строки: открыть карточку сотрудника или переговорки. С ним имя это кнопка */
  onRowClick?: (row: R) => unknown;
  /** Нажатие на полосу. На телефоне касание рядом с полосой уже 36 пикселей попадает в неё, если у шкалы нет `onDayClick`. Без onEventClick касание полосы показывает её надпись и период под строкой */
  onEventClick?: (event: E) => unknown;
  /** Нажатие на свободный день строки: например, добавить отпуск с этого дня. На телефоне первое касание показывает день, повторное касание того же дня выбирает его */
  onDayClick?: (cell: { row: R; date: string }) => unknown;
  /** Что показать, когда строк нет. @default "Пока ничего нет" */
  empty?: ReactNode;
}

/** Цвета строк по порядку, когда у полосы своего нет: как на картинке отпусков. */
const ROW_TONES: readonly ScheduleTone[] = ["blue", "green", "yellow", "purple", "red"];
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

/** Строки сотрудников или ресурсов по дням месяца или недель с полосами: отпуска, командировки, бронь. Выходные и сегодня отмечены.
 *  Что не поместилось по ширине, прокручивается вбок: имена остаются на месте. */
export function Timeline<E extends TimelineEvent, R extends CalendarRow = CalendarRow>({
  label,
  date,
  onDateChange,
  view = "month",
  rowsLabel,
  rows,
  events,
  onRowClick,
  onEventClick,
  onDayClick,
  empty = "Пока ничего нет",
  className,
  style,
  id,
  ref,
}: TimelineProps<E, R>) {
  const now = today();
  const titleId = useId();
  const { from: first, to: last } = timelineRange(dayProp("Calendar", "date", date), view);
  const days = useMemo(() => {
    const count = dayNumber(last) - dayNumber(first) + 1;
    return Array.from({ length: count }, (_, index) => addDays(first, index));
  }, [first, last]);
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
      const span = spanOf("Calendar", event.title ?? String(event.id), event.start, event.end);
      if (!span || span.to < first || span.from > last) continue;
      if (!known.has(event.row)) {
        warnOnce(`Calendar: полоса ${event.id} стоит в строке ${event.row}, которой нет в rows. Полоса не показана`);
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

  const todayIndex = now >= first && now <= last ? dayNumber(now) - dayNumber(first) : -1;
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

  const byMonth = view === "month";
  const table = useRef<HTMLDivElement>(null);
  const scroller = () => table.current?.querySelector<HTMLElement>(".pui-timeline-scroll");
  const filled = rows.length > 0;
  // Дни не помещаются, и шкала прокручивается вбок. Если сегодня за краем, открывают её со вчерашнего дня
  useLayoutEffect(() => {
    const box = scroller();
    if (!box) return;
    const width = box.querySelector<HTMLElement>(".pui-timeline-track")?.offsetWidth ?? 0;
    const day = width / count;
    // Видно дней без столбца имён: пока сегодня помещается, шкала стоит с начала периода
    const seen = box.clientWidth - (box.scrollWidth - width);
    box.scrollLeft = (todayIndex + 1) * day > seen ? Math.max(0, todayIndex - 1) * day : 0;
  }, [first, count, filled, todayIndex]);
  // День, выбранный стрелками, не уезжает за край
  useEffect(() => {
    if (focus) scroller()?.querySelector(".pui-timeline-ghost[data-focus]")?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [focus]);
  const title = monthTitle(monthOf(byMonth ? first : dayProp("Calendar", "date", date)));
  const live = focus ? `${rows[focus.row]?.name ?? ""}, ${dayText(days[focus.day]!)}` : "";

  const names = new Map(rows.map((row, index) => [row.id, index]));
  const track = (row: R) => {
    const index = names.get(row.id)!;
    const list = bars.get(row.id) ?? [];
    const laneCount = list.reduce((most, bar) => Math.max(most, bar.lane + 1), 1);
    const tone = ROW_TONES[index % ROW_TONES.length];
    const tapped = list.find((bar) => bar.event.id === said);
    return (
      <>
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
          {days.map((day, d) => (
            <i
              key={day}
              className="pui-timeline-cell"
              data-weekend={weekday(day) > 4 || undefined}
              data-today={d === todayIndex || undefined}
              style={{ gridColumn: d + 1 }}
            />
          ))}
          {hover?.row === index && !(focus?.row === index && focus.day === hover.day) && ghost(hover.day, hover.icon, false, hover.touch)}
          {focus?.row === index && ghost(focus.day, focus.icon, true)}
          {!loading &&
            list.map((bar) => {
              const { event, span } = bar;
              const period = periodText(span.from, span.to);
              const text = `${row.name}: ${event.title ? `${event.title}, ` : ""}${period}${event.text ? `. ${event.text}` : ""}`;
              // Без значка пустую полосу не оставляют
              const written = (event.text ?? event.title ?? period) || (event.icon ? "" : period);
              const props = {
                className: cx("pui-timeline-bar", toneClass(event.tone, tone)),
                style: { gridColumn: `${bar.a + 1} / ${bar.b + 2}`, gridRow: bar.lane + 1 },
                "data-clipped": bar.clipped,
                "data-range": bar.b > bar.a || undefined,
                "data-icon": event.icon ? true : undefined,
                title: text,
              };
              // Что влезет, решает ширина полосы: значок и надпись, в узкой значок или числа дней. Всё остальное в подсказке
              const numbers = [...new Set([days[bar.a]!, days[bar.b]!])].map((day) => Number(day.slice(8))).join("–");
              const words = (
                <>
                  {event.icon && <Icon name={event.icon} size={16} />}
                  {written && <span className="pui-timeline-text">{written}</span>}
                  {!event.icon && <span className="pui-timeline-num">{numbers}</span>}
                </>
              );
              return onEventClick ? (
                <button key={event.id} type="button" {...props} aria-label={text} onClick={() => open(event)}>
                  <span className="pui-timeline-label">{words}</span>
                </button>
              ) : (
                <div key={event.id} {...props} onClick={() => pointer.current === "touch" && setSaid(said === event.id ? null : event.id)}>
                  <span className="pui-timeline-label" aria-hidden="true">
                    {words}
                  </span>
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
      </>
    );
  };
  return (
    <div
      ref={ref}
      id={id}
      style={style}
      className={cx("pui-sched", "pui-timeline-root", className)}
      role="group"
      aria-label={label}
      aria-busy={loading || undefined}
      data-view={view}
    >
      <span id={titleId} className="pui-hidden">
        {title}
      </span>
      <div ref={table} className="pui-timeline" style={{ "--pui-timeline-days": count, "--pui-timeline-rows": rows.length || 3 } as CSSProperties}>
        {/* Своя сетка: имена остаются слева, числа дней сверху */}
        <div className="pui-timeline-scroll">
          <div className="pui-timeline-grid" role="table" aria-label={label}>
            <div className="pui-timeline-head" role="row">
              <div className="pui-timeline-corner" role="columnheader">
                <span className="pui-hidden">{rowsLabel ?? "Название"}</span>
              </div>
              <div className="pui-timeline-days" role="columnheader">
                <span className="pui-hidden">{title}</span>
                <div className="pui-timeline-numbers" aria-hidden="true">
                  {days.map((day, index) => (
                    <span key={day} data-weekend={weekday(day) > 4 || undefined} data-today={index === todayIndex || undefined} data-hover={(hover?.touch && hover.day === index) || undefined}>
                      {!byMonth && <small>{WEEKDAYS_SHORT[weekday(day)]} </small>}
                      <b>{Number(day.slice(8))}</b>
                    </span>
                  ))}
                </div>
              </div>
            </div>
            {loading && !filled
              ? [0, 1, 2].map((row) => (
                  <div key={row} className="pui-timeline-row pui-timeline-wait" aria-hidden="true">
                    <div className="pui-timeline-who" />
                    <div className="pui-timeline-days" />
                  </div>
                ))
              : rows.map((row) => (
                  <div key={row.id} className="pui-timeline-row" role="row">
                    <div className="pui-timeline-who" role="rowheader">
                      <Person className="pui-timeline-name" name={row.name} src={row.src} {...(onRowClick && { onClick: () => onRowClick(row) })} />
                    </div>
                    <div className="pui-timeline-days" role="cell">
                      {track(row)}
                    </div>
                  </div>
                ))}
          </div>
          {!loading && !filled && <div className="pui-timeline-none">{empty}</div>}
        </div>
      </div>
      <span className="pui-hidden" aria-live="polite">
        {live}
      </span>
    </div>
  );
}
