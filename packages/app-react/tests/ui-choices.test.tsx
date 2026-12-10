import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { StrictMode, act, useState, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Checkbox } from "../src/ui/Checkbox.tsx";
import { Combobox } from "../src/ui/Combobox.tsx";
import { Filter } from "../src/ui/Filter.tsx";
import { FilterMulti } from "../src/ui/FilterMulti.tsx";
import { Form } from "../src/ui/Form.tsx";
import { MultiSelect } from "../src/ui/MultiSelect.tsx";
import { PeopleMultiSelect } from "../src/ui/PeopleMultiSelect.tsx";
import { PeopleSelect } from "../src/ui/PeopleSelect.tsx";
import { RadioGroup } from "../src/ui/RadioGroup.tsx";
import { SegmentedControl } from "../src/ui/SegmentedControl.tsx";
import { Icon } from "../src/ui/Icon.tsx";
import { Select } from "../src/ui/Select.tsx";
import { Switch } from "../src/ui/Switch.tsx";
import { useForm } from "../src/ui/useForm.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.setConfig({ testTimeout: 20_000 }); // списки base-ui открываются по таймерам, на загруженной машине это секунды

const STATUS = { open: "Открыта", work: "В работе", done: "Закрыта" };
const NONE: keyof typeof STATUS | "" = "" as never;
const PEOPLE = [
  { id: "1", name: "Анна Смирнова", description: "Дизайнер" },
  { id: "2", name: "Алёна Ёлкина" },
  { id: "3", name: "Иван Петров", disabled: true },
];
const MANY = Array.from({ length: 400 }, (_, i) => ({ value: `c${i + 1}`, label: `Город ${i + 1}` }));

let roots: Root[] = [];
let errors: unknown[][] = [];

beforeEach(() => {
  errors = [];
  vi.spyOn(console, "error").mockImplementation((...args) => void errors.push(args));
});
afterEach(async () => {
  for (const root of roots) await act(async () => root.unmount());
  roots = [];
  vi.restoreAllMocks();
});

const wait = (ms = 30) => act(() => new Promise<void>((resolve) => setTimeout(resolve, ms)));

async function render(node: ReactNode) {
  const el = document.createElement("div");
  document.body.append(el);
  const root = createRoot(el);
  roots.push(root);
  await act(async () => root.render(<StrictMode>{node}</StrictMode>));
  return el;
}

async function press(el: Element | null | undefined) {
  assert.ok(el, "нет элемента, который нажимают");
  await act(async () => {
    for (const type of ["pointerdown", "mousedown", "pointerup", "mouseup", "click"]) {
      const Type = type.startsWith("pointer") ? PointerEvent : MouseEvent;
      el.dispatchEvent(new Type(type, { bubbles: true, cancelable: true, button: 0, ...(type.startsWith("pointer") && { isPrimary: true, pointerType: "mouse" }) }));
      if (type === "mousedown") (el as HTMLElement).focus?.();
    }
  });
  await wait(100);
}

async function key(name: string, el: Element | null = document.activeElement) {
  assert.ok(el);
  await act(async () => {
    el.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true }));
    el.dispatchEvent(new KeyboardEvent("keyup", { key: name, bubbles: true, cancelable: true }));
  });
  await wait(50);
}

async function type(el: HTMLInputElement, text: string) {
  await act(async () => {
    el.focus();
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(el, text);
    el.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: text }));
  });
  await wait(100);
}

const button = (el: Element) => el.querySelector<HTMLButtonElement>("button[role=combobox]")!;
const field = (el: Element) => el.querySelector<HTMLInputElement>("input[role=combobox]")!;
const options = () => [...document.querySelectorAll('[role="option"]')].filter((one) => !one.closest("[hidden]"));
const titles = () => options().map((one) => one.querySelector(".pui-choice-title")!.textContent);
const option = (text: string) => options().find((one) => one.textContent!.includes(text));
const toasts = () => [...document.querySelectorAll(".pui-toast")].map((one) => one.querySelector("p")!.textContent);
const labelOf = (el: Element | null) => {
  const ids = el?.getAttribute("aria-labelledby");
  const label = ids ? document.getElementById(ids) : document.querySelector(`label[for="${el?.id}"]`);
  return label?.firstChild?.textContent;
};

/** Обещание, которое завершают снаружи. */
function later() {
  let done!: () => void;
  let fail!: (error: Error) => void;
  const promise = new Promise<void>((resolve, reject) => {
    done = resolve;
    fail = reject;
  });
  return { promise, done: () => act(async () => done()), fail: () => act(async () => fail(new Error("нет"))) };
}

