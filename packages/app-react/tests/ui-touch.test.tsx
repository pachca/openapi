import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { StrictMode, act, useState, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { BarChart } from "../src/ui/BarChart.tsx";
import { Board } from "../src/ui/Board.tsx";
import { BoardCard } from "../src/ui/BoardCard.tsx";
import { CalendarMonth, CalendarWeek, Timeline } from "./calendar-views.tsx";
import { DonutChart } from "../src/ui/DonutChart.tsx";
import { FileInput } from "../src/ui/FileInput.tsx";
import { Form } from "../src/ui/Form.tsx";
import { FormDialog } from "../src/ui/FormDialog.tsx";
import { Input } from "../src/ui/Input.tsx";
import { MultiSelect } from "../src/ui/MultiSelect.tsx";
import { NumberInput } from "../src/ui/NumberInput.tsx";
import { RangeSlider, type NumberRange } from "../src/ui/RangeSlider.tsx";
import { SearchInput } from "../src/ui/SearchInput.tsx";
import { Select } from "../src/ui/Select.tsx";
import { Sheet } from "../src/ui/Sheet.tsx";
import { Slider } from "../src/ui/Slider.tsx";
import type { CalendarEvent } from "../src/ui/Calendar.tsx";
import { toast } from "../src/ui/toast.ts";

// Касание на телефоне в happy-dom: «(pointer: coarse)» по выбору теста, раскладки нет, прямоугольники подставлены.
// Подписи в FileInput, перетаскивание в Board, фокус в Dialog и шаг Enter в Form выбирает matchMedia в коде компонента,
// остальное на телефоне делает CSS: его правила проверены текстом в конце.

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let touch = false;
const media = (query: string) => ({
  matches: touch && (query === "(pointer: coarse)" || query === "(hover: none)"),
  media: query,
  onchange: null,
  addListener: () => {},
  removeListener: () => {},
  addEventListener: () => {},
  removeEventListener: () => {},
  dispatchEvent: () => false,
});

let root: Root | undefined;
let place: HTMLElement;
beforeEach(() => {
  touch = false;
  vi.stubGlobal("matchMedia", media);
});
afterEach(async () => {
  if (root) await act(async () => root!.unmount());
  root = undefined;
  place?.remove();
  for (const child of [...document.body.children]) if (!child.classList.contains("pui-host")) child.remove();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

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
const all = (selector: string, inside: ParentNode = document) => [...inside.querySelectorAll<HTMLElement>(selector)].filter((el) => !el.closest(".pui-host"));
const $ = <E extends HTMLElement = HTMLElement>(selector: string, inside: ParentNode = document): E => {
  const found = all(selector, inside)[0] as E | undefined;
  assert(found, `нет ${selector}`);
  return found;
};
const text = (el: Element) => el.textContent ?? "";
const focused = () => document.activeElement as HTMLElement;
const pointer = (el: Element, type: string, pointerType: string, at: { clientX?: number; clientY?: number } = {}) =>
  act(async () => void el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, button: 0, pointerId: 1, pointerType, ...at })));
/** Нажатие пальцем или мышью: pointerdown, pointerup, click в одном месте. */
async function tap(el: Element, pointerType: "touch" | "mouse", at: { clientX?: number; clientY?: number } = {}) {
  await act(async () => {
    for (const type of ["pointerdown", "mousedown", "pointerup", "mouseup", "click"])
      el.dispatchEvent(new (type.startsWith("pointer") ? PointerEvent : MouseEvent)(type, { bubbles: true, cancelable: true, button: 0, pointerId: 1, pointerType, ...at }));
  });
}
async function key(el: Element, name: string) {
  const event = new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true });
  await act(async () => void el.dispatchEvent(event));
  return event;
}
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

// ──────────────────────────── поля и клавиатура телефона

test("FileInput: на телефоне не просит перетащить файл, вся область открывает выбор", async () => {
  touch = true;
  await render(<FileInput label="Счёт" multiple />);
  expect(text($(".pui-files-zone"))).toBe("Выберите файлы");
  await act(async () => root!.unmount());
  root = undefined;
  await render(<FileInput label="Счёт" />);
  expect(text($(".pui-files-zone"))).toBe("Выберите файл");
});

test("FileInput: с мышью предлагает перетащить или выбрать", async () => {
  await render(<FileInput label="Счёт" multiple />);
  expect(text($(".pui-files-zone"))).toBe("Перетащите файлы или выберите");
});

test("NumberInput: цифровая клавиатура по шагу, обычная для отрицательных", async () => {
  await render(
    <>
      <NumberInput label="Сколько" value={null} onChange={() => {}} />
      <NumberInput label="Сумма" value={null} onChange={() => {}} step={0.01} />
      <NumberInput label="Температура" value={null} onChange={() => {}} min={-50} />
    </>
  );
  expect(all(".pui-control-input").map((el) => el.inputMode)).toEqual(["numeric", "decimal", "text"]);
});

test("SearchInput: «Найти» на телефоне прячет клавиатуру, без автозамены и заглавной буквы", async () => {
  touch = true;
  await render(<SearchInput value="гал" onChange={() => {}} />);
  const input = $<HTMLInputElement>(".pui-search-input");
  expect(["enterkeyhint", "autocapitalize", "autocorrect", "spellcheck"].map((name) => input.getAttribute(name))).toEqual(["search", "none", "off", "false"]);
  input.focus();
  const event = await key(input, "Enter");
  expect(event.defaultPrevented).toBe(true);
  expect(focused()).not.toBe(input);
});

