import { err, ok } from "@pachca/app-sdk";
import { readFileSync } from "node:fs";
import { afterEach, expect, test, vi } from "vitest";
import { StrictMode, act, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { DateInput } from "../src/ui/DateInput.js";
import { DateRangeInput, type DateRange } from "../src/ui/DateRangeInput.js";
import { Dialog } from "../src/ui/Dialog.js";
import { Field } from "../src/ui/Field.js";
import { FileInput, type FileUpload } from "../src/ui/FileInput.js";
import { ColorPicker } from "../src/ui/ColorPicker.tsx";
import { Form } from "../src/ui/Form.js";
import { FormDialog } from "../src/ui/FormDialog.js";
import { Input } from "../src/ui/Input.js";
import { Row } from "../src/ui/Row.js";
import { NumberInput } from "../src/ui/NumberInput.js";
import { Page } from "../src/ui/Page.js";
import { SearchInput } from "../src/ui/SearchInput.js";
import { Select } from "../src/ui/Select.js";
import { Textarea } from "../src/ui/Textarea.js";
import { TimeInput } from "../src/ui/TimeInput.js";
import { useForm, type FormState } from "../src/ui/useForm.js";
import { addMonths, fromText, maskDate, today, toText, weeksOf } from "../src/ui/internal/dates.js";
import { accepts, acceptText, sizeText } from "../src/ui/internal/files.js";
import { formatNumber, keepNumberChars, parseNumber } from "../src/ui/internal/numbers.js";
import { completeTime, maskTime } from "../src/ui/internal/times.js";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const pause = (ms = 0) => act(() => new Promise<void>((done) => setTimeout(done, ms)));
const cleanups: (() => void)[] = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0)) act(cleanup);
  await pause(20);
  for (const child of [...document.body.children]) if (!child.classList.contains("pui-host")) child.remove(); // место уведомлений одно на страницу
  vi.restoreAllMocks();
});

async function render(node: ReactNode) {
  const el = document.createElement("div");
  document.body.append(el);
  const root = createRoot(el);
  await act(async () => root.render(<StrictMode>{node}</StrictMode>));
  cleanups.push(() => root.unmount());
  return { el, rerender: (next: ReactNode) => act(async () => root.render(<StrictMode>{next}</StrictMode>)) };
}

/** Уведомления живут до пяти секунд и попали бы в соседние тесты: их ищут только по классу. */
const all = <E extends Element = HTMLElement>(selector: string) =>
  [...document.querySelectorAll<E>(selector)].filter((e) => selector.includes("pui-toast") || !e.closest(".pui-host"));
const one = <E extends Element = HTMLElement>(selector: string) => {
  const found = all<E>(selector);
  expect(found, selector).toHaveLength(1);
  return found[0]!;
};
const button = (text: string) => {
  const found = all<HTMLButtonElement>("button").find((b) => b.textContent === text || b.getAttribute("aria-label") === text);
  expect(found, text).toBeTruthy();
  return found!;
};
const labelled = (text: string) => {
  const label = all<HTMLLabelElement>("label").find((l) => l.textContent?.replace(" *", "") === text);
  expect(label, text).toBeTruthy();
  return document.getElementById(label!.htmlFor) as HTMLInputElement;
};

/** Набрать текст целиком, как вставкой: курсор в конце. */
async function type(element: HTMLInputElement | HTMLTextAreaElement, text: string) {
  const proto = element.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  await act(async () => {
    Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(element, text);
    if (element.type === "text" || element.tagName === "TEXTAREA") element.setSelectionRange(text.length, text.length);
    element.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
/** Набрать по букве, дописывая к тому, что уже в поле. */
async function typeKeys(element: HTMLInputElement, text: string) {
  for (const char of text) await type(element, element.value + char);
}
async function key(element: Element, name: string, more: KeyboardEventInit = {}) {
  const event = new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true, ...more });
  await act(async () => void element.dispatchEvent(event));
  return event;
}
async function click(element: Element) {
  await act(async () => {
    for (const name of ["pointerdown", "mousedown", "pointerup", "mouseup"]) {
      element.dispatchEvent(new (name.startsWith("p") ? PointerEvent : MouseEvent)(name, { bubbles: true, cancelable: true }));
    }
    (element as HTMLElement).click();
  });
}
const focus = (element: HTMLElement) => act(async () => element.focus());
const blur = (element: HTMLElement) => act(async () => element.blur());

function deferred<T = void>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}

class FunctionError extends Error {
  readonly status = 409;
  readonly code = "taken";
}

/** Поле, чьё значение хранит приложение. */
function Held<V>({ start, seen, children }: { start: V; seen?: (value: V) => void; children: (value: V, set: (value: V) => void) => ReactNode }) {
  const [value, setValue] = useState(start);
  return children(value, (next) => {
    seen?.(next);
    setValue(next);
  });
}

// Input, Textarea, SearchInput, Field

test("Input: подпись, подсказка и ошибка связаны с полем, onChange получает текст и ничего больше", async () => {
  const seen = vi.fn();
  const { rerender } = await render(<Input label="Название" hint="Коротко" value="а" onChange={seen} />);
  const input = labelled("Название");
  expect(document.getElementById(input.getAttribute("aria-describedby")!)?.textContent).toBe("Коротко");
  expect(input.getAttribute("aria-invalid")).toBeNull();
  await type(input, "аб");
  expect(seen.mock.calls).toEqual([["аб"]]);
  expect(input.value).toBe("а"); // значение хранит приложение

  await rerender(<Input label="Название" hint="Коротко" error="Занято" required value="аб" onChange={seen} />);
  expect(input.value).toBe("аб");
  expect(input.getAttribute("aria-invalid")).toBe("true");
  expect(input.required).toBe(true);
  expect(document.getElementById(input.getAttribute("aria-describedby")!)?.textContent).toBe("Занято");
  expect(document.body.textContent).not.toContain("Коротко");
});

test("Input: свой id, ref на сам input, скрытая подпись остаётся подписью", async () => {
  let element: HTMLInputElement | null = null;
  await render(<Input id="title" ref={(node) => void (element = node)} label="Название" hideLabel value="" onChange={() => {}} />);
  expect(labelled("Название").id).toBe("title");
  expect(element).toBe(labelled("Название"));
});

test("Input: отказ промиса из onChange становится уведомлением", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  await render(<Input label="Название" value="" onChange={() => Promise.reject(new Error("нет"))} />);
  await type(labelled("Название"), "а");
  await pause(20);
  expect(log).toHaveBeenCalledTimes(1);
  expect(document.body.textContent).toContain("Не получилось");
});

test("Textarea: значение туда и обратно, Enter не отправляет форму, Ctrl+Enter отправляет", async () => {
  const send = vi.fn();
  await render(
    <Form submit="Отправить" onSubmit={send}>
      <Held start="раз">{(value, set) => <Textarea label="Текст" value={value} onChange={set} />}</Held>
    </Form>
  );
  const area = labelled("Текст") as unknown as HTMLTextAreaElement;
  await type(area, "раз\nдва");
  expect(area.value).toBe("раз\nдва");
  await key(area, "Enter");
  expect(send).not.toHaveBeenCalled();
  await key(area, "Enter", { ctrlKey: true });
  expect(send).toHaveBeenCalledTimes(1);
});

test("SearchInput: крестик и Esc очищают, Esc с пустой строкой уходит дальше, Enter не отправляет форму", async () => {
  const seen = vi.fn();
  const outer = vi.fn();
  await render(
    <div onKeyDown={(event) => outer(event.key)}>
      <Held start="анна" seen={seen}>
        {(value, set) => <SearchInput ariaLabel="Поиск заявок" value={value} onChange={set} />}
      </Held>
    </div>
  );
  const input = one<HTMLInputElement>("input");
  expect(input.getAttribute("aria-label")).toBe("Поиск заявок");
  await click(button("Очистить поиск"));
  expect(seen.mock.calls).toEqual([[""]]);
  expect(document.activeElement).toBe(input);
  expect(all("button")).toHaveLength(0);

  await type(input, "б");
  await key(input, "Escape");
  expect(input.value).toBe("");
  expect(outer).not.toHaveBeenCalled();
  await key(input, "Escape");
  expect(outer.mock.calls).toEqual([["Escape"]]);
  expect((await key(input, "Enter")).defaultPrevented).toBe(true);
});

test("Field: связывает свой элемент, группе даёт имя", async () => {
  await render(
    <>
      <Field label="Свой" hint="Подсказка" required>
        <input type="text" />
      </Field>
      <Field label="Группа">
        <button type="button">а</button>
        <button type="button">б</button>
      </Field>
    </>
  );
  const input = labelled("Свой");
  expect(input.required).toBe(true);
  expect(document.getElementById(input.getAttribute("aria-describedby")!)?.textContent).toBe("Подсказка");
  expect(document.getElementById(one('[role="group"]').getAttribute("aria-labelledby")!)?.textContent).toBe("Группа");
});

