import { readFileSync } from "node:fs";
import { afterEach, expect, test, vi } from "vitest";
import { StrictMode, act, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { Accordion, type AccordionItem } from "../src/ui/Accordion.js";
import { Button } from "../src/ui/Button.js";
import { Collapsible } from "../src/ui/Collapsible.js";
import { Command, type CommandProps } from "../src/ui/Command.js";
import { Drawer } from "../src/ui/Drawer.js";
import { Form } from "../src/ui/Form.js";
import { Input } from "../src/ui/Input.js";
import { RangeSlider, type NumberRange } from "../src/ui/RangeSlider.js";
import { Sheet } from "../src/ui/Sheet.js";
import { Slider } from "../src/ui/Slider.js";
import { confirm } from "../src/ui/confirm.js";
import { formatValue, rangeText } from "../src/ui/internal/sliderTrack.js";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** Разряды и рубль через неразрывный пробел, как пишет Intl: «12 500», «4 990 ₽». */
const nb = (text: string) => text.replace(/(?<=\d) (?=[\d₽])/g, "\u00a0");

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
  return { el, rerender: (next: ReactNode) => act(async () => root.render(<StrictMode>{next}</StrictMode>)), unmount: () => act(async () => root.unmount()) };
}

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
const named = (text: string) => one<HTMLInputElement>(`[aria-label="${text}"]`);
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
const focused = () => document.activeElement as HTMLElement;
const toasts = () => all(".pui-toast:not([data-leaving])").map((t) => t.textContent);

