import { err } from "@pachca/app-sdk";
import assert from "node:assert/strict";
import { afterEach, expect, onTestFinished, test, vi } from "vitest";
import { StrictMode, act, useState, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Whiteboard, type WhiteboardProps } from "../src/ui/Whiteboard.tsx";
import { WhiteboardPreview } from "../src/ui/WhiteboardPreview.tsx";
import { WhiteboardTemplateInput } from "../src/ui/WhiteboardTemplateInput.tsx";
import {
  applyWhiteboardChanges,
  arrangeByVotes,
  arranged,
  carried,
  copyWhiteboardItems,
  inverse,
  lineAngle,
  lineEnds,
  linePoints,
  reflected,
  snapped,
  tableCells,
  tableChange,
  tableText,
  whiteboardVotes,
  type WhiteboardChange,
  type WhiteboardComment,
  type WhiteboardCommentChange,
  type WhiteboardItem,
  type WhiteboardTemplate,
} from "../src/ui/internal/wbModel.ts";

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
const pointer = (type: string, target: Element, x: number, y: number, keys: MouseEventInit = {}) =>
  act(async () => void target.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, button: 0, pointerId: 1, pointerType: "mouse", clientX: x, clientY: y, ...keys })));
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
function Host({ start, onChange, ...rest }: { start: WhiteboardItem[]; onChange?: (changes: WhiteboardChange[]) => void } & Omit<WhiteboardProps, "ariaLabel" | "items" | "onChange">) {
  const [list, setList] = useState(start);
  return (
    <Whiteboard
      ariaLabel="Летний выезд"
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
  await render(<Whiteboard ariaLabel="Летний выезд" items={items} />);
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
  await render(<Whiteboard ariaLabel="Летний выезд" items={undefined} />);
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
  const onChange = vi.fn(() => Promise.resolve(err(new FunctionError(403, "locked", "Доска закрыта для правок"))));
  await render(<Whiteboard ariaLabel="Летний выезд" items={[]} me={{ name: "Мария Белова" }} onChange={onChange} />);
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
  await render(<WhiteboardPreview items={items} ariaLabel="Летний выезд" />);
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

test("lineEnds, linePoints и lineAngle: ломаная выходит из середины стороны, поворачивает посередине, наконечник смотрит вдоль последнего отрезка", () => {
  const a: WhiteboardItem = { id: "a", type: "shape", x: 0, y: 0, w: 100, h: 60 };
  const right: WhiteboardItem = { id: "b", type: "shape", x: 300, y: 200, w: 100, h: 60 };
  const below: WhiteboardItem = { id: "c", type: "shape", x: 0, y: 300, w: 100, h: 60 };
  const byId = new Map([a, right, below].map((item) => [item.id, item]));
  const line = (to: string, extra: Partial<WhiteboardItem> = {}): WhiteboardItem => ({ id: "l", type: "line", x: 0, y: 0, x2: 0, y2: 0, from: "a", to, ...extra });

  // Просвет по горизонтали больше: линия выходит из правой стороны и входит в левую, с зазором 6
  const side = lineEnds(line("b", { route: "elbow" }), byId);
  expect(side).toEqual({ x1: 106, y1: 30, x2: 294, y2: 230, turn: "h" });
  expect(linePoints(side)).toEqual([
    [106, 30],
    [200, 30],
    [200, 230],
    [294, 230],
  ]);
  expect(lineAngle(linePoints(side), true)).toBe(0);
  expect(lineAngle(linePoints(side), false)).toBe(Math.PI);

  // Элементы друг под другом: линия идёт сверху вниз, средний отрезок нулевой длины угол не сбивает
  const down = lineEnds(line("c", { route: "elbow" }), byId);
  expect(down).toEqual({ x1: 50, y1: 66, x2: 50, y2: 294, turn: "v" });
  expect(lineAngle(linePoints(down), true)).toBe(Math.PI / 2);

  // Свободный конец ломаной это точка, прямая остаётся прямой
  expect(lineEnds({ id: "l", type: "line", x: 10, y: 10, x2: 200, y2: 90, route: "elbow" }, byId)).toEqual({ x1: 10, y1: 10, x2: 200, y2: 90, turn: "h" });
  const straight = lineEnds(line("b"), byId);
  expect(straight.turn).toBeUndefined();
  expect(linePoints(straight)).toHaveLength(2);
});

test("copyWhiteboardItems, arranged и snapped: копии с новыми ключами, выравнивание двигает стикер со штампами, перенос прилипает к соседу", () => {
  const source: WhiteboardItem[] = [
    { id: "a", type: "shape", x: 0, y: 0, w: 180, h: 80, text: "Начало" },
    { id: "b", type: "shape", x: 0, y: 200, w: 180, h: 80, text: "Конец" },
    { id: "l", type: "line", x: 0, y: 0, x2: 0, y2: 200, from: "a", to: "b" },
  ];
  const copies = copyWhiteboardItems(source);
  expect(copies.map((item) => [item.type, item.x, item.y])).toEqual([
    ["shape", 0, 0],
    ["shape", 0, 200],
    ["line", 0, 0],
  ]);
  expect(copies.every((item) => /^[a-z0-9]{12}$/.test(item.id))).toBe(true);
  expect([copies[2]!.from, copies[2]!.to]).toEqual([copies[0]!.id, copies[1]!.id]);
  expect(source.map((item) => item.id)).toEqual(["a", "b", "l"]);

  const notes = [note("n1", 0, 0, "Раз"), note("n2", 300, 40, "Два"), note("n3", 700, 100, "Три"), stamp("s1", 310, 50), { id: "ln", type: "line", x: 0, y: 0, x2: 50, y2: 50 } as WhiteboardItem];
  const moves = (how: Parameters<typeof arranged>[2], ids = ["n1", "n2", "n3", "ln"]) => arranged(new Set(ids), notes, how).map((change) => (change.type === "set" ? [change.id, change.patch] : change));
  // Штамп едет со своим стикером, линия стоит: её ведут элементы, к которым она привязана
  expect(moves("top")).toEqual([
    ["n2", { x: 300, y: 0 }],
    ["s1", { x: 310, y: 10 }],
    ["n3", { x: 700, y: 0 }],
  ]);
  expect(moves("right")).toEqual([
    ["n1", { x: 700, y: 0 }],
    ["n2", { x: 700, y: 40 }],
    ["s1", { x: 710, y: 50 }],
  ]);
  // Края остаются на месте, промежутки становятся равными: 150 и 150 вместо 100 и 200
  expect(moves("spread-x")).toEqual([
    ["n2", { x: 350, y: 40 }],
    ["s1", { x: 360, y: 50 }],
  ]);
  expect(moves("grid")).toEqual([
    ["n2", { x: 216, y: 0 }],
    ["s1", { x: 226, y: 10 }],
    ["n3", { x: 0, y: 216 }],
  ]);
  expect(moves("left", ["n1", "ln"])).toEqual([]);

  // Левый край встал на левый край соседа: поправка −3 и направляющая вдоль обоих
  expect(snapped({ x: 103, y: 50, w: 100, h: 100 }, [{ x: 100, y: 300, w: 200, h: 100 }], 6)).toEqual({ dx: -3, dy: 0, guides: [{ axis: "x", at: 100, from: 50, to: 400 }] });
  expect(snapped({ x: 130, y: 50, w: 100, h: 100 }, [{ x: 100, y: 300, w: 240, h: 100 }], 6)).toEqual({ dx: 0, dy: 0, guides: [] });
});

test("Whiteboard: «+» у выбранного стикера кладёт рядом такой же и связывает линией, занятое место обходит, Ctrl+стрелка делает то же", async () => {
  const onChange = vi.fn();
  await render(<Host start={[note("note01", 100, 100, "Идея", { tone: "blue" })]} onChange={onChange} />);
  expect(all(".pui-wb-plus")).toHaveLength(0);
  await tap(150, 150, $('[data-wb-id="note01"]'));
  expect(all(".pui-wb-plus").map((button) => button.getAttribute("aria-label"))).toEqual([
    "Добавить стикер сверху и связать",
    "Добавить стикер справа и связать",
    "Добавить стикер снизу и связать",
    "Добавить стикер слева и связать",
  ]);

  await click($('.pui-wb-plus[aria-label="Добавить стикер справа и связать"]'));
  expect(onChange).toHaveBeenCalledTimes(1);
  const [first, link] = (onChange.mock.calls[0]![0] as Extract<WhiteboardChange, { type: "add" }>[]).map((change) => change.item);
  expect(first).toMatchObject({ type: "note", x: 380, y: 100, w: 200, h: 200, tone: "blue", text: "", author: { name: "Мария Белова" } });
  expect(link).toMatchObject({ type: "line", from: "note01", to: first!.id, arrow: "end" });
  expect(link!.route).toBeUndefined();
  // Новый стикер выбран и открыт для текста
  expect(document.activeElement).toBe($(`[data-wb-id="${first!.id}"] .pui-wb-editor`));
  await act(async () => void $(`[data-wb-id="${first!.id}"] .pui-wb-editor`).dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, key: "Escape" })));

  // Справа уже занято: следующая ветка встаёт под первой
  await tap(150, 150, $('[data-wb-id="note01"]'));
  await key("ArrowRight", { ctrlKey: true });
  expect(onChange).toHaveBeenCalledTimes(2);
  const [second] = (onChange.mock.calls[1]![0] as Extract<WhiteboardChange, { type: "add" }>[]).map((change) => change.item);
  expect(second).toMatchObject({ type: "note", x: 380, y: 324 });
  // Одно действие: отмена убирает и стикер, и линию
  await act(async () => void $(`[data-wb-id="${second!.id}"] .pui-wb-editor`).dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, key: "Escape" })));
  await key("KeyZ", { ctrlKey: true });
  expect(all("[data-wb-id]")).toHaveLength(3);
});