test("Select: показывает выбранное, отдаёт значение, повторный выбор того же ничего не зовёт", async () => {
  const onChange = vi.fn();
  function App() {
    const [value, setValue] = useState<keyof typeof STATUS | "">("");
    return (
      <Select
        label="Состояние"
        value={value}
        options={STATUS}
        onChange={(next) => {
          onChange(next);
          setValue(next);
        }}
      />
    );
  }
  const el = await render(<App />);
  expect(button(el).textContent).toBe("Выберите значение");
  expect(labelOf(button(el))).toBe("Состояние");
  await press(button(el));
  await wait(500);
  expect(titles()).toEqual(["Открыта", "В работе", "Закрыта"]);
  await press(option("В работе"));
  expect(button(el).textContent).toBe("В работе");
  await press(button(el));
  await wait(500);
  await press(option("В работе"));
  expect(onChange.mock.calls).toEqual([["work"]]);
  expect(errors).toEqual([]);
});

test("Select: клавиатура открывает список и выбирает, Esc закрывает без выбора", async () => {
  const onChange = vi.fn();
  const el = await render(<Select label="Состояние" value="open" options={STATUS} onChange={onChange} />);
  button(el).focus();
  await key("ArrowDown");
  await wait(500);
  expect(options().length).toBe(3);
  await key("Escape");
  await wait(300);
  expect(button(el).getAttribute("aria-expanded")).toBe("false");
  expect(onChange).not.toHaveBeenCalled();
});

test("Select: промис показывает занятость, второй выбор не проходит, отказ становится уведомлением, значение из props", async () => {
  const saving = later();
  const onChange = vi.fn(() => saving.promise);
  const el = await render(<Select label="Состояние" value="open" options={STATUS} onChange={onChange} />);
  await press(button(el));
  await wait(500);
  await press(option("Закрыта"));
  expect(button(el).getAttribute("aria-busy")).toBe("true");
  expect(el.querySelector(".pui-spinner")).toBeTruthy();
  expect(button(el).textContent).toBe("Открыта");
  await press(button(el));
  await wait(500);
  await press(option("В работе"));
  expect(onChange).toHaveBeenCalledTimes(1);
  await saving.fail();
  expect(button(el).hasAttribute("aria-busy")).toBe(false);
  expect(button(el).textContent).toBe("Открыта");
  expect(toasts()).toEqual(["Не получилось. Повторите"]);
});

test("Select: пояснение, ошибка и обязательность связаны с полем", async () => {
  const el = await render(<Select label="Состояние" value={NONE} options={STATUS} onChange={() => {}} error="Укажите состояние" hint="Видно всем" required />);
  const at = button(el);
  expect(at.getAttribute("aria-invalid")).toBe("true");
  expect(at.getAttribute("aria-required")).toBe("true");
  expect(document.getElementById(at.getAttribute("aria-describedby")!)!.textContent).toBe("Укажите состояние");
});

test("Select: пустой список и загрузка", async () => {
  const el = await render(
    <>
      <Select label="Пусто" value="" options={[]} onChange={() => {}} />
      <Select label="Грузится" value="open" options={undefined} onChange={() => {}} />
    </>
  );
  const [empty, loading] = el.querySelectorAll<HTMLButtonElement>("button[role=combobox]");
  expect(loading!.textContent).toBe("");
  await press(empty);
  await wait(500);
  expect(document.querySelector(".pui-choice-empty")!.textContent).toBe("Список пуст");
});

test("Select: значения нет среди вариантов, поле так и пишет, а не прикидывается пустым", async () => {
  const el = await render(
    <>
      <Select label="Состояние" value={"archived" as keyof typeof STATUS} options={STATUS} onChange={() => {}} />
      <Select label="Пусто" value={NONE} options={STATUS} onChange={() => {}} />
    </>
  );
  const [archived, empty] = el.querySelectorAll(".pui-choice-value");
  expect([archived!.textContent, archived!.hasAttribute("data-empty")]).toEqual(["Нет в списке", true]);
  expect(empty!.textContent).toBe("Выберите значение");
});

test("варианты словарём с ключами-числами: порядок по числам, автору предупреждение и совет передать массив", async () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const rooms = [{ id: 12, name: "Байкал" }, { id: 7, name: "Ладога" }];
  const options: Record<string, string> = { all: "Все", ...Object.fromEntries(rooms.map((room) => [room.id, room.name])) };
  const el = await render(<Filter<string> label="Комната" value="all" onChange={() => {}} options={options} />);
  expect([...el.querySelectorAll(".pui-chip")].map((chip) => chip.textContent)).toEqual(["Ладога", "Байкал", "Все"]);
  expect(warn.mock.calls).toEqual([
    ["@pachca/app-react/ui: варианты словарём с ключами-числами («7») идут по возрастанию ключей, а не в порядке записи. Передайте их массивом { value, label }[]"],
  ]);
  warn.mockClear();
  await render(<Filter label="Комната" value="all" onChange={() => {}} options={[{ value: "all", label: "Все" }, ...rooms.map((room) => ({ value: String(room.id), label: room.name }))]} />);
  await render(<SegmentedControl label="Период" value={"week" as "week" | "month"} onChange={() => {}} options={{ week: "Неделя", month: "Месяц" }} />);
  expect(warn).not.toHaveBeenCalled();
});