/** Ползунок сдвинули: браузер пишет новое значение и шлёт input, а отпустили или нажали клавишу: change. */
async function slide(input: HTMLInputElement, value: number, how: "drag" | "key" | "release" = "drag") {
  await act(async () => {
    if (how === "drag") input.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0, pointerType: "mouse" }));
    if (how === "key") input.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true }));
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, String(value));
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
const release = (input: HTMLInputElement) =>
  act(async () => {
    window.dispatchEvent(new PointerEvent("pointerup", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
const changed = (input: HTMLInputElement) => act(async () => void input.dispatchEvent(new Event("change", { bubbles: true })));

function deferred<T = void>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}

function Held<V>({ start, seen, children }: { start: V; seen?: (value: V) => void; children: (value: V, set: (value: V) => void) => ReactNode }) {
  const [value, setValue] = useState(start);
  return children(value, (next) => {
    seen?.(next);
    setValue(next);
  });
}

// ───────────────────────────── Accordion, Collapsible

const SECTIONS: AccordionItem[] = [
  { id: "chats", title: "Чаты", meta: "4", children: <p>Читать чаты</p> },
  { id: "messages", title: "Сообщения", icon: "message-square", children: <p>Отправлять сообщения</p> },
  { id: "admin", title: "Администрирование", meta: "Нужна роль владельца", disabled: true, children: <p>Скрыто</p> },
];
const sections = () => all<HTMLDetailsElement>(".pui-accordion-item");
const opened = () => sections().map((d) => d.open);
const summary = (title: string) => {
  const found = all(".pui-accordion-summary, .pui-collapsible-summary").find((s) => s.textContent?.startsWith(title));
  expect(found, title).toBeTruthy();
  return found!;
};

test("Accordion: разделы на родных details, заголовок открывает и закрывает, onOpenChange получает список", async () => {
  const seen = vi.fn();
  await render(<Accordion items={SECTIONS} onOpenChange={seen} />);
  expect(sections().map((d) => d.tagName)).toEqual(["DETAILS", "DETAILS", "DETAILS"]);
  expect(all(".pui-accordion-summary").map((s) => s.tagName)).toEqual(["SUMMARY", "SUMMARY", "SUMMARY"]);
  expect(opened()).toEqual([false, false, false]);
  expect(all(".pui-accordion-meta").map((m) => m.textContent)).toEqual(["4", "Нужна роль владельца"]);
  // Значок раздела и два шеврона, из которых виден один
  expect(all(".pui-accordion-item:nth-child(2) .pui-icon")).toHaveLength(3);
  await click(summary("Чаты"));
  await click(summary("Сообщения"));
  expect(opened()).toEqual([true, true, false]);
  await click(summary("Чаты"));
  expect(opened()).toEqual([false, true, false]);
  expect(seen.mock.calls).toEqual([[["chats"]], [["chats", "messages"]], [["messages"]]]);
});

test("Accordion: недоступный раздел виден, но не открывается", async () => {
  const seen = vi.fn();
  await render(<Accordion items={SECTIONS} onOpenChange={seen} />);
  expect(summary("Администрирование").getAttribute("aria-disabled")).toBe("true");
  await click(summary("Администрирование"));
  expect(opened()).toEqual([false, false, false]);
  expect(seen).not.toHaveBeenCalled();
});

test("Accordion: открытыми управляет приложение, без его согласия ничего не меняется", async () => {
  const seen = vi.fn();
  const { rerender } = await render(<Accordion items={SECTIONS} open={["messages"]} onOpenChange={seen} />);
  expect(opened()).toEqual([false, true, false]);
  await click(summary("Чаты"));
  expect(seen.mock.calls).toEqual([[["messages", "chats"]]]);
  expect(opened()).toEqual([false, true, false]);
  await rerender(<Accordion items={SECTIONS} open={["chats", "messages"]} onOpenChange={seen} />);
  expect(opened()).toEqual([true, true, false]);
});

test("Accordion: single оставляет открытым один, defaultOpen с первым из списка", async () => {
  const seen = vi.fn();
  await render(<Accordion items={SECTIONS} single defaultOpen={["messages", "chats"]} onOpenChange={seen} />);
  expect(opened()).toEqual([false, true, false]);
  await click(summary("Чаты"));
  expect(opened()).toEqual([true, false, false]);
  expect(seen.mock.calls).toEqual([[["chats"]]]);
});

test("Accordion: раздел, который открыл сам браузер (поиск по странице), сообщается, а отказ приложения его закрывает", async () => {
  const seen = vi.fn();
  await render(<Accordion items={SECTIONS} open={[]} onOpenChange={seen} />);
  const first = sections()[0]!;
  await act(async () => void (first.open = true)); // happy-dom, как браузер, шлёт toggle сам
  expect(seen.mock.calls).toEqual([[["chats"]]]);
  expect(first.open).toBe(false);

  cleanups.splice(0).forEach((c) => act(c));
  await render(<Accordion items={SECTIONS} />);
  const again = sections()[1]!;
  await act(async () => void (again.open = true)); // happy-dom, как браузер, шлёт toggle сам
  expect(opened()).toEqual([false, true, false]);
  await click(summary("Сообщения"));
  expect(opened()).toEqual([false, false, false]);
});

test("Accordion: без разделов ничего не рисует, сотни разделов рисует все", async () => {
  const { el, rerender } = await render(<Accordion items={[]} />);
  expect(el.innerHTML).toBe("");
  const many = Array.from({ length: 300 }, (_, i) => ({ id: `s${i}`, title: `Раздел ${i + 1}`, children: <p>{i}</p> }));
  await rerender(<Accordion items={many} single defaultOpen={["s5"]} />);
  expect(sections()).toHaveLength(300);
  await click(summary("Раздел 300"));
  expect(opened().filter(Boolean)).toHaveLength(1);
  expect(sections()[299]!.open).toBe(true);
});

test("Accordion: класс, стиль, id и ref на корне", async () => {
  const ref = { current: null as HTMLDivElement | null };
  await render(<Accordion items={SECTIONS} className="mine" style={{ marginTop: 3 }} id="scopes" ref={ref} />);
  const root = one(".pui-accordion");
  expect([root.className, root.style.marginTop, root.id, ref.current]).toEqual(["pui-accordion mine", "3px", "scopes", root]);
});

test("Collapsible: открывается по заголовку, сам или по воле приложения", async () => {
  const seen = vi.fn();
  await render(
    <Collapsible title="Дополнительные настройки" meta="3" onOpenChange={seen}>
      <p>Код проекта</p>
    </Collapsible>
  );
  const details = one<HTMLDetailsElement>("details.pui-collapsible");
  expect(details.open).toBe(false);
  expect(one(".pui-collapsible-meta").textContent).toBe("3");
  await click(summary("Дополнительные настройки"));
  expect(details.open).toBe(true);
  await click(summary("Дополнительные настройки"));
  expect(details.open).toBe(false);
  expect(seen.mock.calls).toEqual([[true], [false]]);

  cleanups.splice(0).forEach((c) => act(c));
  const held = vi.fn();
  await render(
    <Collapsible title="Подробности" open={false} onOpenChange={held}>
      <p>Текст</p>
    </Collapsible>
  );
  await click(summary("Подробности"));
  expect(held.mock.calls).toEqual([[true]]);
  expect(one<HTMLDetailsElement>("details.pui-collapsible").open).toBe(false);
});

test("Collapsible: defaultOpen, ref на details", async () => {
  const ref = { current: null as HTMLDetailsElement | null };
  await render(
    <Collapsible title="Подробности" defaultOpen ref={ref}>
      <p>Текст</p>
    </Collapsible>
  );
  expect(ref.current?.open).toBe(true);
  expect(ref.current?.querySelector(".pui-collapsible-panel")?.textContent).toBe("Текст");
});

// ───────────────────────────── Slider

test("Slider: подпись связана с полосой, onChange получает числа, число справа и для диктора отформатировано", async () => {
  const seen = vi.fn();
  await render(<Held start={12500} seen={seen}>{(value, set) => <Slider label="Лимит" hint="Выше согласует руководитель" value={value} onChange={set} max={50000} step={500} />}</Held>);
  const input = labelled("Лимит");
  expect([input.type, input.min, input.max, input.step, input.value]).toEqual(["range", "0", "50000", "500", "12500"]);
  expect(document.getElementById(input.getAttribute("aria-describedby")!)?.textContent).toBe("Выше согласует руководитель");
  expect(input.getAttribute("aria-valuetext")).toBe(nb("12 500"));
  expect(one(".pui-slider-value").textContent).toBe(nb("12 500"));
  expect(one<HTMLElement>(".pui-slider").style.getPropertyValue("--pui-fill")).toBe("25%");
  await slide(input, 20000);
  expect(seen.mock.calls).toEqual([[20000]]);
  expect(input.getAttribute("aria-valuetext")).toBe(nb("20 000"));
  expect(one<HTMLElement>(".pui-slider").style.getPropertyValue("--pui-fill")).toBe("40%");
});

test("Slider: пока тянут, над ползунком число, а onCommit один раз, когда отпустили", async () => {
  const commit = vi.fn();
  await render(<Held start={40}>{(value, set) => <Slider label="Громкость" value={value} onChange={set} onCommit={commit} format={(n) => `${n}%`} />}</Held>);
  const input = labelled("Громкость");
  await slide(input, 45);
  await slide(input, 50);
  expect(one(".pui-slider-bubble").textContent).toBe("50%");
  expect(commit).not.toHaveBeenCalled();
  await release(input);
  expect(commit.mock.calls).toEqual([[50]]);
  expect(all(".pui-slider-bubble")).toHaveLength(0);
});

test("Slider: стрелками сохраняет через паузу после последней клавиши, уход с поля сохраняет сразу", async () => {
  const commit = vi.fn();
  await render(<Held start={40}>{(value, set) => <Slider label="Громкость" value={value} onChange={set} onCommit={commit} />}</Held>);
  const input = labelled("Громкость");
  for (const value of [41, 42, 43]) {
    await slide(input, value, "key");
    await changed(input);
    await pause(100);
  }
  expect(all(".pui-slider-bubble")).toHaveLength(0);
  expect(commit).not.toHaveBeenCalled();
  await pause(450);
  expect(commit.mock.calls).toEqual([[43]]);
  await act(async () => input.focus());
  await slide(input, 44, "key");
  await changed(input);
  await act(async () => input.blur());
  expect(commit.mock.calls).toEqual([[43], [44]]);
  await pause(450);
  expect(commit).toHaveBeenCalledTimes(2);
});

test("Slider: PageUp и PageDown двигают на десятую часть, не дальше краёв", async () => {
  const seen = vi.fn();
  await render(<Held start={95} seen={seen}>{(value, set) => <Slider label="Порог" value={value} onChange={set} />}</Held>);
  const input = labelled("Порог");
  expect((await key(input, "PageDown")).defaultPrevented).toBe(true);
  await key(input, "PageUp");
  await key(input, "PageUp");
  expect(seen.mock.calls).toEqual([[85], [95], [100]]);
  await key(input, "PageUp");
  expect(seen).toHaveBeenCalledTimes(3);
});

test("Slider: промис onCommit занимает поле, следующее сохранение ждёт его и уходит последним значением, отказ уведомлением", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const first = deferred();
  const calls: number[] = [];
  const commit = (value: number) => {
    calls.push(value);
    return calls.length === 1 ? first.promise : Promise.reject(new Error("нет"));
  };
  await render(<Held start={10}>{(value, set) => <Slider label="Громкость" value={value} onChange={set} onCommit={commit} />}</Held>);
  const input = labelled("Громкость");
  await slide(input, 20);
  await release(input);
  expect(input.getAttribute("aria-busy")).toBe("true");
  expect(all(".pui-slider-value .pui-spinner")).toHaveLength(1);
  expect(input.disabled).toBe(false);
  await slide(input, 30);
  await release(input);
  await slide(input, 40);
  await release(input);
  expect(calls).toEqual([20]);
  await act(async () => first.resolve());
  await pause(10);
  expect(calls).toEqual([20, 40]);
  expect(input.getAttribute("aria-busy")).toBeNull();
  expect(toasts()).toContain("Не получилось. Повторите");
});

test("Slider: ползунок убрали, пока сохранение ждало паузы, значение всё равно сохраняется", async () => {
  const commit = vi.fn();
  const { unmount } = await render(<Held start={1}>{(value, set) => <Slider label="Громкость" value={value} onChange={set} onCommit={commit} />}</Held>);
  const input = labelled("Громкость");
  await slide(input, 2, "key");
  await changed(input);
  await unmount();
  expect(commit.mock.calls).toEqual([[2]]);
});

test("Slider: недоступный, без видимой подписи, подписи под полосой, значение вне пределов показано у края", async () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  await render(
    <>
      <Slider label="Доля" value={30} onChange={() => {}} disabled />
      <Slider label="Без подписи" hideLabel value={150} onChange={() => {}} marks={[0, 50, 100, 200]} format={(n) => `${n}%`} />
    </>
  );
  const off = labelled("Доля");
  expect(off.disabled).toBe(true);
  expect(all(".pui-slider-value[data-disabled]")).toHaveLength(1);
  const alone = labelled("Без подписи");
  expect(alone.closest(".pui-field")?.querySelector("label")?.className).toContain("pui-hidden");
  expect(alone.closest(".pui-field")?.className).toContain("pui-slider-inline");
  expect([alone.value, alone.getAttribute("aria-valuetext")]).toEqual(["100", "100%"]);
  expect(warn.mock.calls.flat().join(" ")).toContain("Slider: value 150 вне пределов 0…100");
  expect(all(".pui-slider-mark").map((m) => m.textContent)).toEqual(["0%", "50%", "100%"]);
  expect(all(".pui-slider-mark").map((m) => m.dataset["edge"])).toEqual(["start", undefined, "end"]);
  expect(alone.hasAttribute("aria-required")).toBe(false);
});

test("Slider: форма получает значение по имени, ref на полосе", async () => {
  const ref = { current: null as HTMLInputElement | null };
  await render(
    <form>
      <Slider label="Громкость" name="volume" value={70} onChange={() => {}} ref={ref} />
    </form>
  );
  const form = one<HTMLFormElement>("form");
  expect(new FormData(form).get("volume")).toBe("70");
  expect(ref.current).toBe(labelled("Громкость"));
});

test("числа ползунков: разряды неразрывным пробелом, общая единица отрезка один раз", () => {
  expect([formatValue(4990), formatValue(12500), formatValue(1234.5), formatValue(Number.NaN)]).toEqual([nb("4 990"), nb("12 500"), nb("1 234,5"), "—"]);
  expect(rangeText(nb("1 000 ₽"), nb("5 000 ₽"))).toBe(nb("1 000 – 5 000 ₽"));
  expect(rangeText("10%", "50%")).toBe("10 – 50%");
  expect(rangeText("9:00", "18:00")).toBe("9:00 – 18:00");
  expect(rangeText("—", "—")).toBe("— – —");
});

// ───────────────────────────── RangeSlider

const rub = (n: number) => `${formatValue(n)}\u00a0₽`;

test("RangeSlider: группа с подписью, у ползунков свои имена «от» и «до», число справа одной строкой", async () => {
  await render(<RangeSlider label="Цена" hint="Без доставки" value={{ from: 1000, to: 5000 }} onChange={() => {}} max={10000} step={100} format={rub} />);
  const group = one('[role="group"]');
  expect(document.getElementById(group.getAttribute("aria-labelledby")!)?.textContent).toBe("Цена");
  const [from, to] = [named("Цена, от"), named("Цена, до")];
  expect([from.value, to.value]).toEqual(["1000", "5000"]);
  expect([from.getAttribute("aria-valuetext"), to.getAttribute("aria-valuetext")]).toEqual([nb("1 000 ₽"), nb("5 000 ₽")]);
  expect(document.getElementById(from.getAttribute("aria-describedby")!)?.textContent).toBe("Без доставки");
  expect(from.id).not.toBe(to.id);
  expect(one(".pui-slider-value").textContent).toBe(nb("1 000 – 5 000 ₽"));
  expect([group.style.getPropertyValue("--pui-from"), group.style.getPropertyValue("--pui-to")]).toEqual(["10%", "50%"]);
});

test("RangeSlider: начало не заходит за конец ближе minGap, ползунок останавливается", async () => {
  const seen = vi.fn();
  await render(<Held<NumberRange> start={{ from: 20, to: 60 }} seen={seen}>{(value, set) => <RangeSlider label="Цена" value={value} onChange={set} minGap={10} />}</Held>);
  await slide(named("Цена, от"), 45);
  await slide(named("Цена, от"), 80);
  await slide(named("Цена, до"), 10);
  expect(seen.mock.calls).toEqual([[{ from: 45, to: 60 }], [{ from: 50, to: 60 }]]);
  expect([named("Цена, от").value, named("Цена, до").value]).toEqual(["50", "60"]);
  await key(named("Цена, до"), "PageUp");
  expect(seen.mock.calls.at(-1)).toEqual([{ from: 50, to: 70 }]);
});

test("RangeSlider: onCommit один раз, когда отпустили ползунок", async () => {
  const commit = vi.fn();
  await render(<Held<NumberRange> start={{ from: 20, to: 60 }}>{(value, set) => <RangeSlider label="Цена" value={value} onChange={set} onCommit={commit} />}</Held>);
  const to = named("Цена, до");
  await slide(to, 70);
  await slide(to, 75);
  expect(one(".pui-slider-bubble").textContent).toBe("75");
  expect(commit).not.toHaveBeenCalled();
  await release(to);
  expect(commit.mock.calls).toEqual([[{ from: 20, to: 75 }]]);
});

test("RangeSlider: нажатие на полосу мимо ползунков двигает ближний и тянет его дальше, отпустили: сохранить", async () => {
  const commit = vi.fn();
  await render(<Held<NumberRange> start={{ from: 20, to: 60 }}>{(value, set) => <RangeSlider label="Часы" value={value} onChange={set} onCommit={commit} />}</Held>);
  const box = one(".pui-slider-box");
  box.getBoundingClientRect = () => ({ left: 0, right: 214, width: 214, top: 0, bottom: 20, height: 20, x: 0, y: 0, toJSON: () => ({}) });
  const at = (type: string, ratio: number) => act(async () => void box.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, button: 0, clientX: 7 + ratio * 200, pointerType: "mouse" })));
  await at("pointerdown", 0.75);
  expect(named("Часы, до").value).toBe("75");
  expect(focused()).toBe(named("Часы, до"));
  await at("pointermove", 0.9);
  expect(named("Часы, до").value).toBe("90");
  await at("pointerup", 0.9);
  expect(commit.mock.calls).toEqual([[{ from: 20, to: 90 }]]);
  await at("pointerdown", 0.1);
  await at("pointerup", 0.1);
  expect(commit.mock.calls.at(-1)).toEqual([{ from: 10, to: 90 }]);
});