test("Whiteboard: перенос прилипает к краю соседа и показывает направляющую, Ctrl отпускает, Shift ведёт по оси, Alt несёт копию", async () => {
  const onChange = vi.fn();
  await render(<Host start={[note("note01", 0, 0, "Раз"), note("note02", 400, 3, "Два"), stamp("stmp01", 410, 10)]} onChange={onChange} />);
  const second = () => $('[data-wb-id="note02"]');

  await pointer("pointerdown", second(), 450, 50);
  await pointer("pointermove", board(), 500, 50);
  // Верхний край был на 3 ниже соседа и встал вровень
  expect([second().style.left, second().style.top]).toEqual(["450px", "0px"]);
  expect(all(".pui-wb-guide-y").map((guide) => [guide.style.top, guide.style.left, guide.style.width])).toEqual([["0px", "0px", "650px"]]);
  await pointer("pointermove", board(), 500, 50, { ctrlKey: true });
  expect(second().style.top).toBe("3px");
  expect(all(".pui-wb-guide")).toHaveLength(0);
  // С Shift меньший сдвиг отбрасывается: стикер идёт по горизонтали
  await pointer("pointermove", board(), 520, 80, { shiftKey: true, ctrlKey: true });
  expect([second().style.left, second().style.top]).toEqual(["470px", "3px"]);
  await pointer("pointermove", board(), 500, 50);
  await pointer("pointerup", board(), 500, 50);
  expect(all(".pui-wb-guide")).toHaveLength(0);
  expect((onChange.mock.calls[0]![0] as WhiteboardChange[]).map((change) => (change.type === "set" ? [change.id, change.patch] : change))).toEqual(
    expect.arrayContaining([
      ["note02", { x: 450, y: 0 }],
      ["stmp01", { x: 460, y: 7 }],
    ])
  );

  // С Alt оригинал стоит на месте, едет копия без чужих голосов, и выбрана она
  await pointer("pointerdown", second(), 500, 50);
  await pointer("pointermove", board(), 500, 400, { altKey: true, ctrlKey: true });
  await pointer("pointerup", board(), 500, 400);
  expect(onChange).toHaveBeenCalledTimes(2);
  const copies = (onChange.mock.calls[1]![0] as Extract<WhiteboardChange, { type: "add" }>[]).map((change) => change.item);
  expect(copies).toHaveLength(1);
  expect(copies[0]).toMatchObject({ type: "note", x: 450, y: 350, text: "Два", author: { name: "Мария Белова" } });
  expect([second().style.left, second().style.top]).toEqual(["450px", "0px"]);
  expect(all("[data-selected]").map((item) => item.dataset.wbId)).toEqual([copies[0]!.id]);
});

