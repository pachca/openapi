import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { StrictMode, act, useState, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { CalendarMonth, type CalendarMonthProps } from "../src/ui/CalendarMonth.tsx";
import { CalendarWeek, type CalendarWeekProps } from "../src/ui/CalendarWeek.tsx";
import { Steps, type StepItem } from "../src/ui/Steps.tsx";
import { Timeline, type TimelineEvent, type TimelineProps, type TimelineRow } from "../src/ui/Timeline.tsx";
import { lanes, overlapColumns, peekMeta, periodText, spanOf, weekStart, weekTitle, whenText, type CalendarEvent } from "../src/ui/internal/schedule.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | undefined;
let place: HTMLElement;

async function render(node: ReactNode) {
  if (!root) {
    place = document.createElement("div");
    document.body.append(place);
    root = createRoot(place);
  }
  await act(async () => root!.render(<StrictMode>{node}</StrictMode>));
  return place;
}

const wait = (ms: number) => act(async () => void (await new Promise((done) => setTimeout(done, ms))));
const $ = <E extends HTMLElement = HTMLElement>(selector: string, inside: ParentNode = document): E => {
  const found = inside.querySelector<E>(selector);
  assert(found, `нет ${selector}`);
  return found;
};
const all = (selector: string, inside: ParentNode = document) => [...inside.querySelectorAll<HTMLElement>(selector)];
const text = (el: Element) => el.textContent ?? "";
const byLabel = (label: string, inside: ParentNode = document) => {
  const found = all("[aria-label]", inside).find((el) => el.getAttribute("aria-label") === label);
  assert(found, `нет «${label}»`);
  return found;
};
const toasts = () => all(".pui-toast:not([data-leaving]) p").map(text);

async function press(el: Element, at: { clientX?: number; clientY?: number } = {}) {
  await act(async () => {
    for (const type of ["pointerdown", "mousedown", "pointerup", "mouseup", "click"])
      el.dispatchEvent(new (type.startsWith("pointer") ? PointerEvent : MouseEvent)(type, { bubbles: true, cancelable: true, button: 0, ...at }));
  });
}
const key = (el: Element, name: string) =>
  act(async () => void el.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true })));
const focus = (el: HTMLElement) => act(async () => el.focus());
/** Прямоугольник элемента: в happy-dom раскладки нет. */
const stubRect = (el: Element, rect: { left?: number; top?: number; width: number; height: number }) =>
  vi.spyOn(el, "getBoundingClientRect").mockReturnValue({
    x: rect.left ?? 0,
    y: rect.top ?? 0,
    left: rect.left ?? 0,
    top: rect.top ?? 0,
    width: rect.width,
    height: rect.height,
    right: (rect.left ?? 0) + rect.width,
    bottom: (rect.top ?? 0) + rect.height,
    toJSON: () => ({}),
  });

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  // Сегодня среда, 2 декабря 2026, 09:15. Таймеры настоящие: подделана только дата
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 2, 9, 15));
});
afterEach(async () => {
  // Отказ автору пишется в консоль ошибкой, строки пишет React: их быть не должно
  expect(vi.mocked(console.error).mock.calls.filter(([first]) => typeof first === "string")).toEqual([]);
  await act(async () => root?.unmount());
  root = undefined;
  place?.remove();
  for (const button of all(".pui-toast button[aria-label='Закрыть']")) await press(button);
  vi.useRealTimers();
  vi.restoreAllMocks();
});

// ---------------------------------------------------------------- Даты и раскладка

test("weekStart: понедельник недели, время и пояс не мешают, неверная дата даёт текущую неделю", () => {
  expect(weekStart("2026-12-02")).toBe("2026-11-30");
  expect(weekStart("2026-11-30")).toBe("2026-11-30");
  expect(weekStart("2026-12-06")).toBe("2026-11-30");
  expect(weekStart("2027-01-03")).toBe("2026-12-28");
  expect(weekStart("2026-12-02T23:30")).toBe("2026-11-30");
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  expect(weekStart("вчера")).toBe("2026-11-30");
  expect(warn.mock.calls[0]?.[0]).toContain("weekStart");
});

test("тексты периодов: месяц, через месяц, через год, неделя, момент", () => {
  expect(periodText("2026-12-03", "2026-12-11")).toBe("3–11 декабря");
  expect(periodText("2026-11-21", "2026-12-03")).toBe("21 ноя – 3 дек");
  expect(periodText("2026-12-21", "2027-01-03")).toBe("21 дек – 3 янв");
  expect(periodText("2024-12-28", "2025-01-03")).toBe("28 дек 2024 – 3 янв 2025");
  expect(periodText("2025-03-01", "2025-03-05")).toBe("1–5 марта 2025 г.");
  expect(periodText("2026-12-02", "2026-12-02")).toBe("2 декабря");
  expect(weekTitle("2026-11-30", "2026-12-06")).toBe("30 ноября – 6 декабря 2026");
  expect(weekTitle("2026-12-01", "2026-12-07")).toBe("1–7 декабря 2026");
  expect(weekTitle("2026-12-28", "2027-01-03")).toBe("28 дек 2026 – 3 янв 2027");
  expect(whenText("2026-12-02T14:30")).toBe("2 декабря в 14:30");
  expect(whenText("2025-12-02")).toBe("2 декабря 2025 г.");
});