test("RangeSlider: ползунки в одной точке у края, сверху тот, который можно сдвинуть", async () => {
  const { rerender } = await render(<RangeSlider label="Цена" value={{ from: 100, to: 100 }} onChange={() => {}} />);
  expect(named("Цена, от").hasAttribute("data-front")).toBe(true);
  expect(named("Цена, до").hasAttribute("data-front")).toBe(false);
  await rerender(<RangeSlider label="Цена" value={{ from: 0, to: 0 }} onChange={() => {}} />);
  expect(named("Цена, до").hasAttribute("data-front")).toBe(true);
});

test("RangeSlider: недоступный, перепутанные концы показаны по порядку", async () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  await render(<RangeSlider label="Цена" value={{ from: 70, to: 30 }} onChange={() => {}} disabled />);
  expect([named("Цена, от").value, named("Цена, до").value]).toEqual(["30", "70"]);
  expect([named("Цена, от").disabled, named("Цена, до").disabled]).toEqual([true, true]);
  expect(one(".pui-slider-box").hasAttribute("data-disabled")).toBe(true);
  expect(warn.mock.calls.flat().join(" ")).toContain("RangeSlider: value.from больше value.to");
});

// ───────────────────────────── Sheet

function WithSheet({ onClose, stays, children, footer }: { onClose?: () => unknown; stays?: boolean; children?: ReactNode; footer?: ReactNode }) {
  const [shown, show] = useState(false);
  return (
    <>
      <button id="open" onClick={() => show(true)}>
        открыть
      </button>
      {shown && (
        <Sheet
          title="Ноутбук для дизайнера"
          description="№ 1042"
          footer={footer}
          headerActions={<button aria-label="Изменить">✎</button>}
          onClose={() => {
            onClose?.();
            if (!stays) show(false);
          }}
        >
          {children}
        </Sheet>
      )}
    </>
  );
}
const openSheet = async () => {
  const opener = one<HTMLButtonElement>("#open");
  await act(async () => opener.focus());
  await click(opener);
  await pause(60);
};

