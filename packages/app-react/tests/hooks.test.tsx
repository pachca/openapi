import assert from "node:assert/strict";
import { expect, test } from "vitest";
import { Component, Suspense, act, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { ResultAsync, type FunctionError } from "@pachca/app-sdk";
import type { FunctionRef, JobId, JobStatus, OptimisticStore, Pachca } from "@pachca/app-sdk";
import jobs from "@pachca/app-sdk/contract/jobs.json" with { type: "json" };
import { useAction, useConnector, useJob, useJobStatus, useMutation, usePachca, useQuery, useSuspenseQuery } from "../src/index.ts";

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
    return ResultAsync.fromPromise(Promise.resolve().then(() => fn?.(args) ?? null), (e) => e as FakeError);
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
  function App() {
    const rows = useQuery(list);
    return <p>{rows === undefined ? "грузится" : rows._unsafeUnwrap().join(",")}</p>;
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
    return <p>{v?._unsafeUnwrap() ?? "…"}</p>;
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
    return <p>{v === undefined ? "нет" : v._unsafeUnwrap()}</p>;
  }
  const r = await render(<App />);
  assert.equal(f.subs.length, 0);
  assert.equal(r.el.textContent, "нет");
  await r.unmount();
});

test("useQuery: отказ разбирает компонент, а не Error Boundary", async () => {
  const f = fake();
  function App() {
    const v = useQuery(list, {});
    return <p>{v?.match((rows) => rows.join(","), (e) => e.code)}</p>;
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
    assert.equal(r.el.textContent, "forbidden");
    await act(async () => f.open("notes.list")[0]!.onData(["новые данные"]));
    assert.equal(r.el.textContent, "новые данные");
    await r.unmount();
  } finally {
    console.error = orig;
  }
});

test("useSuspenseQuery: ждёт первый ответ, показывает отказ и продолжает живое чтение", async () => {
  const f = fake();
  let decline!: (reason: Error) => void;
  const first = new Promise((_, reject) => { decline = reject; });
  f.answers.set("notes.list", () => first);
  function App() {
    return <p>{useSuspenseQuery(list).match((rows) => rows.join(","), (e) => e.message)}</p>;
  }
  const r = await render(<Boundary><Suspense fallback="загрузка"><App /></Suspense></Boundary>);
  assert.equal(r.el.textContent, "загрузка");
  await act(async () => decline(new FakeError(403, "forbidden", "нельзя")));
  assert.equal(r.el.textContent, "нельзя");
  await act(async () => f.open("notes.list")[0]!.onData(["можно"]));
  assert.equal(r.el.textContent, "можно");
  await r.unmount();
  assert.equal(f.open("notes.list").length, 0);
});

test("useMutation: вызов, стабильная функция и оптимистичное обновление", async () => {
  const f = fake();
  f.answers.set("notes.add", () => 7);
  const fns: unknown[] = [];
  let call!: (text: string) => ResultAsync<number, FunctionError>;
  let callOptimistic!: (text: string) => ResultAsync<number, FunctionError>;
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
  assert.equal((await call("x"))._unsafeUnwrap(), 7);
  assert.equal((await callOptimistic("y"))._unsafeUnwrap(), 7);
  assert.deepEqual(f.calls, [
    { kind: "mutation", name: "notes.add", args: { text: "x" }, optimistic: false },
    { kind: "mutation", name: "notes.add", args: { text: "y" }, optimistic: true },
  ]);
  await act(async () => rerender());
  assert.equal(fns[0], fns[fns.length - 1], "та же функция между рендерами");
  await r.unmount();
});

test("useMutation: отказ приходит в err", async () => {
  const f = fake();
  f.answers.set("notes.add", () => {
    throw new FakeError(409, "taken", "занято");
  });
  let call!: () => ResultAsync<number, FunctionError>;
  function App() {
    const m = useMutation(add);
    call = () => m({ text: "x" });
    return null;
  }
  const r = await render(<App />);
  assert.equal((await call())._unsafeUnwrapErr().code, "taken");
  await r.unmount();
});

test("useAction: вызывает действие с аргументами", async () => {
  const f = fake();
  f.answers.set("notes.search", (a: { q: string }) => [a.q]);
  let call!: () => ResultAsync<string[], FunctionError>;
  function App() {
    const s = useAction(search);
    call = () => s({ q: "кот" });
    return null;
  }
  const r = await render(<App />);
  assert.deepEqual((await call())._unsafeUnwrap(), ["кот"]);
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

  let started!: ReturnType<typeof job.start>;
  await act(async () => {
    started = job.start({ to: "a@b" });
  });
  assert.equal((await started)._unsafeUnwrap(), 42);
  assert.deepEqual(f.calls[0], { kind: "mutation", name: "mail.send", args: { to: "a@b" }, optimistic: false });
  assert.equal(job.id, 42);
  assert.equal(job.state, "pending", "до первого статуса задание ждёт");
  assert.equal(job.isRunning, true);
  const sub = f.open("_jobs.get")[0]!;
  assert.deepEqual(sub.args, { id: 42 });

  const st = (s: Partial<JobStatus<{ id: string }>>): JobStatus<{ id: string }> => ({ state: "pending", step: null, phase: null, result: null, error: null, runAt: 1, startedAt: null, finishedAt: null, ...s });
  assert.deepEqual([job.step, job.phase], [undefined, undefined]);
  await act(async () => sub.onData(st({ state: "running", phase: "running", startedAt: 1 })));
  assert.equal(r.el.textContent, "running");
  assert.deepEqual([job.step, job.phase], [undefined, "running"], "вход задания: шага ещё нет");
  await act(async () => sub.onData(st({ state: "running", step: "save", phase: "waiting", startedAt: 1 })));
  assert.deepEqual([job.state, job.step, job.phase, job.isRunning], ["running", "save", "waiting", true]);
  assert.equal((await job.cancel())._unsafeUnwrap(), true);
  assert.equal(f.calls[1]!.name, "_jobs.cancel");
  assert.deepEqual(f.calls[1]!.args, { id: 42 });

  await act(async () => sub.onData(st({ state: "success", result: { id: "m1" }, finishedAt: 2 })));
  assert.equal(job.state, "success");
  assert.deepEqual([job.step, job.phase], [undefined, undefined]);
  assert.equal(job.isRunning, false);
  assert.deepEqual(job.result, { id: "m1" });
  assert.equal(job.error, undefined);

  await act(async () => job.reset());
  assert.equal(job.state, undefined);
  assert.equal(job.id, undefined);
  assert.equal(f.open("_jobs.get").length, 0, "после reset статус не слушается");
  await r.unmount();
});