test("SearchInput: с мышью Enter оставляет курсор в строке", async () => {
  await render(<SearchInput value="гал" onChange={() => {}} />);
  const input = $<HTMLInputElement>(".pui-search-input");
  input.focus();
  await key(input, "Enter");
  expect(focused()).toBe(input);
});

test("MultiSelect: строка поиска без автозамены и заглавной буквы", async () => {
  await render(<MultiSelect label="Отделы" options={{ it: "ИТ", hr: "Кадры" }} value={[]} onChange={() => {}} />);
  const input = $<HTMLInputElement>(".pui-picker-input");
  expect(["autocapitalize", "autocorrect", "spellcheck"].map((name) => input.getAttribute(name))).toEqual(["none", "off", "false"]);
});

function Fields({ onSubmit }: { onSubmit: () => void }) {
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  return (
    <Form submit="Создать" onSubmit={onSubmit}>
      <Input label="Название" value={a} onChange={setA} />
      <input aria-label="Своё" enterKeyHint="send" />
      <Select<string> label="Отдел" value="" onChange={() => {}} options={{ it: "ИТ" }} />
      <Input label="Комментарий" value={b} onChange={setB} />
    </Form>
  );
}

test("Form: «Далее» в строке, после которой есть поле, «Готово» в последней, своё значение автора остаётся", async () => {
  await render(<Fields onSubmit={() => {}} />);
  const [first, own, last] = all("input").filter((el) => el.matches(".pui-control-input, [aria-label='Своё']")) as HTMLInputElement[];
  expect([first, own, last].map((el) => el!.getAttribute("enterkeyhint"))).toEqual(["next", "send", "done"]);
});

test("Form: на телефоне «Далее» переходит к следующему полю и не отправляет форму", async () => {
  touch = true;
  const onSubmit = vi.fn();
  await render(<Fields onSubmit={onSubmit} />);
  const first = $<HTMLInputElement>(".pui-control-input");
  first.focus();
  const event = await key(first, "Enter");
  expect(event.defaultPrevented).toBe(true);
  expect(focused().getAttribute("aria-label")).toBe("Своё");
  expect(onSubmit).not.toHaveBeenCalled();
});

test("Form: с клавиатурой компьютера Enter не перехвачен, форма отправляется как обычно", async () => {
  await render(<Fields onSubmit={() => {}} />);
  const first = $<HTMLInputElement>(".pui-control-input");
  first.focus();
  const event = await key(first, "Enter");
  expect(event.defaultPrevented).toBe(false);
  expect(focused()).toBe(first);
});

// ──────────────────────────── окна

function Editing({ onClose }: { onClose: () => void }) {
  const [title, setTitle] = useState("");
  return (
    <FormDialog title="Новая заявка" submit="Создать" onSubmit={() => {}} onClose={onClose}>
      <Input label="Название" value={title} onChange={setTitle} />
    </FormDialog>
  );
}

test("FormDialog: на телефоне фокус на самом окне, клавиатура не выезжает, касание мимо окна его не закрывает", async () => {
  touch = true;
  const onClose = vi.fn();
  await render(<Editing onClose={onClose} />);
  await wait(50);
  expect(focused().classList.contains("pui-dialog")).toBe(true);
  await tap($(".pui-dialog-backdrop"), "touch");
  await wait(50);
  expect(onClose).not.toHaveBeenCalled();
  expect(all('[role="dialog"]')).toHaveLength(1);
});

test("FormDialog: с мышью фокус в первом поле, нажатие мимо просит закрыть", async () => {
  const onClose = vi.fn();
  await render(<Editing onClose={onClose} />);
  await wait(50);
  expect(focused().classList.contains("pui-control-input")).toBe(true);
  await tap($(".pui-dialog-backdrop"), "mouse");
  await wait(50);
  expect(onClose).toHaveBeenCalledTimes(1);
});

function EditingInSheet({ onClose }: { onClose: () => void }) {
  const [title, setTitle] = useState("");
  return (
    <Sheet title="Заявка" onClose={onClose}>
      <Form submit="Сохранить" onSubmit={() => {}}>
        <Input label="Название" value={title} onChange={setTitle} />
      </Form>
    </Sheet>
  );
}

test("Sheet: на телефоне панель с формой касанием мимо не закрывается, с мышью нажатие мимо просит закрыть", async () => {
  touch = true;
  const onClose = vi.fn();
  await render(<EditingInSheet onClose={onClose} />);
  await wait(50);
  await tap($(".pui-dialog-backdrop"), "touch");
  await wait(50);
  expect(onClose).not.toHaveBeenCalled();
  touch = false;
  await tap($(".pui-dialog-backdrop"), "mouse");
  await wait(50);
  expect(onClose).toHaveBeenCalledTimes(1);
});

test("toast: палец держит уведомление, только пока лежит на нём", async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  try {
    await render(<span />);
    await act(async () => toast("Сохранено"));
    const shown = () => document.querySelectorAll(".pui-toast:not([data-leaving])").length;
    const item = document.querySelector(".pui-toast")!;
    await act(async () => void item.dispatchEvent(new PointerEvent("pointerover", { bubbles: true, pointerType: "touch", relatedTarget: document.body })));
    await act(async () => void vi.advanceTimersByTime(9000));
    expect(shown()).toBe(1);
    await act(async () => void item.dispatchEvent(new PointerEvent("pointerout", { bubbles: true, pointerType: "touch", relatedTarget: document.body })));
    await act(async () => void vi.advanceTimersByTime(5100));
    expect(shown()).toBe(0);
  } finally {
    vi.useRealTimers();
  }
});