test("Field: несколько элементов в div, Row или фрагменте становятся группой с подписью, один свой элемент получает подпись", async () => {
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  const { el } = await render(
    <>
      <Field label="Период">
        <div>
          <input aria-label="с" />
          <input aria-label="по" />
        </div>
      </Field>
      <Field label="Размер">
        <Row>
          <input aria-label="ширина" />
          <input aria-label="высота" />
        </Row>
      </Field>
      <Field label="Цвет">
        <>
          <input aria-label="фон" />
          <input aria-label="текст" />
        </>
      </Field>
      <Field label="Свой ввод">
        <div role="textbox" contentEditable />
      </Field>
    </>
  );
  const describe = (field: Element) => {
    const label = field.querySelector(".pui-field-label")!;
    const group = field.querySelector('[role="group"]');
    return { labelFor: label.getAttribute("for"), group: group?.getAttribute("aria-labelledby") === label.id };
  };
  const [period, size, color, own] = [...el.querySelectorAll(".pui-field")];
  expect([period, size, color].map((field) => describe(field!))).toEqual(Array(3).fill({ labelFor: null, group: true }));
  expect(own!.querySelector('[role="textbox"]')!.id).toBe(own!.querySelector("label")!.htmlFor);
  expect(error.mock.calls).toEqual([]); // фрагмент не получает id и aria
});

test("Field: required форма проверяет у одного родного элемента, у группы не даёт отправить только disabled", async () => {
  const send = vi.fn();
  const { rerender } = await render(
    <Form submit="Создать" onSubmit={send}>
      <Field label="Код" required>
        <input type="text" defaultValue="" />
      </Field>
    </Form>
  );
  await click(button("Создать"));
  expect(send).not.toHaveBeenCalled();
  expect(one(".pui-field-error").textContent).toBe("Пожалуйста, заполните это поле");

  const stars = (disabled: boolean) => (
    <Form key="stars" submit="Оценить" onSubmit={send} disabled={disabled}>
      <Field label="Оценка" required>
        <button type="button">1</button>
        <button type="button">2</button>
      </Field>
    </Form>
  );
  await rerender(stars(false));
  expect(one(".pui-field-label").textContent).toBe("Оценка *");
  await click(button("Оценить"));
  expect(send).toHaveBeenCalledTimes(1);
  await rerender(stars(true));
  await click(button("Оценить"));
  expect(send).toHaveBeenCalledTimes(1);
});

// NumberInput

test("числа: запятая, пробелы, пустое поле это null", () => {
  expect(parseNumber("")).toBe(null);
  expect(parseNumber("-")).toBe(null);
  expect(parseNumber("1,")).toBe(1);
  expect(parseNumber("12 500,5")).toBe(12500.5);
  expect(formatNumber(12500.5)).toBe("12 500,5");
  expect(formatNumber(-1234567)).toBe("-1 234 567");
  expect(formatNumber(2026)).toBe("2026");
  expect(formatNumber(0.0000001)).toBe("0,0000001");
  expect(formatNumber(null)).toBe("");
  expect(keepNumberChars("1.500,50 ₽", true).replace(/\s/g, "")).toBe("1500,50");
  expect(keepNumberChars("-5", false)).toBe("5");
});

test("NumberInput: набор не мешает, значение число, после ухода с поля вид по правилам", async () => {
  const seen = vi.fn();
  await render(
    <Held<number | null> start={null} seen={seen}>
      {(value, set) => <NumberInput label="Сумма" unit="₽" step={0.01} value={value} onChange={set} />}
    </Held>
  );
  const input = labelled("Сумма");
  await focus(input);
  await typeKeys(input, "12500,");
  expect(input.value).toBe("12500,");
  await typeKeys(input, "5");
  expect(seen.mock.calls.map(([v]) => v)).toEqual([1, 12, 125, 1250, 12500, 12500.5]);
  await blur(input);
  expect(input.value).toBe("12 500,5");
  await type(input, "");
  expect(seen).toHaveBeenLastCalledWith(null);
  expect(document.body.textContent).toContain("₽");
});

test("NumberInput: стрелки меняют на шаг и не выходят за пределы", async () => {
  const seen = vi.fn();
  await render(
    <Held<number | null> start={9} seen={seen}>
      {(value, set) => <NumberInput label="Дней" min={1} max={12} value={value} onChange={set} />}
    </Held>
  );
  const input = labelled("Дней");
  await key(input, "ArrowUp");
  await key(input, "ArrowUp", { shiftKey: true });
  await key(input, "PageDown");
  await key(input, "ArrowDown");
  await key(input, "ArrowDown");
  expect(seen.mock.calls.map(([v]) => v)).toEqual([10, 12, 2, 1]);
});

test("NumberInput: шаг в дробях не копит ошибку, пустое поле начинает с минимума", async () => {
  const seen = vi.fn();
  await render(
    <Held<number | null> start={0.1} seen={seen}>
      {(value, set) => <NumberInput label="Доля" step={0.1} value={value} onChange={set} />}
    </Held>
  );
  await key(labelled("Доля"), "ArrowUp");
  await key(labelled("Доля"), "ArrowUp");
  expect(seen.mock.calls.map(([v]) => v)).toEqual([0.2, 0.3]);
  const first = vi.fn();
  await render(<NumberInput label="Мест" min={4} value={null} onChange={first} />);
  await key(labelled("Мест"), "ArrowUp");
  expect(first.mock.calls).toEqual([[4]]);
});

test("NumberInput: за пределами и дробь вместо целого показывают ошибку после ухода с поля", async () => {
  await render(
    <Held<number | null> start={5}>{(value, set) => <NumberInput label="Дней" min={1} max={28} value={value} onChange={set} />}</Held>
  );
  const input = labelled("Дней");
  await focus(input);
  await type(input, "30");
  expect(input.getAttribute("aria-invalid")).toBeNull();
  await blur(input);
  expect(one('[role="alert"]').textContent).toBe("Не больше 28");
  await focus(input);
  await type(input, "1,5");
  await blur(input);
  expect(one('[role="alert"]').textContent).toBe("Только целое число");
  await type(input, "7");
  await blur(input);
  expect(all('[role="alert"]')).toHaveLength(0);
});

test("NumberInput: значение поменяли снаружи, пока в поле курсор: поле показывает новое, а не набранное", async () => {
  function Add() {
    const form = useForm({ amount: null as number | null });
    return (
      <Form submit="Добавить" onSubmit={() => form.reset()}>
        <NumberInput label="Сумма" required {...form.field("amount")} />
        <output>{String(form.values.amount)}</output>
      </Form>
    );
  }
  const { el } = await render(<Add />);
  const input = labelled("Сумма");
  await focus(input);
  await type(input, "500");
  expect(el.querySelector("output")!.textContent).toBe("500");
  await act(async () => el.querySelector("form")!.requestSubmit());
  await pause(10);
  expect(el.querySelector("output")!.textContent).toBe("null");
  expect(document.activeElement).toBe(input);
  expect(input.value).toBe(""); // следующая цифра не допишется к «500», а пустое обязательное поле не пройдёт
  await typeKeys(input, "3");
  expect(el.querySelector("output")!.textContent).toBe("3");

  // Приложение ограничивает число само: поле показывает то, что оно хранит, и на пределе тоже
  await render(
    <Held<number | null> start={null}>{(value, set) => <NumberInput label="Дни" value={value} onChange={(v) => set(v === null ? null : Math.min(v, 10))} />}</Held>
  );
  const days = labelled("Дни");
  await focus(days);
  await typeKeys(days, "15");
  expect(days.value).toBe("10");
  await typeKeys(days, "0");
  expect(days.value).toBe("10");
});

test("NumberInput: значение, которое приложение сохраняет промисом, не стирает набранное, пока промис идёт", async () => {
  const saved: ((value: number | null) => void)[] = [];
  function Remote() {
    const [value, setValue] = useState<number | null>(null);
    return (
      <NumberInput
        label="Бюджет"
        value={value}
        onChange={(next) => new Promise<void>((done) => saved.push((v) => (setValue(v), done())))}
      />
    );
  }
  await render(<Remote />);
  const input = labelled("Бюджет");
  await focus(input);
  await typeKeys(input, "12");
  expect(input.value).toBe("12");
  await act(async () => saved[0]!(1));
  expect(input.value).toBe("12"); // ответ на «1» пришёл, второй промис ещё идёт
  await act(async () => saved[1]!(12));
  expect(input.value).toBe("12");
});

test("NumberInput: запятая и лишняя буква посередине не уводят курсор в конец", async () => {
  const seen = vi.fn();
  await render(
    <Held<number | null> start={1234} seen={seen}>{(value, set) => <NumberInput label="Цена" step={0.01} value={value} onChange={set} />}</Held>
  );
  const input = labelled("Цена");
  await focus(input);
  /** Вставить знаки на место курсора, как при наборе. */
  const insert = async (text: string, at: number) => {
    const next = input.value.slice(0, at) + text + input.value.slice(at);
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, next);
      input.setSelectionRange(at + text.length, at + text.length);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
  };
  await insert(".", 2);
  expect([input.value, input.selectionStart]).toEqual(["12,34", 3]);
  await insert("5", input.selectionStart!);
  expect([input.value, seen.mock.lastCall]).toEqual(["12,534", [12.534]]);
  await insert("ю", 1);
  expect([input.value, input.selectionStart]).toEqual(["12,534", 1]);
  await insert("9", input.selectionStart!);
  expect(input.value).toBe("192,534");
});

