import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { act, useState, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Carousel } from "../src/ui/Carousel.tsx";
import { CodeBlock } from "../src/ui/CodeBlock.tsx";
import { ContextMenu } from "../src/ui/ContextMenu.tsx";
import { HoverCard } from "../src/ui/HoverCard.tsx";
import { List } from "../src/ui/List.tsx";
import { ListItem } from "../src/ui/ListItem.tsx";
import { OtpInput } from "../src/ui/OtpInput.tsx";
import { loadHighlighter } from "../src/ui/internal/highlight.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// Раскраска кода грузится заранее: CodeBlock раскрашен с первого кадра
beforeAll(() => loadHighlighter(), 30_000);

let el: HTMLElement;
let root: Root;
let errors: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  errors = vi.spyOn(console, "error").mockImplementation(() => {});
  el = document.createElement("div");
  document.body.append(el);
  root = createRoot(el);
});
afterEach(async () => {
  await act(async () => root.unmount());
  expect(errors.mock.calls.filter(([first]) => typeof first === "string")).toEqual([]);
  el.remove();
  for (const left of document.querySelectorAll(".pui-toast, .pui-host, .pui-tip, .pui-portal")) left.remove();
  vi.restoreAllMocks();
});

const pause = (ms = 0) => act(() => new Promise<void>((done) => setTimeout(done, ms)));
const show = (node: ReactNode) => act(async () => root.render(node));
const $ = <E extends Element = HTMLElement>(selector: string, scope: ParentNode = document): E => {
  const found = scope.querySelector<E>(selector);
  assert.ok(found, selector);
  return found;
};
const all = <E extends HTMLElement = HTMLElement>(selector: string, scope: ParentNode = document) => [...scope.querySelectorAll<E>(selector)];
const click = (target: HTMLElement) => act(async () => void target.click());

test("CodeBlock: язык по имени или как есть, «Текст» без языка, код как есть, назван и прокручивается с клавиатуры, копирование", async () => {
  await show(<CodeBlock code={'{\n  "a": 1\n}'} language="json" ariaLabel="Пример ответа" />);
  expect($(".pui-md-lang").textContent).toBe("JSON");
  expect($("pre").textContent).toBe('{\n  "a": 1\n}');
  expect($("pre").getAttribute("aria-label")).toBe("Пример ответа");
  expect($("pre").getAttribute("tabindex")).toBe("0");
  expect($('button[aria-label="Скопировать код"]')).toBeTruthy();
  // Строки по умолчанию не переносятся, кнопка рядом с копированием переносит их
  expect($('button[aria-label="Переносить строки"]').nextElementSibling).toBe($('button[aria-label="Скопировать код"]'));
  expect($(".pui-md-pre").hasAttribute("data-wrap")).toBe(false);
  await show(<CodeBlock code="x" language="Cobol" />);
  expect($(".pui-md-lang").textContent).toBe("Cobol");
  await show(<CodeBlock code="x" className="mine" id="c" />);
  expect($(".pui-md-lang").textContent).toBe("Текст");
  expect($("#c").className).toBe("pui-md-pre pui-code-block mine");
  expect($("pre").getAttribute("aria-label")).toBe("Код");
});

function Otp({ onComplete, onValue }: { onComplete?: (code: string) => void; onValue?: (v: string) => void }) {
  const [value, setValue] = useState("");
  return (
    <OtpInput
      label="Код из СМС"
      length={4}
      value={value}
      onChange={(next) => {
        setValue(next);
        onValue?.(next);
      }}
      onComplete={onComplete}
    />
  );
}

