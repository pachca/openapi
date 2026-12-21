import { useId, useState, type ReactNode } from "react";
import { Button } from "./Button.js";
import { ButtonGroup } from "./ButtonGroup.js";
import { CalendarMonth } from "./internal/CalendarMonth.js";
import { CalendarWeek, type CalendarSlot } from "./internal/CalendarWeek.js";
import { Menu } from "./Menu.js";
import { Timeline, timelineRange, type CalendarRow } from "./internal/Timeline.js";
import type { IconName } from "./icons.js";
import type { Base } from "./internal/base.js";
import { runReported } from "./internal/busy.js";
import { Chevron } from "./internal/choice.js";
import { cx } from "./internal/cx.js";
import { warnOnce } from "./internal/warn.js";
import { addDays, addMonths, monthOf, monthTitle, today } from "./internal/dates.js";
import { ScheduleHead, type ScheduleStep } from "./internal/scheduleHead.js";
import { dayNumber, dayProp, periodText, toneClass, weekdayTitle, type ScheduleEvent } from "./internal/schedule.js";

/** Подпись в легенде календаря: цвет как у событий, `pending` штрихованный образец. */
export interface CalendarLegendItem {
  /** Что значит цвет или штриховка: «Отпуск», «Ждёт согласования» */
  label: string;
  /** Цвет образца, как у событий этого вида */
  tone?: CalendarEvent["tone"];
  /** Штрихованный образец: так выглядит событие с `pending` */
  pending?: boolean;
  /** Образец красного числа дня: что значат `warnDays` */
  warn?: boolean;
}

/** Что видно: неделя, две недели или месяц. Со строками ещё «day»: один день по часам, строка на переговорку или машину. */
export type CalendarView = "day" | "week" | "2weeks" | "month";

/** Событие календаря. С `row` оно стоит в строке человека или ресурса. */
export interface CalendarEvent extends Omit<ScheduleEvent, "title"> {
  /** Строка, чьё это событие: `id` из `rows` */
  row?: string | number;
  /** Название. В строках по дням без него пишется период */
  title?: string;
  /** Что написано на полосе вместо `title`: комментарий, тема брони */
  text?: string;
  /** Значок перед надписью на полосе */
  icon?: IconName;
}

const VIEW_LABELS: Record<CalendarView, string> = { day: "День", week: "Неделя", "2weeks": "2 недели", month: "Месяц" };

/** Первый и последний день, которые видно: по ним загружают события. Недели начинаются с понедельника. */
export function calendarRange(date: string, view: CalendarView = "month"): { from: string; to: string } {
  return timelineRange(date, view);
}

export interface CalendarProps<E extends CalendarEvent, R extends CalendarRow = CalendarRow> extends Base<HTMLDivElement> {
  /** Название для экранного диктора: «Отпуска отдела» */
  ariaLabel: string;
  /** День `YYYY-MM-DD`: показаны его неделя, две недели или месяц */
  date: string;
  /** Листают стрелками или нажали «Сегодня»: загрузите события дней `calendarRange(date, view)` */
  onDateChange: (date: string) => unknown;
  /** Что видно. @default "month" */
  view?: CalendarView;
  /** Выбрали другой вид. С ним в панели есть список видов */
  onViewChange?: (view: CalendarView) => unknown;
  /** Какие виды предлагать. @default со строками все три, без строк «week» и «month» */
  views?: readonly CalendarView[];
  /** События. Пока `undefined`, видна загрузка */
  events: readonly E[] | undefined;
  /** Строки: сотрудники, переговорки, машины. С ними неделя и месяц показаны строками по дням и есть вид «2weeks», а `view="day"` это один день по часам: кто когда занял переговорку */
  rows?: readonly R[];
  /** Нажатие на имя строки: открыть карточку сотрудника или переговорки. С ним имя это кнопка */
  onRowClick?: (row: R) => unknown;
  /** Название столбца с именами для чтения с экрана: «Сотрудник», «Переговорка». На экране угол над именами пустой */
  rowsLabel?: string;
  /** Нажатие на событие */
  onOpen?: (event: E) => unknown;
  /** Нажатие на свободный день: в строках по дням с `row`, в месяце без него */
  onDayClick?: (cell: { date: string; row?: R }) => unknown;
  /** Нажатие на свободное время в неделе по часам, а в дне по часам со строками ещё и `row`: какую переговорку взять */
  onSlotClick?: (slot: CalendarSlot & { row?: R }) => unknown;
  /** Рабочие часы недели и дня по часам: прокрутка начинается с первого (по «Сегодня» с текущего времени), Home и End с клавиатуры ведут к началу и концу. @default [8, 20] */
  hours?: readonly [number, number];
  /** Шаг свободного времени в неделе по часам, в минутах. @default 30 */
  step?: 15 | 30 | 60;
  /** Высота прокручиваемой части недели по часам в пикселях. @default 576 */
  height?: number;
  /** Кнопки в панели справа */
  actions?: ReactNode;
  /** Дни со строками, о которых надо предупредить: число дня в шапке красное. Пересечения отпусков, нехватка людей на смене. Что значит красный, скажите в `legend` с `warn` */
  warnDays?: readonly string[];
  /** Подписи цветов и штриховки под сеткой: «Отпуск», «Больничный», «Ждёт согласования». Нужна, когда цвет или штриховка что-то значат */
  legend?: readonly CalendarLegendItem[];
  /** Что показать, когда пуст список `rows`. У месяца и недели без `rows` его нет: там остаётся сетка. @default "Пока ничего нет" */
  empty?: ReactNode;
}