test("Whiteboard: Shift делает фигуру квадратной и линию под углом, кратным 45°; ломаная выбирается у инструмента и переключается у линии", async () => {
  const onChange = vi.fn();
  await render(<Host start={[]} onChange={onChange} />);
  const last = () => (onChange.mock.lastCall![0] as WhiteboardChange[])[0]!;

  await key("KeyR");
  await pointer("pointerdown", board(), 100, 100);
  await pointer("pointermove", board(), 300, 180, { shiftKey: true });
  await pointer("pointerup", board(), 300, 180, { shiftKey: true });
  expect(last()).toMatchObject({ type: "add", item: { type: "shape", x: 100, y: 100, w: 200, h: 200 } });

  await key("KeyL");
  expect(all(".pui-wb-options .pui-wb-option").map((option) => [option.getAttribute("aria-label"), option.getAttribute("aria-pressed")])).toEqual([
    ["Стрелка", "true"],
    ["Линия", "false"],
    ["Прямая линия", "true"],
    ["Ломаная линия", "false"],
  ]);
  await click($('.pui-wb-options [aria-label="Ломаная линия"]'));
  await pointer("pointerdown", board(), 500, 500);
  await pointer("pointermove", board(), 700, 520, { shiftKey: true });
  await pointer("pointerup", board(), 700, 520, { shiftKey: true });
  // Почти горизонтальная линия легла ровно по горизонтали, длина прежняя
  expect(last()).toMatchObject({ type: "add", item: { type: "line", x: 500, y: 500, x2: 701, y2: 500, route: "elbow", arrow: "end" } });
  const id = (last() as Extract<WhiteboardChange, { type: "add" }>).item.id;

  // Линия после рисования выбрана: её ход меняет кнопка на панели выбранного
  await click($('.pui-wb-bar [aria-label="Ломаная линия"]'));
  expect(last()).toEqual({ type: "set", id, patch: { route: "straight" } });
  expect($('.pui-wb-bar [aria-label="Прямая линия"]')).toBeTruthy();
  await key("KeyZ", { ctrlKey: true });
  expect(last()).toEqual({ type: "set", id, patch: { route: "elbow" } });
});

test("Whiteboard: несколько выбранных выравниваются одной записью, равные промежутки ждут троих; «?» открывает сочетания клавиш", async () => {
  const onChange = vi.fn();
  await render(<Host start={[note("note01", 0, 0, "Раз"), note("note02", 300, 40, "Два"), note("note03", 700, 100, "Три")]} onChange={onChange} />);
  await tap(50, 50, $('[data-wb-id="note01"]'));
  expect(all('.pui-wb-bar [aria-label="Выровнять"]')).toHaveLength(0);

  await key("KeyA", { ctrlKey: true });
  await click($('.pui-wb-bar [aria-label="Выровнять"]'));
  expect(all(".pui-wb-bar .pui-wb-option").map((option) => option.getAttribute("aria-label"))).toEqual([
    "По левому краю",
    "По центру",
    "По правому краю",
    "По верхнему краю",
    "По середине",
    "По нижнему краю",
    "Равные промежутки по горизонтали",
    "Равные промежутки по вертикали",
    "Разложить сеткой",
  ]);
  await click($('.pui-wb-bar [aria-label="По верхнему краю"]'));
  expect(onChange).toHaveBeenCalledTimes(1);
  expect(onChange).toHaveBeenLastCalledWith([
    { type: "set", id: "note02", patch: { x: 300, y: 0 } },
    { type: "set", id: "note03", patch: { x: 700, y: 0 } },
  ]);
  await click($('.pui-wb-bar [aria-label="Равные промежутки по горизонтали"]'));
  expect(onChange).toHaveBeenLastCalledWith([{ type: "set", id: "note02", patch: { x: 350, y: 0 } }]);
  // Отмена возвращает всё выравнивание разом
  await key("KeyZ", { ctrlKey: true });
  expect($('[data-wb-id="note02"]').style.left).toBe("300px");

  await key("Slash", { shiftKey: true });
  const dialog = $('[role="dialog"]');
  expect(text($(".pui-dialog-title", dialog))).toBe("Сочетания клавиш");
  expect(all(".pui-wb-keys-title", dialog).map(text)).toEqual(["Инструменты", "Доска", "Элементы", "Таблица", "Пока несёте или рисуете"]);
  const row = all(".pui-wb-keys-row", dialog).find((one) => text(one).startsWith("Связанный элемент рядом"))!;
  expect(all(".pui-kbd", row).map(text)).toEqual(["Ctrl", "стрелка"]);
});