test("Combobox: поиск без регистра и «ё», слова в любом порядке, Enter выбирает первое найденное", async () => {
  const onChange = vi.fn();
  const el = await render(
    <Combobox
      label="Чат"
      value=""
      options={[
        { value: "a", label: "Отчёты продаж" },
        { value: "b", label: "Новости" },
      ]}
      onChange={onChange}
    />
  );
  await press(button(el));
  await wait(500);
  const input = document.querySelector<HTMLInputElement>(".pui-choice-search-input")!;
  await type(input, "ПРОДАЖ отчет");
  expect(titles()).toEqual(["Отчёты продаж"]);
  await type(input, "такого нет");
  expect(titles()).toEqual([]);
  expect(document.querySelector(".pui-choice-empty")!.textContent).toBe("Ничего не найдено");
  await press(document.querySelector('button[aria-label="Очистить"]'));
  expect(titles().length).toBe(2);
  await type(input, "нов");
  await key("Enter", input);
  expect(onChange.mock.calls).toEqual([["b"]]);
});

test("Combobox: буква на закрытом поле начинает поиск и ничего не выбирает", async () => {
  const onChange = vi.fn();
  const el = await render(<Combobox label="Город" value="" options={MANY} onChange={onChange} />);
  button(el).focus();
  await key("1");
  await key("2", button(el));
  await wait(300);
  expect(document.querySelector<HTMLInputElement>(".pui-choice-search-input")!.value).toBe("12");
  expect(titles()[0]).toBe("Город 12");
  expect(onChange).not.toHaveBeenCalled();
});

test("Combobox: длинный список рисуется частями, выбранная строка нарисована всегда", async () => {
  const el = await render(<Combobox label="Город" value="" options={MANY} onChange={() => {}} />);
  await press(button(el));
  await wait(500);
  expect(options().length).toBe(50);
  const far = await render(<Combobox label="Город" value="c300" options={MANY} onChange={() => {}} />);
  await key("Escape");
  await wait(300);
  await press(button(far));
  await wait(500);
  expect(option("Город 300")!.getAttribute("aria-selected")).toBe("true");
  expect(options().length).toBeLessThan(400);
});

test("MultiSelect: у вариантов с цветом выбранное стоит тегом: крупный кружок, название, крестик", async () => {
  const el = await render(
    <MultiSelect
      label="Теги"
      value={["all"]}
      options={[
        { value: "all", label: "Вся_компания", color: "#3b6fe0" },
        { value: "design", label: "Design", color: "#8a2be2" },
      ]}
      onChange={() => {}}
    />
  );
  const chip = el.querySelector(".pui-picked")!;
  expect(chip.hasAttribute("data-tag")).toBe(true);
  expect(chip.querySelector<HTMLElement>(".pui-dot")!.classList.contains("pui-dot-lg")).toBe(true);
  expect(chip.querySelector<HTMLElement>(".pui-dot")!.style.getPropertyValue("--pui-own")).toBe("#3b6fe0");
  expect(chip.querySelector(".pui-choice-title")!.textContent).toBe("Вся_компания");
  expect(chip.querySelector(".pui-picked-remove")!.getAttribute("aria-label")).toBe("Удалить Вся_компания");
});

test("MultiSelect: список остаётся открытым, запрос очищается, крестик и Backspace убирают", async () => {
  const onChange = vi.fn();
  function App() {
    const [value, setValue] = useState<(keyof typeof STATUS)[]>(["open"]);
    return (
      <MultiSelect
        label="Состояния"
        value={value}
        options={STATUS}
        onChange={(next) => {
          onChange(next);
          setValue(next);
        }}
      />
    );
  }
  const el = await render(<App />);
  expect(field(el).placeholder).toBe("");
  await press(field(el));
  await wait(300);
  await type(field(el), "закр");
  await press(option("Закрыта"));
  expect(onChange.mock.calls).toEqual([[["open", "done"]]]);
  expect(field(el).value).toBe("");
  expect(titles().length).toBe(3);
  await press(el.querySelector('button[aria-label="Удалить Открыта"]'));
  expect(onChange.mock.lastCall).toEqual([["done"]]);
  await key("Backspace", field(el));
  expect(onChange.mock.lastCall).toEqual([[]]);
  expect(field(el).placeholder).toBe("Выберите значения");
  expect(onChange).toHaveBeenCalledTimes(3);
});

test("MultiSelect: Esc выбранное не стирает, пока сохраняется, убрать нельзя, неизвестное значение не теряется", async () => {
  const saving = later();
  const onChange = vi.fn(() => saving.promise);
  const el = await render(<MultiSelect label="Состояния" value={["open", "gone"] as string[]} options={STATUS} onChange={onChange} />);
  expect([...el.querySelectorAll(".pui-picked .pui-choice-title")].map((one) => one.textContent)).toEqual(["Открыта", "gone"]);
  field(el).focus();
  await key("Escape", field(el));
  expect(onChange).not.toHaveBeenCalled();
  await press(el.querySelector('button[aria-label="Удалить Открыта"]'));
  expect(onChange.mock.calls).toEqual([[["gone"]]]);
  expect(field(el).getAttribute("aria-busy")).toBe("true");
  await press(el.querySelector('button[aria-label="Удалить gone"]'));
  expect(onChange).toHaveBeenCalledTimes(1);
  await saving.done();
  expect(field(el).hasAttribute("aria-busy")).toBe(false);
  expect(el.querySelectorAll(".pui-picked").length).toBe(2);
});

