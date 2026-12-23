import assert from "node:assert/strict";
import { expect, test } from "vitest";
import { Component, StrictMode, act, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import type { FunctionRef, JobId, JobStatus, OptimisticStore, Pachca } from "@pachca/app-sdk";
import type { PaginationOptions, PaginationResult } from "@pachca/app-sdk/server";
import errors from "@pachca/app-sdk/contract/errors.json" with { type: "json" };
import jobs from "@pachca/app-sdk/contract/jobs.json" with { type: "json" };
import { useAction, useConnector, useJob, useJobStatus, useMutation, usePachca, usePaginatedQuery, useQuery, type PaginatedQueryView } from "../src/index.ts";
import { List } from "../src/ui/List.tsx";
import { ListItem } from "../src/ui/ListItem.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

class FakeError extends Error {
  readonly name = "FunctionError" as const;
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message);
  }
}

type Sub = { name: string; args: unknown; onData: (v: unknown) => void; onError?: (e: FakeError) => void; closed: boolean };

function fake() {
  const subs: Sub[] = [];
  const calls: { kind: string; name: string; args: unknown; optimistic: boolean }[] = [];
  const answers = new Map<string, (args: any) => unknown>();
  const answer = (name: string, args: unknown) => {
    const fn = answers.get(name);
    return fn ? Promise.resolve().then(() => fn(args)) : Promise.resolve(null);
  };
  const p: Pachca = {
    files: {} as Pachca["files"],
    download: (async () => "downloaded") as Pachca["download"],
    query: (ref, args) => answer(ref._name, args) as never,
    mutation: ((ref: FunctionRef<any, any, any>, args: unknown, o?: { optimisticUpdate?: unknown }) => {
      calls.push({ kind: "mutation", name: ref._name, args, optimistic: !!o?.optimisticUpdate });
      return answer(ref._name, args);
    }) as Pachca["mutation"],
    action: (ref, args) => {
      calls.push({ kind: "action", name: ref._name, args, optimistic: false });
      return answer(ref._name, args) as never;
    },
    subscribe: (ref, args, onData, h) => {
      const s: Sub = { name: ref._name, args, onData: onData as never, onError: h?.onError as never, closed: false };
      subs.push(s);
      return () => void (s.closed = true);
    },
    FunctionError: FakeError as never,
    connectors: {} as Pachca["connectors"],
  };
  (globalThis as { pachca?: Pachca }).pachca = p;
  const open = (name: string) => subs.filter((s) => s.name === name && !s.closed);
  return { subs, calls, answers, open };
}

const ref = <K extends "query" | "mutation" | "action" | "job", A, R>(kind: K, name: string) =>
  ({ _name: name, _kind: kind }) as unknown as FunctionRef<K, A, R>;

const list = ref<"query", { owner?: string }, string[]>("query", "notes.list");
const get = ref<"query", { id: number }, string>("query", "notes.get");
const add = ref<"mutation", { text: string }, number>("mutation", "notes.add");
const search = ref<"action", { q: string }, string[]>("action", "notes.search");
const send = ref<"job", { to: string }, { id: string }>("job", "mail.send");

async function render(node: ReactNode) {
  const el = document.createElement("div");
  document.body.append(el);
  const root = createRoot(el);
  await act(async () => root.render(node));
  return { el, unmount: () => act(() => root.unmount()) };
}

class Boundary extends Component<{ children: ReactNode }, { error?: Error }> {
  state: { error?: Error } = {};
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    return this.state.error ? <p>ошибка {(this.state.error as FakeError).code}</p> : this.props.children;
  }
}

test("useQuery: undefined пока грузится, дальше живое значение", async () => {
  const f = fake();
  const seen: (string[] | undefined)[] = [];
  function App() {
    const rows = useQuery(list);
    seen.push(rows);
    return <p>{rows === undefined ? "грузится" : rows.join(",")}</p>;
  }
  const r = await render(<App />);
  assert.equal(r.el.textContent, "грузится");
  assert.equal(f.open("notes.list").length, 1);
  assert.deepEqual(f.open("notes.list")[0]!.args, {});
  await act(async () => f.open("notes.list")[0]!.onData(["a"]));
  assert.equal(r.el.textContent, "a");
  await act(async () => f.open("notes.list")[0]!.onData(["a", "b"]));
  assert.equal(r.el.textContent, "a,b");
  await r.unmount();
  assert.equal(f.open("notes.list").length, 0, "отписка при размонтировании");
});