test("toast: пальцем смахивают вправо или вниз дальше 40 px, короче возвращается, мышь не смахивает", async () => {
  await render(<span />);
  // Уведомления живут в общем месте страницы (.pui-host), мимо помощника $
  const shown = () => document.querySelector<HTMLElement>(".pui-toast:not([data-leaving])")!;
  const swipe = async (pointerType: string, to: { clientX: number; clientY: number }) => {
    const item = shown();
    await pointer(item, "pointerdown", pointerType, { clientX: 100, clientY: 100 });
    await pointer(item, "pointermove", pointerType, to);
    return item;
  };
  await act(async () => toast("Сохранено"));
  let item = await swipe("touch", { clientX: 120, clientY: 101 });
  expect(item.hasAttribute("data-swiping")).toBe(true);
  expect(item.style.getPropertyValue("--pui-toast-swipe")).toBe("20px");
  await pointer(item, "pointerup", "touch", { clientX: 120, clientY: 101 });
  expect(item.hasAttribute("data-leaving")).toBe(false);
  expect(item.hasAttribute("data-swiping")).toBe(false);
  expect(item.style.getPropertyValue("--pui-toast-swipe")).toBe("");

  // Влево не смахивается: поддаётся всё слабее и возвращается
  item = await swipe("touch", { clientX: 0, clientY: 100 });
  expect(item.style.getPropertyValue("--pui-toast-swipe")).toBe("-10px");
  await pointer(item, "pointerup", "touch", { clientX: 0, clientY: 100 });
  expect(item.hasAttribute("data-leaving")).toBe(false);

  item = await swipe("touch", { clientX: 160, clientY: 105 });
  await pointer(item, "pointerup", "touch", { clientX: 160, clientY: 105 });
  expect(item.getAttribute("data-swipe")).toBe("right");
  expect(item.hasAttribute("data-leaving")).toBe(true);

  await act(async () => toast("Удалено"));
  item = await swipe("touch", { clientX: 102, clientY: 150 });
  expect(item.style.getPropertyValue("--pui-toast-swipe")).toBe("0px");
  await pointer(item, "pointerup", "touch", { clientX: 102, clientY: 150 });
  expect(item.getAttribute("data-swipe")).toBe("down");

  await act(async () => toast("Отправлено"));
  item = await swipe("mouse", { clientX: 200, clientY: 100 });
  await pointer(item, "pointerup", "mouse", { clientX: 200, clientY: 100 });
  expect(item.hasAttribute("data-leaving")).toBe(false);
  expect(item.style.getPropertyValue("--pui-toast-swipe")).toBe("");
  await tap(shown().querySelector(".pui-icon-button")!, "mouse");
  await wait(550);
  expect(document.querySelectorAll(".pui-toast:not([data-leaving])")).toHaveLength(0);
});

// ──────────────────────────── доска

type Item = { id: string; title: string; status: string };
const ITEMS: Item[] = [
  { id: "1", title: "Монитор", status: "new" },
  { id: "2", title: "Кресло", status: "work" },
];
const desk = (onMove = () => {}) => (
  <Board
    ariaLabel="Заявки"
    items={ITEMS}
    columns={[
      { id: "new", title: "Новые" },
      { id: "work", title: "В работе" },
    ]}
    columnOf={(item) => item.status}
    itemKey={(item) => item.id}
    card={(item) => <BoardCard title={item.title} />}
    onMove={onMove}
  />
);

test("Board: на телефоне карточки не перетаскиваются, их перемещает меню, видное без наведения", async () => {
  touch = true;
  await render(desk());
  const cards = all(".pui-board-card");
  expect(cards.map((card) => card.getAttribute("draggable"))).toEqual(["false", "false"]);
  expect(cards.every((card) => card.classList.contains("pui-board-movable"))).toBe(true);
  expect(all(".pui-board-menu button").map((b) => b.getAttribute("aria-label"))).toEqual(["Переместить", "Переместить"]);
  // Кнопка меню прячется только там, где есть наведение
  const css = readFileSync("src/ui/css/60-data.css", "utf8");
  expect(css).toMatch(/@media \(hover: hover\) \{\s*\.pui-board-menu > button \{ opacity: 0; \}/);
});

test("Board: с мышью карточки перетаскивают", async () => {
  await render(desk());
  expect(all(".pui-board-card").map((card) => card.getAttribute("draggable"))).toEqual(["true", "true"]);
});

// ──────────────────────────── календари

test("CalendarMonth: с onDayClick в узком месте маленький месяц над списком, день выбирают и стрелками", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 2, 12));
  try {
    const onDayClick = vi.fn();
    await render(<CalendarMonth ariaLabel="Дежурства" month="2026-12" onMonthChange={() => {}} events={[{ id: 1, title: "Релиз", start: "2026-12-03" }]} onDayClick={onDayClick} />);
    const mini = $(".pui-month-agenda > .pui-month-mini");
    expect(mini.getAttribute("role")).toBe("grid");
    const days = all(".pui-month-mini-day", mini);
    expect(days).toHaveLength(35);
    const third = days.find((day) => day.dataset.date === "2026-12-03")!;
    expect(third.getAttribute("aria-label")).toBe("3 декабря 2026, четверг, 1 событие");
    expect(all(".pui-month-mini-dot", third)).toHaveLength(1);
    await tap(third, "touch");
    expect(onDayClick).toHaveBeenLastCalledWith("2026-12-03");
    third.focus();
    await key(third, "ArrowRight");
    expect(focused().classList.contains("pui-month-mini-day")).toBe(true);
    expect(focused().dataset.date).toBe("2026-12-04");
  } finally {
    vi.useRealTimers();
  }
});