test("время в панели события: день недели и время, весь день, несколько дней", () => {
  expect(peekMeta(spanOf("Тест", "Планёрка", "2026-12-02T09:30", "2026-12-02T10:00")!)).toBe("Среда, 2 декабря, 09:30–10:00");
  expect(peekMeta(spanOf("Тест", "Ремонт", "2026-12-02", undefined)!)).toBe("Среда, 2 декабря, весь день");
  expect(peekMeta(spanOf("Тест", "Отпуск", "2026-12-03", "2026-12-11")!)).toBe("3–11 декабря");
  expect(peekMeta(spanOf("Тест", "Релиз", "2026-12-01T22:00", "2026-12-02T01:30")!)).toBe("1 декабря в 22:00 – 2 декабря в 01:30");
});

test("разбор событий: день, время, конец в полночь, пояс, неверное начало", () => {
  const day = spanOf("Тест", "Отпуск", "2026-12-03", "2026-12-11");
  expect(day).toMatchObject({ from: "2026-12-03", to: "2026-12-11", allDay: true });
  const night = spanOf("Тест", "Релиз", "2026-12-02T22:00", "2026-12-03T00:00");
  expect(night).toMatchObject({ from: "2026-12-02", to: "2026-12-02", allDay: false });
  const short = spanOf("Тест", "Кофе", "2026-12-02T12:00", undefined)!;
  expect(short.end - short.start).toBe(30);
  const moment = new Date("2026-12-02T06:30:00.000Z");
  const zoned = spanOf("Тест", "Звонок", "2026-12-02T06:30:00.000Z", undefined)!;
  expect(zoned.start % 1440).toBe(moment.getHours() * 60 + moment.getMinutes());
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  expect(spanOf("Тест", "Сломано", "02.12.2026", undefined)).toBeUndefined();
  expect(warn.mock.calls[0]?.[0]).toContain("Тест: start события «Сломано»");
});

test("дорожки и колонки пересечений", () => {
  expect(lanes([[0, 2], [1, 3], [3, 4], [5, 5]] as const, (range) => range)).toEqual([0, 1, 0, 0]);
  expect(overlapColumns([{ start: 0, end: 60 }, { start: 0, end: 30 }, { start: 30, end: 90 }, { start: 120, end: 150 }])).toEqual([
    { column: 0, columns: 2 },
    { column: 1, columns: 2 },
    { column: 1, columns: 2 },
    { column: 0, columns: 1 },
  ]);
});

// ---------------------------------------------------------------- CalendarMonth

type Ev = CalendarEvent;

function Month({ start = "2026-12", onMonth, ...rest }: Partial<CalendarMonthProps<Ev>> & { start?: string; onMonth?: (month: string) => void }) {
  const [month, setMonth] = useState(start);
  return (
    <CalendarMonth
      label="Отпуска"
      month={month}
      events={[]}
      {...rest}
      onMonthChange={(next) => {
        onMonth?.(next);
        setMonth(next);
      }}
    />
  );
}

test("CalendarMonth: понедельник первым, только недели месяца, сегодня отмечено", async () => {
  await render(<Month />);
  expect(byLabel("Отпуска").getAttribute("role")).toBe("group");
  expect(text($(".pui-sched-title"))).toBe("Декабрь 2026");
  expect(all(".pui-month-weekdays > span").map(text)).toEqual(["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"]);
  expect(all(".pui-month-week")).toHaveLength(5);
  const days = all(".pui-month-day").map((el) => el.dataset.date);
  expect(days[0]).toBe("2026-11-30");
  expect(days.at(-1)).toBe("2027-01-03");
  expect($("[aria-current='date']").dataset.date).toBe("2026-12-02");
  expect(text($(".pui-month-day[data-date='2026-12-01']"))).toBe("1 дек");
  // Сегодня видно: кнопки «Сегодня» нет, фокус в сетке на сегодня
  expect(all(".pui-sched-today")).toHaveLength(0);
  expect($(".pui-month-day[tabindex='0']").dataset.date).toBe("2026-12-02");
  expect($(".pui-month").getAttribute("aria-labelledby")).toBe($(".pui-sched-title").id);
});

test("CalendarMonth: стрелки, PageDown и «Сегодня» листают месяцы", async () => {
  const onMonth = vi.fn();
  await render(<Month onMonth={onMonth} />);
  // Стрелки как у Calendar: значок 20, меньше вебовских 24
  expect(byLabel("Следующий месяц").className).toContain("pui-calendar-arrow");
  expect(byLabel("Следующий месяц").querySelector("svg")!.getAttribute("width")).toBe("20");
  await press(byLabel("Следующий месяц"));
  expect(onMonth).toHaveBeenLastCalledWith("2027-01");
  expect(text($(".pui-sched-title"))).toBe("Январь 2027");
  await press($(".pui-sched-today"));
  expect(onMonth).toHaveBeenLastCalledWith("2026-12");
  await press(byLabel("Предыдущий месяц"));
  expect(onMonth).toHaveBeenLastCalledWith("2026-11");
  await press($(".pui-sched-today"));

  const today = $(".pui-month-day[data-date='2026-12-02']");
  await focus(today);
  await key(today, "ArrowRight");
  expect(document.activeElement?.getAttribute("data-date")).toBe("2026-12-03");
  await key(document.activeElement!, "ArrowDown");
  expect(document.activeElement?.getAttribute("data-date")).toBe("2026-12-10");
  await key(document.activeElement!, "Home");
  expect(document.activeElement?.getAttribute("data-date")).toBe("2026-12-07");
  await key(document.activeElement!, "End");
  expect(document.activeElement?.getAttribute("data-date")).toBe("2026-12-13");
  await key(document.activeElement!, "PageDown");
  expect(onMonth).toHaveBeenLastCalledWith("2027-01");
  expect(document.activeElement?.getAttribute("data-date")).toBe("2027-01-13");
  await key(document.activeElement!, "PageUp");
  expect(onMonth).toHaveBeenLastCalledWith("2026-12");
  // Шаг за край месяца листает месяц
  await key(document.activeElement!, "ArrowDown");
  await key(document.activeElement!, "ArrowDown");
  await key(document.activeElement!, "ArrowDown");
  expect(onMonth).toHaveBeenLastCalledWith("2027-01");
  expect(document.activeElement?.getAttribute("data-date")).toBe("2027-01-03");
});