/** Календарь событий одной карточкой: панель с месяцем, «‹ Сегодня ›» и видом, под ней сетка. Отбор ставят над ним строкой `Toolbar`. Без строк это неделя
 *  по часам и месяц, со строками люди или ресурсы по дням. */
export function Calendar<E extends CalendarEvent, R extends CalendarRow = CalendarRow>({
  ariaLabel: label,
  date,
  onDateChange,
  view = "month",
  onViewChange,
  views,
  events,
  rows,
  rowsLabel,
  onRowClick,
  onOpen: onEventClick,
  onDayClick,
  onSlotClick,
  hours,
  step,
  height,
  actions,
  legend,
  warnDays,
  empty,
  className,
  style,
  id,
  ref,
}: CalendarProps<E, R>) {
  const titleId = useId();
  const now = today();
  if (view === "day" && !rows) warnOnce('Calendar: view="day" показывает строки по часам, без rows его нет. Для одного ресурса по часам берите view="week"');
  const [jump, setJump] = useState(0);
  const day = dayProp("Calendar", "date", date);
  const offered = views ?? (rows ? (["week", "2weeks", "month"] as const) : (["week", "month"] as const));
  const { from, to } = calendarRange(day, view);
  const byMonth = view === "month";
  const byHours = !rows && view === "week";
  const shift = (by: number) => onDateChange(byMonth ? addMonths(from, by) : addDays(from, by * (dayNumber(to) - dayNumber(from) + 1)));
  const unit = byMonth ? { prev: "Предыдущий месяц", next: "Следующий месяц" } : { prev: "Предыдущий период", next: "Следующий период" };
  const stepDays = (size: number) => ({ onPrev: () => onDateChange(addDays(day, -size)), onNext: () => onDateChange(addDays(day, size)) });
  // Неделя по часам в узком месте показывает один день: стрелки там листают дни
  const steps: ScheduleStep[] = byHours
    ? [
        { prev: "Предыдущая неделя", next: "Следующая неделя", ...stepDays(7), className: "pui-week-only-wide" },
        { prev: "Предыдущий день", next: "Следующий день", ...stepDays(1), className: "pui-week-only-narrow" },
      ]
    : [{ ...unit, onPrev: () => shift(-1), onNext: () => shift(1) }];
  const range = view === "day" ? (
    weekdayTitle(day)
  ) : byHours ? (
    <>
      <span className="pui-week-only-wide">{periodText(from, to)}</span>
      <span className="pui-week-only-narrow">{weekdayTitle(day)}</span>
    </>
  ) : (
    periodText(from, to)
  );
  // Неделя по часам и месяц без строк берут событие с названием и отдают назад то, что пришло
  const titled = events?.map((event) => ({ ...event, title: event.title ?? event.text ?? "" }));
  const open = onEventClick && ((event: { id: string | number }) => onEventClick(events!.find((item) => item.id === event.id)!));

  return (
    <div ref={ref} id={id} style={style} className={cx("pui-events", className)} role="group" aria-label={label} data-view={view}>
      <ScheduleHead
        titleId={titleId}
        title={monthTitle(monthOf(byMonth ? from : day))}
        range={range}
        steps={steps}
        onToday={() => {
          setJump((value) => value + 1);
          onDateChange(now);
        }}
        actions={
          (onViewChange && offered.length > 1) || actions ? (
            <>
              {onViewChange && offered.length > 1 && (
                // Кнопка с меню в `ButtonGroup`, а не поле `Select`: рядом с «‹ Сегодня ›» та же форма, обводка и наведение
                <ButtonGroup>
                  <Menu
                    align="end"
                    trigger={
                      <Button className="pui-events-views">
                        {VIEW_LABELS[view]}
                        <Chevron />
                      </Button>
                    }
                    items={offered.map((value) => ({ label: VIEW_LABELS[value], checked: value === view, onSelect: () => onViewChange(value) }))}
                  />
                </ButtonGroup>
              )}
              {actions}
            </>
          ) : undefined
        }
      />
        {rows ? (
          <Timeline
            label={label}
            date={day}
            jump={jump}
            view={view}
            onDateChange={onDateChange}
            rows={rows}
            {...(rowsLabel === undefined ? {} : { rowsLabel })}
            events={events as readonly (E & { row: string | number })[] | undefined}
            {...(onRowClick ? { onRowClick } : {})}
            {...(onEventClick ? { onEventClick } : {})}
            {...(onDayClick ? { onDayClick } : {})}
            {...(empty === undefined ? {} : { empty })}
            {...(warnDays ? { warnDays } : {})}
            {...(view === "day" && hours ? { hours } : {})}
            {...(view === "day" && step ? { step } : {})}
            {...(view === "day" && onSlotClick ? { onSlotClick } : {})}
          />
        ) : view === "week" ? (
          <CalendarWeek label={label} date={day} onDateChange={onDateChange} jump={jump} events={titled} {...(open ? { onEventClick: open } : {})} {...(onSlotClick ? { onSlotClick } : {})} {...(hours ? { hours } : {})} {...(step ? { step } : {})} {...(height ? { height } : {})} />
        ) : (
          <CalendarMonth
            label={label}
            month={monthOf(day)}
            onMonthChange={(month) => onDateChange(`${month}-01`)}
            events={titled}
            {...(open ? { onEventClick: open } : {})}
            {...(onDayClick ? { onDayClick: (picked: string) => onDayClick({ date: picked }) } : {})}
          />
        )}
      {legend && legend.length > 0 && (
        <ul className="pui-cal-legend" aria-hidden="true">
          {legend.map((item) => (
            <li key={item.label}>
              {item.warn ? <b className="pui-cal-legend-warn">21</b> : <span className={cx("pui-cal-legend-swatch", toneClass(item.tone))} data-pending={item.pending || undefined} />}
              {item.label}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