test("CalendarMonth: без onDayClick маленького месяца нет, ячейки не нажимаются", async () => {
  await render(<CalendarMonth ariaLabel="Дежурства" month="2026-12" onMonthChange={() => {}} events={[]} />);
  expect(all(".pui-month-mini")).toHaveLength(0);
  expect(all(".pui-month-clickable")).toHaveLength(0);
});

test("CalendarWeek: пальцем первое касание показывает время, повторное по нему бронирует", async () => {
  const onSlotClick = vi.fn();
  await render(<CalendarWeek ariaLabel="Переговорка" date="2026-12-02" onDateChange={() => {}} events={[]} onSlotClick={onSlotClick} />);
  const column = $(".pui-week-col[data-day='2026-12-02']");
  stubRect(column, { top: 0, width: 300, height: 1152 });
  // 13:00 это 624 пикселя от начала дня
  await tap(column, "touch", { clientY: 630 });
  expect(onSlotClick).not.toHaveBeenCalled();
  const ghost = $(".pui-week-ghost[data-touch]", column);
  expect(text(ghost)).toBe("13:00");
  expect(all("svg", ghost)).toHaveLength(1);
  // Касание мимо показанного времени переносит его
  await tap(column, "touch", { clientY: 660 });
  expect(onSlotClick).not.toHaveBeenCalled();
  expect(text($(".pui-week-ghost[data-touch]", column))).toBe("13:30");
  await tap(column, "touch", { clientY: 665 });
  expect(onSlotClick).toHaveBeenLastCalledWith({ date: "2026-12-02", time: "13:30" });
  expect(all(".pui-week-ghost", column)).toHaveLength(0);
});

test("CalendarWeek: мышью бронь первым нажатием, без onSlotClick колонка нажатий не ловит", async () => {
  const onSlotClick = vi.fn();
  await render(<CalendarWeek ariaLabel="Переговорка" date="2026-12-02" onDateChange={() => {}} events={[]} onSlotClick={onSlotClick} />);
  const column = $(".pui-week-col[data-day='2026-12-02']");
  stubRect(column, { top: 0, width: 300, height: 1152 });
  await tap(column, "mouse", { clientY: 630 });
  expect(onSlotClick).toHaveBeenLastCalledWith({ date: "2026-12-02", time: "13:00" });
  // React вешает onclick на узел с обработчиком: без него браузер телефона не мигает всей колонкой
  await act(async () => root!.unmount());
  root = undefined;
  await render(<CalendarWeek ariaLabel="Переговорка" date="2026-12-02" onDateChange={() => {}} events={[]} />);
  expect((all(".pui-week-col")[2] as HTMLElement & { onclick: unknown }).onclick).toBeNull();
});

test("CalendarWeek: под пальцем час 64 пикселя, событие не ниже получаса", async () => {
  touch = true;
  const events = [
    { id: 1, title: "Планёрка", start: "2026-12-02T10:00", end: "2026-12-02T10:30" },
    { id: 2, title: "Разбор", start: "2026-12-02T10:30", end: "2026-12-02T11:00" },
    { id: 3, title: "Кофе", start: "2026-12-02T12:00", end: "2026-12-02T12:15" },
  ];
  const onSlotClick = vi.fn();
  await render(<CalendarWeek ariaLabel="Переговорка" date="2026-12-02" onDateChange={() => {}} events={events} onOpen={() => {}} onSlotClick={onSlotClick} />);
  expect($(".pui-week").style.getPropertyValue("--pui-week-hour")).toBe("64px");
  const [meeting, review, coffee] = all(".pui-week-col[data-day='2026-12-02'] .pui-week-event");
  expect(meeting!.style.top).toBe("641px");
  expect(meeting!.style.height).toBe("31px");
  // Время по-прежнему пропорционально: получасовые подряд не расходятся в колонки
  expect(review!.style.top).toBe("673px");
  expect([meeting!.style.width, review!.style.width]).toEqual(["calc((100% - 6px) / 1 - 2px)", "calc((100% - 6px) / 1 - 2px)"]);
  // 15 минут под пальцем тоже 30 пикселей, а не 18
  expect(coffee!.style.height).toBe("31px");
  expect(all(".pui-week-hours > span")[12]!.style.top).toBe("832px");
  // Касание отсчитывает время по той же высоте: 13:00 это 832 пикселя
  const column = $(".pui-week-col[data-day='2026-12-02']");
  stubRect(column, { top: 0, width: 300, height: 1536 });
  await tap(column, "touch", { clientY: 840 });
  expect(text($(".pui-week-ghost[data-touch]", column))).toBe("13:00");
  expect($(".pui-week-ghost[data-touch]", column).style.height).toBe("31px");
  await tap(column, "touch", { clientY: 850 });
  expect(onSlotClick).toHaveBeenLastCalledWith({ date: "2026-12-02", time: "13:00" });
  // Мышью час 48
  touch = false;
  await render(<CalendarWeek key="mouse" ariaLabel="Переговорка" date="2026-12-02" onDateChange={() => {}} events={events} onOpen={() => {}} />);
  expect($(".pui-week").style.getPropertyValue("--pui-week-hour")).toBe("48px");
  expect($(".pui-week-event").style.top).toBe("481px");
});