test("PeopleSelect: показывает имя, ищет по имени и должности, крестик очищает", async () => {
  const onChange = vi.fn();
  function App() {
    const [value, setValue] = useState("1");
    return (
      <PeopleSelect
        label="Ответственный"
        value={value}
        options={PEOPLE}
        onChange={(id) => {
          onChange(id);
          setValue(id);
        }}
      />
    );
  }
  const el = await render(<App />);
  const input = field(el);
  expect(labelOf(input)).toBe("Ответственный");
  expect(input.placeholder).toBe("Анна Смирнова");
  expect(document.getElementById(input.getAttribute("aria-describedby")!)!.textContent).toBe("Выбрано: Анна Смирнова");
  await press(input);
  await wait(300);
  await type(input, "дизайнер");
  expect(titles()).toEqual(["Анна Смирнова"]);
  await type(input, "елкина алена");
  expect(titles()).toEqual(["Алёна Ёлкина"]);
  await key("Enter", input);
  expect(input.placeholder).toBe("Алёна Ёлкина");
  expect(input.value).toBe("");
  await press(el.querySelector('button[aria-label="Очистить"]'));
  expect(onChange.mock.calls).toEqual([["2"], [""]]);
  expect(input.placeholder).toBe("Выберите сотрудника");
});

test("PeopleSelect: стёртый запрос и Esc выбора не снимают, недоступного не выбрать, обязательное не очистить", async () => {
  const onChange = vi.fn();
  const el = await render(<PeopleSelect label="Ответственный" value="1" options={PEOPLE} onChange={onChange} required />);
  const input = field(el);
  expect(el.querySelector('button[aria-label="Очистить"]')).toBe(null);
  await press(input);
  await wait(300);
  await press(option("Иван Петров"));
  await type(input, "ан");
  await type(input, "");
  await key("Escape", input);
  await wait(300);
  await key("Escape", input);
  expect(onChange).not.toHaveBeenCalled();
  expect(input.placeholder).toBe("Анна Смирнова");
});

test("PeopleSelect: id не из списка подписан, пока список грузится, имени нет", async () => {
  const el = await render(
    <>
      <PeopleSelect label="Удалён" value="77" options={PEOPLE} onChange={() => {}} />
      <PeopleSelect label="Грузится" value="1" options={undefined} onChange={() => {}} />
    </>
  );
  const [gone, loading] = el.querySelectorAll<HTMLInputElement>("input[role=combobox]");
  expect(gone!.placeholder).toBe("Нет в списке");
  expect(loading!.placeholder).toBe("");
});

test("PeopleSelect и PeopleMultiSelect: точка «в сети» на аватаре в списке и в выбранном, как в выборе людей веба", async () => {
  const people = [
    { id: "1", name: "Анна Смирнова", presence: "online" as const },
    { id: "2", name: "Алёна Ёлкина", presence: "away" as const },
    { id: "3", name: "Иван Петров" },
  ];
  const el = await render(
    <>
      <PeopleSelect label="Ответственный" value="1" options={people} onChange={() => {}} />
      <PeopleMultiSelect label="Участники" value={["2"]} options={people} onChange={() => {}} />
    </>
  );
  const [single] = el.querySelectorAll<HTMLInputElement>("input[role=combobox]");
  expect(single!.closest(".pui-field")!.querySelector<HTMLElement>(".pui-choice-start .pui-avatar")!.dataset.presence).toBe("online");
  expect(el.querySelector<HTMLElement>(".pui-picked .pui-avatar")?.dataset.presence).toBe("away");
  await press(single!);
  await wait(300);
  const avatars = [...document.querySelectorAll<HTMLElement>("[role=option] .pui-avatar")];
  expect(avatars.map((avatar) => avatar.dataset.presence ?? null)).toEqual(["online", "away", null]);
  // Аватар в строке скрыт от диктора: что сотрудник в сети, он читает после имени, в строке списка и в выбранном
  expect(avatars.every((avatar) => avatar.getAttribute("aria-hidden") === "true")).toBe(true);
  expect([...document.querySelectorAll("[role=option] .pui-choice-text")].map((option) => option.textContent)).toEqual(["Анна Смирнова, в сети", "Алёна Ёлкина, нет на месте", "Иван Петров"]);
  expect(el.querySelector(".pui-picked")!.getAttribute("aria-label")).toBe("Алёна Ёлкина, нет на месте");
});

