import assert from "node:assert/strict";
import { afterEach, expect, onTestFinished, test, vi } from "vitest";
import { StrictMode, act, useState, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Whiteboard, type WhiteboardProps, type WhiteboardTemplate } from "../src/ui/Whiteboard.tsx";
import { WhiteboardPreview } from "../src/ui/WhiteboardPreview.tsx";
import { applyWhiteboardChanges, arrangeByVotes, carried, inverse, reflected, whiteboardVotes, type WhiteboardChange, type WhiteboardItem } from "../src/ui/internal/wbModel.ts";

// Доска в happy-dom: раскладки нет, доска стоит в нуле с масштабом 100%, поэтому точка указателя и есть точка доски.

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | undefined;
let place: HTMLElement;
afterEach(async () => {
  if (root) await act(async () => root!.unmount());
  root = undefined;
  place?.remove();
  for (const child of [...document.body.children]) if (!child.classList.contains("pui-host")) child.remove();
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
const board = () => $(".pui-wb");
const key = (code: string, init: KeyboardEventInit = {}) => act(async () => void board().dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, code, key: code, ...init })));
const pointer = (type: string, target: Element, x: number, y: number) =>
  act(async () => void target.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, button: 0, pointerId: 1, pointerType: "mouse", clientX: x, clientY: y })));
const tap = async (x: number, y: number, target: Element = board()) => {
  await pointer("pointerdown", target, x, y);
  await pointer("pointerup", board(), x, y);
};
const click = (el: HTMLElement) => act(async () => el.click());

const note = (id: string, x: number, y: number, value: string, extra: Partial<WhiteboardItem> = {}): WhiteboardItem => ({ id, type: "note", x, y, w: 200, h: 200, text: value, ...extra });
const stamp = (id: string, x: number, y: number, emoji = "👍"): WhiteboardItem => ({ id, type: "stamp", x, y, emoji });
const zone: WhiteboardItem = { id: "zone00", type: "section", x: 0, y: 0, w: 700, h: 300, text: "Идеи" };
// Середина штампа: его угол плюс 16
const items: WhiteboardItem[] = [
  zone,
  note("note01", 24, 24, "Карелия", { author: { name: "Марат Галеев" } }),
  note("note02", 240, 24, "Алтай", { author: { name: "Дарья Орлова" } }),
  note("note03", 800, 24, "Вне области"),
  stamp("stmp01", 250, 30),
  stamp("stmp02", 300, 30, "❤️"),
  stamp("stmp03", 30, 30),
  stamp("stmp04", 810, 30),
  stamp("stmp05", 620, 250), // в области, но ни на одном стикере: ничей голос
];
const at = (list: readonly WhiteboardItem[], id: string) => {
  const item = list.find((entry) => entry.id === id);
  assert(item, `нет элемента ${id}`);
  return [item.x, item.y];
};

/** Приложение в миниатюре: хранит элементы и применяет к ним то, что прислала доска. */
function Host({ start, onChange, ...rest }: { start: WhiteboardItem[]; onChange?: (changes: WhiteboardChange[]) => void } & Omit<WhiteboardProps, "label" | "items" | "onChange">) {
  const [list, setList] = useState(start);
  return (
    <Whiteboard
      label="Летний выезд"
      items={list}
      me={{ name: "Мария Белова" }}
      onChange={(changes) => {
        onChange?.(changes);
        setList((now) => applyWhiteboardChanges(now, changes));
      }}
      {...rest}
    />
  );
}

test("whiteboardVotes: голос получает элемент под серединой штампа, лучшие первыми, `within` оставляет одну область", () => {
  expect(whiteboardVotes(items).map((row) => [row.text, row.votes])).toEqual([
    ["Алтай", 2],
    ["Карелия", 1],
    ["Вне области", 1],
  ]);
  expect(whiteboardVotes(items)[0]).toMatchObject({ id: "note02", emojis: ["👍", "❤️"], author: { name: "Дарья Орлова" } });
  expect(whiteboardVotes(items, zone).map((row) => row.text)).toEqual(["Алтай", "Карелия"]);

  // Стикеры внахлёст: штамп один, голос получает верхний
  const stacked = [note("low001", 0, 0, "Нижний", { z: 1 }), note("top001", 50, 50, "Верхний", { z: 2 }), stamp("stmp09", 100, 100)];
  expect(whiteboardVotes(stacked).map((row) => [row.text, row.votes])).toEqual([
    ["Верхний", 1],
    ["Нижний", 0],
  ]);
});

