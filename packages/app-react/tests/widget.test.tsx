import assert from "node:assert/strict";
import { afterEach, beforeEach, test, vi } from "vitest";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { ok, err, type FunctionRef, type Pachca } from "@pachca/app-sdk";
import type { WidgetResult } from "@pachca/app-sdk/server";
import samples from "@pachca/app-sdk/contract/widget.json" with { type: "json" };
import { useWidget, type WidgetView } from "../src/index.ts";
import { Widget } from "../src/ui/Widget.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const card = { _name: "polls.card", _kind: "widget" } as unknown as FunctionRef<"widget", { id: number }, WidgetResult>;

let calls: { name: string; args: unknown }[] = [];
let answer: (name: string, args: never) => unknown = () => null;
let roots: Root[] = [];
let errors: unknown[][] = [];

beforeEach(() => {
  calls = [];
  errors = [];
  vi.spyOn(console, "error").mockImplementation((...args) => void errors.push(args));
  (globalThis as { pachca?: unknown }).pachca = {
    action: async (ref: { _name: string }, args: never) => {
      calls.push({ name: ref._name, args });
      try {
        return ok(await answer(ref._name, args));
      } catch (e) {
        return err({ code: "refused", message: (e as Error).message });
      }
    },
  } as unknown as Pachca;
});
afterEach(async () => {
  for (const root of roots) await act(async () => root.unmount());
  roots = [];
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 10)));
const deferred = <T,>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => (resolve = done));
  return { promise, resolve };
};

async function render(node: ReactNode) {
  const el = document.createElement("div");
  document.body.append(el);
  const root = createRoot(el);
  roots.push(root);
  await act(async () => root.render(node));
  await settle();
  return { el, show: (next: ReactNode) => act(async () => root.render(next)) };
}

const button = (el: Element, text: string) => {
  const found = [...el.querySelectorAll("button")].find((b) => b.textContent?.includes(text));
  assert.ok(found, `нет кнопки ${text}`);
  return found;
};
const press = async (el: Element, text: string) => {
  await act(async () => button(el, text).click());
  await settle();
};

const text = (value: string): WidgetResult => ({ blocks: [{ type: "text", text: value }] });
let view: WidgetView;
function Probe({ id }: { id: number }) {
  view = useWidget(card, { id });
  const first = view.data?.blocks[0];
  return <p>{view.error ? `ошибка ${view.error.message}` : first?.type === "text" ? first.text : "пусто"}</p>;
}

test("useWidget: блоки, нажатие с выбором и запрос заново", async () => {
  let n = 0;
  answer = (name) => (name === "polls.card" ? text(`ответ ${++n}`) : null);
  const { el } = await render(<Probe id={1} />);
  assert.equal(el.textContent, "ответ 1");
  await act(() => view.press({ fn: "polls.vote", args: { id: 1 } }, { value: 5 }));
  assert.equal(el.textContent, "ответ 2");
  assert.deepEqual(calls[1], { name: "polls.vote", args: { id: 1, value: 5 } });
});

test("useWidget: при отзыве доступа ошибка заменяет прежние блоки до успешного обновления", async () => {
  answer = () => text("было");
  const { el } = await render(<Probe id={1} />);
  assert.equal(el.textContent, "было");
  answer = () => {
    throw new Error("нет доступа");
  };
  await act(() => view.refresh());
  assert.equal(view.data, undefined);
  assert.equal(el.textContent, "ошибка нет доступа");
  assert.equal((await view.press({ fn: "polls.vote" }))._unsafeUnwrapErr().message, "нет доступа");
  answer = () => text("новое");
  await act(() => view.refresh());
  assert.equal(view.error, undefined);
  assert.equal(el.textContent, "новое");
});

test("useWidget: первый отказ это ошибка", async () => {
  answer = () => {
    throw new Error("нет доступа");
  };
  assert.equal((await render(<Probe id={1} />)).el.textContent, "ошибка нет доступа");
});