test("PeopleSelect фильтром и PeopleMultiSelect: «в сети» для диктора и в их строках списка", async () => {
  const people = [
    { id: "1", name: "Анна Смирнова", presence: "online" as const },
    { id: "2", name: "Иван Петров" },
  ];
  const el = await render(<PeopleSelect label="Автор" variant="filter" value="" options={people} onChange={() => {}} />);
  await press(el.querySelector(".pui-field-filter button"));
  await wait(300);
  expect([...document.querySelectorAll("[role=option] .pui-choice-text")].map((option) => option.textContent)).toEqual(["Все", "Анна Смирнова, в сети", "Иван Петров"]);
  await key("Escape");
  await wait(300);
  const multi = await render(<PeopleMultiSelect label="Участники" value={[]} options={people} onChange={() => {}} />);
  await press(multi.querySelector<HTMLInputElement>("input[role=combobox]")!);
  await wait(300);
  expect([...document.querySelectorAll("[role=option] .pui-choice-text")].map((option) => option.textContent)).toEqual(["Анна Смирнова, в сети", "Иван Петров"]);
});

test("PeopleMultiSelect: добавляет в конец, отдаёт id", async () => {
  const onChange = vi.fn();
  const el = await render(<PeopleMultiSelect label="Участники" value={["2"]} options={PEOPLE} onChange={onChange} />);
  await press(field(el));
  await wait(300);
  await press(option("Анна Смирнова"));
  expect(onChange.mock.calls).toEqual([[["2", "1"]]]);
});

test("Checkbox: отдаёт новое значение, подпись и пояснение связаны, смешанное состояние", async () => {
  const onChange = vi.fn();
  const el = await render(<Checkbox label="Согласен" hint="Можно отозвать" checked={false} indeterminate onChange={onChange} />);
  const box = el.querySelector<HTMLInputElement>("input[type=checkbox]")!;
  expect(labelOf(box)).toBe("Согласен");
  expect(document.getElementById(box.getAttribute("aria-describedby")!)!.textContent).toBe("Можно отозвать");
  expect(box.indeterminate).toBe(true);
  await act(async () => box.click());
  expect(onChange.mock.calls[0]).toEqual([true]);
});

test("Checkbox и Switch: пока промис идёт, второй раз не переключить, отказ уведомлением", async () => {
  for (const Control of [Checkbox, Switch]) {
    const saving = later();
    const onChange = vi.fn(() => saving.promise);
    const el = await render(<Control label="Включено" checked={false} onChange={onChange} />);
    const box = el.querySelector<HTMLInputElement>("input[type=checkbox]")!;
    expect(box.getAttribute("role")).toBe(Control === Switch ? "switch" : null);
    await act(async () => box.click());
    expect(box.getAttribute("aria-busy")).toBe("true");
    expect(box.checked).toBe(false);
    await act(async () => box.click());
    expect(onChange).toHaveBeenCalledTimes(1);
    await saving.fail();
    expect(box.hasAttribute("aria-busy")).toBe(false);
    expect(toasts()).toContain("Не получилось. Повторите");
  }
});

test("SegmentedControl: с текстом или только значками, имя значка остаётся для диктора", async () => {
  const onChange = vi.fn();
  const el = await render(
    <>
      <SegmentedControl label="Режим" value={"week" as "day" | "week"} onChange={onChange} options={{ day: "День", week: "Неделя" }} />
      <SegmentedControl
        iconOnly
        label="Вид"
        value={"grid" as "grid" | "table"}
        onChange={onChange}
        options={[
          { value: "grid", label: "Карточки", start: <Icon name="layout-grid" /> },
          { value: "table", label: "Таблица", start: <Icon name="list" /> },
        ]}
      />
    </>,
  );
  const [text, icons] = [...el.querySelectorAll(".pui-segments")];
  expect(text!.classList.contains("pui-segments-icons")).toBe(false);
  expect(text!.textContent).toBe("ДеньНеделя");
  expect(icons!.classList.contains("pui-segments-icons")).toBe(true);
  expect(icons!.textContent).toBe("");
  const radios = [...icons!.querySelectorAll<HTMLInputElement>("input[type=radio]")];
  expect(radios.map((one) => one.getAttribute("aria-label"))).toEqual(["Карточки", "Таблица"]);
  await act(async () => radios[1]!.click());
  expect(onChange).toHaveBeenCalledWith("table");
  // В карточке выбранный вариант на подложке card-accent, как переключатель эмодзи и стикеров веба: в тёмной теме светлее карточки
  expect(readFileSync("src/ui/css/50-choices.css", "utf8")).toContain(":is(.pui-card, .pui-dialog, .pui-sheet-body) .pui-segment-input:checked + .pui-segment { background: var(--pui-card-accent); }");
});