async function typeInto(input: HTMLInputElement, text: string) {
  await act(async () => void input.focus());
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

test("OtpInput: ячейка на знак с именем, первая ячейка названа подписью поля, чёрточка между половинами, ввод идёт по ячейкам, готовый код сообщает, буквы в цифровом коде отбрасываются", async () => {
  const onComplete = vi.fn();
  const onValue = vi.fn();
  await show(<Otp onComplete={onComplete} onValue={onValue} />);
  const cells = () => all<HTMLInputElement>(".pui-otp-cell");
  expect(cells()).toHaveLength(4);
  expect(cells().map((cell) => cell.getAttribute("aria-label"))).toEqual([null, "Символ 2 из 4", "Символ 3 из 4", "Символ 4 из 4"]);
  expect(cells()[0]!.id).toBe(document.querySelector("label")!.getAttribute("for"));
  // Чёрточка между половинами кода, диктору не видна
  expect(all(".pui-otp-dash")).toHaveLength(1);
  expect(cells()[1]!.nextElementSibling!.classList.contains("pui-otp-dash")).toBe(true);
  expect(cells()[1]!.nextElementSibling!.getAttribute("aria-hidden")).toBe("true");
  await typeInto(cells()[0]!, "1");
  expect(onValue).toHaveBeenLastCalledWith("1");
  await typeInto(cells()[1]!, "z");
  expect(onValue).toHaveBeenLastCalledWith("1");
  await typeInto(cells()[1]!, "2");
  await typeInto(cells()[2]!, "3");
  expect(onComplete).not.toHaveBeenCalled();
  await typeInto(cells()[3]!, "4");
  expect(onValue).toHaveBeenLastCalledWith("1234");
  expect(onComplete).toHaveBeenCalledWith("1234");
  expect(cells().map((cell) => cell.value)).toEqual(["1", "2", "3", "4"]);
});

test("OtpInput: пока проверяется набранный код, ячейки только для чтения и заняты, после ответа снова правятся, отказ текстом под полем", async () => {
  class FunctionError extends Error {
    constructor(readonly status: number, readonly code: string, message: string) {
      super(message);
    }
  }
  (globalThis as { pachca?: unknown }).pachca = { FunctionError };
  let finish: (error?: Error) => void = () => {};
  const onComplete = vi.fn(() => new Promise<void>((resolve, reject) => (finish = (error) => (error ? reject(error) : resolve()))));
  await show(<Otp onComplete={onComplete} />);
  const cells = () => all<HTMLInputElement>(".pui-otp-cell");
  for (const [index, digit] of ["1", "2", "3", "4"].entries()) await typeInto(cells()[index]!, digit);
  expect(onComplete).toHaveBeenCalledTimes(1);
  expect($(".pui-otp").getAttribute("aria-busy")).toBe("true");
  expect(cells().every((cell) => cell.readOnly)).toBe(true);
  await act(async () => finish(new FunctionError(400, "wrong_code", "Неверный код")));
  await pause(10);
  expect($(".pui-otp").hasAttribute("aria-busy")).toBe(false);
  expect(cells().some((cell) => cell.readOnly)).toBe(false);
  // Отказ под полем: ячейки красные и вздрагивают, уведомления нет
  expect($(".pui-field-error").textContent).toBe("Неверный код");
  expect($(".pui-otp").classList.contains("pui-otp-invalid")).toBe(true);
  expect($(".pui-otp").hasAttribute("data-shake")).toBe(true);
  expect(cells()[0]!.getAttribute("aria-invalid")).toBe("true");
  expect(document.querySelector(".pui-toast")).toBeNull();
  // Код стёрт для нового набора, курсор в первой ячейке
  expect(cells().map((cell) => cell.value)).toEqual(["", "", "", ""]);
  expect(document.activeElement).toBe(cells()[0]);
  // Вздрагивание кончилось: признак снят, чтобы следующий отказ вздрогнул снова
  await act(async () => void $(".pui-otp").dispatchEvent(new Event("animationend", { bubbles: true })));
  expect($(".pui-otp").hasAttribute("data-shake")).toBe(false);
  // Первый знак убирает отказ, набранный заново код снова проверяется
  await typeInto(cells()[0]!, "5");
  expect(document.querySelector(".pui-field-error")).toBeNull();
  expect($(".pui-otp").classList.contains("pui-otp-invalid")).toBe(false);
  for (const [index, digit] of ["6", "7", "8"].entries()) await typeInto(cells()[index + 1]!, digit);
  expect(onComplete).toHaveBeenLastCalledWith("5678");
  // Сбой без своего текста: общая фраза
  await act(async () => finish(new Error("boom")));
  await pause(10);
  expect($(".pui-field-error").textContent).toBe("Не получилось. Повторите");
  delete (globalThis as { pachca?: unknown }).pachca;
});

test("OtpInput: принятый код зелёный, пока он в поле, ошибка важнее", async () => {
  let finish: () => void = () => {};
  const onComplete = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
  await show(<Otp onComplete={onComplete} />);
  const cells = () => all<HTMLInputElement>(".pui-otp-cell");
  for (const [index, digit] of ["1", "2", "3", "4"].entries()) await typeInto(cells()[index]!, digit);
  expect($(".pui-otp").classList.contains("pui-otp-done")).toBe(false);
  await act(async () => finish());
  await pause(10);
  expect($(".pui-otp").classList.contains("pui-otp-done")).toBe(true);
  await typeInto(cells()[3]!, "5");
  expect($(".pui-otp").classList.contains("pui-otp-done")).toBe(false);
  // Без проверки (onComplete без промиса или его нет) зелёного нет
  await show(<Otp onComplete={() => {}} />);
  for (const [index, digit] of ["1", "2", "3", "4"].entries()) await typeInto(cells()[index]!, digit);
  await pause(10);
  expect($(".pui-otp").classList.contains("pui-otp-done")).toBe(false);
  // Ошибка автора: красные ячейки и вздрагивание, даже если код только что приняли
  await show(<OtpInput label="Код" value="1234" onChange={() => {}} error="Код устарел" onComplete={() => Promise.resolve()} />);
  expect($(".pui-otp").className).toBe("pui-otp pui-otp-invalid");
  expect($(".pui-otp").hasAttribute("data-shake")).toBe(true);
});

test("OtpInput: ошибка красит ячейки, недоступное поле, маска", async () => {
  await show(<OtpInput label="Код" value="12" onChange={() => {}} error="Неверный код" />);
  expect($(".pui-otp").classList.contains("pui-otp-invalid")).toBe(true);
  expect(document.body.textContent).toContain("Неверный код");
  // Поле по центру
  expect($("[data-pui-field]").classList.contains("pui-field-otp")).toBe(true);
  const css = readFileSync("src/ui/css/78-chat.css", "utf8");
  expect(css).toContain(".pui-field-otp > .pui-otp { justify-content: center; }");
  expect(css).toContain(".pui-otp[data-shake] { animation: pui-shake 320ms ease-out both; }");
  expect(css.indexOf(".pui-otp[data-shake] { animation: none; }")).toBeGreaterThan(css.indexOf(".pui-otp[data-shake] { animation: pui-shake"));
  await show(<OtpInput label="Код" value="" onChange={() => {}} disabled mask />);
  expect(all<HTMLInputElement>(".pui-otp-cell").every((cell) => cell.disabled)).toBe(true);
  expect($<HTMLInputElement>(".pui-otp-cell").type).toBe("password");
});

test("Carousel: область с именем, слайды по номеру, стрелки клавиатуры листают, точек нет, пока листать нечего", async () => {
  await show(
    <Carousel ariaLabel="Новости" slideWidth={200}>
      <p>Раз</p>
      <p>Два</p>
      <p>Три</p>
    </Carousel>
  );
  const region = $('[role="region"]');
  expect(region.getAttribute("aria-label")).toBe("Новости");
  expect(all(".pui-carousel-slide").map((slide) => slide.getAttribute("aria-label"))).toEqual(["1 из 3", "2 из 3", "3 из 3"]);
  expect($(".pui-carousel-track").style.getPropertyValue("--pui-slide")).toBe("200px");
  expect(document.querySelector(".pui-carousel-bar, .pui-carousel-dot")).toBeNull();
  expect(all("button", region)).toHaveLength(0);
  const track = $(".pui-carousel-track");
  Object.defineProperty(track, "scrollWidth", { configurable: true, value: 600 });
  track.scrollLeft = 0;
  const scrollTo = vi.fn();
  track.scrollTo = scrollTo as never;
  await act(async () => void track.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true })));
  expect(scrollTo).toHaveBeenCalledTimes(1);
  expect(scrollTo.mock.calls[0]![0]).toMatchObject({ behavior: "smooth" });
  track.scrollLeft = 400;
  await act(async () => void track.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true, cancelable: true })));
  expect(scrollTo).toHaveBeenCalledTimes(2);
  await act(async () => void track.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })));
  expect(scrollTo).toHaveBeenCalledTimes(2);
  await show(
    <Carousel ariaLabel="Один">
      <p>Раз</p>
    </Carousel>
  );
  // Слайд 360
  expect($(".pui-carousel-track").style.getPropertyValue("--pui-slide")).toBe("360px");
});