test("useQuery: новый литерал тех же аргументов не пересоздаёт подписку, новые аргументы пересоздают", async () => {
  const f = fake();
  let setId: (n: number) => void = () => {};
  let tick: () => void = () => {};
  function App() {
    const [id, set] = useState(1);
    const [, force] = useState(0);
    setId = set;
    tick = () => force((n) => n + 1);
    const v = useQuery(get, { id });
    return <p>{v ?? "…"}</p>;
  }
  const r = await render(<App />);
  await act(async () => f.open("notes.get")[0]!.onData("первая"));
  await act(async () => tick());
  assert.equal(f.subs.length, 1);
  await act(async () => setId(2));
  assert.equal(r.el.textContent, "…", "значение старых аргументов не показывается для новых");
  assert.equal(f.subs.length, 2);
  assert.equal(f.subs[0]!.closed, true);
  assert.deepEqual(f.open("notes.get")[0]!.args, { id: 2 });
  await r.unmount();
});

test("useQuery: skip не подписывается", async () => {
  const f = fake();
  function App() {
    const v = useQuery(get, "skip");
    return <p>{v === undefined ? "нет" : v}</p>;
  }
  const r = await render(<App />);
  assert.equal(f.subs.length, 0);
  assert.equal(r.el.textContent, "нет");
  await r.unmount();
});

test("useQuery: ошибка запроса уходит в Error Boundary", async () => {
  const f = fake();
  function App() {
    const v = useQuery(list, {});
    return <p>{String(v)}</p>;
  }
  const orig = console.error;
  console.error = () => {};
  try {
    const r = await render(
      <Boundary>
        <App />
      </Boundary>
    );
    await act(async () => f.open("notes.list")[0]!.onError!(new FakeError(403, "forbidden", "нельзя")));
    assert.equal(r.el.textContent, "ошибка forbidden");
    await r.unmount();
  } finally {
    console.error = orig;
  }
});

const paged = ref<"query", { owner: string; paginationOpts: PaginationOptions }, PaginationResult<string>>("query", "notes.page");

/** Список на сервере: строки по алфавиту, курсор это последняя строка страницы. */
function pagedServer(...rows: string[]) {
  const f = fake();
  const { subscribe } = (globalThis as unknown as { pachca: Pachca }).pachca;
  // fits: сколько строк помещается в закреплённую страницу, over: что придёт, если их больше, peak: больше всего запросов сразу
  const limits = { fits: Infinity, over: "cut" as "cut" | "error", peak: 0 };
  (globalThis as unknown as { pachca: { subscribe: unknown } }).pachca.subscribe = (...args: Parameters<typeof subscribe>) => {
    const close = subscribe(...args);
    limits.peak = Math.max(limits.peak, open().length);
    return close;
  };
  const view = {} as { current: PaginatedQueryView<string> };
  function App({ owner = "a" }: { owner?: string | null }) {
    view.current = usePaginatedQuery(paged, owner === null ? "skip" : { owner }, { initialNumItems: 2 });
    return <p>{view.current.results?.join(",") ?? "…"}</p>;
  }
  const opts = (s: Sub) => (s.args as { paginationOpts: PaginationOptions }).paginationOpts;
  const pageOf = ({ numItems, cursor, endCursor }: PaginationOptions): PaginationResult<string> => {
    const rest = [...rows].sort().filter((r) => cursor === null || r > cursor);
    if (endCursor !== undefined) {
      const whole = rest.filter((r) => r <= endCursor);
      if (whole.length <= Math.max(numItems, limits.fits)) return { page: whole, isDone: false, continueCursor: endCursor };
      if (limits.over === "error") throw new FakeError(errors.function.invalid_result, "invalid_result", "notes.page: результат больше 1 МБ, верните меньше данных");
      const half = whole.slice(0, Math.ceil(whole.length / 2));
      return { page: half, isDone: false, continueCursor: half.at(-1)! };
    }
    const page = rest.slice(0, numItems);
    return { page, isDone: rest.length <= numItems, continueCursor: page.at(-1) ?? cursor ?? "" };
  };
  const open = () => f.open("notes.page");
  const reply = (s: Sub) => {
    try {
      s.onData(pageOf(opts(s)));
    } catch (e) {
      s.onError!(e as FakeError);
    }
  };
  /** Ответ страницам, которые подошли под условие, и тем, что открылись вслед за ним. */
  const answer = (only: (o: PaginationOptions) => boolean = () => true) =>
    act(async () => {
      for (let known = -1; known !== f.subs.length; ) {
        known = f.subs.length;
        for (const s of open()) if (!s.closed && only(opts(s))) reply(s);
      }
    });
  /** Просит страницу, `done` это промис от `loadMore`. */
  const more = async (n?: number) => {
    let done!: Promise<void>;
    await act(async () => void (done = view.current.loadMore(n)));
    return { done };
  };
  return { f, App, view, rows, limits, open, opts, answer, more, plan: () => open().map(opts) };
}