test("RadioGroup, SegmentedControl, Filter: один выбран, значение наружу, занят выбираемый вариант", async () => {
  for (const Control of [RadioGroup, SegmentedControl, Filter] as (typeof RadioGroup)[]) {
    const saving = later();
    const onChange = vi.fn(() => saving.promise);
    const el = await render(<Control label="Состояние" value="open" options={STATUS} onChange={onChange} />);
    const group = el.querySelector('[role="radiogroup"]')!;
    expect(group.getAttribute("aria-label") ?? labelOf(group)).toBe("Состояние");
    const radios = [...el.querySelectorAll<HTMLInputElement>("input[type=radio]")];
    expect(radios.map((one) => one.checked)).toEqual([true, false, false]);
    expect(new Set(radios.map((one) => one.name)).size).toBe(1);
    await act(async () => radios[1]!.click());
    expect(onChange.mock.calls[0]).toEqual(["work"]);
    expect(group.getAttribute("aria-busy")).toBe("true");
    expect(el.querySelectorAll(".pui-spinner").length).toBe(1);
    await act(async () => radios[2]!.click());
    expect(onChange).toHaveBeenCalledTimes(1);
    await saving.done();
    expect(group.hasAttribute("aria-busy")).toBe(false);
  }
});

test("Filter: счётчик, недоступный вариант", async () => {
  const el = await render(
    <Filter
      label="Состояние"
      value="all"
      onChange={() => {}}
      options={[
        { value: "all", label: "Все", count: 0 },
        { value: "open", label: "Открытые", disabled: true },
      ]}
    />
  );
  expect(el.querySelector(".pui-chip")!.textContent).toBe("Все0");
  expect([...el.querySelectorAll("input")].map((one) => one.disabled)).toEqual([false, true]);
});

test("Filter и FilterMulti: подпись над рядом в форме, только для диктора над списком", async () => {
  const el = await render(
    <>
      <Filter label="Состояние" value="open" onChange={() => {}} options={STATUS} className="mine" />
      <FilterMulti label="Дни" hideLabel={false} value={["mon"] as ("mon" | "tue")[]} onChange={() => {}} options={{ mon: "Пн", tue: "Вт" }} className="mine" />
    </>
  );
  const [hidden, shown] = [...el.querySelectorAll<HTMLElement>(".pui-filter")];
  expect([hidden!.getAttribute("aria-label"), hidden!.classList.contains("mine"), el.querySelectorAll(".pui-field-label").length]).toEqual(["Состояние", true, 1]);
  const label = document.getElementById(shown!.getAttribute("aria-labelledby")!)!;
  expect([label.textContent, label.classList.contains("pui-field-label"), shown!.getAttribute("aria-label")]).toEqual(["Дни", true, null]);
  expect(shown!.closest(".pui-field")!.classList.contains("mine")).toBe(true);
});

test("FilterMulti: порядок значений как в options, повторное нажатие снимает, чужое значение не теряется", async () => {
  const onChange = vi.fn();
  function App() {
    const [value, setValue] = useState<string[]>(["done", "чужое"]);
    return (
      <FilterMulti
        label="Состояние"
        value={value}
        options={STATUS}
        onChange={(next) => {
          onChange(next);
          setValue(next);
        }}
      />
    );
  }
  const el = await render(<App />);
  const [open, , done] = el.querySelectorAll("button");
  await press(open);
  expect(onChange.mock.lastCall).toEqual([["open", "done", "чужое"]]);
  expect(open!.getAttribute("aria-pressed")).toBe("true");
  await press(done);
  expect(onChange.mock.lastCall).toEqual([["open", "чужое"]]);
  expect(onChange).toHaveBeenCalledTimes(2);
});

test("Form: обязательные поля проверяются без родных select и radio в коде автора, после выбора ошибка уходит", async () => {
  const onSubmit = vi.fn();
  function App() {
    const form = useForm({ status: "" as keyof typeof STATUS | "", person: "", team: [] as string[], kind: "" as keyof typeof STATUS | "", agree: false });
    return (
      <Form submit="Создать" onSubmit={() => onSubmit(form.values)}>
        <Select label="Состояние" required options={STATUS} {...form.field("status")} />
        <PeopleSelect label="Ответственный" required options={PEOPLE} {...form.field("person")} />
        <PeopleMultiSelect label="Участники" required options={PEOPLE} {...form.field("team")} />
        <RadioGroup label="Вид" required options={STATUS} {...form.field("kind")} />
        <Checkbox label="Согласен" required {...form.check("agree")} />
      </Form>
    );
  }
  const el = await render(<App />);
  const texts = () => [...el.querySelectorAll(".pui-field-error")].map((one) => one.textContent);
  const submit = () => act(async () => el.querySelector("form")!.requestSubmit());
  await submit();
  await wait();
  expect(onSubmit).not.toHaveBeenCalled();
  expect(texts()).toEqual([...Array(4).fill("Пожалуйста, выберите значение"), "Отметьте, чтобы продолжить"]);
  expect(document.activeElement).toBe(button(el));

  await press(button(el));
  await wait(500);
  await press(option("В работе"));
  const [person, team] = el.querySelectorAll<HTMLInputElement>("input[role=combobox]");
  await press(person);
  await wait(300);
  await press(option("Алёна"));
  await wait(300);
  await press(team);
  await wait(300);
  await press(option("Анна"));
  await act(async () => el.querySelectorAll<HTMLInputElement>("input[type=radio]")[2]!.click());
  await act(async () => el.querySelector<HTMLInputElement>("input[type=checkbox]")!.click());
  await wait(50);
  expect(texts()).toEqual([]);
  await submit();
  expect(onSubmit.mock.calls).toEqual([[{ status: "work", person: "2", team: ["1"], kind: "done", agree: true }]]);
});