test("Carousel: точек столько, сколько остановок у ленты, последняя активна в конце, нажатие листает", async () => {
  const size = (name: string, get: (this: HTMLElement) => number) => vi.spyOn(HTMLElement.prototype, name as "offsetLeft", "get").mockImplementation(get);
  // Четыре слайда по 360 через 16 в ленте 944: до левого края доезжают первые два, дальше конец ленты
  size("offsetLeft", function () {
    return this.className === "pui-carousel-slide" ? [...this.parentElement!.children].indexOf(this) * 376 + 1 : 0;
  });
  vi.spyOn(Element.prototype, "scrollWidth", "get").mockReturnValue(1490);
  size("clientWidth", () => 946);
  await show(
    <Carousel ariaLabel="Тарифы">
      <p>1</p>
      <p>2</p>
      <p>3</p>
      <p>4</p>
    </Carousel>
  );
  const current = () => all(".pui-carousel-dot").map((dot) => dot.hasAttribute("data-current"));
  expect(current()).toEqual([true, false, false]);
  const track = $(".pui-carousel-track");
  const scrollTo = vi.fn();
  track.scrollTo = scrollTo as never;
  // Прокрутка не доехала до конца на полпикселя
  track.scrollLeft = 543.5;
  await act(async () => void track.dispatchEvent(new Event("scroll")));
  expect(current()).toEqual([false, false, true]);
  await act(async () => all(".pui-carousel-dot")[1]!.click());
  expect(scrollTo).toHaveBeenLastCalledWith({ left: 376, behavior: "smooth" });
  vi.restoreAllMocks();
});