test("WhiteboardTemplateInput: выбор шаблона новой доски карточками, первая из них пустая доска", async () => {
  const templates: WhiteboardTemplate[] = [
    { name: "Ретроспектива", description: "Что было хорошо и что улучшить", items: [note("a", 0, 0, "Хорошо"), note("b", 300, 0, "Улучшить")] },
    { name: "Канбан", items: [zone] },
  ];
  const onChange = vi.fn();
  function Field() {
    const [value, setValue] = useState<string | null>(null);
    return (
      <WhiteboardTemplateInput
        label="Шаблон"
        hint="Его можно положить и позже"
        templates={templates}
        value={value}
        onChange={(name) => {
          onChange(name);
          setValue(name);
        }}
      />
    );
  }
  await render(<Field />);
  const group = $('[role="radiogroup"]');
  expect(text(document.getElementById(group.getAttribute("aria-labelledby")!)!)).toBe("Шаблон");
  expect(text(document.getElementById(group.getAttribute("aria-describedby")!)!)).toBe("Его можно положить и позже");
  expect(all(".pui-wb-template-name", group).map(text)).toEqual(["Пустая доска", "Ретроспектива", "Канбан"]);
  expect(all(".pui-wb-template-text", group).map(text)).toEqual(["Что было хорошо и что улучшить"]);
  expect(all(".pui-wb-preview-note", group)).toHaveLength(2);
  const radios = all('input[type="radio"]', group) as HTMLInputElement[];
  expect(new Set(radios.map((radio) => radio.name)).size).toBe(1);
  expect(radios.map((radio) => radio.checked)).toEqual([true, false, false]);

  await click(radios[1]!);
  expect(onChange).toHaveBeenLastCalledWith("Ретроспектива");
  expect(radios.map((radio) => radio.checked)).toEqual([false, true, false]);
  await click(radios[0]!);
  expect(onChange).toHaveBeenLastCalledWith(null);
});

test("tableCells, tableText и tableChange: ячейки лежат в тексте таблицы, строка и столбец встают рядом с отмеченной ячейкой, размер растёт вместе с ними", () => {
  expect(tableCells(undefined)).toEqual([[""]]);
  // Короткая строка дополняется до ширины таблицы
  expect(tableCells("Задача\tСрок\nМакет")).toEqual([
    ["Задача", "Срок"],
    ["Макет", ""],
  ]);
  // Табуляция и перевод строки внутри ячейки стали бы новыми ячейками
  expect(tableText([["а\tб", "в\nг"], ["", "д"]])).toBe("а б\tв г\n\tд");

  const table: WhiteboardItem = { id: "tbl001", type: "table", x: 0, y: 0, w: 300, h: 80, text: "Задача\tСрок\nМакет\tпятница" };
  // Без ячейки меняется край: строка встаёт последней, столбец крайним справа
  expect(tableChange(table, "row-below")).toEqual({ text: "Задача\tСрок\nМакет\tпятница\n\t", h: 120 });
  expect(tableChange(table, "col-right")).toEqual({ text: "Задача\tСрок\t\nМакет\tпятница\t", w: 450 });
  expect(tableChange(table, "row-below", [0, 1])).toEqual({ text: "Задача\tСрок\n\t\nМакет\tпятница", h: 120 });
  expect(tableChange(table, "row-above", [0, 1])).toEqual({ text: "\t\nЗадача\tСрок\nМакет\tпятница", h: 120 });
  expect(tableChange(table, "col-right", [1, 0])).toEqual({ text: "Задача\t\tСрок\nМакет\t\tпятница", w: 450 });
  expect(tableChange(table, "col-left", [1, 0])).toEqual({ text: "\tЗадача\tСрок\n\tМакет\tпятница", w: 450 });
  expect(tableChange(table, "row-remove", [0, 0])).toEqual({ text: "Макет\tпятница", h: 40 });
  expect(tableChange(table, "col-remove")).toEqual({ text: "Задача\nМакет", w: 150 });
  // Последнюю строку и столбец не убрать, а больше предела не добавить
  expect(tableChange({ ...table, text: "одна" }, "row-remove")).toBeUndefined();
  expect(tableChange({ ...table, text: "одна" }, "col-remove")).toBeUndefined();
  expect(tableChange({ ...table, text: Array(30).fill("а").join("\n") }, "row-below")).toBeUndefined();
  expect(tableChange({ ...table, text: Array(10).fill("а").join("\t") }, "col-left")).toBeUndefined();
});