test("Form: Enter в поле, где ничего не нашлось, форму не отправляет", async () => {
  const onSubmit = vi.fn();
  const el = await render(
    <form onSubmit={onSubmit}>
      <PeopleSelect label="Ответственный" value="" options={PEOPLE} onChange={() => {}} />
    </form>
  );
  const input = field(el);
  await press(input);
  await wait(300);
  await type(input, "такого нет");
  const enter = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true });
  await act(async () => input.dispatchEvent(enter));
  expect(enter.defaultPrevented).toBe(true);
});

test("ref и id указывают на сам элемент управления", async () => {
  const refs: Record<string, Element | null> = {};
  const keep = (name: string) => (node: Element | null) => void (refs[name] = node);
  const el = await render(
    <>
      <Select ref={keep("select")} id="select" label="1" value={NONE} options={STATUS} onChange={() => {}} />
      <Combobox ref={keep("combobox")} id="combobox" label="2" value={NONE} options={STATUS} onChange={() => {}} />
      <MultiSelect ref={keep("multi")} id="multi" label="3" value={[]} options={STATUS} onChange={() => {}} />
      <PeopleSelect ref={keep("person")} id="person" label="4" value="" options={PEOPLE} onChange={() => {}} />
      <Checkbox ref={keep("check")} id="check" label="5" checked onChange={() => {}} />
      <RadioGroup ref={keep("radio")} id="radio" label="6" value={NONE} options={STATUS} onChange={() => {}} />
      <Filter ref={keep("filter")} id="filter" label="7" value={NONE} options={STATUS} onChange={() => {}} />
    </>
  );
  for (const name of ["select", "combobox", "multi", "person", "check", "radio", "filter"]) {
    const node = el.querySelector(`#${name}`);
    assert.ok(node, name);
    expect(refs[name]).toBe(node);
  }
});

// Типы: значения выводятся из вариантов, чужое значение не подставить
type Status = keyof typeof STATUS;
export function Types() {
  const [status, setStatus] = useState<Status | "">("");
  const [many, setMany] = useState<Status[]>([]);
  const [text, setText] = useState("");
  const list: { value: string; label: string }[] = [];
  return (
    <>
      <Select label="" value={status} onChange={setStatus} options={STATUS} />
      <Select label="" value={text} onChange={setText} options={list} />
      <Select label="" value={text} onChange={setText} options={{ a: "А", b: "Б" }} />
      <Select label="" value={text} onChange={setText} options={[{ value: "a", label: "А" }]} />
      <Combobox label="" value={status} onChange={(next) => setStatus(next)} options={[{ value: "open", label: "" }]} />
      <MultiSelect label="" value={many} onChange={setMany} options={STATUS} />
      <RadioGroup label="" value={status} onChange={setStatus} options={STATUS} />
      <SegmentedControl label="" value={status} onChange={setStatus} options={[{ value: "open", label: "" } as const]} />
      <Filter label="" value={status} onChange={setStatus} options={[{ value: "open", label: "", count: 3 }]} />
      <FilterMulti label="" value={many} onChange={setMany} options={STATUS} />
      {/* @ts-expect-error подписи нет */}
      <Select value={status} onChange={setStatus} options={STATUS} />
      {/* @ts-expect-error значения нет среди вариантов */}
      <Select label="" value={status} onChange={(next: "other") => next} options={STATUS} />
    </>
  );
}

test("variant=\"filter\": текст со стрелкой без подписи на экране, MultiSelect пишет «Первое +1», Combobox и PeopleSelect получают строку «Все»", async () => {
  const picked: string[][] = [];
  const el = await render(
    <>
      <Select variant="filter" label="Сортировка" value="open" onChange={() => {}} options={STATUS} />
      <MultiSelect variant="filter" label="Статус" placeholder="Состояние" value={[]} onChange={() => {}} options={STATUS} />
      <MultiSelect variant="filter" label="Этап" placeholder="Этап" value={["open", "done"]} onChange={(next) => void picked.push(next)} options={STATUS} />
      <Combobox variant="filter" label="Город" placeholder="Город" value={NONE} onChange={() => {}} options={STATUS} hint="Не показывается" />
      <PeopleSelect variant="filter" label="Автор" placeholder="Автор" value="" onChange={() => {}} options={PEOPLE} />
    </>
  );
  const fields = [...el.querySelectorAll(".pui-field-filter")];
  expect(fields).toHaveLength(5);
  expect(el.querySelector(".pui-field-hint")).toBeNull();
  for (const field of fields) expect(field.querySelector(".pui-field-label")?.classList.contains("pui-hidden")).toBe(true);
  expect(fields[0]?.classList.contains("pui-field-filter-quiet")).toBe(true);
  expect(fields[1]?.classList.contains("pui-field-filter-quiet")).toBe(false);
  expect(fields.map((field) => field.querySelector(".pui-choice-title")?.textContent)).toEqual(["Открыта", "Состояние", "Открыта +1", "Город", "Автор"]);
  expect(fields[1]?.querySelector(".pui-choice-value")?.hasAttribute("data-empty")).toBe(true);
  expect(errors).toEqual([]);

  await press(fields[3]?.querySelector("button"));
  const rows = [...document.querySelectorAll('[role="option"]')].map((row) => row.textContent);
  expect(rows[0]).toBe("Все");
  expect(rows).toHaveLength(4);
  expect(document.querySelector('[role="option"]')?.hasAttribute("data-muted")).toBe(true);
  expect(document.querySelector(".pui-choice-popup-filter")?.hasAttribute("data-moved")).toBe(false);
});