test("ContextMenu: строка списка сама принимает правую кнопку, li остаётся прямым потомком ul, под открытым меню строка отмечена", async () => {
  const onSelect = vi.fn();
  await show(
    <List ariaLabel="Заявки">
      <ContextMenu items={[{ label: "Изменить", onSelect }]}>
        <ListItem title="Первая" className="own" />
      </ContextMenu>
      <ListItem title="Вторая" />
    </List>
  );
  const rows = all("ul > li");
  expect(rows).toHaveLength(2);
  expect(document.querySelector(".pui-context-area")).toBeNull();
  expect(rows[0]!.className).toContain("pui-list-item");
  expect(rows[0]!.className).toContain("pui-context-row");
  expect(rows[0]!.className).toContain("own");
  await act(async () => void rows[0]!.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 10, clientY: 10 })));
  await pause(60);
  expect(rows[0]!.hasAttribute("data-popup-open")).toBe(true);
  await click(all('[role="menuitem"]')[0]!);
  expect(onSelect).toHaveBeenCalledTimes(1);
});

test("ContextMenu: правая кнопка по области открывает меню с теми же пунктами, что у Menu, выбор вызывает действие", async () => {
  const onSelect = vi.fn();
  await show(
    <ContextMenu items={[{ label: "Изменить", onSelect }, "divider", { label: "Удалить", danger: true }]}>
      <div id="area">Строка списка</div>
    </ContextMenu>
  );
  expect(document.querySelector('[role="menu"]')).toBeNull();
  await act(async () => void $("#area").dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 10, clientY: 10 })));
  await pause(60);
  // Обёртка знает, что меню открыто: по ней строка под меню остаётся подсвеченной
  expect($(".pui-context-area").hasAttribute("data-popup-open")).toBe(true);
  expect(all('[role="menuitem"]').map((item) => item.textContent)).toEqual(["Изменить", "Удалить"]);
  expect($(".pui-menu-item-red").textContent).toBe("Удалить");
  // Шире меню по кнопке
  expect($('[role="menu"]').classList.contains("pui-context-menu")).toBe(true);
  await click(all('[role="menuitem"]')[0]!);
  expect(onSelect).toHaveBeenCalledTimes(1);
});