// Даты

test("даты: год из двух цифр ближе к сегодня и внутри пределов", () => {
  const year = new Date().getFullYear();
  expect(fromText("15.03.85")).toBe("1985-03-15");
  expect(fromText("15.03.10")).toBe("2010-03-15");
  expect(fromText(`01.01.${String(year + 20).slice(2)}`)).toBe(`${year + 20}-01-01`);
  expect(fromText(`01.01.${String(year + 21).slice(2)}`)).toBe(`${year + 21 - 100}-01-01`);
  // Предел решает, когда угадать нельзя: дата рождения не в будущем, срок договора не в прошлом
  expect(fromText("15.03.30", undefined, "2026-12-02")).toBe("1930-03-15");
  expect(fromText("15.03.60", "2026-12-02")).toBe("2060-03-15");
});

test("DateInput: пределы с временем работают как день, значение не в виде YYYY-MM-DD поле не угадывает и называет", async () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const seen = vi.fn();
  await render(
    <Held start="" seen={seen}>{(value, set) => <DateInput label="Срок" min="2026-12-02T08:15:00.000Z" max="2027-01-01T00:00:00Z" value={value} onChange={set} />}</Held>
  );
  const input = labelled("Срок");
  await focus(input);
  await type(input, "02.12.2026");
  await blur(input);
  expect(seen.mock.calls).toEqual([["2026-12-02"]]);
  await focus(input);
  await type(input, "01.12.2026");
  await blur(input);
  expect(one('[role="alert"]').textContent).toBe("Не раньше 02.12.2026");
  expect(warn).not.toHaveBeenCalled();

  await render(<DateInput label="Сдать" value="2026-12-02T10:00:00.000Z" min="завтра" onChange={() => {}} />);
  expect(labelled("Сдать").value).toBe("");
  expect(warn.mock.calls.map(([text]) => text)).toEqual([
    "@pachca/app-react/ui: DateInput: value принимает дату YYYY-MM-DD или пустую строку, а получил «2026-12-02T10:00:00.000Z». Поле показано пустым",
    "@pachca/app-react/ui: DateInput: min принимает дату YYYY-MM-DD, а получил «завтра». Предел не действует",
  ]);
});

test("даты: разбор, вид и счёт без часового пояса", () => {
  expect(fromText("02.12.2026")).toBe("2026-12-02");
  expect(fromText("2.12.26")).toBe("2026-12-02");
  expect(fromText("31.02.2026")).toBeUndefined();
  expect(fromText("02.12")).toBeUndefined();
  expect(toText("2026-12-02")).toBe("02.12.2026");
  expect(toText("")).toBe("");
  expect(addMonths("2026-01-31", 1)).toBe("2026-02-28");
  expect(addMonths("2026-12-31", 12)).toBe("2027-12-31");
  expect(weeksOf("2026-12")[0]).toEqual(["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06"]);
  expect(weeksOf("2026-12")).toHaveLength(6);
  const typed = (text: string) => [...text].reduce((now, char) => maskDate(now + char), "");
  expect(typed("02122026")).toBe("02.12.2026");
  expect(typed("02.12.2026")).toBe("02.12.2026");
  expect(typed("5122026")).toBe("05.12.2026");
  expect(typed("2.5.2026")).toBe("02.05.2026");
  expect(maskDate("2026-12-02")).toBe("02.12.2026");
});

test("DateInput: дату набирают руками, значение YYYY-MM-DD, очистка даёт пустую строку", async () => {
  const seen = vi.fn();
  await render(
    <Held start="" seen={seen}>{(value, set) => <DateInput label="Дата" value={value} onChange={set} />}</Held>
  );
  const input = labelled("Дата");
  await focus(input);
  await typeKeys(input, "02122026");
  expect(input.value).toBe("02.12.2026");
  expect(seen.mock.calls).toEqual([["2026-12-02"]]);
  await blur(input);
  expect(seen).toHaveBeenCalledTimes(1);
  await click(button("Очистить"));
  expect(seen).toHaveBeenLastCalledWith("");
  expect(input.value).toBe("");
});

test("DateInput: короткий год дописывается при уходе с поля, негодная дата остаётся с ошибкой и значения не меняет", async () => {
  const seen = vi.fn();
  await render(
    <Held start="" seen={seen}>{(value, set) => <DateInput label="Дата" min="2026-12-01" value={value} onChange={set} />}</Held>
  );
  const input = labelled("Дата");
  await focus(input);
  await type(input, "2.12.26");
  expect(seen).not.toHaveBeenCalled();
  await blur(input);
  expect(seen.mock.calls).toEqual([["2026-12-02"]]);
  expect(input.value).toBe("02.12.2026");

  await focus(input);
  await type(input, "30.11.2026");
  await blur(input);
  expect(one('[role="alert"]').textContent).toBe("Не раньше 01.12.2026");
  expect(input.value).toBe("30.11.2026");
  await focus(input);
  await type(input, "31.02.2027");
  await blur(input);
  expect(one('[role="alert"]').textContent).toBe("Укажите дату в виде 02.12.2026");
  expect(seen).toHaveBeenCalledTimes(1);
  await focus(input);
  await type(input, "03.12.2026");
  expect(all('[role="alert"]')).toHaveLength(0);
  expect(seen).toHaveBeenLastCalledWith("2026-12-03");
});

test("DateInput: календарь открывается нажатием, курсор остаётся в поле, день выбирает и закрывает", async () => {
  const seen = vi.fn();
  await render(
    <Held start="2026-12-02" seen={seen}>{(value, set) => <DateInput label="Дата" value={value} onChange={set} />}</Held>
  );
  const input = labelled("Дата");
  await focus(input);
  expect(all('[role="grid"]')).toHaveLength(0);
  await click(input);
  await pause(50);
  expect(one('[role="dialog"]').getAttribute("aria-label")).toBe("Календарь");
  expect(document.activeElement).toBe(input);
  expect(all('[role="columnheader"]').map((h) => h.textContent)).toEqual(["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"]);
  expect(one('[aria-selected="true"]').textContent).toBe("2");
  await click(button("Следующий месяц"));
  expect(document.body.textContent).toContain("Январь 2027");
  await click(button("Следующий год"));
  expect(document.body.textContent).toContain("Январь 2028");
  await click(button("15 января 2028, суббота"));
  await pause(50);
  expect(seen.mock.calls).toEqual([["2028-01-15"]]);
  expect(input.getAttribute("aria-expanded")).toBe("false");
  expect(document.activeElement).toBe(input);
});

test("DateInput: клавиатура календаря", async () => {
  const seen = vi.fn();
  await render(
    <Held start="2026-12-02" seen={seen}>{(value, set) => <DateInput label="Дата" value={value} onChange={set} />}</Held>
  );
  const input = labelled("Дата");
  await focus(input);
  await key(input, "ArrowDown");
  await pause(50);
  const at = () => document.activeElement?.getAttribute("aria-label")?.split(",")[0];
  expect(at()).toBe("2 декабря 2026");
  const steps: [string, KeyboardEventInit, string][] = [
    ["ArrowRight", {}, "3 декабря 2026"],
    ["ArrowDown", {}, "10 декабря 2026"],
    ["ArrowLeft", {}, "9 декабря 2026"],
    ["Home", {}, "7 декабря 2026"],
    ["End", {}, "13 декабря 2026"],
    ["PageUp", {}, "13 ноября 2026"],
    ["PageDown", {}, "13 декабря 2026"],
    ["PageDown", { shiftKey: true }, "13 декабря 2027"],
    ["PageUp", { shiftKey: true }, "13 декабря 2026"],
    ["ArrowUp", {}, "6 декабря 2026"],
  ];
  for (const [name, more, expected] of steps) {
    await key(document.activeElement!, name, more);
    expect(at(), name).toBe(expected);
  }
  await key(document.activeElement!, "Tab");
  expect(at()).toBe("Предыдущий год");
  await key(document.activeElement!, "Tab", { shiftKey: true });
  expect(at()).toBe("6 декабря 2026");
  await click(document.activeElement!);
  expect(seen.mock.calls).toEqual([["2026-12-06"]]);
});

test("DateInput: Esc закрывает только календарь и возвращает курсор в поле", async () => {
  const outer = vi.fn();
  await render(
    <div onKeyDown={(event) => outer(event.key)}>
      <DateInput label="Дата" value="2026-12-02" onChange={() => {}} />
    </div>
  );
  const input = labelled("Дата");
  await focus(input);
  await key(input, "ArrowDown");
  await pause(50);
  outer.mockClear();
  await key(document.activeElement!, "Escape");
  expect(document.activeElement).toBe(input);
  expect(input.getAttribute("aria-expanded")).toBe("false");
  expect(outer).not.toHaveBeenCalled();
  await key(input, "Escape");
  expect(outer.mock.calls).toEqual([["Escape"]]);
});

