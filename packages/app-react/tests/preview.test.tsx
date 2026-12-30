// Хуки поверх подменного window.pachca из `npx pachca-app preview`: тот же install(), что подключает /_pachca/sdk.js.
import { expect, test, vi } from "vitest";
import { Component, act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import type { FunctionRef, JobId, OptimisticStore } from "@pachca/app-sdk";
import { isFunctionError, useJob, useMutation, useQuery, type ReactJob, type ReactMutation } from "../src/index.ts";
import { ErrorScreen } from "../src/ui/ErrorScreen.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// Исходники SDK берутся динамически: так типы app-react не смешиваются с исходниками app-sdk (глобальный pachca объявлен в обоих)
type Event = { kind: string; [key: string]: unknown };
type Stand = { events: Event[]; shot: string | undefined; idle(): Promise<void> };
type Bridge = {
  install(preview: unknown, kinds: Record<string, string>, options?: { mode?: "serve" | "shots" }): Stand;
  setupTheme(win: Window): void;
};
type Samples = { pending: unknown; fail(code: string, message?: string, status?: number): unknown };
const bridge = (await import(/* @vite-ignore */ new URL("../../app-sdk/src/preview/bridge.ts", import.meta.url).pathname)) as Bridge;
const { pending, fail } = (await import(/* @vite-ignore */ new URL("../../app-sdk/src/preview/index.ts", import.meta.url).pathname)) as Samples;

type Row = { _id: number; text: string };
const rows: Row[] = [{ _id: 1, text: "Созвон" }];
const banner = vi.spyOn(console, "info").mockImplementation(() => {});
// Снимок, выбранный в просмотре на другом порту, и cookie без порта эту страницу не трогают: у неё общие ответы
document.cookie = "pachca-preview-shot-4179=empty; path=/";
document.cookie = "pachca-preview-shot=empty; path=/";
const stand = bridge.install(
  {
    shots: [{ path: "/", name: "empty", data: { notes: { list: [] } } }],
    data: {
      notes: {
        list: () => rows,
        get: ({ id }: { id: number }) => rows.find((r) => r._id === id) ?? null,
        slow: pending,
        limited: fail("platform_rate_limited", "Слишком много запросов", 429),
        add: ({ text }: { text: string }) => {
          rows.push({ _id: rows.length + 1, text });
          return rows.length;
        },
        touch: () => {},
        refuse: fail("bad_text", "Напишите текст"),
      },
      mail: { send: ({ to }: { to: string }) => ({ to }), wait: pending },
    },
  },
  {
    "notes.list": "query", "notes.get": "query", "notes.slow": "query", "notes.limited": "query", "notes.missing": "query",
    "notes.add": "mutation", "notes.touch": "mutation", "notes.refuse": "mutation", "mail.send": "job", "mail.wait": "job",
  }
);
expect(banner).toHaveBeenCalledWith("pachca preview: функции не выполняются, ответы из preview.ts");
banner.mockRestore();

const ref = <K extends "query" | "mutation" | "action" | "job", A, R>(name: string) => ({ _name: name }) as unknown as FunctionRef<K, A, R>;
const list = ref<"query", {}, Row[]>("notes.list");
const get = ref<"query", { id: number }, Row | null>("notes.get");
const slow = ref<"query", {}, Row[]>("notes.slow");
const limited = ref<"query", {}, Row[]>("notes.limited");
const missing = ref<"query", { month: string }, Row[]>("notes.missing");
const add = ref<"mutation", { text: string }, number>("notes.add");
const touch = ref<"mutation", {}, void>("notes.touch");
const refuse = ref<"mutation", {}, void>("notes.refuse");
const send = ref<"job", { to: string }, { to: string }>("mail.send");
const wait = ref<"job", {}, null>("mail.wait");

async function render(node: ReactNode) {
  const el = document.createElement("div");
  document.body.append(el);
  const root = createRoot(el);
  await act(async () => root.render(node));
  await settle();
  return { el, unmount: () => act(() => root.unmount()) };
}
const settle = () => act(() => stand.idle());

class Boundary extends Component<{ children: ReactNode }, { error?: unknown }> {
  state: { error?: unknown } = {};
  static getDerivedStateFromError(error: unknown) {
    return { error };
  }
  render() {
    return this.state.error ? <ErrorScreen error={this.state.error} /> : this.props.children;
  }
}

const texts = (v: ReturnType<typeof useQuery<typeof list>>) => v?.match((rows) => rows.map((r) => r.text).join(", "), (error) => <ErrorScreen error={error} />) ?? "грузится";

test("useQuery: значение, аргументы, pending остаётся загрузкой", async () => {
  function App() {
    return (
      <>
        <div>{texts(useQuery(list))}</div>
        <p>{useQuery(get, { id: 1 })?._unsafeUnwrap()?.text ?? "…"}</p>
        <div>{texts(useQuery(slow))}</div>
      </>
    );
  }
  const r = await render(<App />);
  expect([...r.el.querySelectorAll("div, p")].map((p) => p.textContent)).toEqual(["Созвон", "Созвон", "грузится"]);
  await r.unmount();
});

test("useQuery: fail(platform_rate_limited) даёт текст ErrorScreen, нет примера даёт «Нет примера…»", async () => {
  const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
  function Limited() {
    return <div>{texts(useQuery(limited))}</div>;
  }
  function Missing() {
    return <div>{texts(useQuery(missing, { month: "2026-12" }))}</div>;
  }
  const a = await render(<Boundary><Limited /></Boundary>);
  expect(a.el.textContent).toContain("Слишком часто. Повторите через несколько секунд");
  const b = await render(<Boundary><Missing /></Boundary>);
  expect(b.el.textContent).toContain("Нет примера для notes.missing в preview.ts");
  expect(stand.events).toContainEqual({ kind: "missing", name: "notes.missing", args: { month: "2026-12" } });
  await a.unmount();
  await b.unmount();
  quiet.mockRestore();
});

test("useMutation: пример добавляет строку и живой запрос обновляется; отказ это FunctionError", async () => {
  let addNote: ReactMutation<typeof add> | undefined;
  let refuseIt: ReactMutation<typeof refuse> | undefined;
  function App() {
    addNote = useMutation(add);
    refuseIt = useMutation(refuse);
    return <div>{texts(useQuery(list))}</div>;
  }
  const r = await render(<App />);
  await act(async () => void (await addNote!({ text: "Вода" })));
  expect(r.el.textContent).toBe("Созвон, Вода");
  const e = (await refuseIt!())._unsafeUnwrapErr();
  expect(isFunctionError(e)).toBe(true);
  expect(e).toMatchObject({ code: "bad_text", status: 400, message: "Напишите текст" });
  await r.unmount();
});

test("useMutation: оптимистичное значение видно сразу и уходит, когда пример данных не изменил", async () => {
  let run: ReactMutation<typeof touch> | undefined;
  const optimistic = (store: OptimisticStore) => store.setQuery(list, {}, [...(store.getQuery(list, {}) ?? []), { _id: -1, text: "Чай" }]);
  function App() {
    run = useMutation(touch).withOptimisticUpdate(optimistic);
    return <div>{texts(useQuery(list))}</div>;
  }
  const r = await render(<App />);
  const before = r.el.textContent;
  let done: ReturnType<ReactMutation<typeof touch>> | undefined;
  act(() => {
    done = run!();
  });
  expect(r.el.textContent).toBe(`${before}, Чай`);
  await act(async () => void (await done));
  expect(r.el.textContent).toBe(before);
  await r.unmount();
});

test("useJob: success с результатом, running и отмена", async () => {
  let sent: ReactJob<typeof send> | undefined;
  let waiting: ReactJob<typeof wait> | undefined;
  function App() {
    sent = useJob(send, { key: null });
    waiting = useJob(wait, { key: null });
    return null;
  }
  const r = await render(<App />);
  await act(async () => void (await sent!.start({ to: "a@b" })));
  await settle();
  expect(sent).toMatchObject({ state: "success", result: { to: "a@b" }, isRunning: false });
  let id: JobId<null> | undefined;
  await act(async () => void (id = (await waiting!.start())._unsafeUnwrap()));
  await settle();
  expect(id).toBeTypeOf("number");
  expect(waiting).toMatchObject({ state: "running", isRunning: true });
  let canceled = false;
  await act(async () => void (canceled = (await waiting!.cancel())._unsafeUnwrap()));
  await settle();
  expect(canceled).toBe(true);
  expect(waiting).toMatchObject({ state: "canceled", isRunning: false });
  await r.unmount();
});

test("тема: data-pachca-theme и color-scheme есть сразу, ?theme= важнее системы, система меняет тему на лету", () => {
  const html = document.documentElement;
  const meta = () => document.querySelector('meta[name="color-scheme"]')?.getAttribute("content");
  expect(html.getAttribute("data-pachca-theme")).toMatch(/^(light|dark)$/);
  expect(meta()).toBe(html.getAttribute("data-pachca-theme"));

  let onChange: ((e: { matches: boolean }) => void) | undefined;
  const media = vi.spyOn(window, "matchMedia").mockImplementation(
    (query: string) => ({ matches: true, media: query, addEventListener: (_: string, fn: (e: { matches: boolean }) => void) => void (onChange = fn) }) as never
  );
  history.replaceState(null, "", "/?theme=light");
  bridge.setupTheme(window);
  expect([html.getAttribute("data-pachca-theme"), meta()]).toEqual(["light", "light"]);
  expect(onChange).toBeUndefined();
  history.replaceState(null, "", "/");
  bridge.setupTheme(window);
  expect([html.getAttribute("data-pachca-theme"), meta()]).toEqual(["dark", "dark"]);
  onChange!({ matches: false });
  expect([html.getAttribute("data-pachca-theme"), meta()]).toEqual(["light", "light"]);
  media.mockRestore();
});

test("ссылки: чужой адрес по нажатию сотрудника отменяется и записывается, своё новое окно тоже", () => {
  const click = (a: HTMLAnchorElement, trusted: boolean) => {
    const e = new MouseEvent("click", { bubbles: true, cancelable: true });
    Object.defineProperty(e, "isTrusted", { value: trusted });
    a.dispatchEvent(e);
    return e.defaultPrevented;
  };
  const link = Object.assign(document.createElement("a"), { href: "https://example.com/doc" });
  const popup = Object.assign(document.createElement("a"), { href: "/report", target: "_blank" });
  document.body.append(link, popup);
  expect(click(link, true)).toBe(true);
  expect(stand.events).toContainEqual({ kind: "link", href: "https://example.com/doc" });
  expect(click(popup, true)).toBe(true);
  expect(stand.events.some((e) => e.kind === "popup" && String(e.href).endsWith("/report"))).toBe(true);
  expect(window.open("https://example.com")).toBeNull();
  link.remove();
  popup.remove();
});

test("ссылки в SVG: нажатие на фигуру внутри <a> не падает, чужой адрес отменяется, своё новое окно тоже", () => {
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  const bar = (href: string, target?: string) => {
    const a = document.createElementNS(NS, "a");
    a.setAttribute("href", href);
    if (target) a.setAttribute("target", target);
    const rect = document.createElementNS(NS, "rect");
    a.append(rect);
    svg.append(a);
    return rect;
  };
  const chart = bar("https://example.com/chart");
  const report = bar("/report-svg", "_blank");
  document.body.append(svg);
  const errors: unknown[] = [];
  const onError = (e: ErrorEvent) => errors.push(e.error ?? e.message);
  window.addEventListener("error", onError);
  const click = (el: Element) => {
    const e = new MouseEvent("click", { bubbles: true, cancelable: true });
    Object.defineProperty(e, "isTrusted", { value: true });
    el.dispatchEvent(e);
    return e.defaultPrevented;
  };
  expect(click(chart)).toBe(true);
  expect(stand.events).toContainEqual({ kind: "link", href: "https://example.com/chart" });
  expect(click(report)).toBe(true);
  expect(stand.events.some((e) => e.kind === "popup" && String(e.href).endsWith("/report-svg"))).toBe(true);
  window.removeEventListener("error", onError);
  expect(errors).toEqual([]);
  svg.remove();
});

test("снимок из cookie другого порта или без порта не применяется", () => {
  expect(stand.shot).toBeUndefined();
});