test("carried и arrangeByVotes: штампы едут со стикером, содержимое с областью, лучшие стикеры встают первыми", () => {
  expect([...carried(new Set(["note02"]), items)].sort()).toEqual(["note02", "stmp01", "stmp02"]);
  expect([...carried(new Set(["zone00"]), items)].sort()).toEqual(["note01", "note02", "stmp01", "stmp02", "stmp03", "stmp05", "zone00"]);

  const arranged = applyWhiteboardChanges(items, arrangeByVotes(zone, items));
  expect(at(arranged, "note02")).toEqual([24, 24]);
  expect(at(arranged, "note01")).toEqual([240, 24]);
  // Штампы переехали вместе со своими стикерами, поэтому голоса те же
  expect(at(arranged, "stmp01")).toEqual([34, 30]);
  expect(at(arranged, "stmp03")).toEqual([246, 30]);
  expect(at(arranged, "note03")).toEqual([800, 24]);
  expect(whiteboardVotes(arranged, zone).map((row) => [row.text, row.votes])).toEqual([
    ["Алтай", 2],
    ["Карелия", 1],
  ]);
  // Уже по порядку: менять нечего
  expect(arrangeByVotes(zone, arranged)).toEqual([]);
});

test("applyWhiteboardChanges, inverse и reflected: изменения применяются, отмена возвращает прежнее и значение по умолчанию для нового поля", () => {
  const byId = new Map(items.map((item) => [item.id, item]));
  const changes: WhiteboardChange[] = [
    { type: "add", item: note("note09", 0, 400, "Новый") },
    { type: "set", id: "note01", patch: { tone: "blue", x: 30 } },
    { type: "remove", id: "stmp05" },
    { type: "set", id: "ghost1", patch: { x: 1 } }, // элемент уже убрал коллега: изменение пропущено
  ];
  const after = applyWhiteboardChanges(items, changes);
  expect(after.find((item) => item.id === "note01")).toMatchObject({ tone: "blue", x: 30, y: 24, text: "Карелия" });
  expect(after.map((item) => item.id)).toEqual(["zone00", "note01", "note02", "note03", "stmp01", "stmp02", "stmp03", "stmp04", "note09"]);
  expect(items.find((item) => item.id === "note01")).not.toHaveProperty("tone"); // исходный список не тронут

  const afterById = new Map(after.map((item) => [item.id, item]));
  expect(changes.map((change) => reflected(change, afterById))).toEqual([true, true, true, true]);
  expect(changes.map((change) => reflected(change, byId))).toEqual([false, false, false, true]);

  // Цвета у стикера не было. `undefined` до сервера не доедет, поэтому отмена возвращает жёлтый
  const back = inverse(changes, byId);
  expect(back).toEqual([
    { type: "add", item: byId.get("stmp05") },
    { type: "set", id: "note01", patch: { tone: "yellow", x: 24 } },
    { type: "remove", id: "note09" },
  ]);
  const restored = applyWhiteboardChanges(after, back);
  expect(restored.map((item) => item.id).sort()).toEqual(items.map((item) => item.id).sort());
  expect(restored.find((item) => item.id === "note01")).toEqual({ ...byId.get("note01"), tone: "yellow" });
});

test("Whiteboard: автор на стикере, счётчик от двух штампов, сводка области; без onChange доска только для просмотра", async () => {
  await render(<Whiteboard label="Летний выезд" items={items} />);
  expect(board().getAttribute("role")).toBe("application");
  expect(board().getAttribute("aria-label")).toBe("Летний выезд");
  expect(text($('[data-wb-id="note02"] .pui-wb-label'))).toBe("Алтай");
  expect(text($('[data-wb-id="note02"] .pui-wb-author'))).toBe("Дарья Орлова");
  expect(text($('[data-wb-id="note02"] .pui-wb-votes'))).toBe("2");
  expect(all('[data-wb-id="note01"] .pui-wb-votes')).toHaveLength(0);
  expect(text($(".pui-wb-section-title"))).toBe("Идеи");
  expect(text($(".pui-wb-section-note"))).toBe("2 стикера · 3 голоса");
  expect(all(".pui-wb-stamp")).toHaveLength(5);

  expect(all(".pui-wb-toolbar, .pui-wb-history")).toHaveLength(0);
  expect(text($(".pui-wb-locked"))).toBe("Только просмотр");
  // Выбрать и сдвинуть ничего нельзя: нажатие двигает саму доску
  await pointer("pointerdown", $('[data-wb-id="note01"]'), 100, 100);
  await pointer("pointermove", board(), 180, 160);
  await pointer("pointerup", board(), 180, 160);
  expect(all("[data-selected]")).toHaveLength(0);
  expect($(".pui-wb-world").style.transform).toBe("translate(80px, 60px) scale(1)");

  // Пока список не пришёл, доска занята и пустой себя не называет
  await render(<Whiteboard label="Летний выезд" items={undefined} />);
  expect(board().getAttribute("aria-busy")).toBe("true");
  expect(all(".pui-wb-blank, .pui-wb-locked")).toHaveLength(0);
});