test("Whiteboard: таблица встаёт с открытой первой ячейкой, Tab ведёт по ячейкам и добавляет строку; полосы «+» растят таблицу с края, ручки строки и столбца открывают меню", async () => {
  const onChange = vi.fn();
  await render(<Host start={[]} onChange={onChange} />);
  const last = () => (onChange.mock.lastCall![0] as WhiteboardChange[])[0]!;
  const editor = () => $<HTMLTextAreaElement>(".pui-wb-cell .pui-wb-editor");
  const type = async (value: string, key: string, init: KeyboardEventInit = {}) => {
    editor().value = value;
    await act(async () => void editor().dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, key, ...init })));
  };

  await click($('.pui-wb-toolbar [aria-label="Таблица"]'));
  expect(board().classList.contains("pui-wb-tool-table")).toBe(true);
  await tap(400, 300);
  expect(last()).toMatchObject({ type: "add", item: { type: "table", x: 190, y: 240, w: 420, h: 120, text: "\t\t\n\t\t\n\t\t", author: { name: "Мария Белова" } } });
  const id = (last() as Extract<WhiteboardChange, { type: "add" }>).item.id;
  expect(all(".pui-wb-cell")).toHaveLength(9);
  expect(document.activeElement).toBe($('[data-wb-cell="0,0"] .pui-wb-editor'));

  await type("Задача", "Tab");
  expect(last()).toEqual({ type: "set", id, patch: { text: "Задача\t\t\n\t\t\n\t\t" } });
  expect(document.activeElement).toBe($('[data-wb-cell="0,1"] .pui-wb-editor'));
  // Enter ведёт в ячейку ниже, Shift+Tab назад
  await type("Срок", "Enter");
  expect(document.activeElement).toBe($('[data-wb-cell="1,1"] .pui-wb-editor'));
  await type("", "Tab", { shiftKey: true });
  expect(document.activeElement).toBe($('[data-wb-cell="1,0"] .pui-wb-editor'));
  expect(onChange).toHaveBeenCalledTimes(3);
  await type("Макет", "Escape");
  expect(last()).toEqual({ type: "set", id, patch: { text: "Задача\tСрок\t\nМакет\t\t\n\t\t" } });
  expect(all(".pui-wb-editor")).toHaveLength(0);
  expect(document.activeElement).toBe(board());
  // Ячейка, из которой вышли, осталась отмеченной: рядом с ней встают новые строки и столбцы
  expect($(".pui-wb-cell[data-active]").dataset.wbCell).toBe("1,0");

  // Строки и столбцы меняют на самой таблице, в панели выбранного их нет
  expect(all('.pui-wb-bar [aria-label="Строки и столбцы"], .pui-wb-bar .pui-wb-option-text')).toHaveLength(0);
  const menu = async (axis: "col" | "row", item: string) => {
    await click($(`.pui-wb-grip[data-axis="${axis}"]`));
    const items = all('[role="menuitem"]', document);
    await click(items.find((one) => text(one) === item)!);
  };
  // Ручки стоят у отмеченной ячейки: вторая строка, первый столбец
  expect($('.pui-wb-grip[data-axis="col"]').getAttribute("aria-label")).toBe("Столбец 1");
  expect($('.pui-wb-grip[data-axis="row"]').getAttribute("aria-label")).toBe("Строка 2");
  await click($('.pui-wb-grip[data-axis="col"]'));
  expect(all('[role="menuitem"]', document).map(text)).toEqual(["Вставить столбец слева", "Вставить столбец справа", "Удалить столбец"]);
  // Меню стоит вне доски, а его события всплывают к ней: нажатие на пункт не должно снять выбор раньше самого действия
  await pointer("pointerdown", all('[role="menuitem"]', document)[1]!, 0, 0);
  await pointer("pointerup", all('[role="menuitem"]', document)[1]!, 0, 0);
  expect(all(".pui-wb-table[data-selected]")).toHaveLength(1);
  await click(all('[role="menuitem"]', document)[1]!);
  expect(last()).toEqual({ type: "set", id, patch: { text: "Задача\t\tСрок\t\nМакет\t\t\t\n\t\t\t", w: 560 } });
  // Вставили строку выше: отметка уехала вниз вместе со своей ячейкой
  await menu("row", "Вставить строку выше");
  expect(last()).toEqual({ type: "set", id, patch: { text: "Задача\t\tСрок\t\n\t\t\t\nМакет\t\t\t\n\t\t\t", h: 160 } });
  expect($(".pui-wb-cell[data-active]").dataset.wbCell).toBe("2,0");
  await key("KeyZ", { ctrlKey: true });
  await tap(400, 300, $('[data-wb-cell="1,0"]'));
  await menu("row", "Удалить строку");
  expect(last()).toEqual({ type: "set", id, patch: { text: "Задача\t\tСрок\t\n\t\t\t", h: 80 } });
  expect(all(".pui-wb-cell")).toHaveLength(8);
  await key("KeyZ", { ctrlKey: true });
  expect(all(".pui-wb-cell")).toHaveLength(12);
  // Отмена снимает выбор, а с ним и полосы с ручками
  expect(all(".pui-wb-grow, .pui-wb-grip")).toHaveLength(0);
  // Первое же нажатие на таблицу выбирает её и отмечает ячейку под указателем
  await tap(400, 300, $('[data-wb-cell="2,1"]'));
  expect($('.pui-wb-grip[data-axis="col"]').getAttribute("aria-label")).toBe("Столбец 2");
  expect($('.pui-wb-grip[data-axis="row"]').getAttribute("aria-label")).toBe("Строка 3");
  // Полосы у края: строка встаёт последней, столбец крайним справа
  await click($('.pui-wb-grow[data-side="bottom"]'));
  expect(last()).toEqual({ type: "set", id, patch: { text: "Задача\t\tСрок\t\nМакет\t\t\t\n\t\t\t\n\t\t\t", h: 160 } });
  await click($('.pui-wb-grow[data-side="right"]'));
  expect(last()).toMatchObject({ type: "set", id, patch: { w: 700 } });
  expect(all(".pui-wb-cell")).toHaveLength(20);
  await key("KeyZ", { ctrlKey: true });
  await key("KeyZ", { ctrlKey: true });
  expect(all(".pui-wb-cell")).toHaveLength(12);

  // Enter открывает отмеченную ячейку, Tab из последней ячейки добавляет строку
  await tap(400, 300, $('[data-wb-cell="1,0"]'));
  await key("Enter");
  expect(document.activeElement).toBe($('[data-wb-cell="1,0"] .pui-wb-editor'));
  await type("Макет", "Escape");
  const cell = $('[data-wb-cell="2,3"]');
  const doc = document as { elementFromPoint?: (x: number, y: number) => Element | null };
  const before = doc.elementFromPoint;
  doc.elementFromPoint = () => cell;
  onTestFinished(() => void (doc.elementFromPoint = before));
  await act(async () => void board().dispatchEvent(new MouseEvent("dblclick", { bubbles: true, cancelable: true, clientX: 500, clientY: 330 })));
  expect(document.activeElement).toBe($('[data-wb-cell="2,3"] .pui-wb-editor'));
  await type("Готово", "Tab");
  expect(last()).toEqual({ type: "set", id, patch: { text: "Задача\t\tСрок\t\nМакет\t\t\t\n\t\t\tГотово\n\t\t\t", h: 160 } });
  expect(document.activeElement).toBe($('[data-wb-cell="3,0"] .pui-wb-editor'));
});