test("CalendarWeek и CalendarMonth: событие без onEventClick под пальцем открывает название целиком и время, мышью подсказка", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 2, 12));
  try {
    touch = true;
    const long = "Созвон с подрядчиком по договору поставки оборудования для нового офиса";
    const events = [
      { id: 1, title: long, start: "2026-12-02T10:00", end: "2026-12-02T10:30" },
      { id: 2, title: "Ремонт", start: "2026-12-04", tone: "gray" as const },
    ];
    await render(<CalendarWeek ariaLabel="Переговорка" date="2026-12-02" onDateChange={() => {}} events={events} />);
    const event = $(".pui-week-event");
    expect(event.tagName).toBe("BUTTON");
    expect(event.getAttribute("aria-label")).toBe(`${long}, 2 декабря, 10:00–10:30`);
    await tap(event, "touch");
    await wait(300);
    expect(text($(".pui-sched-peek-title"))).toBe(long);
    expect(text($(".pui-sched-peek-meta"))).toBe("Среда, 2 декабря, 10:00–10:30");
    const bar = $(".pui-week-bar");
    expect(bar.tagName).toBe("BUTTON");
    await tap(bar, "touch");
    await wait(300);
    expect(text(all(".pui-sched-peek-title").at(-1)!)).toBe("Ремонт");
    expect(text(all(".pui-sched-peek-meta").at(-1)!)).toBe("Пятница, 4 декабря, весь день");
    // Месяц: та же панель у события сетки
    await render(<CalendarMonth key="month" ariaLabel="Отпуска" month="2026-12" onMonthChange={() => {}} events={[{ id: 3, title: long, start: "2026-12-09" }]} />);
    const chip = $(".pui-month-event");
    expect(chip.tagName).toBe("BUTTON");
    await tap(chip, "touch");
    await wait(300);
    expect(text(all(".pui-sched-peek-title").at(-1)!)).toBe(long);
    expect(text(all(".pui-sched-peek-meta").at(-1)!)).toBe("Среда, 9 декабря, весь день");
    // Мышью событие не кнопка: название целиком и время в подсказке
    touch = false;
    await render(<CalendarWeek key="mouse" ariaLabel="Переговорка" date="2026-12-02" onDateChange={() => {}} events={events} />);
    expect($(".pui-week-event").tagName).toBe("DIV");
    expect($(".pui-week-event").title).toBe(`${long}, 2 декабря, 10:00–10:30`);
    expect($(".pui-week-bar").title).toBe("Ремонт, 4 декабря, весь день");
    await render(<CalendarMonth key="month-mouse" ariaLabel="Отпуска" month="2026-12" onMonthChange={() => {}} events={[{ id: 3, title: long, start: "2026-12-09" }]} />);
    expect($(".pui-month-event").tagName).toBe("DIV");
    expect($(".pui-month-event").title).toBe(`${long}, 9 декабря, весь день`);
  } finally {
    vi.useRealTimers();
  }
});

const ROWS = [{ id: "anna", name: "Анна Иванова" }];
const TRIP: CalendarEvent[] = [{ id: 7, row: "anna", start: "2026-12-14", end: "2026-12-18", title: "Командировка" }];

test("Timeline: пальцем первое касание отмечает день над шкалой, повторное выбирает", async () => {
  const onDayClick = vi.fn();
  await render(<Timeline ariaLabel="Отпуска" date="2026-12-01" onDateChange={() => {}} rows={ROWS} events={[]} onDayClick={onDayClick} />);
  const track = $(".pui-timeline-track");
  stubRect(track, { left: 0, width: 310, height: 36 });
  // День шириной 10 пикселей: 5 декабря с 40 по 50
  await tap(track, "touch", { clientX: 45 });
  expect(onDayClick).not.toHaveBeenCalled();
  expect($(".pui-sched-days > [data-hover]").textContent).toBe("5");
  // Отметка касания своя, цветом: серая слилась бы с выходными
  expect($(".pui-timeline-ghost[data-touch]", track).style.gridColumn).toBe("5");
  // Соседний день переносит отметку, повторное касание выбирает
  await tap(track, "touch", { clientX: 75 });
  expect(onDayClick).not.toHaveBeenCalled();
  expect($(".pui-sched-days > [data-hover]").textContent).toBe("8");
  await tap(track, "touch", { clientX: 79 });
  expect(onDayClick).toHaveBeenLastCalledWith({ row: ROWS[0], date: "2026-12-08" });
  expect(all(".pui-sched-days > [data-hover]")).toHaveLength(0);
});

test("Timeline: полоса без onEventClick от касания показывает надпись и период под строкой", async () => {
  await render(<Timeline ariaLabel="Отпуска" date="2026-12-01" onDateChange={() => {}} rows={ROWS} events={TRIP} />);
  const bar = $(".pui-timeline-bar");
  await tap(bar, "mouse");
  expect(all(".pui-timeline-said")).toHaveLength(0);
  await tap(bar, "touch");
  expect(text($(".pui-timeline-said"))).toBe("Командировка, 14–18 декабря");
  expect($(".pui-timeline-said").getAttribute("aria-hidden")).toBe("true");
  await tap(bar, "touch");
  expect(all(".pui-timeline-said")).toHaveLength(0);
});