test("usePaginatedQuery: страницы копятся, показанные живые, обновляется только страница с записью", async () => {
  const s = pagedServer("b", "d", "f", "h", "j");
  const r = await render(<s.App />);
  assert.deepEqual([r.el.textContent, s.view.current.hasMore], ["…", false]);
  assert.deepEqual(s.open().map((x) => x.args), [{ owner: "a", paginationOpts: { numItems: 2, cursor: null } }]);
  await s.answer();
  assert.deepEqual([r.el.textContent, s.view.current.hasMore], ["b,d", true]);

  let shown = false;
  await act(async () => void s.view.current.loadMore().then(() => (shown = true)));
  assert.deepEqual([r.el.textContent, s.view.current.hasMore], ["b,d", true]);
  // между первой страницей и второй появилась строка: первая закреплена до «d» и покажет её, вторая начинается после «d»
  s.rows.push("c");
  await s.answer((o) => o.cursor !== null);
  assert.deepEqual([r.el.textContent, shown], ["b,d", false], "новая страница ждёт закреплённую");
  await s.answer((o) => o.endCursor !== undefined);
  assert.deepEqual([r.el.textContent, shown], ["b,c,d,f,h", true]);
  assert.deepEqual(s.plan(), [{ numItems: 2, cursor: null, endCursor: "d" }, { numItems: 2, cursor: "d" }]);

  s.rows.splice(s.rows.indexOf("b"), 1);
  await s.answer((o) => o.cursor === null);
  assert.equal(r.el.textContent, "c,d,f,h");

  const size = s.f.subs.length;
  const last = await s.more(10);
  await s.answer();
  await last.done;
  assert.deepEqual([r.el.textContent, s.view.current.hasMore], ["c,d,f,h,j", false]);
  assert.equal(s.f.subs.length, size + 2, "первая страница не перечитывается");
  assert.equal(s.plan().at(-1)!.numItems, 10);
  await (await s.more()).done;
  assert.equal(s.f.subs.length, size + 2, "дальше грузить нечего");

  // после последней появились ещё: список снова продолжается
  s.rows.push(..."klmnopqrst");
  await s.answer();
  assert.equal(s.view.current.hasMore, true);
  await r.unmount();
  assert.equal(s.open().length, 0);
});

test("usePaginatedQuery: пока страница грузится, второй раз не просит, отказ оставляет строки, повтор грузит", async () => {
  const s = pagedServer("a", "b", "c");
  const r = await render(<s.App />);
  await s.answer();
  let first!: Promise<void>;
  let second!: Promise<void>;
  await act(async () => {
    first = s.view.current.loadMore();
    second = s.view.current.loadMore();
  });
  assert.equal(first, second);
  assert.equal(s.open().length, 3);
  const refused = assert.rejects(first, (e: FakeError) => e.code === "rate_limited");
  await act(async () => s.open().at(-1)!.onError!(new FakeError(429, "rate_limited", "часто")));
  await refused;
  assert.deepEqual([r.el.textContent, s.view.current.hasMore], ["a,b", true]);
  assert.deepEqual(s.plan(), [{ numItems: 2, cursor: null }]);
  const again = await s.more();
  await s.answer();
  await again.done;
  assert.equal(r.el.textContent, "a,b,c");
  await r.unmount();
});