test("CalendarMonth: нажатие на день и на пустое место дня, событие отдельно", async () => {
  const onDayClick = vi.fn();
  const onEventClick = vi.fn();
  const events: Ev[] = [{ id: 1, title: "Планёрка", start: "2026-12-14T09:30", end: "2026-12-14T10:00" }];
  await render(<Month events={events} onDayClick={onDayClick} onEventClick={onEventClick} />);
  const meeting = byLabel("Планёрка, 14 декабря, 09:30–10:00");
  expect(meeting.tabIndex).toBe(-1);
  await press($(".pui-month-day[data-date='2026-12-14']"));
  expect(onDayClick).toHaveBeenCalledWith("2026-12-14");
  // Табом из дня в его события: у событий выбранного дня tabindex 0
  expect(meeting.tabIndex).toBe(0);
  await press($(".pui-month-day[data-date='2026-12-15']").parentElement!);
  expect(onDayClick).toHaveBeenLastCalledWith("2026-12-15");
  expect(meeting.tabIndex).toBe(-1);
  await press(meeting);
  expect(onEventClick).toHaveBeenCalledWith(events[0]);
  expect(onDayClick).toHaveBeenCalledTimes(2);
});

test("CalendarMonth: пять событий в дне дают «ещё 3», окно перечисляет все и открывает событие", async () => {
  const onEventClick = vi.fn();
  const events: Ev[] = Array.from({ length: 5 }, (_, index) => ({
    id: index,
    title: `Встреча ${index + 1}`,
    start: `2026-12-14T${String(9 + index).padStart(2, "0")}:00`,
  }));
  await render(<Month events={events} onEventClick={onEventClick} />);
  const cell = $(".pui-month-day[data-date='2026-12-14']").parentElement!;
  expect(all(".pui-month-event", cell)).toHaveLength(2);
  const more = $(".pui-month-more", cell);
  expect(text(more)).toBe("ещё 3");
  expect(more.getAttribute("aria-label")).toBe("Понедельник, 14 декабря: ещё 3 события");
  // Кнопка «ещё N» в табе только у дня под фокусом сетки
  expect(more.tabIndex).toBe(-1);
  await press(more);
  await wait(300);
  const popup = $(".pui-popover");
  expect(text($(".pui-popover-title", popup))).toBe("Понедельник, 14 декабря");
  expect(all(".pui-month-list-row", popup).map((row) => row.getAttribute("aria-label"))).toEqual(
    events.map((event, index) => `${event.title}, 14 декабря, ${String(9 + index).padStart(2, "0")}:00–${String(9 + index).padStart(2, "0")}:30`)
  );
  await press(all(".pui-month-list-row", popup)[4]!);
  expect(onEventClick).toHaveBeenCalledWith(events[4]);
});

test("CalendarMonth: многодневные полосы через недели, порядок в дне, продолжение", async () => {
  const events: Ev[] = [
    { id: "t", title: "Планёрка", start: "2026-12-07T09:30" },
    { id: "d", title: "Сдача отчёта", start: "2026-12-07", tone: "red" },
    { id: "v", title: "Отпуск", start: "2026-12-03", end: "2026-12-11", tone: "green" },
  ];
  await render(<Month events={events} />);
  const bars = all(".pui-month-bar").filter((el) => text(el).includes("Отпуск"));
  expect(bars).toHaveLength(2);
  expect(bars[0]!.dataset.cont).toBe("end");
  expect(bars[0]!.getAttribute("style")).toContain("--pui-month-col: 3");
  expect(bars[0]!.getAttribute("style")).toContain("--pui-month-span: 4");
  expect(bars[1]!.dataset.cont).toBe("start");
  expect(bars[1]!.className).toContain("pui-sched-green");
  // Неделя 7–13: отпуск сверху, потом день целиком, потом время
  const week = $(".pui-month-day[data-date='2026-12-07']").closest(".pui-month-week")!;
  const lane = (title: string) => all(".pui-month-event", week).find((el) => text(el).includes(title))!.getAttribute("style")!.match(/--pui-month-lane: (\d)/)![1];
  expect([lane("Отпуск"), lane("Сдача отчёта"), lane("Планёрка")]).toEqual(["0", "1", "2"]);
  // Без onEventClick события не кнопки, а имя для диктора есть
  expect(all("button.pui-month-event")).toHaveLength(0);
  expect(all(".pui-month-event .pui-hidden").map(text)).toContain("Отпуск, 3–11 декабря");
});