test("DateInput: min и max выключают дни и стрелки, сегодня отмечено", async () => {
  const now = today();
  await render(<DateInput label="Дата" min={now} max={now} value="" onChange={() => {}} />);
  await focus(labelled("Дата"));
  await key(labelled("Дата"), "ArrowDown");
  await pause(50);
  const day = one<HTMLButtonElement>('[aria-current="date"]');
  expect(day.textContent).toBe(String(Number(now.slice(8))));
  expect(all<HTMLButtonElement>('[role="gridcell"] > button').filter((b) => !b.disabled)).toEqual([day]);
  expect(button("Предыдущий месяц").disabled).toBe(true);
  expect(button("Следующий год").disabled).toBe(true);
  await key(document.activeElement!, "PageDown");
  expect(document.activeElement).toBe(day);
});

test("DateInput и DateRangeInput: yearArrows={false} оставляет в календаре только стрелки месяца", async () => {
  const arrows = () => all(".pui-calendar-arrow").map((b) => b.getAttribute("aria-label"));
  await render(<DateInput label="Бронь" value="2026-12-02" onChange={() => {}} yearArrows={false} />);
  await focus(labelled("Бронь"));
  await key(labelled("Бронь"), "ArrowDown");
  await pause(50);
  expect(arrows()).toEqual(["Предыдущий месяц", "Следующий месяц"]);
  await key(document.activeElement!, "PageDown", { shiftKey: true });
  expect(document.activeElement?.getAttribute("aria-label")?.split(",")[0]).toBe("2 декабря 2027");
  await key(document.activeElement!, "Escape");
  await render(<DateRangeInput label="Период" value={{ from: "2026-12-07", to: "2026-12-11" }} onChange={() => {}} yearArrows={false} />);
  for (const part of ["Период, начало", "Период, конец"]) {
    const input = one<HTMLInputElement>(`[aria-label="${part}"]`);
    await focus(input);
    await key(input, "ArrowDown");
    await pause(50);
    expect(arrows(), part).toEqual(["Предыдущий месяц", "Следующий месяц"]);
    await key(document.activeElement!, "Escape");
    await pause(50);
  }
});

test("DateRangeInput: обе даты сразу, последний день не раньше первого, у полей свои имена", async () => {
  const seen = vi.fn();
  await render(
    <Held<DateRange> start={{ from: "2026-12-07", to: "2026-12-11" }} seen={seen}>
      {(range, set) => <DateRangeInput label="Отпуск" value={range} onChange={set} />}
    </Held>
  );
  const from = one<HTMLInputElement>('[aria-label="Отпуск, начало"]');
  const to = one<HTMLInputElement>('[aria-label="Отпуск, конец"]');
  expect(document.getElementById(one('[role="group"]').getAttribute("aria-labelledby")!)?.textContent).toBe("Отпуск");
  await type(from, "08.12.2026");
  expect(seen).toHaveBeenLastCalledWith({ from: "2026-12-08", to: "2026-12-11" });
  await type(from, "20.12.2026");
  expect(seen).toHaveBeenLastCalledWith({ from: "2026-12-20", to: "2026-12-20" });
  await type(to, "19.12.2026");
  await blur(to);
  expect(seen).toHaveBeenCalledTimes(2);
  await act(async () => to.dispatchEvent(new FocusEvent("focusout", { bubbles: true })));
  expect(one('[role="alert"]').textContent).toBe("Не раньше 20.12.2026");
});

// Время

test("время: двоеточие и недописанное", () => {
  const typed = (text: string) => [...text].reduce((now, char) => maskTime(now + char), "");
  expect(typed("930")).toBe("09:30");
  expect(typed("1030")).toBe("10:30");
  expect(typed("2575")).toBe("2");
  expect(typed("1:30")).toBe("01:30");
  expect(typed("23:59")).toBe("23:59");
  expect(completeTime("1")).toBe("01:00");
  expect(completeTime("10:")).toBe("10:00");
  expect(completeTime("10:3")).toBe("10:30");
  expect(completeTime("")).toBeUndefined();
});

test("TimeInput: набор, дописывание при уходе, пределы", async () => {
  const seen = vi.fn();
  await render(
    <Held start="" seen={seen}>{(value, set) => <TimeInput label="Время" min="08:00" max="20:00" value={value} onChange={set} />}</Held>
  );
  const input = labelled("Время");
  await focus(input);
  await typeKeys(input, "945");
  expect(seen.mock.calls).toEqual([["09:45"]]);
  await type(input, "1");
  await blur(input);
  expect(seen).toHaveBeenLastCalledWith("08:00"); // 01:00 раньше предела
  expect(input.value).toBe("08:00");
  await focus(input);
  await type(input, "");
  expect(seen).toHaveBeenLastCalledWith("");
});

test("TimeInput: пределы без нуля впереди и с секундами работают как HH:MM, приложение получает HH:MM", async () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const seen = vi.fn();
  await render(
    <Held start="" seen={seen}>{(value, set) => <TimeInput label="Начало" min="9:00" max="18:00:00" value={value} onChange={set} />}</Held>
  );
  const input = labelled("Начало");
  await focus(input);
  await type(input, "10:00");
  expect(seen.mock.calls).toEqual([["10:00"]]);
  await key(input, "ArrowDown");
  await pause(50);
  const options = all('[role="option"]').map((o) => o.textContent);
  expect([options[0], options.at(-1), options.length]).toEqual(["09:00", "18:00", 19]);
  await key(input, "Escape");
  await type(input, "7");
  await blur(input);
  expect(seen).toHaveBeenLastCalledWith("09:00");
  expect(warn).not.toHaveBeenCalled();
  await render(<TimeInput label="Конец" max="six" value="" onChange={() => {}} />);
  expect(warn.mock.calls.map(([text]) => text)).toEqual(["@pachca/app-react/ui: TimeInput: max принимает время HH:MM, а получил «six». Предел не действует"]);
});

test("TimeInput: список получасов, стрелки, Enter выбирает и не отправляет форму", async () => {
  const seen = vi.fn();
  const send = vi.fn();
  await render(
    <Form submit="Отправить" onSubmit={send}>
      <Held start="10:00" seen={seen}>{(value, set) => <TimeInput label="Время" value={value} onChange={set} />}</Held>
    </Form>
  );
  const input = labelled("Время");
  await focus(input);
  expect(all('[role="option"]')).toHaveLength(0);
  await key(input, "ArrowDown");
  await pause(50);
  expect(all('[role="option"]')).toHaveLength(48);
  expect(one('[role="option"][aria-selected="true"]').textContent).toBe("10:00");
  await key(input, "ArrowDown");
  expect(document.getElementById(input.getAttribute("aria-activedescendant")!)?.textContent).toBe("10:30");
  expect((await key(input, "Enter")).defaultPrevented).toBe(true);
  expect(seen.mock.calls).toEqual([["10:30"]]);
  await pause(250);
  expect(input.getAttribute("aria-expanded")).toBe("false");
  expect((await key(input, "Enter")).defaultPrevented).toBe(false);
  await click(input);
  await pause(50);
  await click(all('[role="option"]').find((o) => o.textContent === "11:00")!);
  expect(seen).toHaveBeenLastCalledWith("11:00");
  expect(send).not.toHaveBeenCalled();
});