test("Timeline: касание рядом с узкой полосой попадает в неё, если свободные дни не нажимаются", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 2, 12));
  try {
    touch = true;
    const duty: CalendarEvent[] = [{ id: 9, row: "anna", start: "2026-12-05", title: "Дежурство" }];
    const onEventClick = vi.fn();
    const shown = async (props: { onOpen?: (event: CalendarEvent) => void; onDayClick?: () => void }, key: string) => {
      await render(<Timeline key={key} ariaLabel="Дежурства" date="2026-12-01" onDateChange={() => {}} rows={ROWS} events={duty} {...props} />);
      const track = $(".pui-timeline-track");
      stubRect(track, { left: 0, width: 310, height: 32 });
      stubRect($(".pui-timeline-bar", track), { left: 40, width: 10, height: 32 });
      return track;
    };
    let track = await shown({ onOpen: onEventClick }, "click");
    // Полоса 10 пикселей ловит касание в 18 от своей середины: 58 это 13 от неё
    await tap(track, "touch", { clientX: 58, clientY: 16 });
    expect(onEventClick).toHaveBeenCalledTimes(1);
    expect(onEventClick).toHaveBeenLastCalledWith(duty[0]);
    await tap(track, "touch", { clientX: 70, clientY: 16 });
    expect(onEventClick).toHaveBeenCalledTimes(1);
    // Мышь попадает точно
    await tap(track, "mouse", { clientX: 58, clientY: 16 });
    expect(onEventClick).toHaveBeenCalledTimes(1);
    // С onDayClick касание свободного дня рядом отмечает день, а не полосу
    track = await shown({ onOpen: onEventClick, onDayClick: () => {} }, "days");
    await tap(track, "touch", { clientX: 58, clientY: 16 });
    expect($(".pui-sched-days > [data-hover]").textContent).toBe("6");
    expect(onEventClick).toHaveBeenCalledTimes(1);
    // Без onEventClick касание рядом показывает надпись и период под строкой
    track = await shown({}, "said");
    await tap(track, "touch", { clientX: 58, clientY: 16 });
    expect(text($(".pui-timeline-said"))).toBe("Дежурство, 5 декабря");
  } finally {
    vi.useRealTimers();
  }
});

// ──────────────────────────── графики

type Month = { month: string; sum: number };
const MONTHS: Month[] = [
  { month: "2026-10", sum: 12500 },
  { month: "2026-11", sum: 18000 },
];

test("BarChart: пальцем первое касание показывает значение, второе по тому же столбцу нажимает", async () => {
  const onClick = vi.fn();
  await render(<BarChart ariaLabel="Выручка" data={MONTHS} category={(m) => m.month} series={[{ label: "Выручка", value: (m) => m.sum }]} onClick={onClick} />);
  const [first, second] = all(".pui-bar-band");
  await tap(first!, "touch");
  expect(onClick).not.toHaveBeenCalled();
  expect(document.querySelector(".pui-chart-tip")).not.toBeNull();
  await tap(second!, "touch");
  expect(onClick).not.toHaveBeenCalled();
  await tap(second!, "touch");
  expect(onClick).toHaveBeenLastCalledWith(MONTHS[1]);
  await tap(first!, "mouse");
  expect(onClick).toHaveBeenLastCalledWith(MONTHS[0]);
});

test("BarChart и DonutChart: без onClick поле графика нажатий не ловит", async () => {
  await render(
    <>
      <BarChart ariaLabel="Выручка" data={MONTHS} category={(m) => m.month} series={[{ label: "Выручка", value: (m) => m.sum }]} />
      <DonutChart ariaLabel="Доли" data={MONTHS} category={(m) => m.month} value={(m) => m.sum} />
    </>
  );
  expect(($(".pui-chart-plot") as HTMLElement & { onclick: unknown }).onclick).toBeNull();
  expect(($(".pui-donut-body") as HTMLElement & { onclick: unknown }).onclick).toBeNull();
});

test("DonutChart: пальцем первое касание показывает часть, второе нажимает", async () => {
  const onClick = vi.fn();
  await render(<DonutChart ariaLabel="Доли" data={MONTHS} category={(m) => m.month} value={(m) => m.sum} onClick={onClick} />);
  const row = all(".pui-donut-legend > li")[1]!;
  await tap(row, "touch");
  expect(onClick).not.toHaveBeenCalled();
  await tap(row, "touch");
  expect(onClick).toHaveBeenLastCalledWith(MONTHS[1]);
});

// ──────────────────────────── ползунки

function HeldSlider({ commit }: { commit: (value: number) => void }) {
  const [value, setValue] = useState(20);
  return <Slider label="Порог" value={value} onChange={setValue} onCommit={commit} />;
}
// Полоса 214 px: центр ползунка ходит от 7 до 207, значение 0…100
const across = (ratio: number) => 7 + ratio * 200;