test("CalendarMonth: список по дням для узкого места и пустой месяц", async () => {
  const events: Ev[] = [
    { id: 1, title: "Сдача отчёта", start: "2026-12-02" },
    { id: 2, title: "Планёрка", start: "2026-12-02T09:30", end: "2026-12-02T10:00" },
    { id: 3, title: "Командировка", start: "2026-11-27", end: "2026-12-01" },
    { id: 4, title: "Демо", start: "2026-12-03T15:00", end: "2026-12-03T16:00" },
    { id: 5, title: "Ретро", start: "2026-12-04T11:00", end: "2026-12-04T12:00" },
  ];
  await render(<Month events={events} />);
  const agenda = $(".pui-month-agenda");
  // Заголовок дня как в списке напоминаний веба: «Сегодня», «Завтра» или день недели, за ним дата
  expect(all(".pui-month-group-title", agenda).map(text)).toEqual(["Вторник 1 декабря", "Сегодня среда, 2 декабря", "Завтра четверг, 3 декабря", "Пятница 4 декабря"]);
  expect(all(".pui-month-group-date", agenda).map(text)).toEqual(["1 декабря", "среда, 2 декабря", "четверг, 3 декабря", "4 декабря"]);
  expect(all(".pui-month-item-meta", agenda).map(text)).toEqual(["27 ноя – 1 дек", "Весь день", "09:30–10:00", "15:00–16:00", "11:00–12:00"]);
  expect(all(".pui-month-none")).toHaveLength(0);
  await render(<Month key="march" events={[]} start="2027-03" />);
  expect(text($(".pui-month-none"))).toBe("В этом месяце ничего нет");
  // Сетка и список вместе в DOM: переключает CSS по ширине
  const css = readFileSync("src/ui/css/76-calendars.css", "utf8");
  expect(css).toMatch(/@container pui \(max-width: 511\.98px\) \{[^}]*\.pui-month \{ display: none; \}\s*\.pui-month-agenda \{ display: block; \}/);
});

test("CalendarMonth: загрузка, отказ обработчика, много событий и неверные данные", async () => {
  await render(<Month events={undefined} />);
  expect(byLabel("Отпуска").getAttribute("aria-busy")).toBe("true");
  expect(all(".pui-sched-spinner")).toHaveLength(2);
  expect(all(".pui-month-none")).toHaveLength(0);

  const events: Ev[] = Array.from({ length: 30 }, (_, index) => ({ id: index, title: `Звонок ${index}`, start: "2026-12-16T10:00" }));
  await render(<Month events={events} onEventClick={() => Promise.reject(new Error("нет"))} />);
  expect(byLabel("Отпуска").getAttribute("aria-busy")).toBe(null);
  expect(text($(".pui-month-more"))).toBe("ещё 28");
  await press(all("button.pui-month-event")[0]!);
  await wait(10);
  expect(toasts()).toEqual(["Не получилось. Повторите"]);

  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  await render(<Month key="broken" events={[{ id: 1, title: "Сломано", start: "завтра" }]} start="2026-13" />);
  expect(text($(".pui-sched-title"))).toBe("Декабрь 2026");
  expect(warn.mock.calls.map(([message]) => String(message)).join("\n")).toMatch(/CalendarMonth: month принимает[\s\S]*CalendarMonth: start события «Сломано»/);
});

// ---------------------------------------------------------------- CalendarWeek

function Week({ start = "2026-12-02", onDate, ...rest }: Partial<CalendarWeekProps<Ev>> & { start?: string; onDate?: (date: string) => void }) {
  const [date, setDate] = useState(start);
  return (
    <CalendarWeek
      label="Переговорка"
      date={date}
      events={[]}
      {...rest}
      onDateChange={(next) => {
        onDate?.(next);
        setDate(next);
      }}
    />
  );
}

test("CalendarWeek: заголовки, дни, линия текущего времени только сегодня", async () => {
  await render(<Week />);
  expect(all(".pui-sched-title > span").map(text)).toEqual(["30 ноября – 6 декабря 2026", "Среда, 2 декабря"]);
  expect(all(".pui-week-col").map((el) => el.getAttribute("aria-label"))).toEqual([
    "Понедельник, 30 ноября",
    "Вторник, 1 декабря",
    "Среда, 2 декабря",
    "Четверг, 3 декабря",
    "Пятница, 4 декабря",
    "Суббота, 5 декабря",
    "Воскресенье, 6 декабря",
  ]);
  expect($(".pui-week-col[data-chosen]").dataset.day).toBe("2026-12-02");
  expect(all(".pui-week-now")).toHaveLength(1);
  expect($(".pui-week-now").closest(".pui-week-col")!.getAttribute("data-day")).toBe("2026-12-02");
  expect($(".pui-week-now").style.top).toBe(`${(9 * 60 + 15) * 0.8}px`);
  expect(all(".pui-week-pick").map((el) => el.getAttribute("aria-pressed"))).toEqual(["false", "false", "true", "false", "false", "false", "false"]);
  // Узкое место: один день, кнопки дней, стрелки по дню. Переключает CSS
  expect(all(".pui-week-only-narrow").length).toBeGreaterThan(2);
  await render(<Week key="next" start="2026-12-09" />);
  expect(all(".pui-week-now")).toHaveLength(0);
  expect(all(".pui-sched-today")).toHaveLength(1);
  expect($(".pui-sched-today").className).not.toContain("pui-week-only");
});

test("CalendarWeek: листают недели и дни, выбор дня в полосе", async () => {
  const onDate = vi.fn();
  await render(<Week onDate={onDate} />);
  await press(byLabel("Следующая неделя"));
  expect(onDate).toHaveBeenLastCalledWith("2026-12-09");
  await press(byLabel("Предыдущий день"));
  expect(onDate).toHaveBeenLastCalledWith("2026-12-08");
  await press(byLabel("Предыдущая неделя"));
  expect(onDate).toHaveBeenLastCalledWith("2026-12-01");
  expect($(".pui-sched-today").className).toContain("pui-week-only-narrow");
  await press(byLabel("Пятница, 4 декабря"));
  expect(onDate).toHaveBeenLastCalledWith("2026-12-04");
  expect($(".pui-week-col[data-chosen]").dataset.day).toBe("2026-12-04");
});