test("поле только для чтения: обводка фокуса только с клавиатуры, после нажатия мышью её нет", async () => {
  await render(
    <>
      <Input label="Номер" readOnly value="REQ-1" onChange={() => {}} />
      <Textarea label="Текст" readOnly value="Готово" onChange={() => {}} />
    </>
  );
  for (const field of [labelled("Номер"), labelled("Текст")]) {
    const frame = field.classList.contains("pui-textarea") ? field : field.closest(".pui-control")!;
    await act(async () => void document.dispatchEvent(new Event("pointerdown")));
    await focus(field);
    expect(frame.hasAttribute("data-keyboard")).toBe(false);
    await act(async () => void field.blur());
    await act(async () => void document.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab" })));
    await focus(field);
    expect(frame.hasAttribute("data-keyboard")).toBe(true);
    await act(async () => void field.blur());
    expect(frame.hasAttribute("data-keyboard")).toBe(false);
  }
});

test("TimeInput: заливка у одной строки: сначала у выбранной, потом под мышью, ушла мышь со списка — ни у одной", async () => {
  await render(<TimeInput label="Время" value="10:00" onChange={() => {}} />);
  const input = labelled("Время");
  await focus(input);
  await key(input, "ArrowDown");
  await pause(50);
  const row = (time: string) => all('[role="option"]').find((o) => o.textContent === time)!;
  const filled = () => all("[data-active]").map((o) => o.textContent);
  expect(filled()).toEqual(["10:00"]);
  await act(async () => void row("12:00").dispatchEvent(new MouseEvent("mousemove", { bubbles: true, movementY: 4 })));
  expect(filled()).toEqual(["12:00"]);
  expect(row("10:00").getAttribute("aria-selected")).toBe("true");
  expect(input.getAttribute("aria-activedescendant")).toBe(row("12:00").id);
  await act(async () => void row("12:00").dispatchEvent(new PointerEvent("pointerout", { bubbles: true, pointerType: "mouse", relatedTarget: document.body })));
  expect(filled()).toEqual([]);
});

test("подсказка и ошибка поля 14/20, у переключателя 13/16", () => {
  const base = readFileSync("src/ui/css/10-base.css", "utf8");
  expect(base).toContain(".pui-field-hint { font-size: 14px; line-height: 20px;");
  expect(base).toContain(".pui-field-error { font-size: 14px; line-height: 20px;");
  expect(base).toContain(".pui-field-label { font-size: 13px; line-height: 16px; font-weight: 500;");
  const choices = readFileSync("src/ui/css/50-choices.css", "utf8");
  expect(choices).toMatch(/\.pui-check-switch > \.pui-check-text > :is\(\.pui-field-hint, \.pui-field-error\) \{[^}]*font-size: 13px; line-height: 16px;/);
});

// FileInput

const file = (name: string, size = 10, type = "") => new File([new Uint8Array(size)], name, { type });
async function choose(files: File[]) {
  const input = one<HTMLInputElement>('input[type="file"]');
  Object.defineProperty(input, "files", { configurable: true, value: files });
  Object.defineProperty(input, "value", { configurable: true, writable: true, value: "" });
  await act(async () => void input.dispatchEvent(new Event("change", { bubbles: true })));
}

test("файлы: вид и размер", () => {
  expect(accepts(file("a.PDF"), ".pdf,.docx")).toBe(true);
  expect(accepts(file("a.png", 1, "image/png"), "image/*")).toBe(true);
  expect(accepts(file("a.exe"), ".pdf,image/*")).toBe(false);
  expect(accepts(file("a.exe"), undefined)).toBe(true);
  expect(acceptText("image/*, .pdf,application/zip")).toBe("картинки, PDF или ZIP");
  expect(acceptText(".pdf")).toBe("PDF");
  expect(acceptText(".pdf,.PDF,.png")).toBe("PDF или PNG");
  expect([sizeText(512), sizeText(1536), sizeText(10 * 1024 * 1024)]).toEqual(["512 Б", "1.5 КБ", "10 МБ"]);
});

test("FileInput в форме: value и onChange, добавить и убрать", async () => {
  const seen = vi.fn();
  await render(
    <Held<File[]> start={[]} seen={seen}>{(value, set) => <FileInput label="Файлы" multiple value={value} onChange={set} />}</Held>
  );
  const a = file("а.pdf");
  const b = file("б.png");
  expect(button("Выбрать файлы").getAttribute("aria-labelledby")).toContain("-label");
  await choose([a]);
  await choose([b]);
  expect(seen.mock.calls.map(([files]) => files.map((f: File) => f.name))).toEqual([["а.pdf"], ["а.pdf", "б.png"]]);
  await click(button("Убрать а.pdf"));
  expect(seen).toHaveBeenLastCalledWith([b]);
  expect(document.activeElement?.textContent).toBe("Добавить файл");
});

test("FileInput: кнопка в рамке поля, рядом форматы, после выбора строка файла, с multiple кнопка добавляет ещё", async () => {
  const seen = vi.fn();
  await render(<Held<File[]> start={[]} seen={seen}>{(value, set) => <FileInput label="Счета" button="Приложить счёт" accept=".pdf" maxSize={1024} multiple value={value} onChange={set} />}</Held>);
  const pick = button("Приложить счёт");
  expect(pick.closest(".pui-files")).not.toBeNull();
  expect(pick.getAttribute("aria-labelledby")).toContain("-label");
  expect(one(".pui-files-foot .pui-files-limits").textContent!.replace(/\u00a0/g, " ")).toBe("PDF (макс. 1 КБ)");
  await choose([file("Счёт.pdf")]);
  expect(seen).toHaveBeenCalledTimes(1);
  expect(all(".pui-files .pui-file-name").map((e) => e.textContent)).toEqual(["Счёт.pdf"]);
  expect(all(".pui-files-limits")).toHaveLength(0);
  expect(button("Добавить файл").closest(".pui-files")).not.toBeNull();
});

test("FileInput: чужой вид и большой файл не берёт и говорит почему", async () => {
  const seen = vi.fn();
  await render(<FileInput label="Договор" accept=".pdf" maxSize={1024} value={[]} onChange={seen} />);
  await choose([file("a.exe")]);
  expect(one('[role="alert"]').textContent).toBe("Файл не подходит. Подойдёт PDF");
  await choose([file("a.pdf", 2000)]);
  expect(one('[role="alert"]').textContent!.replace(/ /g, " ")).toBe("Файл слишком большой. Максимальный размер — 1 КБ");
  expect(seen).not.toHaveBeenCalled();
  await choose([file("a.pdf")]);
  expect(seen).toHaveBeenCalledTimes(1);
  expect(all('[role="alert"]')).toHaveLength(0);
});

test("FileInput onFile: каждый файл грузится отдельно, после успеха его строка уходит, добавить можно и пока грузится", async () => {
  const works = new Map<string, { resolve: () => void }>();
  const onFile = vi.fn((picked: File, _upload: FileUpload) => {
    const work = deferred();
    works.set(picked.name, work);
    return work.promise;
  });
  await render(<FileInput label="Файл" multiple onFile={onFile} />);
  const a = file("а.pdf");
  const b = file("б.pdf");
  await choose([a, b]);
  expect(onFile.mock.calls.map(([one]) => one)).toEqual([a, b]);
  const upload = onFile.mock.calls[0]![1];
  expect(upload.signal).toBeInstanceOf(AbortSignal);
  expect(upload.signal.aborted).toBe(false);
  expect(all(".pui-file[aria-busy=true]")).toHaveLength(2);
  expect(button("Добавить файл").disabled).toBe(false);
  await choose([file("в.pdf")]);
  expect(onFile).toHaveBeenCalledTimes(3);
  await act(async () => works.get("б.pdf")!.resolve());
  expect(all(".pui-file-name").map((e) => e.textContent)).toEqual(["а.pdf", "в.pdf"]);
  await act(async () => works.get("а.pdf")!.resolve());
  await act(async () => works.get("в.pdf")!.resolve());
  expect(all(".pui-file")).toHaveLength(0);
});

test("FileInput onFile: две загрузки кончились разом, обе строки уходят", async () => {
  const seen = vi.fn();
  const done = deferred();
  await render(<FileInput label="Файл" multiple onFile={() => done.promise} onChange={seen} />);
  await choose([file("а.pdf"), file("б.pdf")]);
  await act(async () => done.resolve());
  expect(all(".pui-file")).toHaveLength(0);
  expect(seen).toHaveBeenLastCalledWith([]);
});

test("FileInput onFile: onProgress пишет процент рядом с размером у своего файла", async () => {
  const onFile = vi.fn((_file: File, _upload: FileUpload) => new Promise<void>(() => {}));
  await render(<FileInput label="Файл" multiple onFile={onFile} />);
  await choose([file("а.pdf", 1536), file("б.pdf", 512)]);
  const sizes = () => all(".pui-file-size").map((e) => e.textContent!.replace(/\u00a0/g, " "));
  expect(sizes()).toEqual(["1.5 КБ", "512 Б"]);
  const [[, ofA], [, ofB]] = onFile.mock.calls as [[File, FileUpload], [File, FileUpload]];
  await act(async () => ofA.onProgress(45.4));
  expect(sizes()).toEqual(["45% · 1.5 КБ", "512 Б"]);
  await act(async () => ofA.onProgress(140));
  await act(async () => ofB.onProgress(-5));
  expect(sizes()).toEqual(["100% · 1.5 КБ", "0% · 512 Б"]);
});

test("FileInput onFile: крестик отменяет загрузку одного файла, остальные идут, отказ после отмены не показывается", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const onFile = vi.fn(
    (_file: File, { signal }: FileUpload) =>
      new Promise<void>((_resolve, reject) => signal.addEventListener("abort", () => reject(new DOMException("Отменено", "AbortError"))))
  );
  const seen = vi.fn();
  await render(<FileInput label="Файл" multiple onFile={onFile} onChange={seen} />);
  const a = file("а.pdf");
  const b = file("б.pdf");
  await choose([a, b]);
  await click(button("Отменить загрузку а.pdf"));
  await pause();
  expect(onFile.mock.calls[0]![1].signal.aborted).toBe(true);
  expect(onFile.mock.calls[1]![1].signal.aborted).toBe(false);
  expect(seen).toHaveBeenLastCalledWith([b]);
  expect(all(".pui-file-name").map((e) => e.textContent)).toEqual(["б.pdf"]);
  expect(all('[role="alert"]')).toHaveLength(0);
  expect(log).not.toHaveBeenCalled();
  // Отчёт отменённой загрузки в строку не попадает
  await act(async () => onFile.mock.calls[0]![1].onProgress(70));
  expect(all(".pui-file-size").map((e) => e.textContent)).toEqual([one(".pui-file-size").textContent]);
  expect(one(".pui-file-size").textContent).not.toContain("70%");
});