test("Whiteboard: картинка загружается через onUpload и встаёт по своим пропорциям; без обработчика кнопки нет, адрес показа приложению не уходит", async () => {
  // В happy-dom картинки не грузятся: размер отдаём сами
  class Probe {
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    naturalWidth = 960;
    naturalHeight = 480;
    set src(_value: string) {
      queueMicrotask(() => this.onload?.());
    }
  }
  vi.stubGlobal("Image", Probe);
  onTestFinished(() => void vi.unstubAllGlobals());
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:local/1");
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});

  await render(<Host start={[]} />);
  expect(all('.pui-wb-toolbar [aria-label="Картинка"], input[type="file"]')).toHaveLength(0);
  await act(async () => root!.unmount());
  root = undefined;

  let release!: (key: string) => void;
  const onUpload = vi.fn(() => new Promise<string>((done) => (release = done)));
  const onChange = vi.fn();
  await render(<Host start={[]} onChange={onChange} onUpload={onUpload} />);
  expect(all('.pui-wb-toolbar [aria-label="Картинка"]')).toHaveLength(1);
  const file = new File(["png"], "plan.png", { type: "image/png" });
  const input = $<HTMLInputElement>('input[type="file"]');
  Object.defineProperty(input, "files", { configurable: true, value: [file] });
  await act(async () => void input.dispatchEvent(new Event("change", { bubbles: true })));
  await wait(0);
  // Пока файл загружается, картинка видна только здесь
  expect(onUpload).toHaveBeenCalledWith(file);
  expect(onChange).not.toHaveBeenCalled();
  expect(all(".pui-wb-image[data-loading]")).toHaveLength(1);
  await act(async () => release("9f1c2d3e-0000-4000-8000-000000000001"));
  await wait(0);
  expect(onChange).toHaveBeenCalledTimes(1);
  const added = (onChange.mock.calls[0]![0] as Extract<WhiteboardChange, { type: "add" }>[])[0]!.item;
  // Большая сторона 480, пропорции файла; середина картинки в середине экрана
  expect(added).toMatchObject({ type: "image", image: "9f1c2d3e-0000-4000-8000-000000000001", w: 480, h: 240, x: -240, y: -152, author: { name: "Мария Белова" } });
  expect(added.src).toBeUndefined();
  expect(all(".pui-wb-image[data-loading]")).toHaveLength(0);
  // Своя картинка показана из своей копии: она уже загружена, а адрес от приложения меняется каждые несколько минут
  expect($(`[data-wb-id="${added.id}"] img`).getAttribute("src")).toBe("blob:local/1");
  expect(all(`[data-wb-id="${added.id}"][data-selected]`)).toHaveLength(1);

  // Копия чужой картинки: адрес показа остаётся здесь, приложению уходит только ключ файла
  await act(async () => root!.unmount());
  root = undefined;
  await render(<Host start={[{ id: "img001", type: "image", x: 0, y: 0, w: 200, h: 100, image: "key-1", src: "https://files.example/a.png" }]} onChange={onChange} onUpload={onUpload} />);
  expect($('[data-wb-id="img001"] img').getAttribute("src")).toBe("https://files.example/a.png");
  await tap(50, 50, $('[data-wb-id="img001"]'));
  expect(all('.pui-wb-bar [aria-label="Цвет"]')).toHaveLength(0);
  await key("KeyD", { ctrlKey: true });
  const copy = (onChange.mock.lastCall![0] as Extract<WhiteboardChange, { type: "add" }>[])[0]!.item;
  expect(copy).toMatchObject({ type: "image", image: "key-1", x: 24, y: 24, w: 200, h: 100 });
  expect("src" in copy).toBe(false);
});