test("CalendarWeek: пересечения рядом, короткое событие не ниже 20 пикселей, событие через полночь", async () => {
  const events: Ev[] = [
    { id: 1, title: "Планёрка", start: "2026-12-02T09:30", end: "2026-12-02T10:00" },
    { id: 2, title: "Собеседование", start: "2026-12-02T09:30", end: "2026-12-02T11:00", tone: "purple" },
    { id: 3, title: "Кофе", start: "2026-12-03T12:00", end: "2026-12-03T12:15" },
    { id: 4, title: "Релиз", start: "2026-12-01T22:00", end: "2026-12-02T01:30" },
  ];
  const onEventClick = vi.fn();
  await render(<Week events={events} onEventClick={onEventClick} />);
  const meeting = byLabel("Планёрка, 2 декабря, 09:30–10:00");
  const interview = byLabel("Собеседование, 2 декабря, 09:30–11:00");
  expect(meeting.style.width).toBe("calc((100% - 6px) / 2 - 2px)");
  expect(interview.style.width).toBe("calc((100% - 6px) / 2 - 2px)");
  expect(meeting.style.left).not.toBe(interview.style.left);
  expect(interview.style.top).toBe(`${9.5 * 48 + 1}px`);
  expect(interview.style.height).toBe(`${90 * 0.8 - 1}px`);
  expect(text(interview)).toBe("Собеседование09:30–11:00");
  // 15 минут это 12 пикселей, но событие занимает 20: 19 и зазор сверху
  const coffee = byLabel("Кофе, 3 декабря, 12:00–12:15");
  expect(parseFloat(coffee.style.height) + 1).toBeGreaterThanOrEqual(20);
  expect(text(coffee)).toBe("Кофе12:00");
  const night = all(".pui-week-event").filter((el) => el.getAttribute("aria-label")?.startsWith("Релиз"));
  expect(night.map((el) => el.dataset.cut)).toEqual(["bottom", "top"]);
  expect(night[1]!.style.top).toBe("1px");
  await press(interview);
  expect(onEventClick).toHaveBeenCalledWith(events[1]);
});

test("CalendarWeek: весь день отдельной строкой, в узком месте только свой день", async () => {
  const events: Ev[] = [
    { id: 1, title: "Конференция", start: "2026-12-03", end: "2026-12-08", tone: "red" },
    { id: 2, title: "Уборка", start: "2026-12-04", tone: "gray" },
  ];
  await render(<Week events={events} />);
  const bars = all(".pui-week-bar");
  expect(bars.map((el) => el.getAttribute("style"))).toEqual(["--pui-week-col: 4 / 8; --pui-week-lane: 1;", "--pui-week-col: 5 / 6; --pui-week-lane: 2;"]);
  expect(bars[0]!.dataset.cont).toBe("end");
  expect(bars.every((el) => el.dataset.off === "true")).toBe(true);
  expect($(".pui-week-allday").dataset.none).toBe("true");
  expect(all(".pui-week-bar .pui-hidden").map(text)).toEqual(["Конференция, 3–8 декабря", "Уборка, 4 декабря, весь день"]);
  // Строка без подписи: «Весь день» не помещается в столбец часов и остаётся именем строки для диктора
  expect($(".pui-week-allday").getAttribute("role")).toBe("group");
  expect($(".pui-week-allday").getAttribute("aria-label")).toBe("Весь день");
  expect(all(".pui-week-allday-label")).toHaveLength(0);
  await render(<Week events={[]} />);
  expect(all(".pui-week-allday")).toHaveLength(0);
});

test("CalendarWeek: нажатие на свободное время и клавиатура", async () => {
  const onSlotClick = vi.fn();
  const onDate = vi.fn();
  await render(<Week onSlotClick={onSlotClick} onDate={onDate} />);
  const column = $(".pui-week-col[data-day='2026-12-03']");
  stubRect(column, { top: -400, width: 100, height: 1152 });
  // 09:30 это 456 пикселей от начала дня, колонка начинается на 400 выше окна
  await press(column, { clientY: 456 - 400 + 10 });
  expect(onSlotClick).toHaveBeenLastCalledWith({ date: "2026-12-03", time: "09:30" });

  const chosen = $(".pui-week-col[data-chosen]");
  expect(chosen.tabIndex).toBe(0);
  expect(column.tabIndex).toBe(-1);
  // С клавиатуры время начинается там, куда нажали мышью, или с начала рабочего дня
  await focus(chosen);
  expect(text($(".pui-week-ghost[data-focus]"))).toBe("09:30");
  await key(chosen, "Home");
  expect(text($(".pui-week-ghost[data-focus]"))).toBe("08:00");
  await key(chosen, "ArrowDown");
  await key(chosen, "Enter");
  expect(onSlotClick).toHaveBeenLastCalledWith({ date: "2026-12-02", time: "08:30" });
  expect(text($(".pui-week-root > .pui-hidden[aria-live]"))).toBe("Среда, 2 декабря, 08:30");
  await key(chosen, "PageDown");
  await key(chosen, " ");
  expect(onSlotClick).toHaveBeenLastCalledWith({ date: "2026-12-02", time: "09:30" });
  await key(chosen, "ArrowUp");
  await key(chosen, "ArrowRight");
  expect(onDate).toHaveBeenLastCalledWith("2026-12-03");
  expect(document.activeElement?.getAttribute("data-day")).toBe("2026-12-03");
  await key(document.activeElement!, "Enter");
  expect(onSlotClick).toHaveBeenLastCalledWith({ date: "2026-12-03", time: "09:00" });
  // Указатель над свободным временем показывает призрак
  await act(async () => void column.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, clientY: 60 * 0.8 * 14 - 400 })));
  expect(all(".pui-week-ghost").map(text)).toContain("14:00");
});