test("FileInput onFile: отказ остаётся в строке, повтор загружает только этот файл, отчёт прошлой попытки не попадает в повтор", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  let fail = true;
  const onFile = vi.fn((_file: File, _upload: FileUpload) => (fail ? Promise.reject(new Error("нет")) : new Promise<void>(() => {})));
  await render(<FileInput label="Файл" onFile={onFile} />);
  const a = file("а.pdf", 512);
  await choose([a]);
  await pause();
  expect(log).toHaveBeenCalledTimes(1);
  expect(one('[role="alert"]').textContent).toContain("Не загрузился");
  expect(button("Убрать а.pdf")).toBeTruthy();
  const old = onFile.mock.calls[0]![1];
  fail = false;
  await click(button("Повторить загрузку"));
  expect(onFile).toHaveBeenCalledTimes(2);
  expect(onFile.mock.calls[1]![0]).toBe(a);
  await act(async () => old.onProgress(70));
  const size = () => one(".pui-file-size").textContent!.replace(/\u00a0/g, " ");
  expect(size()).toBe("512 Б");
  await act(async () => onFile.mock.calls[1]![1].onProgress(30));
  expect(size()).toBe("30% · 512 Б");
});

test("FileInput onFile без промиса: файл остаётся в списке, крестик его убирает", async () => {
  const onFile = vi.fn();
  await render(<FileInput label="Файл" onFile={onFile} />);
  const a = file("а.pdf");
  await choose([a]);
  expect(onFile.mock.calls).toEqual([[a, expect.objectContaining({ signal: expect.any(AbortSignal), onProgress: expect.any(Function) })]]);
  expect(all(".pui-file")).toHaveLength(1);
  expect(all(".pui-file[aria-busy=true]")).toHaveLength(0);
  await click(button("Убрать а.pdf"));
  expect(all(".pui-file")).toHaveLength(0);
});

test("FileInput onFile: один файл заменяет прежний и отменяет его загрузку, уход с экрана отменяет всё", async () => {
  const onFile = vi.fn((_file: File, _upload: FileUpload) => new Promise<void>(() => {}));
  const view = await render(<FileInput label="Файл" onFile={onFile} />);
  await choose([file("а.pdf")]);
  await act(async () => onFile.mock.calls[0]![1].onProgress(10));
  // Один файл: выбор заново через скрытое поле заменяет прежний
  await choose([file("б.pdf")]);
  expect(onFile.mock.calls[0]![1].signal.aborted).toBe(true);
  expect(all(".pui-file-name").map((e) => e.textContent)).toEqual(["б.pdf"]);
  await view.rerender(<></>);
  expect(onFile.mock.calls[1]![1].signal.aborted).toBe(true);
});

test("FileInput: файл, брошенный на страницу, браузер не открывает, поле его не берёт", async () => {
  const seen = vi.fn();
  await render(<FileInput label="Файл" value={[]} onChange={seen} />);
  const drop = new Event("drop", { bubbles: true, cancelable: true });
  Object.assign(drop, { dataTransfer: { files: [file("а.pdf")], types: ["Files"], dropEffect: "" } });
  await act(async () => void one(".pui-files").dispatchEvent(drop));
  expect(drop.defaultPrevented).toBe(true);
  expect(seen).not.toHaveBeenCalled();
});

// useForm

test("useForm: field, check, set, reset, changed", async () => {
  let form!: FormState<{ title: string; days: number | null; urgent: boolean; tags: string[]; from: string; to: string }>;
  function Screen() {
    const own = useForm({ title: "", days: null as number | null, urgent: false, tags: ["a"], from: "", to: "" });
    form = own;
    return <Input label="Название" {...own.field("title")} />;
  }
  await render(<Screen />);
  expect(form.changed).toBe(false);
  await type(labelled("Название"), "Отпуск");
  expect(form.values.title).toBe("Отпуск");
  expect(labelled("Название").name).toBe("title");
  expect(form.changed).toBe(true);
  await act(async () => {
    form.set("days", 3);
    form.set({ from: "2026-12-07", to: "2026-12-11" });
    form.check("urgent").onChange(true);
  });
  expect(form.values).toEqual({ title: "Отпуск", days: 3, urgent: true, tags: ["a"], from: "2026-12-07", to: "2026-12-11" });
  expect(form.check("urgent").checked).toBe(true);
  await act(async () => form.reset());
  expect(form.values.title).toBe("");
  expect(form.changed).toBe(false);
  await act(async () => form.set("tags", ["a"]));
  expect(form.changed).toBe(false);
  await act(async () => form.reset({ ...form.values, title: "Новое" }));
  expect(form.values.title).toBe("Новое");
  expect(form.changed).toBe(false);
  // @ts-expect-error нет такого поля
  form.field("nope");
  // @ts-expect-error не тот тип
  () => form.set("days", "3");
});

// Form

test("Form: занята, пока идёт отправка, второй раз не уходит", async () => {
  const work = deferred();
  const send = vi.fn(() => work.promise);
  await render(
    <Form submit="Создать" onSubmit={send}>
      <Input label="Название" value="а" onChange={() => {}} />
    </Form>
  );
  await click(button("Создать"));
  const submit = one<HTMLButtonElement>('button[type="submit"]');
  expect(submit.getAttribute("aria-busy")).toBe("true");
  await click(submit);
  await act(async () => one<HTMLFormElement>("form").requestSubmit());
  expect(send.mock.calls).toEqual([[]]);
  await act(async () => work.resolve());
  expect(submit.getAttribute("aria-busy")).toBeNull();
});

test("Form: кнопка отправляет сама, без события submit: в рамке, где формы запрещены, браузер его не шлёт", async () => {
  const send = vi.fn();
  const close = vi.fn();
  // Песочница без allow-forms: браузер молча не отправляет форму. Здесь её изображает перехват события до React
  const blocked = vi.fn((event: Event) => event.stopImmediatePropagation());
  document.addEventListener("submit", blocked, true);
  cleanups.push(() => document.removeEventListener("submit", blocked, true));
  await render(
    <FormDialog title="Новая доска" submit="Создать" onSubmit={send} onClose={close}>
      <Input label="Название" required value="Проба" onChange={() => {}} />
      <Textarea label="Описание" value="" onChange={() => {}} />
    </FormDialog>
  );
  const press = new MouseEvent("click", { bubbles: true, cancelable: true });
  await act(async () => void button("Создать").dispatchEvent(press));
  // Родная отправка отменена: обработчик вызван один раз и там, где событие submit дошло бы
  expect(press.defaultPrevented).toBe(true);
  expect(blocked).not.toHaveBeenCalled();
  expect(send).toHaveBeenCalledTimes(1);
  expect(close).toHaveBeenCalledTimes(1);

  // Ctrl+Enter в многострочном поле отправляет так же, без requestSubmit
  await act(async () => void one<HTMLTextAreaElement>("textarea").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", ctrlKey: true, bubbles: true, cancelable: true })));
  expect(blocked).not.toHaveBeenCalled();
  expect(send).toHaveBeenCalledTimes(2);
});

test("Form: отказ строкой над кнопками, введённое остаётся, новая отправка её убирает", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  (globalThis as { pachca?: unknown }).pachca = { FunctionError };
  let fail = true;
  const send = vi.fn(async () => (fail ? err({ code: "duplicate", message: "Такая заявка уже есть" }) : ok()));
  await render(
    <Form submit="Создать" onSubmit={send}>
      <Held start="Отпуск">{(value, set) => <Input label="Название" value={value} onChange={set} />}</Held>
    </Form>
  );
  await click(button("Создать"));
  expect(one('[role="alert"]').textContent).toBe("Такая заявка уже есть");
  expect(labelled("Название").value).toBe("Отпуск");
  expect(log).toHaveBeenCalledTimes(1);
  expect(all(".pui-toast").filter((t) => t.textContent?.includes("Такая заявка"))).toHaveLength(0);
  fail = false;
  await click(button("Создать"));
  expect(all('[role="alert"]')).toHaveLength(0);
  expect(send).toHaveBeenCalledTimes(2);
});

test("Form: синхронная ошибка обработчика показывается так же", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  await render(
    <Form
      submit="Создать"
      onSubmit={() => {
        throw new Error("нет");
      }}
    >
      <i />
    </Form>
  );
  await click(button("Создать"));
  expect(one('[role="alert"]').textContent).toBe("Не получилось. Повторите");
});