test("usePaginatedQuery: курсор от прежнего списка начинает список заново", async () => {
  const s = pagedServer("a", "b", "c");
  const r = await render(<s.App />);
  await s.answer();
  await s.more();
  await s.answer();
  assert.equal(r.el.textContent, "a,b,c");
  await act(async () => s.open().at(-1)!.onError!(new FakeError(errors.db.bad_cursor, "bad_cursor", "Продолжение списка устарело")));
  assert.deepEqual([r.el.textContent, s.view.current.hasMore], ["…", false]);
  assert.deepEqual(s.plan(), [{ numItems: 2, cursor: null }]);
  await s.answer();
  assert.equal(r.el.textContent, "a,b");
  await r.unmount();
});

test("usePaginatedQuery: новые аргументы, skip и размонтирование закрывают прежние страницы", async () => {
  const s = pagedServer("a", "b", "c");
  let setOwner: (o: string | null) => void = () => {};
  function Screen() {
    const [owner, set] = useState<string | null>("a");
    setOwner = set;
    return <s.App owner={owner} />;
  }
  const r = await render(
    <StrictMode>
      <Screen />
    </StrictMode>
  );
  assert.equal(s.open().length, 1);
  await s.answer();
  const pending = await s.more();
  await act(async () => setOwner("b"));
  await pending.done; // просьба к прежнему списку не висит
  assert.equal(r.el.textContent, "…", "строки прежних аргументов не показываются для новых");
  assert.deepEqual(s.open().map((x) => x.args), [{ owner: "b", paginationOpts: { numItems: 2, cursor: null } }]);
  await s.answer();
  assert.equal(r.el.textContent, "a,b");
  await act(async () => setOwner(null));
  assert.deepEqual([s.open().length, r.el.textContent, s.view.current.hasMore], [0, "…", false]);
  await (await s.more()).done;
  assert.equal(s.open().length, 0);
  await r.unmount();
});

test("usePaginatedQuery: ошибка первой страницы уходит в Error Boundary", async () => {
  const s = pagedServer("a");
  const orig = console.error;
  console.error = () => {};
  try {
    const r = await render(
      <Boundary>
        <s.App />
      </Boundary>
    );
    await act(async () => s.open()[0]!.onError!(new FakeError(403, "forbidden", "нельзя")));
    assert.equal(r.el.textContent, "ошибка forbidden");
    assert.equal(s.open().length, 0);
    await r.unmount();
  } finally {
    console.error = orig;
  }
});

test("usePaginatedQuery: ответ, который уже известен, приходит прямо в подписке", async () => {
  const s = pagedServer("a", "b", "c", "d", "e");
  const { subscribe } = (globalThis as unknown as { pachca: Pachca }).pachca;
  (globalThis as unknown as { pachca: { subscribe: unknown } }).pachca.subscribe = (...args: Parameters<typeof subscribe>) => {
    const close = subscribe(...args);
    const cursor = (args[1] as { paginationOpts: PaginationOptions }).paginationOpts.cursor;
    args[2]((cursor === null ? { page: ["a", "b"], isDone: false, continueCursor: "b" } : { page: ["c"], isDone: true, continueCursor: "c" }) as never);
    return close;
  };
  const r = await render(<s.App />);
  assert.equal(r.el.textContent, "a,b");
  await (await s.more()).done;
  assert.deepEqual([r.el.textContent, s.view.current.hasMore, s.open().length], ["a,b,c", false, 2]);
  await r.unmount();
});

test("usePaginatedQuery: в длинном списке соседние страницы объединяются, строки на месте", async () => {
  const s = pagedServer(...Array.from({ length: 90 }, (_, i) => String(i).padStart(3, "0")));
  const r = await render(<s.App />);
  await s.answer();
  for (let n = 4; n <= 80; n += 2) {
    await s.more();
    await s.answer();
    assert.equal(r.el.textContent, s.rows.slice(0, n).join(","));
    const plan = s.plan().sort((a, b) => (a.cursor ?? "").localeCompare(b.cursor ?? ""));
    plan.forEach((o, i) => assert.equal(o.endCursor, plan[i + 1]?.cursor ?? undefined, "страницы идут встык"));
  }
  assert.ok(s.limits.peak <= 16, `запросов сразу ${s.limits.peak}`);
  await r.unmount();
});