test("CalendarWeek: часы, шаг, загрузка, без onSlotClick колонки не в табе", async () => {
  const onSlotClick = vi.fn();
  await render(<Week hours={[9, 18]} step={15} onSlotClick={onSlotClick} />);
  const chosen = $(".pui-week-col[data-chosen]");
  expect(all(".pui-week-off", chosen).map((el) => [el.style.top, el.style.height || el.style.bottom])).toEqual([
    ["0px", `${9 * 48}px`],
    [`${18 * 48}px`, "0px"],
  ]);
  await focus(chosen);
  await key(chosen, "ArrowDown");
  await key(chosen, "Enter");
  expect(onSlotClick).toHaveBeenLastCalledWith({ date: "2026-12-02", time: "09:15" });
  await render(<Week events={undefined} />);
  expect(byLabel("Переговорка").getAttribute("aria-busy")).toBe("true");
  expect(all(".pui-sched-spinner")).toHaveLength(1);
  expect(all(".pui-week-col[tabindex]")).toHaveLength(0);
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  await render(<Week hours={[20, 8]} />);
  expect(warn.mock.calls[0]?.[0]).toContain("CalendarWeek: hours");
});

// ---------------------------------------------------------------- Timeline

const ROWS: TimelineRow[] = [
  { id: 1, name: "Игорь Леонов" },
  { id: 2, name: "Анна Иванова" },
  { id: 3, name: "Марат Галеев" },
];

function Line({ start = "2026-12", onMonth, ...rest }: Partial<TimelineProps<TimelineEvent>> & { start?: string; onMonth?: (month: string) => void }) {
  const [month, setMonth] = useState(start);
  return (
    <Timeline
      label="Отпуска отдела"
      month={month}
      rows={ROWS}
      events={[]}
      {...rest}
      onMonthChange={(next) => {
        onMonth?.(next);
        setMonth(next);
      }}
    />
  );
}

test("Timeline: полоса по дням, обрезка краем месяца, дорожки, цвет строки", async () => {
  const events: TimelineEvent[] = [
    { id: "a", row: 2, start: "2026-12-03", end: "2026-12-11" },
    { id: "b", row: 1, start: "2026-11-25", end: "2026-12-03" },
    { id: "c", row: 3, start: "2026-12-07", end: "2026-12-18", title: "Командировка" },
    { id: "d", row: 3, start: "2026-12-10", end: "2026-12-12", tone: "red" },
    { id: "e", row: 3, start: "2026-12-28", end: "2027-01-05" },
  ];
  const onEventClick = vi.fn();
  await render(<Line events={events} onEventClick={onEventClick} />);
  const anna = byLabel("Анна Иванова: 3–11 декабря");
  expect(anna.style.gridColumn).toBe("3 / 12");
  expect(text(anna)).toBe("3–11 декабря");
  expect(anna.className).toContain("pui-sched-green");
  const igor = byLabel("Игорь Леонов: 25 ноя – 3 дек");
  expect(igor.style.gridColumn).toBe("1 / 4");
  expect(igor.dataset.clipped).toBe("start");
  expect(byLabel("Марат Галеев: 28 дек – 5 янв").dataset.clipped).toBe("end");
  const trip = byLabel("Марат Галеев: Командировка, 7–18 декабря");
  expect(text(trip)).toBe("Командировка");
  const short = byLabel("Марат Галеев: 10–12 декабря");
  expect([trip.style.gridRow, short.style.gridRow]).toEqual(["1", "2"]);
  expect(short.className).toContain("pui-sched-red");
  expect(short.className).toContain("pui-timeline-short");
  expect(short.title).toBe("Марат Галеев: 10–12 декабря");
  expect(trip.closest(".pui-timeline-track")!.getAttribute("style")).toContain("--pui-timeline-lanes: 2");
  await press(trip);
  expect(onEventClick).toHaveBeenCalledWith(events[2]);
  // Числа дней: выходные, сегодня, метки для узкого места. «1» рядом с сегодняшним «2» читалось бы как «12»: её нет
  const numbers = all(".pui-timeline-numbers > span");
  expect(numbers).toHaveLength(31);
  expect(numbers[1]!.dataset.today).toBe("true");
  expect(numbers.filter((el) => el.dataset.mark === "true").map(text)).toEqual(["2", "8", "15", "22", "29"]);
  expect(numbers[4]!.dataset.weekend).toBe("true");
  expect(all(".pui-timeline-cell[data-today]")).toHaveLength(3);
});

test("Timeline: свободный день мышью и клавиатурой отдаёт строку целиком", async () => {
  const onDayClick = vi.fn();
  await render(<Line onDayClick={onDayClick} />);
  const track = all(".pui-timeline-track")[1]!;
  stubRect(track, { left: 100, width: 620, height: 36 });
  await press(track, { clientX: 100 + 13 * 20 + 5 });
  expect(onDayClick).toHaveBeenLastCalledWith({ row: ROWS[1], date: "2026-12-14" });
  await act(async () => void track.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, clientX: 100 + 20 * 20 + 5 })));
  const ghost = $(".pui-timeline-ghost", track);
  expect(ghost.style.gridColumn).toBe("21");
  expect(all("svg", ghost)).toHaveLength(1);

  await focus(track);
  expect($(".pui-timeline-ghost[data-focus]", track).style.gridColumn).toBe("2");
  await key(track, "ArrowRight");
  await key(track, "Enter");
  expect(onDayClick).toHaveBeenLastCalledWith({ row: ROWS[1], date: "2026-12-03" });
  expect(text($(".pui-timeline-root > .pui-hidden[aria-live]"))).toBe("Анна Иванова, 3 декабря");
  await key(track, "End");
  await key(track, " ");
  expect(onDayClick).toHaveBeenLastCalledWith({ row: ROWS[1], date: "2026-12-31" });
  await key(track, "Home");
  await key(track, "ArrowLeft");
  await key(track, "Enter");
  expect(onDayClick).toHaveBeenLastCalledWith({ row: ROWS[1], date: "2026-12-01" });
});