test("Form: проверка полей по-русски, фокус в первом, исправленное поле больше не красное", async () => {
  const send = vi.fn();
  function Screen() {
    const form = useForm({ title: "", mail: "не почта", link: "pachca.com", days: 40 as number | null, date: "", time: "", kind: "", files: [] as File[] });
    return (
      <Form submit="Создать" onSubmit={send}>
        <Input label="Название" required {...form.field("title")} />
        <Input label="Почта" type="email" {...form.field("mail")} />
        <Input label="Ссылка" type="url" {...form.field("link")} />
        <NumberInput label="Дней" max={28} {...form.field("days")} />
        <DateInput label="Дата" required {...form.field("date")} />
        <TimeInput label="Время" required {...form.field("time")} />
        <Select label="Вид" required options={{ a: "Первый" } as Record<string, string>} {...form.field("kind")} />
        <FileInput label="Файл" required {...form.field("files")} />
      </Form>
    );
  }
  await render(<Screen />);
  const errors = () => all(".pui-field-error").map((e) => e.textContent);
  await click(button("Создать"));
  expect(send).not.toHaveBeenCalled();
  expect(errors()).toEqual([
    "Пожалуйста, заполните это поле",
    "Проверьте адрес почты",
    "Укажите ссылку целиком, вместе с https://",
    "Не больше 28",
    "Пожалуйста, заполните это поле",
    "Пожалуйста, заполните это поле",
    "Пожалуйста, выберите значение",
    "Пожалуйста, выберите файл",
  ]);
  expect(document.activeElement).toBe(labelled("Название"));
  expect(labelled("Название").getAttribute("aria-invalid")).toBe("true");

  await type(labelled("Название"), "   ");
  await pause(10);
  expect(errors()).toHaveLength(8);
  await type(labelled("Название"), "Отпуск");
  await pause(10);
  expect(errors()).toHaveLength(7);
  expect(labelled("Название").getAttribute("aria-invalid")).toBeNull();
  await type(labelled("Почта"), "a@b.ru");
  await type(labelled("Ссылка"), "https://pachca.com");
  await type(labelled("Дней"), "5");
  await type(labelled("Дата"), "05.12.2026");
  await type(labelled("Время"), "10:00");
  await choose([file("а.pdf")]);
  await pause(10);
  expect(errors()).toEqual(["Пожалуйста, выберите значение"]);
  await click(button("Создать"));
  expect(send).not.toHaveBeenCalled();
});

test("Form: негодная дата не даёт отправить, даже когда поле не обязательное", async () => {
  const send = vi.fn();
  await render(
    <Form submit="Создать" onSubmit={send}>
      <Held start="">{(value, set) => <DateInput label="Дата" value={value} onChange={set} />}</Held>
    </Form>
  );
  await type(labelled("Дата"), "31.02.2026");
  await click(button("Создать"));
  expect(send).not.toHaveBeenCalled();
  expect(one('[role="alert"]').textContent).toBe("Укажите дату в виде 02.12.2026");
});

test("Form: свой элемент без Field сообщает в строке над кнопками", async () => {
  const send = vi.fn();
  await render(
    <Form submit="Создать" onSubmit={send}>
      <input required aria-label="Код" defaultValue="" />
    </Form>
  );
  await click(button("Создать"));
  expect(send).not.toHaveBeenCalled();
  expect(one('[role="alert"]').textContent).toBe("Пожалуйста, заполните это поле");
});

test("Form: disabled не даёт отправить, danger красит кнопку, actions стоят рядом", async () => {
  const send = vi.fn();
  await render(
    <Form submit="Удалить" danger disabled onSubmit={send} actions={<button type="button">Отменить</button>}>
      <i />
    </Form>
  );
  const submit = button("Удалить");
  expect(submit.disabled).toBe(true);
  expect(submit.className).toContain("pui-button-primary");
  expect(submit.className).toContain("pui-button-danger");
  await click(submit);
  expect(send).not.toHaveBeenCalled();
  button("Отменить");
});

test("Form: head ставит кнопку отправки в шапку Page после кнопок экрана, под полями остаётся только отказ", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const scrolled = vi.fn();
  const had = Object.getOwnPropertyDescriptor(Element.prototype, "scrollIntoView");
  Element.prototype.scrollIntoView = scrolled; // в jsdom прокрутки нет
  cleanups.push(() => (had ? Object.defineProperty(Element.prototype, "scrollIntoView", had) : delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView));
  let fail = true;
  const send = vi.fn(() => (fail ? Promise.reject(new Error("нет")) : Promise.resolve()));
  const screen = (form: boolean) => (
    <Page title="Новый опрос" actions={<button type="button">Черновик</button>}>
      {form && (
        <Form head submit="Создать опрос" onSubmit={send} actions={<button type="button">Очистить</button>}>
          <Held start="Отпуск">{(value, set) => <Input label="Название" value={value} onChange={set} />}</Held>
        </Form>
      )}
    </Page>
  );
  const { rerender } = await render(screen(true));
  const submit = button("Создать опрос");
  expect(submit.parentElement!.className).toBe("pui-page-submit");
  expect([...one(".pui-page-actions").querySelectorAll("button")].map((b) => b.textContent)).toEqual(["Черновик", "Очистить", "Создать опрос"]);
  // В узкой шапке от кнопки остаётся галочка, с формой её связывает атрибут form
  expect(submit.className).toContain("pui-button-compact");
  expect(submit.form).toBe(one("form"));
  expect(all(".pui-form-actions")).toHaveLength(0);
  expect(all(".pui-form-footer")).toHaveLength(0);

  await click(submit);
  expect(send).toHaveBeenCalledTimes(1);
  const alert = one('[role="alert"]');
  expect(alert.textContent).toBe("Не получилось. Повторите");
  expect(alert.parentElement!.className).toBe("pui-form-footer");
  expect(alert.closest("form")).toBe(one("form"));
  expect(scrolled).toHaveBeenCalledWith({ block: "center" });
  fail = false;
  await click(submit);
  expect(all('[role="alert"]')).toHaveLength(0);

  // Форма ушла с экрана: место в шапке убирается, кнопки экрана остаются
  await rerender(screen(false));
  expect(all(".pui-page-submit")).toHaveLength(0);
  expect([...one(".pui-page-actions").querySelectorAll("button")].map((b) => b.textContent)).toEqual(["Черновик"]);

  const css = readFileSync("src/ui/css/20-layout.css", "utf8");
  expect(css).toContain(".pui-page-submit { display: contents; }");
  expect(css).toContain(".pui-page-submit .pui-button-primary.pui-button-compact:enabled { border-color: transparent; background: var(--pachca-primary); box-shadow: none; color: var(--pachca-primary-fg); }");
});

test("Form: head без Page с заголовком оставляет кнопку под полями и предупреждает, в окне не действует", async () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  await render(
    <Page>
      <Form head submit="Создать" onSubmit={() => {}}>
        <i />
      </Form>
    </Page>
  );
  expect(button("Создать").parentElement!.className).toBe("pui-form-actions");
  expect(button("Создать").className).not.toContain("pui-button-compact");
  expect(warn.mock.calls.filter(([text]) => String(text).includes("Form: head работает только на экране Page с title"))).toHaveLength(1);
});

test("Form: поле с ошибкой, которое осталось за краем прокрутки, возвращается в поле зрения", async () => {
  const send = vi.fn();
  await render(
    <div data-frame style={{ overflowY: "auto" }}>
      <Form submit="Создать" onSubmit={send}>
        <Held start="">{(value, set) => <Input label="Название" required value={value} onChange={set} />}</Held>
      </Form>
    </div>
  );
  const frame = one("[data-frame]");
  Object.defineProperty(frame, "scrollHeight", { value: 1000 });
  Object.defineProperty(frame, "clientHeight", { value: 300 });
  frame.getBoundingClientRect = () => ({ top: 0, bottom: 300 }) as DOMRect;
  const input = labelled("Название");
  const scrolled = vi.fn();
  input.scrollIntoView = scrolled;
  // Поле видно: фокуса хватает
  input.getBoundingClientRect = () => ({ top: 40, bottom: 72 }) as DOMRect;
  await click(button("Создать"));
  expect(document.activeElement).toBe(input);
  expect(scrolled).not.toHaveBeenCalled();
  // Курсор уже в поле, а экран прокрутили к кнопке: focus() поле не покажет
  input.getBoundingClientRect = () => ({ top: -400, bottom: -368 }) as DOMRect;
  await click(button("Создать"));
  expect(scrolled).toHaveBeenCalledWith({ block: "center" });
  expect(send).not.toHaveBeenCalled();
});

// Окно с формой

function Window({ onSubmit, onClose = () => {} }: { onSubmit: () => unknown; onClose?: () => void }) {
  const [open, setOpen] = useState(0);
  const [title, setTitle] = useState("Отпуск");
  return (
    <>
      <button type="button" onClick={() => setOpen((n) => n + 1)}>
        Открыть
      </button>
      {open > 0 && (
        <FormDialog
          key={open}
          title="Новая заявка"
          submit="Создать"
          onSubmit={onSubmit}
          onClose={() => {
            onClose();
            setOpen(0);
          }}
        >
          <Input label="Название" required value={title} onChange={setTitle} />
        </FormDialog>
      )}
    </>
  );
}
const opened = () => all('[role="dialog"]').filter((d) => !d.closest(".pui-dialog-ghost") && !d.className.includes("ghost")).length;