for (const over of ["cut", "error"] as const) {
  test(`usePaginatedQuery: соседние страницы вместе не помещаются (${over}), список грузится дальше без объединения`, async () => {
    const s = pagedServer(...Array.from({ length: 50 }, (_, i) => String(i).padStart(3, "0")));
    Object.assign(s.limits, { fits: 3, over });
    const r = await render(<s.App />);
    await s.answer();
    for (let n = 4; n <= 50; n += 2) {
      const { done } = await s.more();
      await s.answer();
      await done;
      assert.equal(r.el.textContent, s.rows.slice(0, n).join(","));
    }
    assert.equal(s.open().length, 25);
    const size = s.f.subs.length;
    await s.answer();
    assert.equal(s.f.subs.length, size, "неудачное объединение не повторяется");
    await r.unmount();
  });
}

test("usePaginatedQuery: страницу, которая разрослась, заменяют две, а до них на экране прежняя", async () => {
  const s = pagedServer("b", "d", "f", "h", "j");
  s.limits.fits = 4;
  const r = await render(<s.App />);
  await s.answer();
  await s.more();
  await s.answer();
  assert.equal(r.el.textContent, "b,d,f,h");
  s.rows.push("a", "aa", "c", "cc");
  const first = (o: PaginationOptions) => o.cursor === null && o.endCursor === "d";
  await s.answer(first);
  assert.equal(r.el.textContent, "b,d,f,h", "начало страницы вместо неё не показывается");
  assert.equal(s.open().length, 4);
  await s.answer((o) => !first(o));
  assert.equal(r.el.textContent, "a,aa,b,c,cc,d,f,h");
  assert.deepEqual(
    s.plan().map((o) => [o.cursor, o.endCursor]).sort(),
    [[null, "b"], ["b", "d"], ["d", undefined]].sort()
  );
  await r.unmount();
});

test("usePaginatedQuery: строка перешла на соседнюю страницу, а прежняя ещё не обновилась, строка на экране одна", async () => {
  const f = fake();
  const rows = ref<"query", { paginationOpts: PaginationOptions }, PaginationResult<{ _id: number }>>("query", "notes.rows");
  let view!: PaginatedQueryView<{ _id: number }>;
  function App() {
    view = usePaginatedQuery(rows, {}, { initialNumItems: 2 });
    return <p>{view.results?.map((row) => row._id).join(",")}</p>;
  }
  const page = (isDone: boolean, continueCursor: string, ...ids: number[]) => ({ page: ids.map((_id) => ({ _id })), isDone, continueCursor });
  const r = await render(<App />);
  await act(async () => f.open("notes.rows")[0]!.onData(page(false, "2", 1, 2)));
  await act(async () => void view.loadMore());
  await act(async () => {
    const [, pinned, last] = f.open("notes.rows");
    pinned!.onData(page(false, "2", 1, 2));
    last!.onData(page(true, "3", 3));
  });
  assert.equal(r.el.textContent, "1,2,3");
  const [first, last] = f.open("notes.rows");
  await act(async () => last!.onData(page(true, "3", 2, 3)));
  assert.equal(r.el.textContent, "1,2,3");
  await act(async () => first!.onData(page(false, "2", 1)));
  assert.equal(r.el.textContent, "1,2,3");
  await r.unmount();
});

test("usePaginatedQuery с List: «Показать ещё» ждёт страницу и пропадает в конце", async () => {
  const s = pagedServer("a", "b", "c");
  function Screen() {
    const notes = usePaginatedQuery(paged, { owner: "a" }, { initialNumItems: 2 });
    return (
      <List ariaLabel="Заметки" hasMore={notes.hasMore} onLoadMore={notes.loadMore} more="button">
        {notes.results?.map((text) => <ListItem key={text} title={text} />)}
      </List>
    );
  }
  const r = await render(<Screen />);
  assert.equal(r.el.querySelectorAll(".pui-more-button").length, 0);
  await s.answer();
  const button = () => r.el.querySelector<HTMLButtonElement>(".pui-more-button");
  await act(async () => button()!.click());
  assert.equal(button()!.disabled, true);
  await s.answer();
  assert.equal(button(), null);
  assert.ok(r.el.textContent!.includes("c"));
  await r.unmount();
});