test("Timeline: листают месяцы, пусто, загрузка, много строк, полоса чужой строки", async () => {
  const onMonth = vi.fn();
  await render(<Line onMonth={onMonth} />);
  await press(byLabel("Следующий месяц"));
  expect(onMonth).toHaveBeenLastCalledWith("2027-01");
  expect(all(".pui-timeline-numbers > span")).toHaveLength(31);
  await press($(".pui-sched-today"));
  expect(onMonth).toHaveBeenLastCalledWith("2026-12");
  await render(<Line key="feb" start="2027-02" />);
  expect(all(".pui-timeline-numbers > span")).toHaveLength(28);

  await render(<Line rows={[]} />);
  expect(text($(".pui-timeline-empty"))).toBe("Пока ничего нет");
  expect(all(".pui-timeline-days")).toHaveLength(0);
  await render(<Line rows={[]} empty="Сотрудников в отделе нет" />);
  expect(text($(".pui-timeline-empty"))).toBe("Сотрудников в отделе нет");

  await render(<Line events={undefined} />);
  expect(byLabel("Отпуска отдела").getAttribute("aria-busy")).toBe("true");
  expect(all(".pui-timeline-wait")).toHaveLength(3);
  expect(all(".pui-timeline-bar")).toHaveLength(0);
  // Строки из того же запроса: пока его нет, загрузка, а не «Пока ничего нет»
  await render(<Line rows={[]} events={undefined} />);
  expect(byLabel("Отпуска отдела").getAttribute("aria-busy")).toBe("true");
  expect(all(".pui-timeline-empty .pui-spinner")).toHaveLength(1);
  expect(text($(".pui-timeline-empty"))).not.toContain("Пока ничего нет");

  const many = Array.from({ length: 60 }, (_, index) => ({ id: index, name: `Сотрудник ${index + 1}` }));
  await render(<Line rows={many} events={many.map((row) => ({ id: row.id, row: row.id, start: "2026-12-10" }))} />);
  expect(all(".pui-timeline-track")).toHaveLength(60);
  expect(all(".pui-timeline-bar")).toHaveLength(60);

  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  await render(<Line events={[{ id: "x", row: 99, start: "2026-12-10" }]} />);
  expect(all(".pui-timeline-bar")).toHaveLength(0);
  expect(warn.mock.calls[0]?.[0]).toContain("Timeline: полоса x стоит в строке 99");
});

// ---------------------------------------------------------------- Steps

const CHAIN: StepItem[] = [
  { title: "Руководитель", state: "done", person: { name: "Анна Иванова" }, date: "2026-12-01T10:15" },
  { title: "Бухгалтерия", state: "rejected", person: { name: "Олег Смирнов" }, date: "2025-12-02", note: "Нет счёта" },
  { title: "Финансовый директор", state: "current", date: "2026-12-02" },
  { title: "Оплата", state: "waiting" },
  { title: "Акт", state: "skipped" },
];

test("Steps: слова состояний, текущий шаг, даты, отказ красным", async () => {
  await render(<Steps label="Согласование заявки" items={CHAIN} />);
  const list = $("ol.pui-steps-list");
  expect(list.getAttribute("aria-label")).toBe("Согласование заявки");
  expect(all(".pui-steps-status").map(text)).toEqual(["Согласовано", "Отклонено", "На согласовании", "Ожидает", "Пропущено"]);
  // Статус шага значком Badge: зелёный, красный, синий, у ожидающих и пропущенных серый
  expect(all(".pui-steps-status").map((badge) => badge.className.match(/pui-badge-(\w+)/)?.[1])).toEqual(["green", "red", "blue", "gray", "gray"]);
  // Сотрудник шага это Person: имя 500, как везде
  expect(all(".pui-steps-meta .pui-person.pui-steps-person .pui-person-name").length).toBeGreaterThan(0);
  expect(all("li[aria-current='step']").map((el) => text($(".pui-steps-title", el)))).toEqual(["Финансовый директор"]);
  expect(all(".pui-steps-date").map(text)).toEqual(["1 декабря в 10:15", "2 декабря 2025 г.", "2 декабря"]);
  expect(all(".pui-steps-note-red").map(text)).toEqual(["Нет счёта"]);
  expect($(".pui-steps-note").title).toBe("Нет счёта");
  expect(all(".pui-steps-marker").map(text)).toEqual(["", "", "", "4", ""]);
  expect(all(".pui-steps-rail").every((el) => el.getAttribute("aria-hidden") === "true")).toBe(true);
  const meta = $(".pui-steps-meta");
  expect(text(meta).replace(text($(".pui-avatar", meta)), "")).toBe("Анна Иванова · 1 декабря в 10:15");
  expect($(".pui-avatar", meta).getAttribute("aria-hidden")).toBe("true");
  expect($(".pui-steps").dataset.many).toBeUndefined();

  await render(<Steps label="Закупка" kind="process" items={CHAIN.map((item) => ({ ...item, note: undefined }))} />);
  expect(all(".pui-steps-status").map(text)).toEqual(["Готово", "Остановлено", "В работе", "Ожидает", "Пропущено"]);
  expect(all(".pui-steps-note")).toHaveLength(0);
  await render(<Steps label="Закупка" items={[{ title: "Склад", state: "current", status: "Собирают" }]} />);
  expect(text($(".pui-steps-status"))).toBe("Собирают");
});