test("Slider пальцем: касание ставит ползунок, движение вбок тянет, вертикальный жест ничего не меняет", async () => {
  const commit = vi.fn();
  await render(<HeldSlider commit={commit} />);
  const box = $(".pui-slider-box");
  const input = $<HTMLInputElement>(".pui-slider-input");
  stubRect(box, { left: 0, width: 214, height: 20 });
  await pointer(box, "pointerdown", "touch", { clientX: across(0.6), clientY: 10 });
  expect(input.value).toBe("20");
  await pointer(box, "pointerup", "touch", { clientX: across(0.6), clientY: 10 });
  expect(input.value).toBe("60");
  expect(commit.mock.calls).toEqual([[60]]);
  expect(focused()).toBe(input);

  await pointer(box, "pointerdown", "touch", { clientX: across(0.6), clientY: 10 });
  await pointer(box, "pointermove", "touch", { clientX: across(0.61), clientY: 10 });
  expect(input.value).toBe("60");
  await pointer(box, "pointermove", "touch", { clientX: across(0.8), clientY: 12 });
  expect(input.value).toBe("80");
  expect(all(".pui-slider-bubble")).toHaveLength(1);
  await pointer(box, "pointerup", "touch", { clientX: across(0.8), clientY: 12 });
  expect(commit.mock.calls.at(-1)).toEqual([80]);
  expect(all(".pui-slider-bubble")).toHaveLength(0);

  // Жест вниз забрала прокрутка экрана
  await pointer(box, "pointerdown", "touch", { clientX: across(0.3), clientY: 10 });
  await pointer(box, "pointermove", "touch", { clientX: across(0.31), clientY: 40 });
  await pointer(box, "pointercancel", "touch", { clientX: across(0.31), clientY: 40 });
  expect(input.value).toBe("80");
  expect(commit).toHaveBeenCalledTimes(2);
});

test("RangeSlider пальцем: из одной точки едет тот ползунок, в чью сторону повели", async () => {
  const seen: NumberRange[] = [];
  function Held() {
    const [value, setValue] = useState<NumberRange>({ from: 50, to: 50 });
    return (
      <RangeSlider
        label="Цена"
        value={value}
        onChange={(next) => {
          seen.push(next);
          setValue(next);
        }}
      />
    );
  }
  await render(<Held />);
  const box = $(".pui-slider-box");
  stubRect(box, { left: 0, width: 214, height: 20 });
  await pointer(box, "pointerdown", "touch", { clientX: across(0.5), clientY: 10 });
  await pointer(box, "pointermove", "touch", { clientX: across(0.3), clientY: 10 });
  await pointer(box, "pointerup", "touch", { clientX: across(0.3), clientY: 10 });
  expect(seen.at(-1)).toEqual({ from: 30, to: 50 });
  expect(focused().getAttribute("aria-label")).toBe("Цена, от");
});

// ──────────────────────────── CSS для пальца

const CSS_DIR = "src/ui/css";
const sheets = readdirSync(CSS_DIR)
  .filter((name) => name.endsWith(".css"))
  .map((name) => ({ name, css: readFileSync(`${CSS_DIR}/${name}`, "utf8") }));