test("useMutation: вызов, стабильная функция и оптимистичное обновление", async () => {
  const f = fake();
  f.answers.set("notes.add", () => 7);
  const fns: unknown[] = [];
  let call: (text: string) => Promise<number> = async () => 0;
  let callOptimistic: (text: string) => Promise<number> = async () => 0;
  let rerender: () => void = () => {};
  function App() {
    const [, force] = useState(0);
    rerender = () => force((n) => n + 1);
    const m = useMutation(add);
    fns.push(m);
    call = (text) => m({ text });
    const opt = m.withOptimisticUpdate((store: OptimisticStore, a) => {
      store.setQuery(list, {}, [...(store.getQuery(list, {}) ?? []), a.text]);
    });
    callOptimistic = (text) => opt({ text });
    return null;
  }
  const r = await render(<App />);
  assert.equal(await call("x"), 7);
  assert.equal(await callOptimistic("y"), 7);
  assert.deepEqual(f.calls, [
    { kind: "mutation", name: "notes.add", args: { text: "x" }, optimistic: false },
    { kind: "mutation", name: "notes.add", args: { text: "y" }, optimistic: true },
  ]);
  await act(async () => rerender());
  assert.equal(fns[0], fns[fns.length - 1], "та же функция между рендерами");
  await r.unmount();
});

test("useMutation: отказ сервера отклоняет промис FunctionError", async () => {
  const f = fake();
  f.answers.set("notes.add", () => {
    throw new FakeError(409, "taken", "занято");
  });
  let call: () => Promise<number> = async () => 0;
  function App() {
    const m = useMutation(add);
    call = () => m({ text: "x" });
    return null;
  }
  const r = await render(<App />);
  await assert.rejects(call(), (e: FakeError) => e.code === "taken");
  await r.unmount();
});

test("useAction: вызывает действие с аргументами", async () => {
  const f = fake();
  f.answers.set("notes.search", (a: { q: string }) => [a.q]);
  let call: () => Promise<string[]> = async () => [];
  function App() {
    const s = useAction(search);
    call = () => s({ q: "кот" });
    return null;
  }
  const r = await render(<App />);
  assert.deepEqual(await call(), ["кот"]);
  assert.equal(f.calls[0]!.kind, "action");
  await r.unmount();
});

test("useJob: start ставит задание, статус живой, результат и отмена", async () => {
  const f = fake();
  f.answers.set("mail.send", () => 42);
  f.answers.set("_jobs.cancel", (a: { id: number }) => a.id === 42);
  let job!: ReturnType<typeof useJob<typeof send>>;
  function App() {
    job = useJob(send);
    return <p>{job.state ?? "нет"}</p>;
  }
  const r = await render(<App />);
  assert.equal(job.state, undefined);
  assert.equal(job.isRunning, false);

  let started: Promise<JobId<{ id: string }> | undefined> = Promise.resolve(undefined);
  await act(async () => {
    started = job.start({ to: "a@b" });
  });
  assert.equal(await started, 42);
  assert.deepEqual(f.calls[0], { kind: "mutation", name: "mail.send", args: { to: "a@b" }, optimistic: false });
  assert.equal(job.id, 42);
  assert.equal(job.state, "pending", "до первого статуса задание ждёт");
  assert.equal(job.isRunning, true);
  const sub = f.open("_jobs.get")[0]!;
  assert.deepEqual(sub.args, { id: 42 });

  const st = (s: Partial<JobStatus<{ id: string }>>): JobStatus<{ id: string }> => ({ state: "pending", result: null, error: null, runAt: 1, finishedAt: null, ...s });
  await act(async () => sub.onData(st({ state: "running" })));
  assert.equal(r.el.textContent, "running");
  assert.equal(await job.cancel(), true);
  assert.equal(f.calls[1]!.name, "_jobs.cancel");
  assert.deepEqual(f.calls[1]!.args, { id: 42 });

  await act(async () => sub.onData(st({ state: "success", result: { id: "m1" }, finishedAt: 2 })));
  assert.equal(job.state, "success");
  assert.equal(job.isRunning, false);
  assert.deepEqual(job.result, { id: "m1" });
  assert.equal(job.error, undefined);

  await act(async () => job.reset());
  assert.equal(job.state, undefined);
  assert.equal(job.id, undefined);
  assert.equal(f.open("_jobs.get").length, 0, "после reset статус не слушается");
  await r.unmount();
});