test("FormDialog: фокус в первом поле, успех закрывает окно один раз", async () => {
  const work = deferred();
  const send = vi.fn(() => work.promise);
  const closed = vi.fn();
  await render(<Window onSubmit={send} onClose={closed} />);
  await click(button("Открыть"));
  await pause(50);
  expect(opened()).toBe(1);
  expect(document.activeElement).toBe(labelled("Название"));
  await click(button("Создать"));
  expect(send).toHaveBeenCalledTimes(1);
  expect(opened()).toBe(1);
  await act(async () => work.resolve());
  await pause(300);
  expect(closed).toHaveBeenCalledTimes(1);
  expect(opened()).toBe(0);
});

test("FormDialog: отказ оставляет окно с введённым, «Отменить» закрывает", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const closed = vi.fn();
  await render(<Window onSubmit={() => Promise.reject(new Error("нет"))} onClose={closed} />);
  await click(button("Открыть"));
  await pause(50);
  await type(labelled("Название"), "Командировка");
  await click(button("Создать"));
  await pause(20);
  expect(opened()).toBe(1);
  expect(labelled("Название").value).toBe("Командировка");
  expect(one(".pui-form-alert").textContent).toBe("Не получилось. Повторите");
  await click(button("Отменить"));
  await pause(300);
  expect(closed).toHaveBeenCalledTimes(1);
  expect(opened()).toBe(0);
});

test("FormDialog: err сохраняет данные и показывает отказ, ok закрывает окно после повтора", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const send = vi.fn().mockReturnValueOnce(err({ code: "taken", message: "Название уже занято" })).mockResolvedValueOnce(ok());
  await render(<Window onSubmit={send} />);
  await click(button("Открыть"));
  await pause(50);
  await type(labelled("Название"), "Командировка");
  await click(button("Создать"));
  await pause(20);
  expect(opened()).toBe(1);
  expect(labelled("Название").value).toBe("Командировка");
  expect(one(".pui-form-alert").textContent).toBe("Название уже занято");
  await click(button("Создать"));
  await pause(300);
  expect(opened()).toBe(0);
});

test("FormDialog: пустое обязательное поле не отправляет и не закрывает", async () => {
  const send = vi.fn();
  await render(<Window onSubmit={send} />);
  await click(button("Открыть"));
  await pause(50);
  await type(labelled("Название"), "");
  await click(button("Создать"));
  expect(send).not.toHaveBeenCalled();
  expect(opened()).toBe(1);
  expect(one(".pui-field-error").textContent).toBe("Пожалуйста, заполните это поле");
});

test("FormDialog: поздний ответ закрытого окна не закрывает новое, поздний отказ становится уведомлением", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const first = deferred();
  const second = deferred();
  const queue = [first, second];
  const send = vi.fn(() => queue.shift()!.promise);
  const closed = vi.fn();
  await render(<Window onSubmit={send} onClose={closed} />);
  for (const _ of [1, 2]) {
    await click(button("Открыть"));
    await pause(50);
    await click(button("Создать"));
    await click(button("Отменить"));
    await pause(300);
  }
  expect(closed).toHaveBeenCalledTimes(2);
  await click(button("Открыть"));
  await pause(50);
  await act(async () => first.resolve());
  await pause(50);
  expect(opened()).toBe(1);
  expect(closed).toHaveBeenCalledTimes(2);
  (globalThis as { pachca?: unknown }).pachca = { FunctionError };
  await act(async () => second.reject(new FunctionError("Место уже занято")));
  await pause(50);
  expect(opened()).toBe(1);
  expect(log).toHaveBeenCalledTimes(1);
  expect(all(".pui-form-alert")).toHaveLength(0);
  expect(all(".pui-toast").map((t) => t.textContent)).toContain("Место уже занято");
});

test("окно внутри формы: отправка внутренней формы не отправляет внешнюю и закрывает только своё окно", async () => {
  const outer = vi.fn();
  const inner = vi.fn();
  function Screen() {
    const [open, setOpen] = useState(false);
    return (
      <Dialog title="Заявка" onClose={() => outer("closed")}>
        <Form submit="Сохранить" onSubmit={() => outer("sent")}>
          <button type="button" onClick={() => setOpen(true)}>
            Добавить
          </button>
          {open && (
            <FormDialog title="Вложение" submit="Приложить" onSubmit={inner} onClose={() => setOpen(false)}>
              <Input label="Название" value="а" onChange={() => {}} />
            </FormDialog>
          )}
        </Form>
      </Dialog>
    );
  }
  await render(<Screen />);
  await pause(50);
  await click(button("Добавить"));
  await pause(50);
  await click(button("Приложить"));
  await pause(300);
  expect(inner).toHaveBeenCalledTimes(1);
  expect(outer).not.toHaveBeenCalled();
  expect(all("h2").map((h) => h.textContent)).toContain("Заявка");
  expect(all("label").map((l) => l.textContent)).not.toContain("Название");
});

test("Form inline в окне: окно остаётся открытым", async () => {
  const closed = vi.fn();
  const send = vi.fn();
  await render(
    <Dialog title="Заявка" onClose={closed}>
      <Form inline submit="Добавить" onSubmit={send}>
        <Input label="Комментарий" value="а" onChange={() => {}} />
      </Form>
    </Dialog>
  );
  await pause(50);
  await click(button("Добавить"));
  await pause(50);
  expect(send).toHaveBeenCalledTimes(1);
  expect(closed).not.toHaveBeenCalled();
});

test("выключенные поля не реагируют", async () => {
  const seen = vi.fn();
  await render(
    <>
      <DateInput label="Дата" disabled value="2026-12-02" onChange={seen} />
      <TimeInput label="Время" disabled value="10:00" onChange={seen} />
      <FileInput label="Файл" disabled value={[]} onChange={seen} />
    </>
  );
  expect(labelled("Дата").disabled && labelled("Время").disabled).toBe(true);
  await click(one(".pui-date"));
  await click(one(".pui-time"));
  await pause(50);
  expect(all('[role="grid"], [role="listbox"]')).toHaveLength(0);
  expect(button("Выбрать файл").disabled).toBe(true);
  expect(all('[aria-label="Очистить"]')).toHaveLength(0);
});

test("Input: текст и число в конце поля стоят как окончание, значок в начале рисуется 16 в месте 20, у даты и времени 20", async () => {
  await render(
    <>
      <Input label="Адрес" end=".pachca.com" value="" onChange={() => {}} />
      <Input label="Остаток" end={0} value="" onChange={() => {}} />
    </>,
  );
  const units = [...document.querySelectorAll(".pui-control-unit")].map((one) => one.textContent);
  expect(units).toEqual([".pachca.com", "0"]);
  expect(labelled("Остаток").closest(".pui-control")?.classList.contains("pui-control-has-end")).toBe(true);
  const fields = readFileSync("src/ui/css/40-fields.css", "utf8");
  // Значок 16 с полями 2 занимает место 20, поэтому текст не сдвигается
  expect(fields).toContain(".pui-control:not(.pui-date, .pui-time) > .pui-control-start > .pui-icon { width: 16px; height: 16px; margin: 2px; stroke-width: 2.4; }");
  expect(fields).toContain(".pui-search-icon { width: 16px; height: 16px; margin: 2px; stroke-width: 2.4; color: var(--pui-muted-icon); }");
  // Кнопка внутри поля без рамки и фона: угол radius-xs, подложка серая и под пальцем тоже
  expect(fields).toContain(".pui-control-end > :is(.pui-button-secondary, .pui-button-ghost) { border-color: transparent; border-radius: var(--pui-radius-xs); background: transparent; box-shadow: none; }");
  expect(fields).toMatch(/@media \(hover: none\) \{\s*\.pui-control-end > :is\(\.pui-button-secondary, \.pui-button-ghost\):not\(:disabled\):active \{ border-color: transparent; background: color-mix\(in oklab, var\(--pui-foreground\) 6%, transparent\); \}/);
});


test("ColorPicker: 17 цветов тегов кружками, выбранный кольцом и aria-checked, нажатие отдаёт цвет, без своей подписи, имя для диктора ariaLabel", async () => {
  const onChange = vi.fn();
  await render(<ColorPicker value="#54D169" onChange={onChange} />);
  expect(all(".pui-colors-label")).toHaveLength(0);
  expect(one(".pui-colors").getAttribute("aria-label")).toBe("Цвет");
  const swatches = all<HTMLButtonElement>(".pui-colors-swatch");
  expect(swatches).toHaveLength(17);
  expect(swatches.filter((b) => b.getAttribute("aria-checked") === "true").map((b) => b.getAttribute("aria-label"))).toEqual(["Зелёный"]);
  expect(swatches[2]!.style.getPropertyValue("--pui-swatch")).toBe("#54D169");
  await click(swatches[0]!);
  expect(onChange).toHaveBeenCalledWith("#F5317F");
});