test("Steps: больше шести шагов всегда столбиком, пустая цепочка не рисуется", async () => {
  const seven = Array.from({ length: 7 }, (_, index): StepItem => ({ title: `Шаг ${index + 1}`, state: index < 3 ? "done" : "waiting" }));
  await render(<Steps label="Онбординг" items={seven} />);
  expect($(".pui-steps").dataset.many).toBe("true");
  expect($(".pui-steps").dataset.count).toBe("7");
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const host = await render(<Steps label="Пусто" items={[]} />);
  expect(host.innerHTML).toBe("");
  expect(warn.mock.calls[0]?.[0]).toContain("Steps: items пуст");
  await render(<Steps label="Сломано" items={[{ title: "Шаг", state: "done", date: "вчера" }]} />);
  expect(all(".pui-steps-date")).toHaveLength(0);
  expect(warn.mock.calls.at(-1)?.[0]).toContain("Steps: date шага «Шаг»");
  const css = readFileSync("src/ui/css/76-calendars.css", "utf8");
  expect(css).toContain("@container pui (min-width: 700.02px) {\n    .pui-steps:not([data-many]) .pui-steps-list");
});

test("CSS календарей: только слой pachca, без цветов в правилах и без @media для раскладки", () => {
  const css = readFileSync("src/ui/css/76-calendars.css", "utf8");
  expect(css.startsWith("@layer pachca {")).toBe(true);
  // Раскладка по ширине контейнера, @media только про указатель и уменьшенное движение
  const media = css.match(/@media[^{]*/g) ?? [];
  expect(media).toContain("@media (prefers-reduced-motion: reduce) ");
  expect(media.filter((query) => !/^@media \((hover: (hover|none)|pointer: coarse|prefers-reduced-motion: reduce)\) $/.test(query))).toEqual([]);
  const rules = css.replace(/:root \{[\s\S]*?\n {2}\}/, "");
  expect(rules).not.toMatch(/#[0-9a-f]{3,8}\b|rgb\(|oklch\(|light-dark\(/i);
  // Поверхности со скруглением 6, как карточки веба, а в карточке, окне и панели обводка вместо тени
  for (const surface of [".pui-month", ".pui-month-agenda", ".pui-week", ".pui-timeline"]) expect(css).toMatch(new RegExp(`\\n  \\${surface} \\{[^}]*border-radius: var\\(--pui-radius-s\\)`));
  expect(css).toContain(":is(.pui-card, .pui-dialog, .pui-sheet-body) :is(.pui-month, .pui-month-agenda, .pui-week, .pui-timeline) { border: 1px solid var(--pui-border); box-shadow: none; }");
  // Полосы на весь день выше под пальцем при любой ширине, а не только в одном дне
  expect(css).toMatch(/\n {2}@media \(pointer: coarse\) \{[^}]*\}\s*\/\*[^*]*\*\/\s*\.pui-week-bars \{ grid-auto-rows: 32px;/);
  // Высота часа от компонента: 48, под пальцем 64
  expect(css).toContain(".pui-week-grid { position: relative; height: calc(24 * var(--pui-week-hour, 48px)); }");
  expect(css).toContain("background-size: 100% var(--pui-week-hour, 48px); }");
  // Одно правило вида события: прежнее display: block перекрывалось вторым
  expect(css.match(/\.pui-week-look \{/g)).toHaveLength(1);
});

test("Сегодня в обводке, как в выборе даты веба: число 14/20 500, скругление 6, без заливки основным цветом", () => {
  const css = readFileSync("src/ui/css/76-calendars.css", "utf8");
  expect(css).toContain(
    ".pui-month-day { display: inline-flex; align-items: center; justify-content: center; min-width: 28px; height: 28px; padding: 0 6px; border: 0; border-radius: var(--pui-radius-s); background: transparent; color: var(--pui-foreground); font-size: 14px; line-height: 20px; font-weight: 500; white-space: nowrap; font-variant-numeric: tabular-nums; }"
  );
  expect(css).toContain('.pui-month-cell > .pui-month-day[aria-current="date"] { color: var(--pui-foreground); box-shadow: inset 0 0 0 1px var(--pui-border); }');
  expect(css).toContain(".pui-week-day[data-today] > .pui-week-number { color: var(--pui-foreground); box-shadow: inset 0 0 0 1px var(--pui-border); }");
  expect(css).toContain('.pui-month-mini-day[aria-current="date"] { color: var(--pui-foreground); box-shadow: inset 0 0 0 1px var(--pui-border); }');
  // Сегодня в днях месяца и недели не залито: основной цвет остаётся только у отметки сегодня на шкале
  const todays = [...css.matchAll(/\n {2}([^{}\n]*(?:aria-current="date"\]|data-today\])[^{}\n]*) \{([^}]*)\}/g)].filter(([, selector]) => !selector!.includes("timeline"));
  expect(todays.length).toBeGreaterThanOrEqual(4);
  expect(todays.filter(([, , body]) => body!.includes("pachca-primary")).map(([, selector]) => selector)).toEqual([]);
  // Веб ставит font-bold на ячейку дня, а число в кнопке дня 500: жирным сегодня не бывает
  expect(css).not.toContain("font-weight: 700");
  // Строки событий встают под число 28: 4 + 28 + 2
  expect(css).toMatch(/\.pui-month \{ --pui-month-top: 34px; --pui-month-pitch: 22px; --pui-month-chip: 20px;/);
  expect(css).toContain("top: calc(var(--pui-month-top) + var(--pui-month-lane) * var(--pui-month-pitch));");
});