test("useJob: ошибка задания и отказ запуска попадают в error, промис start не отклоняется", async () => {
  const f = fake();
  let n = 0;
  f.answers.set("mail.send", () => {
    if (n++ === 0) return 5;
    throw new FakeError(400, "invalid_args", "to: ожидается string");
  });
  let job!: ReturnType<typeof useJob<typeof send>>;
  function App() {
    job = useJob(send);
    return null;
  }
  const r = await render(<App />);
  await act(async () => void (await job.start({ to: "x" })));
  await act(async () =>
    f.open("_jobs.get")[0]!.onData({ state: "failed", result: null, error: { code: "mail_rejected", message: "почта не приняла" }, runAt: 1, finishedAt: 2 })
  );
  assert.equal(job.state, "failed");
  assert.deepEqual(job.error, { code: "mail_rejected", message: "почта не приняла" });

  let id: unknown = "не тронут";
  await act(async () => void (id = await job.start({ to: "y" })));
  assert.equal(id, undefined);
  assert.equal(job.state, "failed");
  assert.deepEqual(job.error, { code: "invalid_args", message: "to: ожидается string" });
  assert.equal(job.id, undefined);
  assert.equal(await job.cancel(), false, "отменять нечего");
  await r.unmount();
});

test("useJob: номер задания переживает перезагрузку, reset и чужое задание его забывают", async () => {
  localStorage.clear();
  const f = fake();
  f.answers.set("mail.send", () => 77);
  let job!: ReturnType<typeof useJob<typeof send>>;
  function App() {
    job = useJob(send);
    return null;
  }
  let r = await render(<App />);
  await act(async () => void (await job.start({ to: "a" })));
  assert.equal(localStorage.getItem("pachca:job:mail.send"), "77");
  await r.unmount();

  r = await render(<App />);
  assert.equal(job.id, 77);
  assert.equal(job.state, "pending", "до первого статуса подхваченное задание ждёт");
  const sub = f.open("_jobs.get")[0]!;
  assert.deepEqual(sub.args, { id: 77 });
  await act(async () => sub.onData({ state: "success", result: { id: "m1" }, error: null, runAt: 1, finishedAt: 2 }));
  assert.equal(job.state, "success");
  assert.deepEqual(job.result, { id: "m1" });
  await act(async () => job.reset());
  assert.equal(localStorage.getItem("pachca:job:mail.send"), null);
  await r.unmount();

  localStorage.setItem("pachca:job:mail.send", "13");
  r = await render(<App />);
  assert.equal(job.id, 13);
  await act(async () => f.open("_jobs.get")[0]!.onData(null));
  assert.equal(job.id, undefined);
  assert.equal(job.state, undefined);
  assert.equal(localStorage.getItem("pachca:job:mail.send"), null);
  await r.unmount();
});

test("useJob: свой ключ разделяет места запуска, key: null ничего не хранит", async () => {
  localStorage.clear();
  const f = fake();
  let next = 1;
  f.answers.set("mail.send", () => next++);
  const jobs: Record<string, ReturnType<typeof useJob<typeof send>>> = {};
  function App() {
    jobs.a = useJob(send, { key: "send:1" });
    jobs.b = useJob(send, { key: "send:2" });
    jobs.off = useJob(send, { key: null });
    return null;
  }
  let r = await render(<App />);
  await act(async () => void (await jobs.a!.start({ to: "a" })));
  await act(async () => void (await jobs.b!.start({ to: "b" })));
  await act(async () => void (await jobs.off!.start({ to: "c" })));
  assert.deepEqual([localStorage.getItem("pachca:job:send:1"), localStorage.getItem("pachca:job:send:2"), localStorage.length], ["1", "2", 2]);
  await r.unmount();
  r = await render(<App />);
  assert.deepEqual([jobs.a!.id, jobs.b!.id, jobs.off!.id], [1, 2, undefined]);
  await r.unmount();
  localStorage.clear();
});

test("useJobStatus: чужое или несуществующее задание без состояния", async () => {
  const f = fake();
  let s!: ReturnType<typeof useJobStatus>;
  function App({ id }: { id: JobId | undefined }) {
    s = useJobStatus(id);
    return null;
  }
  const r = await render(<App id={9 as JobId} />);
  await act(async () => f.open("_jobs.get")[0]!.onData(null));
  assert.equal(s.state, undefined);
  await r.unmount();
  const r2 = await render(<App id={undefined} />);
  assert.equal(f.open("_jobs.get").length, 0);
  await r2.unmount();
});

test("usePachca: тема из data-pachca-theme и её смена на лету", async () => {
  fake();
  document.documentElement.setAttribute("data-pachca-theme", "dark");
  function App() {
    return <p>{usePachca().theme}</p>;
  }
  const r = await render(<App />);
  assert.equal(r.el.textContent, "dark");
  await act(async () => {
    document.documentElement.setAttribute("data-pachca-theme", "light");
    await new Promise((res) => setTimeout(res, 0));
  });
  assert.equal(r.el.textContent, "light");
  await r.unmount();
});