/** Правила со списком @-блоков вокруг: `@layer`, `@media`, `@container`. */
function rulesOf(source: string) {
  const css = source.replace(/\/\*[\s\S]*?\*\//g, "");
  const out: { selector: string; body: string; around: string[] }[] = [];
  const stack: string[] = [];
  let start = 0;
  for (let i = 0; i < css.length; i++) {
    if (css[i] === "{") {
      const prelude = css.slice(start, i).trim();
      if (prelude.startsWith("@")) {
        stack.push(prelude);
        start = i + 1;
      } else {
        const end = css.indexOf("}", i);
        out.push({ selector: prelude, body: css.slice(i + 1, end).trim(), around: [...stack] });
        i = end;
        start = end + 1;
      }
    } else if (css[i] === "}") {
      stack.pop();
      start = i + 1;
    }
  }
  return out;
}

test("CSS: наведение только там, где оно есть, иначе на телефоне нажатое остаётся подсвеченным", () => {
  const sticky = sheets.flatMap(({ name, css }) =>
    rulesOf(css)
      .filter((rule) => rule.selector.includes(":hover") && rule.body !== "filter: none;" && !rule.around.includes("@media (hover: hover)"))
      .map((rule) => `${name}: ${rule.selector}`)
  );
  expect(sticky).toEqual([]);
});

test("CSS: строка «Показать ещё» подсвечивается наведением только с мышью, пальцем пока нажата", () => {
  const rules = sheets.flatMap(({ css }) => rulesOf(css)).filter((rule) => rule.selector.includes(".pui-more-button"));
  const hover = rules.filter((rule) => rule.selector.includes(":hover"));
  expect(hover.length).toBeGreaterThan(0);
  expect(hover.every((rule) => rule.around.includes("@media (hover: hover)"))).toBe(true);
  expect(rules.some((rule) => rule.selector.includes(":active") && rule.around.includes("@media (hover: none)"))).toBe(true);
});

test("CSS: на телефоне шрифт того же размера, без вспышки касания, места нажатия кнопок от 44 px", () => {
  const rules = sheets.flatMap(({ css }) => rulesOf(css));
  const coarse = (selector: string) => rules.filter((rule) => rule.selector.includes(selector) && rule.around.includes("@media (pointer: coarse)"));
  // Шрифт на касании не отличается от обычного: ни одно правило касания не задаёт font-size
  expect(rules.filter((rule) => rule.around.includes("@media (pointer: coarse)") && /font-size/.test(rule.body)).map((rule) => rule.selector)).toEqual([]);
  // Фильтр в строке фильтров виден в 36, а место нажатия у него 44, как у кнопок
  expect(coarse(".pui-field-filter .pui-choice-button::after")[0]?.body).toContain("inset: min(0px, (100% - 44px) / 2)");
  expect(rules.find((rule) => rule.selector === "html")?.body).toContain("-webkit-tap-highlight-color: transparent");
  expect(coarse(":is(.pui-button, .pui-icon-button, .pui-link)::after")[0]?.body).toContain("inset: min(0px, (100% - 44px) / 2)");
  expect(coarse(".pui-menu-item")[0]?.body).toBe("min-height: 44px;");
  // Строки-действия внизу карточки стоят вплотную: под пальцем по 44, как пункты меню
  expect(coarse(".pui-card-footer > .pui-button")[0]?.body).toBe("min-height: 44px;");
  // Строка «Показать ещё» в конце списка и таблицы: под пальцем 44
  expect(coarse(".pui-more-button").some((rule) => rule.selector === ".pui-more-button" && rule.body === "min-height: 44px;")).toBe(true);
  // Сочетание клавиш на телефоне не нажать: в меню его не видно
  expect(rules.some((rule) => rule.selector.startsWith(".pui-menu-end:has(> .pui-kbd)") && rule.around.includes("@media (hover: none) and (pointer: coarse)"))).toBe(true);
  // Долгое нажатие открывает ContextMenu и не выделяет текст под пальцем
  expect(coarse(".pui-context-area")[0]?.body).toContain("user-select: none");
  expect(coarse(".pui-context-row")[0]?.body).toContain("user-select: none");
});

test("CSS: без наведения теги карточки сотрудника переносятся, а статус написан словами: подсказок там нет", () => {
  const rules = rulesOf(readFileSync(`${CSS_DIR}/70-text.css`, "utf8"));
  const hover = (rule: { around: string[] }) => rule.around.includes("@media (hover: hover)");
  // «+N» с подсказками у кружков и прятанье лишних тегов только с мышью, без неё теги идут в несколько строк
  const more = rules.filter((rule) => rule.selector === ".pui-pcard-more" && rule.body.includes("display: flex"));
  expect(more.length).toBeGreaterThan(0);
  expect(more.every(hover)).toBe(true);
  const over = rules.filter((rule) => rule.selector.includes(".pui-pcard-over"));
  expect(over.length).toBeGreaterThan(0);
  expect(over.every(hover)).toBe(true);
  expect(rules.find((rule) => rule.selector === ".pui-pcard-tags" && !hover(rule))?.body).toContain("flex-wrap: wrap");
  expect(rules.find((rule) => rule.selector === ".pui-pcard-more, .pui-pcard-measure" && !hover(rule))?.body).toBe("display: none;");
  // Название и срок статуса рядом с эмодзи прячутся только с мышью: у неё есть подсказка
  const hidden = rules.filter((rule) => rule.selector === ".pui-status-text" && rule.body.includes("display: none"));
  expect(hidden.length).toBe(1);
  expect(hidden.every(hover)).toBe(true);
  // Рядом с названием эмодзи занимает свою ширину и на него не наезжает
  expect(rules.some((rule) => rule.selector === ".pui-status-emoji" && rule.body.includes("width: auto") && !hover(rule))).toBe(true);
  // В узкой карточке сжимается название статуса, а не имя
  expect(rules.find((rule) => rule.selector === ".pui-pcard-line > .pui-status")?.body).toContain("flex-shrink: 1000");
});

test("CSS: ряды, что прокручиваются вбок, на краю не тянут за собой экран и Пачку", () => {
  const rules = sheets.flatMap(({ css }) => rulesOf(css));
  for (const row of [".pui-segments", ".pui-tabs-list", ".pui-carousel-track"]) {
    const own = rules.filter((rule) => rule.selector === row && rule.body.includes("overflow-x: auto") || rule.selector === row && rule.body.includes("overflow: auto hidden"));
    expect(own.length, row).toBeGreaterThan(0);
    expect(own.some((rule) => rule.body.includes("overscroll-behavior-x: contain")), row).toBe(true);
  }
});

test("CSS: календари под пальцем: строки месяца 26 с шагом 28, нажатый день светлеет целиком", () => {
  const rules = rulesOf(readFileSync(`${CSS_DIR}/76-calendars.css`, "utf8"));
  const coarse = rules.filter((rule) => rule.around.includes("@media (pointer: coarse)"));
  expect(coarse.find((rule) => rule.selector === ".pui-month")?.body).toBe("--pui-month-pitch: 28px; --pui-month-chip: 26px;");
  expect(coarse.find((rule) => rule.selector === ".pui-month-week")?.body).toBe("min-height: 122px;");
  const pressed = rules.find((rule) => rule.selector.startsWith(".pui-month-clickable:active:not(") && rule.around.includes("@media (hover: none)"));
  expect(pressed?.body).toContain("background-image: linear-gradient(var(--pui-sched-hover), var(--pui-sched-hover))");
  expect(rules.some((rule) => rule.selector.startsWith(".pui-month-clickable:hover:not(") && rule.around.includes("@media (hover: hover)"))).toBe(true);
  expect(rules.some((rule) => rule.selector.includes("button.pui-month-day:active") && rule.around.includes("@media (hover: none)"))).toBe(true);
});

test("CSS: комментарии доски под пальцем: у метки место нажатия 44, кнопки шапки ветки стоят с шагом 44", () => {
  const coarse = rulesOf(readFileSync(`${CSS_DIR}/80-whiteboard.css`, "utf8")).filter((rule) => rule.around.includes("@media (pointer: coarse)"));
  expect(coarse.find((rule) => rule.selector === ".pui-wb-pin::after")?.body).toBe('position: absolute; inset: -4px; content: "";');
  expect(coarse.find((rule) => rule.selector === ".pui-wb-thread-head")?.body).toBe("gap: 16px;");
});