test("Whiteboard: из буфера обмена встают картинка, текст стикером и строки с табуляцией таблицей; своя копия вставляется, если буфер её не получил", async () => {
  class Probe {
    onload: (() => void) | null = null;
    naturalWidth = 100;
    naturalHeight = 100;
    set src(_value: string) {
      queueMicrotask(() => this.onload?.());
    }
  }
  vi.stubGlobal("Image", Probe);
  onTestFinished(() => void vi.unstubAllGlobals());
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:local/2");
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  const onUpload = vi.fn(async () => "key-2");
  const onChange = vi.fn();
  await render(<Host start={[note("note01", 0, 0, "Своя идея")]} onChange={onChange} onUpload={onUpload} />);
  const lastItem = () => (onChange.mock.lastCall![0] as Extract<WhiteboardChange, { type: "add" }>[])[0]!.item;
  const clipboard = async (type: "paste" | "copy", data: { files?: File[]; text?: string }) => {
    const event = new Event(type, { bubbles: true, cancelable: true });
    const setData = vi.fn();
    Object.defineProperty(event, "clipboardData", { value: { files: data.files ?? [], getData: () => data.text ?? "", setData } });
    await act(async () => void board().dispatchEvent(event));
    return { event, setData };
  };
  await tap(50, 50, $('[data-wb-id="note01"]'));

  const { event } = await clipboard("paste", { files: [new File(["png"], "shot.png", { type: "image/png" })] });
  expect(event.defaultPrevented).toBe(true);
  await wait(0);
  expect(lastItem()).toMatchObject({ type: "image", image: "key-2", w: 100, h: 100 });

  await clipboard("paste", { text: "  Идея из письма\n" });
  expect(lastItem()).toMatchObject({ type: "note", text: "Идея из письма", w: 200, h: 200, tone: "yellow" });
  await clipboard("paste", { text: "Задача\tСрок\r\nМакет\tпятница\n" });
  expect(lastItem()).toMatchObject({ type: "table", text: "Задача\tСрок\nМакет\tпятница", w: 280, h: 80 });
  expect(onChange).toHaveBeenCalledTimes(3);

  // Скопировали стикер, а события копирования браузер не прислал: в буфере системы осталось чужое, вставляется своя копия
  await tap(50, 50, $('[data-wb-id="note01"]'));
  await key("KeyC", { ctrlKey: true });
  await clipboard("paste", { text: "старое из буфера" });
  expect(lastItem()).toMatchObject({ type: "note", text: "Своя идея" });
  expect(lastItem().id).not.toBe("note01");

  // Событие копирования пришло: текст стикера уходит в буфер системы, а своя копия вставляется, пока в буфере он же
  await tap(50, 50, $('[data-wb-id="note01"]'));
  await key("KeyC", { ctrlKey: true });
  const copied = await clipboard("copy", {});
  expect(copied.setData).toHaveBeenCalledWith("text/plain", "Своя идея");
  await clipboard("paste", { text: "Своя идея" });
  expect(lastItem()).toMatchObject({ type: "note", text: "Своя идея" });
  await clipboard("paste", { text: "Уже другое" });
  expect(lastItem()).toMatchObject({ type: "note", text: "Уже другое" });

  // Браузер не прислал и события вставки: Ctrl+V сам вставляет свою копию
  const calls = onChange.mock.calls.length;
  await key("KeyV", { ctrlKey: true });
  expect(onChange).toHaveBeenCalledTimes(calls);
  await wait(120);
  expect(onChange).toHaveBeenCalledTimes(calls + 1);
  expect(lastItem()).toMatchObject({ type: "note", text: "Своя идея" });
});

// Комментарии на доске
const typeInto = (area: HTMLTextAreaElement, value: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(area, value);
    area.dispatchEvent(new Event("input", { bubbles: true }));
  });
const enter = (area: HTMLTextAreaElement) => act(async () => void area.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, key: "Enter" })));
const threads: WhiteboardComment[] = [
  {
    id: "thr001",
    x: 120,
    y: 80,
    messages: [
      { id: "m1", text: "Карелию берём в июле?", author: { name: "Марат Галеев" }, at: Date.UTC(2020, 5, 1, 9, 30) },
      { id: "m2", text: "Да, после отпусков", author: { name: "Дарья Орлова" } },
    ],
  },
  { id: "thr002", x: 500, y: 200, resolved: true, messages: [{ id: "m3", text: "Убрать лишний стикер", author: { name: "Дарья Орлова" } }] },
];

test("Whiteboard: инструмент «Комментарий» ставит метку в точку доски, отправка отдаёт новую ветку", async () => {
  const changes: WhiteboardCommentChange[] = [];
  await render(<Whiteboard ariaLabel="Летний выезд" items={items} onChange={() => {}} me={{ name: "Анна Орлова" }} comments={[]} onComment={(change) => void changes.push(change)} />);
  expect(all(".pui-wb-pin, .pui-wb-thread")).toHaveLength(0);
  await click($('.pui-wb-toolbar [aria-label="Комментарий (C)"]'));
  expect(board().classList.contains("pui-wb-tool-comment")).toBe(true);
  await tap(400, 300);
  // Метка стоит в точке, инструмент вернулся к выбору: следующий щелчок вторую не поставит
  const draft = $(".pui-wb-pin[data-draft]");
  expect([draft.style.left, draft.style.top]).toEqual(["400px", "300px"]);
  expect(board().classList.contains("pui-wb-tool-select")).toBe(true);
  const window = $('.pui-wb-thread[role="dialog"]');
  expect(text($(".pui-wb-thread-title", window))).toBe("Комментарий");
  // У новой ветки нет ни сообщений, ни действий: только поле и «Закрыть»
  expect(all(".pui-message, .pui-wb-thread-list", window)).toHaveLength(0);
  expect(all(".pui-wb-thread-head button", window).map((button) => button.getAttribute("aria-label"))).toEqual(["Закрыть"]);
  const area = $<HTMLTextAreaElement>("textarea", window);
  expect(area.placeholder).toBe("Комментарий");
  expect(all(".pui-message-input-compact", window)).toHaveLength(0);
  expect(all(".pui-message-input .pui-avatar, .pui-message-input-start", window)).toHaveLength(0); // поле без аватара рядом
  await typeInto(area, "Что с бюджетом?");
  await enter(area);
  expect(changes).toHaveLength(1);
  expect(changes[0]).toMatchObject({ type: "add", x: 400, y: 300, text: "Что с бюджетом?" });
  expect(changes[0]!.id).toMatch(/^\w{6,}$/);

  // Клавиша C берёт инструмент, Esc закрывает окно ветки
  await key("Escape");
  expect(all(".pui-wb-thread, .pui-wb-pin")).toHaveLength(0);
  await key("KeyC");
  expect(board().classList.contains("pui-wb-tool-comment")).toBe(true);
});