test("Sheet: в портале с ролью окна, заголовок и строка под ним названы, фокус на панели и обратно", async () => {
  const { el } = await render(<WithSheet>подробности</WithSheet>);
  await openSheet();
  const sheet = one('[role="dialog"]');
  expect(el.contains(sheet)).toBe(false);
  expect(sheet.className).toContain("pui-sheet pui-sheet-md");
  expect(document.getElementById(sheet.getAttribute("aria-labelledby")!)?.textContent).toBe("Ноутбук для дизайнера");
  expect(document.getElementById(sheet.getAttribute("aria-describedby")!)?.textContent).toBe("№ 1042");
  expect(focused()).toBe(sheet);
  expect(one(".pui-sheet-body").textContent).toBe("подробности");
  expect(all(".pui-sheet-actions button").map((b) => b.getAttribute("aria-label"))).toEqual(["Изменить"]);
  // Две кнопки закрытия: значок «Скрыть панель» и стрелка «Назад» для панели во весь экран, какая видна, решают стили
  expect(all(".pui-sheet-header > button").map((b) => [b.getAttribute("aria-label"), b.className.split(" ").find((name) => name.startsWith("pui-sheet-"))])).toEqual([
    ["Скрыть панель", "pui-sheet-hide"],
    ["Назад", "pui-sheet-return"],
  ]);
  const panelCss = readFileSync("src/ui/css/72-panels.css", "utf8");
  expect(panelCss).toContain("  .pui-sheet-return { display: none; }");
  expect(panelCss).toMatch(/@media \(max-width: 719\.98px\) \{\s*\.pui-sheet-hide \{ display: none; \}\s*\.pui-sheet-return \{ display: inline-flex; \}/);
  expect(one(".pui-sheet-footer").childElementCount).toBe(0);
  await click(button("Скрыть панель"));
  await pause(60);
  expect(all('[role="dialog"]')).toHaveLength(0);
  expect(focused().id).toBe("open");
});

test("Sheet: autoFocus автора сильнее фокуса на панели", async () => {
  await render(
    <WithSheet>
      <input id="first" />
      <input id="second" autoFocus />
    </WithSheet>
  );
  await openSheet();
  expect(focused().id).toBe("second");
});

test("Sheet: Esc и нажатие на фон просят закрыть, панель открыта, пока её рисуют", async () => {
  const closed = vi.fn();
  await render(<WithSheet onClose={closed} stays />);
  await openSheet();
  await key(focused(), "Escape");
  await pause(30);
  expect(closed).toHaveBeenCalledTimes(1);
  expect(all('[role="dialog"]')).toHaveLength(1);
  await click(one(".pui-dialog-backdrop"));
  await pause(30);
  expect(closed).toHaveBeenCalledTimes(2);
  await click(one(".pui-sheet-body"));
  expect(closed).toHaveBeenCalledTimes(2);
});

test("Sheet: строка внизу, «Назад» в шапке, ширина, класс и ref", async () => {
  const back = vi.fn();
  const ref = { current: null as HTMLDivElement | null };
  await render(
    <Sheet title="Изменить" onClose={() => {}} onBack={back} size="lg" className="mine" ref={ref} start={<span className="face" />} footer={<Button variant="ghost" icon="trash" danger>Удалить заявку</Button>}>
      текст
    </Sheet>
  );
  await pause(30);
  const sheet = one('[role="dialog"]');
  expect(ref.current).toBe(sheet);
  expect(sheet.className).toBe("pui-sheet pui-sheet-lg mine");
  expect(one(".pui-sheet-footer").textContent).toBe("Удалить заявку");
  expect(one(".pui-sheet-footer > button").className).toContain("pui-wide");
  expect(one(".pui-sheet-header > :first-child").getAttribute("aria-label")).toBe("Назад");
  expect(all(".pui-sheet-header button").map((b) => b.getAttribute("aria-label"))).not.toContain("Скрыть панель");
  expect(one(".pui-sheet-start > .face")).toBeTruthy();
  await click(button("Назад"));
  expect(back).toHaveBeenCalledTimes(1);
});

test("Sheet: форма внутри держит кнопку под полями слева и закрывает панель после успеха", async () => {
  const closed = vi.fn();
  const sent = deferred();
  const submit = vi.fn(() => sent.promise);
  await render(
    <WithSheet onClose={closed}>
      <Form submit="Сохранить изменения" onSubmit={submit}>
        <Held start="Ноутбук">{(value, set) => <Input label="Название" value={value} onChange={set} />}</Held>
      </Form>
    </WithSheet>
  );
  await openSheet();
  // Внизу справа кнопки стоят только у окна: в панели кнопка формы остаётся под полями, как на экране
  expect(one(".pui-sheet-footer").childElementCount).toBe(0);
  expect(one(".pui-sheet-body .pui-form > .pui-form-footer").textContent).toBe("Сохранить изменения");
  expect(one(".pui-sheet-body .pui-form-footer").className).toBe("pui-form-footer");
  await click(button("Сохранить изменения"));
  expect(submit).toHaveBeenCalledTimes(1);
  expect(closed).not.toHaveBeenCalled();
  await act(async () => sent.resolve());
  await pause(30);
  expect(closed).toHaveBeenCalledTimes(1);
  expect(all('[role="dialog"]')).toHaveLength(0);
});

test("confirm поверх панели: Esc закрывает только вопрос, панель под ним притемнена", async () => {
  const closed = vi.fn();
  const answers: boolean[] = [];
  await render(<WithSheet onClose={closed} footer={<Button id="ask" onClick={async () => void answers.push(await confirm({ title: "Удалить заявку?", confirm: "Удалить" }))}>Удалить</Button>} />);
  await openSheet();
  await click(one("#ask"));
  await pause(60);
  expect(all('[role="dialog"] h2').map((h) => h.textContent)).toEqual(["Ноутбук для дизайнера", "Удалить заявку?"]);
  expect(one(".pui-sheet").hasAttribute("data-pui-covered")).toBe(true);
  await act(async () => focused().blur());
  await key(document.body, "Escape");
  await pause(60);
  expect(answers).toEqual([false]);
  expect(closed).not.toHaveBeenCalled();
  expect(one(".pui-sheet").hasAttribute("data-pui-covered")).toBe(false);
  await key(focused(), "Escape");
  await pause(30);
  expect(closed).toHaveBeenCalledTimes(1);
});

// ───────────────────────────── вид в узком окне

test("css панелей: узкое окно, уменьшенное движение, цвета только переменными", () => {
  const css = readFileSync("src/ui/css/72-panels.css", "utf8");
  expect(css.startsWith("@layer pachca {")).toBe(true);
  expect(css).toMatch(/@container pui \(max-width: 511\.98px\) \{[^}]*\.pui-accordion-summary \{ padding-inline: 16px; \}\s*\.pui-accordion-panel \{ --pui-accordion-x: 16px; \}/);
  // Список в разделе берёт отступ раздела из переменной: панель сама контейнер, и её ширина отступ не решает
  expect(css).toMatch(/\.pui-accordion-panel > \.pui-list \{ margin: -16px calc\(-1 \* var\(--pui-accordion-x\)\);/);
  // Панель во всю ширину с той же черты, что окна и палитра команд во весь экран: уже 720 px
  expect(css).toMatch(/@media \(max-width: 719\.98px\) \{\s*\.pui-sheet \{ width: 100%; border-left: 0; box-shadow: none; \}/);
  expect(css).toMatch(/@media \(max-width: 719\.98px\) \{\s*\.pui-command \{ inset: 0; width: 100%; height: 100dvh;[^}]*translate: none; border-radius: 0; box-shadow: var\(--pui-sheet-shadow\); animation: pui-sheet-in 0\.25s/);
  expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{[^]*\.pui-command \{ animation-name: pui-fade-in; \}/);
  // Шапка панели: промежутки 20, аватар у названия через 10, кнопки шапки через 12, низ без черты, растворяется только снизу
  expect(css).toMatch(/\.pui-sheet-header \{[^}]*gap: 20px;/);
  expect(css).toMatch(/\.pui-sheet-start \{[^}]*margin-right: -10px;/);
  expect(css).toMatch(/\.pui-sheet-actions \{[^}]*gap: 12px; \}/);
  expect(css).toMatch(/\.pui-sheet-body \{[^}]*padding: 20px;/);
  expect(css).not.toMatch(/\.pui-sheet-footer \{[^}]*border-top/);
  // Низ панели не ряд кнопок окна: строка стоит от левого края
  expect(css).toMatch(/\.pui-sheet-footer \{[^}]*justify-content: flex-start;/);
  expect(css).not.toMatch(/\.pui-drawer-footer \{[^}]*border-top/);
  // Пока есть что прокрутить, внизу панели и окна черта, текст не растворяется: подсказку под полем видно целиком
  expect(css).toMatch(/\.pui-sheet-body \{ box-shadow: inset 0 calc\(-1 \* var\(--pui-fade-bottom\)\) 0 0 var\(--pui-border\);/);
  const overlays = readFileSync("src/ui/css/30-overlays.css", "utf8");
  expect(overlays).toMatch(/\.pui-dialog-body \{ box-shadow: inset 0 calc\(-1 \* var\(--pui-fade-bottom\)\) 0 0 var\(--pui-border\);/);
  expect(css + overlays).not.toMatch(/mask-image: linear-gradient\(to bottom/);
  expect(overlays).not.toContain("--pui-fade-top");
  // Подсказка клавиш палитры только с мышью на широком экране, сочетания у команд под пальцем скрыты
  expect(css).toMatch(/@media \(max-width: 719\.98px\), \(hover: none\) \{\s*\.pui-command-hints \{ display: none; \}/);
  expect(css).toMatch(/@media \(hover: none\) and \(pointer: coarse\) \{\s*\.pui-command-keys \{ display: none; \}/);
  expect(css).toMatch(/@media \(pointer: coarse\) \{\s*\.pui-command-item \{ min-height: 44px; \}/);
  expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{[^]*\.pui-sheet \{ animation-name: pui-fade-in; \}/);
  const rules = css.replace(/:root \{[^}]*\}/, "").replace(/mask-image: [^;]*;/g, "");
  expect(rules).not.toMatch(/#[0-9a-f]{3,8}\b|rgb\(|oklch\(|hsl\(/i);
  expect(rules).not.toMatch(/--pui-[a-z-]*\d/);
});

test("css окон: во весь экран уже 720 и выезжает справа, поля через 20, уведомления по размеру текста, панель у кнопки и меню в две строки", () => {
  const css = readFileSync("src/ui/css/30-overlays.css", "utf8");
  const tokens = readFileSync("src/ui/css/00-tokens.css", "utf8");
  // Окно уже 720 px во весь экран без скругления, выезжает справа за 250 мс, тень 0 20 40 .2, фон тоже 250 мс
  expect(css).toMatch(/@media \(max-width: 719\.98px\) \{\s*\.pui-dialog-backdrop \{ animation-duration: 0\.25s; animation-timing-function: cubic-bezier\(0\.2, 0, 0, 1\); \}[^@]*\.pui-dialog \{ inset: 0; width: 100%; max-width: none; height: 100dvh; max-height: none; margin: 0;[^}]*border-radius: 0; box-shadow: var\(--pui-sheet-shadow\); animation: pui-sheet-in 0\.25s cubic-bezier\(0\.2, 0, 0, 1\); \}/);
  // Правило во весь экран ниже ширин lg, xl и confirm, а уменьшенное движение ниже него
  const full = css.indexOf("@media (max-width: 719.98px) {");
  expect(full).toBeGreaterThan(css.indexOf(".pui-confirm { width: 400px; }"));
  expect(css.indexOf("@media (prefers-reduced-motion: reduce)")).toBeGreaterThan(full);
  expect(css).toMatch(/\.pui-dialog-body \{[^}]*gap: 20px;/);
  expect(css).toMatch(/\.pui-dialog-body > \.pui-form \{ gap: 20px; \}/);
  expect(css).toMatch(/\.pui-popover \{[^}]*gap: 20px;[^}]*box-shadow: var\(--pui-shadow-popover\);/);
  expect(tokens).toContain("--pui-shadow-popover: 0 3.54px 10.63px rgb(0 0 0 / 4%);");
  expect(tokens).toContain("--pui-shadow-toast: 0 0 1.771px rgb(0 0 0 / 4%), 0 3.542px 10.625px rgb(0 0 0 / 4%), 0 28.333px 42.5px rgb(0 0 0 / 10%);");
  // Уведомление и на телефоне справа по размеру текста, в 24 px от краёв
  expect(css).toContain(".pui-toasts { position: fixed; right: max(24px, env(safe-area-inset-right)); bottom: max(24px, env(safe-area-inset-bottom));");
  expect(css).not.toMatch(/\.pui-toast \{ left: 0; width: auto/);
  // Пункт в две строки: ширина 320
  expect(css).toMatch(/\.pui-menu:has\(\.pui-menu-item-tall\) \{ width: min\(320px, var\(--available-width\)\); \}/);
  // Название и значок как у обычного пункта, пояснение обычным шрифтом: своих правил у двухстрочного пункта для них нет
  expect(css).not.toMatch(/\.pui-menu-item-tall \.pui-menu-label/);
  expect(css).not.toMatch(/\.pui-menu-item-tall \.pui-menu-description/);
  expect(css).toMatch(/\.pui-menu-description \{ color: var\(--pui-muted\); font-size: 13px; line-height: 16px; font-weight: 400;/);
});

test("css ContextMenu: строки в обёртках с чертой и углами списка, под открытым меню подсвечены", () => {
  const layout = readFileSync("src/ui/css/20-layout.css", "utf8");
  const chat = readFileSync("src/ui/css/78-chat.css", "utf8");
  expect(layout).toContain(":is(.pui-list-item, .pui-context-area) + .pui-context-area > .pui-list-item, .pui-context-area + .pui-list-item { border-top: 1px solid var(--pui-border); }");
  expect(layout).toContain(".pui-context-area:only-child > .pui-list-item { --pui-corner: var(--pui-list-radius); }");
  // Правила обёрток раньше списков в карточке и в окне: там строки плашками без черты
  expect(layout.indexOf(".pui-context-area:only-child")).toBeLessThan(layout.indexOf(".pui-card-md > .pui-card-body .pui-list-item {"));
  // Правила строк по прямому потомку списка видят и строку в обёртке: в карточке без отступов и в Accordion
  expect(layout).toContain(".pui-card-none > .pui-card-body > .pui-list > .pui-context-area > .pui-list-item { --pui-corner: 0; padding-inline: 20px; }");
  expect(readFileSync("src/ui/css/72-panels.css", "utf8")).toContain(".pui-accordion-panel > .pui-list > .pui-context-area > .pui-list-item { padding: 14px var(--pui-accordion-x); }");
  expect(chat).toContain(".pui-context-area[data-popup-open] > .pui-list-item, .pui-list .pui-context-row[data-popup-open] { background: var(--pui-card-accent); }");
  expect(chat).toContain(".pui-context-area[data-popup-open] > .pui-card { background-image: linear-gradient(var(--pui-card-accent), var(--pui-card-accent)); }");
});

function WithDrawer({ onClose, stays }: { onClose?: () => void; stays?: boolean }) {
  const [shown, show] = useState(false);
  return (
    <>
      <button id="open" onClick={() => show(true)}>
        открыть
      </button>
      {shown && (
        <Drawer
          title="Выберите комнату"
          description="Свободны сейчас"
          actions={<Button variant="primary">Забронировать</Button>}
          className="mine"
          onClose={() => {
            onClose?.();
            if (!stays) show(false);
          }}
        >
          комнаты
        </Drawer>
      )}
    </>
  );
}

test("Drawer: в портале с ролью окна, названа, фокус на панели и обратно, без ручки, закрывается крестиком", async () => {
  const { el } = await render(<WithDrawer />);
  await openSheet();
  const drawer = one('[role="dialog"]');
  expect(el.contains(drawer)).toBe(false);
  expect(drawer.className).toBe("pui-drawer mine");
  expect(document.getElementById(drawer.getAttribute("aria-labelledby")!)?.textContent).toBe("Выберите комнату");
  expect(document.getElementById(drawer.getAttribute("aria-describedby")!)?.textContent).toBe("Свободны сейчас");
  expect(focused()).toBe(drawer);
  expect(all(".pui-drawer-grip")).toHaveLength(0);
  expect(one(".pui-drawer-body").textContent).toBe("комнаты");
  expect(one(".pui-drawer-footer").textContent).toBe("Забронировать");
  expect(all(".pui-drawer-header > button").map((b) => b.getAttribute("aria-label"))).toEqual(["Закрыть"]);
  // Крестик у первой строки заголовка, как в окне, а не посередине заголовка с пояснением
  expect(readFileSync("src/ui/css/72-panels.css", "utf8")).toContain(".pui-drawer-header { display: flex; flex: none; align-items: flex-start;");
  await click(button("Закрыть"));
  await pause(60);
  expect(all('[role="dialog"]')).toHaveLength(0);
  expect(focused().id).toBe("open");
});

test("Drawer: Esc и нажатие на фон просят закрыть, панель открыта, пока её рисуют, пустой низ скрыт", async () => {
  const closed = vi.fn();
  await render(<WithDrawer onClose={closed} stays />);
  await openSheet();
  await key(focused(), "Escape");
  await pause(30);
  expect(closed).toHaveBeenCalledTimes(1);
  expect(all('[role="dialog"]')).toHaveLength(1);
  await click(one(".pui-dialog-backdrop"));
  await pause(30);
  expect(closed).toHaveBeenCalledTimes(2);
  await click(one(".pui-drawer-body"));
  expect(closed).toHaveBeenCalledTimes(2);
});

test("Drawer: без кнопок низ пуст, без пояснения строки под заголовком нет", async () => {
  await render(<Drawer title="Пусто" onClose={() => {}} />);
  await pause(30);
  expect(one(".pui-drawer-footer").childElementCount).toBe(0);
  expect(all(".pui-drawer-description")).toHaveLength(0);
});

async function typeInto(input: HTMLInputElement, text: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

const COMMANDS: CommandProps["items"] = [
  { id: "new", label: "Новая заявка", keywords: ["создать"], keys: ["⌘", "N"], onSelect: () => {} },
  { title: "Переход", items: [{ id: "board", label: "Доска", icon: "list", onSelect: () => {} }, { id: "off", label: "Архив", disabled: true, onSelect: () => {} }] },
];

test("Command: окно с названием, фокус в поиске, группы и подписи, выбранная первая, сочетание только подсказкой", async () => {
  await render(<Command ariaLabel="Команды" items={COMMANDS} onClose={() => {}} />);
  await pause(30);
  const palette = one('[role="dialog"]');
  expect(palette.getAttribute("aria-label")).toBe("Команды");
  // Фокус у самого поля списка: роль, связь со списком и выбранная строка на input, обёртка без роли
  expect(focused().getAttribute("role")).toBe("combobox");
  expect(focused().getAttribute("aria-controls")).toBe(one('[role="listbox"]').id);
  expect(focused().getAttribute("aria-expanded")).toBe("true");
  expect(one(".pui-command-search").getAttribute("role")).toBeNull();
  expect(all('[role="searchbox"]')).toHaveLength(0);
  expect(all('[role="option"]').map((item) => item.textContent)).toEqual(["Новая заявка⌘N", "Доска", "Архив"]);
  expect(all('[role="option"]').map((item) => item.getAttribute("aria-selected"))).toEqual(["true", "false", "false"]);
  expect(one(".pui-command-title").textContent).toBe("Переход");
  // Подпись группы: 14/20 обычным начертанием, приглушённая
  expect(readFileSync("src/ui/css/72-panels.css", "utf8")).toMatch(
    /\.pui-command-title \{ padding: 8px 10px; overflow: hidden; color: var\(--pui-muted\); font-size: 14px; line-height: 20px; font-weight: 400; text-overflow: ellipsis; white-space: nowrap; \}/
  );
  expect(one(".pui-command-keys").getAttribute("aria-hidden")).toBe("true");
  expect(focused().getAttribute("aria-activedescendant")).toBe(all('[role="option"]')[0]!.id);
  expect(all('[role="option"]')[2]!.getAttribute("aria-disabled")).toBe("true");
});

test("Command: поиск по названию и словам, ё как е, пусто показывает текст, стрелки обходят и пропускают недоступные", async () => {
  await render(<Command ariaLabel="Команды" items={COMMANDS} onClose={() => {}} empty="Нет такого" />);
  await pause(30);
  const input = one<HTMLInputElement>("input");
  await typeInto(input, "создать");
  expect(all('[role="option"]').map((item) => item.textContent)).toEqual(["Новая заявка⌘N"]);
  await typeInto(input, "ДОСКА");
  expect(all('[role="option"]').map((item) => item.textContent)).toEqual(["Доска"]);
  await typeInto(input, "нет");
  expect(all('[role="option"]')).toHaveLength(0);
  expect(one(".pui-command-empty").textContent).toBe("Нет такого");
  await typeInto(input, "");
  const selected = () => all('[role="option"]').findIndex((item) => item.getAttribute("aria-selected") === "true");
  await key(input, "ArrowDown");
  expect(selected()).toBe(1);
  await key(input, "ArrowDown");
  expect(selected()).toBe(0);
  await key(input, "ArrowUp");
  expect(selected()).toBe(1);
  expect(input.getAttribute("aria-activedescendant")).toBe(all('[role="option"]')[1]!.id);
  // Home и End двигают курсор в строке поиска, а не выбор
  await key(input, "End");
  expect(selected()).toBe(1);
  await key(input, "Home");
  expect(selected()).toBe(1);
});

test("Command: повтор клавиши в сочетании рисуется дважды без предупреждения о ключах", async () => {
  const errors = vi.spyOn(console, "error").mockImplementation(() => {});
  await render(<Command ariaLabel="Команды" items={[{ id: "go", label: "К доске", keys: ["G", "G"], onSelect: () => {} }]} onClose={() => {}} />);
  await pause(30);
  expect(all(".pui-command-keys > .pui-kbd").map((kbd) => kbd.textContent)).toEqual(["G", "G"]);
  expect(errors.mock.calls.flat().join(" ")).not.toContain("same key");
  errors.mockRestore();
});

test("Command: Enter и нажатие вызывают команду после закрытия окна, недоступная не вызывается, отказ уведомлением", async () => {
  const calls: string[] = [];
  const items: CommandProps["items"] = [
    { id: "a", label: "Первая", onSelect: () => void calls.push("a") },
    { id: "b", label: "Вторая", onSelect: () => void calls.push("b") },
    { id: "c", label: "Третья", disabled: true, onSelect: () => void calls.push("c") },
    { id: "d", label: "Сломана", onSelect: () => Promise.reject(new Error("нет")) },
  ];
  function Host() {
    const [shown, show] = useState(true);
    return shown ? <Command ariaLabel="Команды" items={items} onClose={() => show(false)} /> : <span id="closed" />;
  }
  await render(<Host />);
  await pause(30);
  await key(one("input"), "ArrowDown");
  await key(one("input"), "Enter");
  await pause(30);
  expect(calls).toEqual(["b"]);
  expect(all('[role="dialog"]')).toHaveLength(0);
  await render(<Host />);
  await pause(30);
  await click(all('[role="option"]')[2]!);
  expect(calls).toEqual(["b"]);
  expect(all('[role="dialog"]')).toHaveLength(1);
  await click(all('[role="option"]')[3]!);
  await pause(30);
  expect(toasts().join(" ")).toContain("Не получилось");
});

test("Command: поиск и кнопки закрытия в верхней строке, значки 20, подсказка клавиш внизу", async () => {
  const closed = vi.fn();
  await render(<Command ariaLabel="Команды" items={COMMANDS} onClose={closed} />);
  await pause(30);
  const palette = one('[role="dialog"]');
  expect([...palette.children].map((child) => child.className)).toEqual(["pui-command-top", "pui-command-list", "pui-command-hints"]);
  // Стрелка слева от поиска, крестик справа: какая из двух видна во весь экран, решают стили. Обе вне строки поиска, её Enter выбирает команду
  expect([...one(".pui-command-top").children].map((child) => child.getAttribute("aria-label") ?? child.className)).toEqual(["Назад", "pui-command-search", "Закрыть"]);
  expect(one(".pui-command-back").querySelector("svg")!.getAttribute("width")).toBe("20");
  expect(one(".pui-command-item svg").getAttribute("width")).toBe("20");
  expect(one('.pui-command-hints[role="note"]').textContent).toBe("↑↓Выбрать↵ОткрытьEscЗакрыть");
  await click(one(".pui-command-close"));
  expect(closed).toHaveBeenCalledTimes(1);
});

test("Command: стрелка «Назад» закрывает палитру, Enter на ней команду не выбирает", async () => {
  const closed = vi.fn();
  const picked = vi.fn();
  await render(<Command ariaLabel="Команды" items={[{ id: "a", label: "Новая заявка", onSelect: picked }]} onClose={closed} />);
  await pause(30);
  const back = one<HTMLButtonElement>(".pui-command-back");
  back.focus();
  await act(async () => {
    back.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
  });
  expect(picked).not.toHaveBeenCalled();
  await click(back);
  expect(closed).toHaveBeenCalledTimes(1);
  expect(picked).not.toHaveBeenCalled();
});

test("Command: мышь над строкой выбирает её, палец, который ведёт по списку, выбор не трогает", async () => {
  await render(<Command ariaLabel="Команды" items={COMMANDS} onClose={() => {}} />);
  await pause(30);
  const selected = () => all('[role="option"]').findIndex((item) => item.getAttribute("aria-selected") === "true");
  const move = (item: Element, pointerType: string) => act(async () => void item.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, pointerType })));
  await move(all('[role="option"]')[1]!, "touch");
  expect(selected()).toBe(0);
  await move(all('[role="option"]')[1]!, "mouse");
  expect(selected()).toBe(1);
});

test("Command: Esc закрывает окно, пока строка пуста", async () => {
  const closed = vi.fn();
  await render(<Command ariaLabel="Команды" items={COMMANDS} onClose={closed} />);
  await pause(30);
  await key(one("input"), "Escape");
  await pause(30);
  expect(closed).toHaveBeenCalledTimes(1);
});

test("Accordion и Collapsible открываются сразу, меняется только стрелка", () => {
  const css = readFileSync("src/ui/css/72-panels.css", "utf8");
  expect(css).not.toContain("::details-content");
  expect(css).not.toContain("interpolate-size");
  // Свёрнуто шеврон вправо, как в пути, раскрыто приплюснутый вниз: виден один из двух
  expect(css).toContain(":is(.pui-accordion-item, .pui-collapsible)[open] > summary > .pui-chevron-closed, :is(.pui-accordion-item, .pui-collapsible):not([open]) > summary > .pui-chevron-open { display: none; }");
  expect(css).not.toContain("rotate:");
});

test("окна по ширине: кнопки Dialog во весь экран внизу во всю ширину только на телефоне, с мышью под полями, Drawer от 720 карточкой у верха, описание Sheet в две строки", () => {
  const overlays = readFileSync("src/ui/css/30-overlays.css", "utf8");
  expect(overlays).toMatch(/@media \(max-width: 719\.98px\) and \(pointer: coarse\) \{\s*\.pui-dialog-body \{ flex: 1 1 auto; \}\s*\.pui-dialog-footer, \.pui-form-footer-dialog > \.pui-form-actions \{ flex-flow: column-reverse nowrap; align-items: stretch; \}/);
  expect(overlays).toContain(".pui-dialog-footer > *, .pui-form-footer-dialog > .pui-form-actions > * { width: 100%; }");
  // Затемнение панели и окна под другим окном выше прилипающих вкладок (1) и поля ответа (2)
  expect(readFileSync("src/ui/css/72-panels.css", "utf8")).toContain(".pui-sheet::after { position: absolute; inset: 0; z-index: 3;");
  expect(overlays).toContain(".pui-dialog::after { position: absolute; inset: 0; z-index: 3;");
  const panels = readFileSync("src/ui/css/72-panels.css", "utf8");
  expect(panels).toMatch(/@media \(min-width: 720px\) \{\s*\.pui-drawer \{ inset: 64px 0 auto; max-height: calc\(100dvh - 128px\); border-radius: var\(--pui-radius-s\); box-shadow: var\(--pui-shadow-md\);/);
  expect(panels).toMatch(/@media \(max-width: 719\.98px\) \{\s*:root\[data-pachca-controls\] \.pui-drawer \{ max-height: min\(85dvh, 640px, calc\(100dvh - var\(--pui-controls-bottom\)\)\); \}/);
  expect(panels).toContain(".pui-sheet-description { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow-wrap: anywhere; white-space: normal; }");
});