test("useJob: отказ при постановке отличается от ошибки задания", async () => {
  const f = fake();
  let n = 0;
  f.answers.set("mail.send", () => {
    if (n++ === 0) return 5;
    throw new FakeError(400, "platform_invalid_args", "to: ожидается string");
  });
  let job!: ReturnType<typeof useJob<typeof send>>;
  function App() {
    job = useJob(send);
    return null;
  }
  const r = await render(<App />);
  await act(async () => void (await job.start({ to: "x" })));
  await act(async () =>
    f.open("_jobs.get")[0]!.onData({ state: "failed", step: null, phase: null, startedAt: 1, result: null, error: { code: "mail_rejected", message: "почта не приняла" }, runAt: 1, finishedAt: 2 })
  );
  assert.equal(job.state, "failed");
  assert.deepEqual(job.error, { code: "mail_rejected", message: "почта не приняла" });

  let id: unknown = "не тронут";
  await act(async () => void (id = (await job.start({ to: "y" }))._unsafeUnwrapErr().code));
  assert.equal(id, "platform_invalid_args");
  assert.equal(job.state, undefined);
  assert.equal(job.error, undefined);
  assert.equal(job.id, undefined);
  assert.equal((await job.cancel())._unsafeUnwrap(), false, "отменять нечего");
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
  assert.equal(job.id, 13);
  assert.equal(job.state, "missing");
  assert.equal(job.isRunning, false);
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

test("useJobStatus: чужое или несуществующее задание в состоянии missing", async () => {
  const f = fake();
  let s!: ReturnType<typeof useJobStatus>;
  function App({ id }: { id: JobId | undefined }) {
    s = useJobStatus(id);
    return null;
  }
  const r = await render(<App id={9 as JobId} />);
  await act(async () => f.open("_jobs.get")[0]!.onData(null));
  assert.equal(s.state, "missing");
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
    same("jobs.json", `${st.state}: шаг`, s.step, st.step ?? undefined);
    same("jobs.json", `${st.state}: чем занято`, s.phase, st.phase ?? undefined);
    same("jobs.json", `${st.state}: результат`, s.result, st.state === "success" ? st.result : undefined);
    same("jobs.json", `${st.state}: ошибка`, s.error, st.error ?? undefined);
    same("jobs.json", `${st.state}: идёт`, s.isRunning, st.state === "pending" || st.state === "running");
  }
  await act(async () => f.open("_jobs.get")[0]!.onData(jobs.foreign));
  same("jobs.json", "чужое задание", s.state, "missing");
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

test("useConnector: владельцы одноимённых коннекторов не разделяют адрес, статус и право отключения", async () => {
  const calls: string[] = [];
  let resolve!: (url: string) => void;
  let connected = false;
  (globalThis as { pachca?: unknown }).pachca = {
    connectors: {
      status: async (name: string, owner: string) => {
        calls.push(`status ${name} ${owner}`);
        return { configured: true, connected };
      },
      start: async (name: string, owner: string) => {
        calls.push(`start ${name} ${owner}`);
        return owner === "codereview01" ? new Promise<string>((done) => { resolve = done; }) : "https://github.com/oauth?state=second";
      },
    },
  };
  let switchTo!: (owner: string) => void;
  let view!: Omit<ReturnType<typeof useConnector>, "disconnect">;
  function Probe() {
    const [owner, change] = useState("codereview01");
    switchTo = change;
    const hook = useConnector("github", owner);
    // @ts-expect-error Снять вход разрешено только из приложения-владельца.
    assert.equal(hook.disconnect, undefined);
    view = hook;
    return <span>{view.ownerAppId} · {view.status}</span>;
  }
  const { el, unmount } = await render(<Probe />);
  assert.equal(el.textContent, "codereview01 · disconnected");
  const pending = view.prepare();
  await act(async () => switchTo("codereview02"));
  await act(async () => view.prepare());
  await act(async () => {
    resolve("https://github.com/oauth?state=first");
    await pending;
  });
  assert.equal(view.url, "https://github.com/oauth?state=second");
  connected = true;
  await act(async () => view.refresh());
  assert.equal(el.textContent, "codereview02 · connected");
  assert.equal(view.url, null);
  assert.deepEqual(calls, [
    "status github codereview01",
    "start github codereview01",
    "status github codereview02",
    "start github codereview02",
    "status github codereview02",
  ]);
  await unmount();
});