test("Whiteboard: метка открывает ветку с сообщениями, ответ, «решено» и удаление уходят в onComment", async () => {
  const changes: WhiteboardCommentChange[] = [];
  await render(<Whiteboard ariaLabel="Летний выезд" items={items} onChange={() => {}} me={{ name: "Анна Орлова" }} comments={threads} onComment={(change) => void changes.push(change)} />);
  const pins = all(".pui-wb-pin");
  expect(pins.map((pin) => pin.getAttribute("aria-label"))).toEqual(["Комментарий: Марат Галеев, 2 сообщения", "Решённый комментарий: Дарья Орлова, 1 сообщение"]);
  expect([pins[0]!.style.left, pins[0]!.style.top]).toEqual(["120px", "80px"]);
  // Решённая ветка: серая метка с галочкой вместо аватара
  expect(pins[1]!.hasAttribute("data-resolved")).toBe(true);
  expect(all(".pui-avatar", pins[1])).toHaveLength(0);
  expect(all(".pui-avatar", pins[0])).toHaveLength(1);

  await click(pins[0]!);
  expect(pins[0]!.getAttribute("aria-expanded")).toBe("true");
  const window = $(".pui-wb-thread");
  const rows = all(".pui-wb-thread-list > .pui-message", window).map(text);
  expect(rows).toHaveLength(2);
  expect(rows[0]).toContain("Карелию берём в июле?");
  expect(rows[1]).toContain("Да, после отпусков");
  expect(text(window)).toContain("Марат Галеев");
  expect(text(window)).toContain("1 июн. 2020");
  const area = $<HTMLTextAreaElement>(".pui-message-input-compact textarea", window);
  expect(area.placeholder).toBe("Ответить");
  await typeInto(area, "Тогда бронирую");
  await enter(area);
  await click($('[aria-label="Отметить решённым"]', window));
  expect(changes).toEqual([
    { type: "reply", id: "thr001", text: "Тогда бронирую" },
    { type: "resolve", id: "thr001", resolved: true },
  ]);

  // Вторая метка открывает свою ветку, решённую можно вернуть в работу
  await click(pins[1]!);
  expect(text($(".pui-wb-thread-title"))).toBe("Решённый комментарий");
  const back = $('.pui-wb-thread [aria-label="Вернуть в работу"]');
  expect(back.getAttribute("aria-pressed")).toBe("true");
  await click(back);
  expect(changes.at(-1)).toEqual({ type: "resolve", id: "thr002", resolved: false });
  // Esc в окне ветки закрывает его
  await act(async () => void $(".pui-wb-thread").dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, key: "Escape" })));
  expect(all(".pui-wb-thread")).toHaveLength(0);
});

test("Whiteboard: доску, закрытую для правок, комментируют; без onComment ветки только читают", async () => {
  const changes: WhiteboardCommentChange[] = [];
  await render(<Whiteboard ariaLabel="Летний выезд" items={items} readOnly onChange={() => {}} me={{ name: "Анна Орлова" }} comments={threads} onComment={(change) => void changes.push(change)} />);
  expect(all(".pui-wb-toolbar")).toHaveLength(0);
  expect(text($(".pui-wb-locked-text"))).toBe("Только просмотр");
  await click($('.pui-wb-locked [aria-label="Комментарий (C)"]'));
  await tap(300, 300);
  // Нажатие поставило метку, а не подвинуло доску
  expect($(".pui-wb-world").style.transform).toBe("translate(0px, 0px) scale(1)");
  const area = $<HTMLTextAreaElement>(".pui-wb-thread textarea");
  await typeInto(area, "Проверьте сумму");
  await enter(area);
  expect(changes).toHaveLength(1);
  expect(changes[0]).toMatchObject({ type: "add", x: 300, y: 300, text: "Проверьте сумму" });

  await render(<Whiteboard key="read" ariaLabel="Летний выезд" items={items} comments={threads} />);
  expect(all(".pui-wb-locked button")).toHaveLength(0);
  await click(all(".pui-wb-pin")[0]!);
  const window = $(".pui-wb-thread");
  expect(all(".pui-message", window)).toHaveLength(2);
  expect(all(".pui-message-input", window)).toHaveLength(0);
  expect(all(".pui-wb-thread-head button", window).map((button) => button.getAttribute("aria-label"))).toEqual(["Закрыть"]);
});