test("Whiteboard: инструмент «Стикер» кладёт стикер автора и открывает текст, Ctrl+Z и Ctrl+Shift+Z отменяют и возвращают", async () => {
  const onChange = vi.fn();
  await render(<Host start={[]} onChange={onChange} />);
  expect(text($(".pui-wb-blank-title"))).toBe("Доска пустая");

  await key("KeyN");
  expect(board().classList.contains("pui-wb-tool-note")).toBe(true);
  await tap(300, 300);
  expect(onChange).toHaveBeenCalledTimes(1);
  const [added] = onChange.mock.calls[0]![0] as [Extract<WhiteboardChange, { type: "add" }>];
  expect(added).toMatchObject({ type: "add", item: { type: "note", x: 200, y: 200, w: 200, h: 200, text: "", tone: "yellow", author: { name: "Мария Белова" } } });
  const id = added.item.id;
  expect(id).toMatch(/^[a-z0-9]{12}$/);
  expect(all(".pui-wb-blank")).toHaveLength(0);
  // Инструмент отпущен, чтобы сразу писать и двигать
  expect(board().classList.contains("pui-wb-tool-select")).toBe(true);

  const editor = $<HTMLTextAreaElement>(`[data-wb-id="${id}"] .pui-wb-editor`);
  expect(document.activeElement).toBe(editor);
  editor.value = "  Сплав по Вуоксе ";
  await act(async () => void editor.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, key: "Escape" })));
  expect(onChange).toHaveBeenLastCalledWith([{ type: "set", id, patch: { text: "Сплав по Вуоксе" } }]);
  expect(text($(`[data-wb-id="${id}"] .pui-wb-label`))).toBe("Сплав по Вуоксе");
  expect(document.activeElement).toBe(board());

  await key("KeyZ", { ctrlKey: true });
  expect(onChange).toHaveBeenLastCalledWith([{ type: "set", id, patch: { text: "" } }]);
  await key("KeyZ", { ctrlKey: true });
  expect(onChange).toHaveBeenLastCalledWith([{ type: "remove", id }]);
  expect(all("[data-wb-id]")).toHaveLength(0);
  await key("KeyZ", { ctrlKey: true, shiftKey: true });
  await key("KeyZ", { ctrlKey: true, shiftKey: true });
  expect(text($(`[data-wb-id="${id}"] .pui-wb-label`))).toBe("Сплав по Вуоксе");
  expect(onChange).toHaveBeenCalledTimes(6);
});

test("Whiteboard: стикер уезжает вместе со штампами одним изменением, Delete убирает его с ними же, двойной клик открывает текст", async () => {
  const onChange = vi.fn();
  await render(<Host start={items} onChange={onChange} />);

  await pointer("pointerdown", $('[data-wb-id="note02"]'), 300, 100);
  await pointer("pointermove", board(), 320, 110);
  await pointer("pointermove", board(), 400, 150);
  // Пока палец не отпущен, приложение ничего не получает: одно действие, одна запись
  expect(onChange).not.toHaveBeenCalled();
  expect($('[data-wb-id="note02"]').style.left).toBe("340px");
  await pointer("pointerup", board(), 400, 150);
  expect(onChange).toHaveBeenCalledTimes(1);
  const moved = (onChange.mock.calls[0]![0] as WhiteboardChange[]).map((change) => (change.type === "set" ? [change.id, change.patch] : change));
  expect(moved).toHaveLength(3);
  expect(moved).toEqual(
    expect.arrayContaining([
      ["note02", { x: 340, y: 74 }],
      ["stmp01", { x: 350, y: 80 }],
      ["stmp02", { x: 400, y: 80 }],
    ])
  );
  expect($('[data-wb-id="note02"]').hasAttribute("data-selected")).toBe(true);
  expect(text($('[data-wb-id="note02"] .pui-wb-votes'))).toBe("2");

  // Доска держит указатель у себя, и двойной клик приходит ей самой: стикер под ним она находит по точке
  const label = $('[data-wb-id="note01"] .pui-wb-label');
  const doc = document as { elementFromPoint?: (x: number, y: number) => Element | null };
  const before = doc.elementFromPoint;
  doc.elementFromPoint = () => label;
  onTestFinished(() => void (doc.elementFromPoint = before));
  await act(async () => void board().dispatchEvent(new MouseEvent("dblclick", { bubbles: true, cancelable: true, clientX: 100, clientY: 100 })));
  expect($<HTMLTextAreaElement>('[data-wb-id="note01"] .pui-wb-editor').value).toBe("Карелия");
  expect(onChange).toHaveBeenCalledTimes(1);
  await act(async () => void $('[data-wb-id="note01"] .pui-wb-editor').dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, key: "Escape" })));
  expect(onChange).toHaveBeenCalledTimes(1); // текст не меняли: записи нет

  await pointer("pointerdown", $('[data-wb-id="note02"]'), 400, 150);
  await pointer("pointerup", board(), 400, 150);
  await key("Delete");
  expect(onChange).toHaveBeenCalledTimes(2);
  expect((onChange.mock.calls[1]![0] as WhiteboardChange[]).map((change) => change.type === "remove" && change.id).sort()).toEqual(["note02", "stmp01", "stmp02"]);
  expect(all('[data-wb-id="note02"], [data-wb-id="stmp01"]')).toHaveLength(0);
  expect(text($(".pui-wb-section-note"))).toBe("1 стикер · 1 голос");
});