test("Select variant=\"filter\": приглушён, пока выбран первый вариант или ничего, другой выбор обычного цвета, стрелка цвета текста", async () => {
  const el = await render(
    <>
      <Select variant="filter" label="Порядок" value="open" onChange={() => {}} options={STATUS} />
      <Select variant="filter" label="Порядок" value="work" onChange={() => {}} options={STATUS} />
      <Select variant="filter" label="Порядок" value={NONE} onChange={() => {}} options={STATUS} />
      <Select variant="filter" label="Порядок" value={NONE} onChange={() => {}} options={undefined as typeof STATUS | undefined} />
    </>
  );
  expect([...el.querySelectorAll(".pui-field-filter")].map((field) => field.classList.contains("pui-field-filter-quiet"))).toEqual([true, false, true, true]);
  const css = readFileSync("src/ui/css/50-choices.css", "utf8");
  expect(css).toContain(".pui-field-filter :is(.pui-choice-value, .pui-choice-value[data-empty], .pui-choice-chevron) { color: inherit; }");
  expect(css).toMatch(/\.pui-field-filter \.pui-choice-button \{ width: auto; max-width: min\(100%, 256px\); gap: 4px;/);
  expect(css).toContain(".pui-field-filter-quiet .pui-choice-button, .pui-field-filter .pui-choice-button:where(:has(> .pui-choice-value[data-empty])) { color: var(--pui-muted); }");
  expect(css).toMatch(/@media \(hover: hover\) \{\s*\.pui-field-filter \.pui-choice-button:hover \{ color: var\(--pui-foreground\); \}/);
  expect(readFileSync("src/ui/Select.tsx", "utf8")).toContain("sideOffset={filter ? 5 : 8}");
  expect(errors).toEqual([]);
});

test("списки как в вебе: Select с пояснениями под правым краем поля, фильтр Select по содержимому, у сотрудников свой список и простой крестик", async () => {
  const el = await render(
    <>
      <Select label="Вид" value="" onChange={() => {}} options={[{ value: "a", label: "Отпуск", description: "От недели" }]} />
      <Select variant="filter" label="Сортировка" value="open" onChange={() => {}} options={STATUS} />
      <MultiSelect variant="filter" label="Статус" value={["open"]} onChange={() => {}} options={STATUS} />
      <Combobox variant="filter" label="Город" value={NONE} onChange={() => {}} options={STATUS} />
      <MultiSelect label="Теги" value={["open"]} onChange={() => {}} options={STATUS} />
      <PeopleMultiSelect label="Кто" value={["1"]} onChange={() => {}} options={PEOPLE} />
    </>
  );
  const fields = [...el.querySelectorAll(".pui-field")];
  expect(fields[3]?.classList.contains("pui-field-filter-search")).toBe(true);
  expect(fields[1]?.classList.contains("pui-field-filter-search")).toBe(false);
  expect(fields[5]?.querySelector(".pui-picked-remove")?.className).toBe("pui-picked-remove");

  const popup = async (index: number) => {
    await press(fields[index]?.querySelector("button[role=combobox], input[role=combobox]"));
    const shown = [...document.querySelectorAll(".pui-choice-popup")].at(-1)!;
    const align = shown.closest(".pui-positioner")?.getAttribute("data-align");
    await key("Escape", document.activeElement);
    await wait(100);
    return { classes: [...shown.classList].filter((one) => one !== "pui-popup" && one !== "pui-choice-popup"), align };
  };
  expect(await popup(0)).toEqual({ classes: ["pui-choice-popup-described"], align: "end" });
  expect(await popup(1)).toEqual({ classes: ["pui-choice-popup-hug"], align: "start" });
  expect((await popup(2)).classes).toEqual(["pui-choice-popup-many"]);
  expect((await popup(4)).classes).toEqual(["pui-choice-popup-field"]);
  expect((await popup(5)).classes).toEqual(["pui-choice-popup-field", "pui-choice-popup-people"]);
  // Список фильтра Select высотой до 176, как сортировка тредов, задач и эмодзи в вебе (max-h-44)
  expect(readFileSync("src/ui/css/50-choices.css", "utf8")).toMatch(/\.pui-choice-popup-hug \{[^}]*max-height: min\(var\(--available-height\), 176px\); \}/);
});