test("без window.pachca хук объясняет, что не так", async () => {
  delete (globalThis as { pachca?: Pachca }).pachca;
  let err: unknown;
  function App() {
    const a = useAction(search);
    try {
      void a({ q: "x" });
    } catch (e) {
      err = e;
    }
    return null;
  }
  const r = await render(<App />);
  assert.match(String(err), /window\.pachca нет/);
  await r.unmount();
});

test("контракт: статус задания из _jobs.get (contract/jobs.json) разбирается useJobStatus", async () => {
  const same = (file: string, what: string, got: unknown, want: unknown) =>
    expect(got, `${what}: формат из @pachca/app-sdk/contract/${file}, его изменение требует подъёма версии протокола`).toStrictEqual(want);
  const f = fake();
  let s!: ReturnType<typeof useJobStatus>;
  function App() {
    s = useJobStatus(7 as JobId);
    return null;
  }
  const r = await render(<App />);
  same("refs.json", "подписка на статус задания", f.open("_jobs.get").map((x) => x.args), [{ id: 7 }]);
  for (const { status } of jobs.get) {
    await act(async () => f.open("_jobs.get")[0]!.onData(status));
    const st = status as JobStatus;
    same("jobs.json", `${st.state}: состояние`, s.state, st.state);
    same("jobs.json", `${st.state}: результат`, s.result, st.state === "success" ? st.result : undefined);
    same("jobs.json", `${st.state}: ошибка`, s.error, st.error ?? undefined);
    same("jobs.json", `${st.state}: идёт`, s.isRunning, st.state === "pending" || st.state === "running");
  }
  await act(async () => f.open("_jobs.get")[0]!.onData(jobs.foreign));
  same("jobs.json", "чужое задание", s.state, undefined);
  await r.unmount();
});

function connectorsFake(initial: { connected: boolean; configured: boolean }) {
  const state = { ...initial };
  const calls: string[] = [];
  (globalThis as { pachca?: unknown }).pachca = {
    connectors: {
      status: async (n: string) => (calls.push(`status ${n}`), { ...state }),
      start: async (n: string) => (calls.push(`start ${n}`), `https://sentry.example.com/oauth/authorize/?name=${n}`),
      disconnect: async (n: string) => {
        calls.push(`disconnect ${n}`);
        state.connected = false;
      },
    },
  };
  return { state, calls };
}

test("useConnector: не вошёл, адрес входа, опрос до входа, выход", async () => {
  const { state, calls } = connectorsFake({ connected: false, configured: true });
  let view!: ReturnType<typeof useConnector>;
  const Probe = () => {
    view = useConnector("sentry");
    return <span>{view.status}</span>;
  };
  const { el, unmount } = await render(<Probe />);
  assert.equal(el.textContent, "disconnected");
  assert.equal(view.url, null);

  await act(async () => view.prepare());
  assert.equal(view.url, "https://sentry.example.com/oauth/authorize/?name=sentry");
  assert.ok(calls.includes("start sentry"));

  // человек вошёл в сервисе: опрос видит это без действий приложения
  state.connected = true;
  await act(async () => {
    await view.refresh();
  });
  assert.equal(el.textContent, "connected");
  assert.equal(view.url, null);

  await act(async () => view.disconnect());
  assert.equal(el.textContent, "disconnected");
  assert.ok(calls.includes("disconnect sentry"));
  await unmount();
});

test("useConnector: коннектор не настроен и ошибка платформы", async () => {
  connectorsFake({ connected: false, configured: false });
  let view!: ReturnType<typeof useConnector>;
  const Probe = () => {
    view = useConnector("sentry");
    return <span>{view.status}</span>;
  };
  const first = await render(<Probe />);
  assert.equal(first.el.textContent, "unconfigured");
  await first.unmount();

  (globalThis as { pachca?: unknown }).pachca = {
    connectors: {
      status: async () => {
        throw new Error("нет связи");
      },
    },
  };
  const second = await render(<Probe />);
  assert.equal(second.el.textContent, "error");
  assert.equal(view.error?.message, "нет связи");
  await second.unmount();
});