test("ContextMenu: подпись группы над пунктами, как в меню по правой кнопке в сайдбаре Пачки", async () => {
  await show(
    <ContextMenu items={[{ group: "Показывать в сайдбаре" }, { label: "Все", checked: true }, { label: "Только непрочитанные", checked: false }]}>
      <div id="area">Папка</div>
    </ContextMenu>
  );
  await act(async () => void $("#area").dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 10, clientY: 10 })));
  await pause(60);
  const group = $('[role="menu"] [role="group"]');
  expect(group.querySelector(".pui-menu-group-label")!.textContent).toBe("Показывать в сайдбаре");
  expect(group.querySelectorAll('[role="menuitemcheckbox"]')).toHaveLength(2);
  const css = readFileSync("src/ui/css/30-overlays.css", "utf8");
  expect(css).toMatch(/\.pui-context-menu \{ min-width: min\(240px, var\(--available-width\)\); \}/);
});

test("HoverCard: тёмная карточка, открывается через 300 мс под указателем, закрывается через 100", async () => {
  await show(
    <HoverCard trigger={<a href="https://example.com">Пачка</a>} width={300}>
      <p>Мессенджер для рабочих чатов</p>
    </HoverCard>
  );
  const link = $<HTMLAnchorElement>("a");
  expect(document.querySelector(".pui-hovercard")).toBeNull();
  await act(async () => {
    link.dispatchEvent(new PointerEvent("pointerenter", { bubbles: false, pointerType: "mouse" }));
    link.dispatchEvent(new MouseEvent("mouseenter", { bubbles: false }));
    link.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
  });
  await pause(200);
  expect(document.querySelector(".pui-hovercard")).toBeNull();
  await pause(150);
  const card = document.querySelector<HTMLElement>(".pui-hovercard");
  expect(card).not.toBeNull();
  expect(card!.textContent).toBe("Мессенджер для рабочих чатов");
  // Не белая панель: без pui-popup, своя тёмная карточка с шириной по свойству
  expect(card!.className).toBe("pui-hovercard");
  expect(card!.style.width).toBe("300px");
  expect($(".pui-hovercard-arrow path", card!).getAttribute("d")).toBe("M0 0L5 5L10 0Z");
  await act(async () => {
    link.dispatchEvent(new PointerEvent("pointerleave", { bubbles: false, pointerType: "mouse" }));
    link.dispatchEvent(new MouseEvent("mouseleave", { bubbles: false }));
    link.dispatchEvent(new MouseEvent("mouseout", { bubbles: true, relatedTarget: document.body }));
  });
  await pause(40);
  expect(document.querySelector(".pui-hovercard:not([data-ending-style])")).not.toBeNull();
  await pause(300);
  expect(document.querySelector(".pui-hovercard:not([data-ending-style])")).toBeNull();
});

test("HoverCard: без ширины по содержимому не шире 240, открывается и фокусом с клавиатуры", async () => {
  await show(
    <>
      <HoverCard trigger={<a href="https://example.com">Пачка</a>}>Мессенджер</HoverCard>
      <button type="button">до</button>
    </>
  );
  const link = $<HTMLAnchorElement>("a");
  await act(async () => {
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true }));
    link.focus();
  });
  await pause(700);
  const card = $(".pui-hovercard");
  expect(card.style.width).toBe("");
  const css = readFileSync("src/ui/css/30-overlays.css", "utf8");
  expect(css).toMatch(/\.pui-hovercard \{[^}]*width: max-content; max-width: min\(240px, var\(--available-width, 240px\)\); padding: 6px 8px; border-radius: var\(--pui-radius-s\); background: var\(--pui-tooltip\); color: var\(--pui-tooltip-foreground\); font-size: 12px; line-height: 16px; font-weight: 500; text-align: center;/);
  expect(css).not.toMatch(/\.pui-hovercard \{[^}]*box-shadow/);
});