test("useWidget: при смене аргументов прежний ответ не показывается и не перебивает новый", async () => {
  const slow = deferred<WidgetResult>();
  answer = (_, args: { id: number }) => (args.id === 1 ? slow.promise : text("второй"));
  const { el, show } = await render(<Probe id={1} />);
  await show(<Probe id={2} />);
  await settle();
  assert.equal(el.textContent, "второй");
  slow.resolve(text("первый"));
  await settle();
  assert.equal(el.textContent, "второй");
});

test("Widget: рисует каждый образец контракта без предупреждений React", async () => {
  for (const sample of samples.ok) {
    answer = () => sample.result;
    const { el } = await render(<Widget fn={card} args={{ id: 1 }} />);
    assert.ok(el.firstElementChild, sample.name);
  }
  assert.deepEqual(errors, []);
});

test("Widget: имя сотрудника даёт person, без него виден номер", async () => {
  answer = (): WidgetResult => ({ blocks: [{ type: "person", userId: 7 }, { type: "person", userId: "8" }] });
  const { el } = await render(<Widget fn={card} args={{ id: 1 }} person={(id) => (id === "7" ? { name: "Анна Смирнова" } : undefined)} />);
  assert.match(el.textContent!, /Анна Смирнова/);
  assert.match(el.textContent!, /Сотрудник 8/);
});

test("Widget: кнопка вызывает функцию и заблокирована, пока та работает", async () => {
  const slow = deferred<null>();
  answer = (name) =>
    name === "polls.card" ? { blocks: [{ type: "button", text: "Закрыть", action: { fn: "polls.close", args: { id: 1 } } }] } : slow.promise;
  const { el } = await render(<Widget fn={card} args={{ id: 1 }} />);
  await press(el, "Закрыть");
  const blocked = (b: HTMLButtonElement) => b.disabled || b.getAttribute("aria-disabled") === "true";
  assert.ok(blocked(button(el, "Закрыть")));
  slow.resolve(null);
  await settle();
  assert.ok(!blocked(button(el, "Закрыть")));
  assert.deepEqual(calls.map((c) => c.name), ["polls.card", "polls.close", "polls.card"]);
});

test("Widget: кнопка с path открывает экран, а отказ показывает error кнопки", async () => {
  const opened: string[] = [];
  answer = (name) => {
    if (name === "polls.close") throw new Error("внутренняя");
    return { blocks: [{ type: "button", text: "Открыть", path: "/polls/1" }, { type: "button", text: "Закрыть", action: { fn: "polls.close" }, error: "Не закрылось" }] };
  };
  const { el } = await render(<Widget fn={card} args={{ id: 1 }} onOpen={(path) => opened.push(path)} />);
  await press(el, "Открыть");
  assert.deepEqual(opened, ["/polls/1"]);
  await press(el, "Закрыть");
  assert.match(document.body.textContent!, /Не закрылось/);
});

test("Widget: шаги переводят момент в местное время с переходом через полночь и сохраняют календарный день", async () => {
  vi.stubEnv("TZ", "Europe/Moscow");
  vi.setSystemTime(new Date("2026-12-01T12:00:00Z"));
  try {
    const dates = ["2026-12-17T23:30:00.000Z", "2026-12-17T18:30:00-05:00", "2026-12-17T23:30", "0999-12-17", "0004-02-29T10:30"];
    answer = (): WidgetResult => ({
      blocks: [{ type: "steps", ariaLabel: "Шаги", items: dates.map((date) => ({ title: date, state: "done", date })) }],
    });
    const { el } = await render(<Widget fn={card} args={{ id: 1 }} />);
    assert.deepEqual(Array.from(el.querySelectorAll(".pui-steps-date"), (node) => node.textContent), [
      "18 декабря в 02:30",
      "18 декабря в 02:30",
      "17 декабря в 23:30",
      "17 декабря 999 г.",
      "29 февраля 4 г. в 10:30",
    ]);
  } finally {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  }
});