test("Whiteboard: шаблон кладётся копиями с новыми ключами, линия держится за свои фигуры и несёт подпись", async () => {
  const template: WhiteboardTemplate = {
    name: "Два шага",
    description: "Начало и конец",
    items: [
      { id: "a", type: "shape", x: 0, y: 0, w: 180, h: 80, text: "Начало", shape: "round" },
      { id: "b", type: "shape", x: 0, y: 200, w: 180, h: 80, text: "Конец", shape: "round" },
      { id: "l", type: "line", x: 0, y: 0, x2: 0, y2: 200, from: "a", to: "b", text: "да" },
    ],
  };
  const onChange = vi.fn();
  await render(<Host start={[]} onChange={onChange} templates={[template]} />);
  await click($(".pui-wb-blank button"));
  expect(text($(".pui-wb-template-name"))).toBe("Два шага");
  expect(all(".pui-wb-template .pui-wb-preview-shape")).toHaveLength(2);
  await click($(".pui-wb-template"));

  expect(onChange).toHaveBeenCalledTimes(1);
  const added = (onChange.mock.calls[0]![0] as Extract<WhiteboardChange, { type: "add" }>[]).map((change) => change.item);
  expect(added.map((item) => item.type).sort()).toEqual(["line", "shape", "shape"]);
  expect(added.some((item) => ["a", "b", "l"].includes(item.id))).toBe(false);
  expect(new Set(added.map((item) => item.id)).size).toBe(3);
  const [first, second] = added.filter((item) => item.type === "shape");
  const line = added.find((item) => item.type === "line")!;
  expect([line.from, line.to]).toEqual([first!.id, second!.id]);
  expect(added.every((item) => item.author?.name === "Мария Белова")).toBe(true);
  expect(text($(".pui-wb-line-label"))).toBe("да");
  expect(all(".pui-wb-template")).toHaveLength(0);
  // Всё положенное выбрано: шаблон можно сразу передвинуть целиком
  expect(all("[data-selected]")).toHaveLength(3);
});

test("Whiteboard: отказ приложения показан уведомлением, действие с доски исчезает", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  // Отказ функции приложения, как его отдаёт Пачка: со статусом, кодом и текстом для сотрудника
  class FunctionError extends Error {
    constructor(
      readonly status: number,
      readonly code: string,
      message: string
    ) {
      super(message);
    }
  }
  const host = globalThis as { pachca?: unknown };
  host.pachca = { FunctionError };
  onTestFinished(() => void delete host.pachca);
  const onChange = vi.fn(() => Promise.reject(new FunctionError(403, "locked", "Доска закрыта для правок")));
  await render(<Whiteboard label="Летний выезд" items={[]} me={{ name: "Мария Белова" }} onChange={onChange} />);
  await key("KeyE");
  await tap(100, 100);
  expect(onChange).toHaveBeenCalledWith([{ type: "add", item: expect.objectContaining({ type: "stamp", x: 84, y: 84, emoji: "👍", author: { name: "Мария Белова" } }) }]);
  await wait(0);
  expect(all(".pui-wb-stamp")).toHaveLength(0);
  // Уведомления живут в общем слое библиотеки, вне экрана приложения
  expect([...document.querySelectorAll(".pui-toast:not([data-leaving]) p")].map(text)).toEqual(["Доска закрыта для правок"]);
  // Штамп остаётся в руке: голосуют несколько раз подряд
  expect(board().classList.contains("pui-wb-tool-stamp")).toBe(true);
});

test("WhiteboardPreview: доска целиком без текста, с подписью это картинка", async () => {
  await render(<WhiteboardPreview items={items} label="Летний выезд" />);
  const svg = $(".pui-wb-preview");
  expect(svg.getAttribute("role")).toBe("img");
  expect(svg.getAttribute("aria-label")).toBe("Летний выезд");
  expect(all(".pui-wb-preview-note", svg)).toHaveLength(3);
  expect(all(".pui-wb-preview-section", svg)).toHaveLength(1);
  expect(text(svg)).toBe("");

  await render(<WhiteboardPreview items={[]} />);
  expect($(".pui-wb-preview").getAttribute("aria-hidden")).toBe("true");
  expect($(".pui-wb-preview").getAttribute("viewBox")).not.toContain("NaN");
});
