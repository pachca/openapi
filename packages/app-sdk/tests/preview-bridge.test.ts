// Подменный window.pachca без DOM: правила вызовов как у клиента Пачки (ключ подписки, слои, отказы, задания, файлы).
import { describe, expect, test } from "vitest";
import { anyApi } from "../src/api.ts";
import type { FunctionRef, OptimisticStore } from "../src/index.ts";
import { readFileSync } from "node:fs";
import { createStandIn, FunctionError, outsideAudience, pathSlug, type Kinds, type PreviewEvent } from "../src/preview/bridge.ts";
import { fail, pending, queued, running } from "../src/preview/index.ts";
import type { ResultAsync } from "../src/result.ts";

const ref = (name: string) => ({ _name: name }) as unknown as FunctionRef<any, any, any>;
const api = anyApi as { card: { note: ReturnType<typeof ref> }; notes: { add: ReturnType<typeof ref> } };
const button = (name: string) => ({ _name: name, fromWidget: true }) as unknown as FunctionRef<"action", unknown, unknown>;
const tick = () => new Promise((r) => setTimeout(r, 0));

const KINDS: Kinds = {
  "notes.list": "query",
  "notes.get": "query",
  "notes.count": "query",
  "notes.slow": "query",
  "notes.broken": "query",
  "notes.missing": "query",
  "notes.add": "mutation",
  "notes.touch": "mutation",
  "notes.refuse": "mutation",
  "notes.deny": "mutation",
  "notes.crash": "mutation",
  "notes.hang": "mutation",
  "notes.silent": "mutation",
  "notes.search": "action",
  "files.session": "action",
  "files.upload": "action",
  "files.attach": "mutation",
  "mail.send": "job",
  "mail.wait": "job",
  "mail.bounce": "job",
  "mail.nosample": "job",
  "mail.steps": "job",
  "card.note": "widget",
  "card.empty": "widget",
};

function stand(extra: { shot?: string } = {}) {
  const rows = [{ _id: 1, text: "Созвон" }];
  const uploads: object[] = [];
  const events: PreviewEvent[] = [];
  const preview = {
    data: {
      notes: {
        list: () => rows,
        get: ({ id }: { id: number }) => rows.find((r) => r._id === id) ?? null,
        count: () => rows.length,
        slow: pending,
        broken: () => {
          throw new Error("rows is not iterable");
        },
        add: ({ text }: { text: string }) => {
          rows.push({ _id: rows.length + 1, text });
          return rows.length;
        },
        touch: () => {},
        refuse: fail("bad_text", "Пусто", 422),
        deny: () => fail("forbidden", "Нельзя", 403),
        crash: () => {
          throw new Error("boom");
        },
        hang: pending,
      },
      files: {
        session: fail("platform_file_too_large", "Файл больше 10 МБ", 413),
        upload: (r: object) => (uploads.push(r), { uploadUuid: "x", uploadUrl: "/_files/x/content", strategy: ["upload_url"] }),
        attach: (r: object) => (uploads.push(r), { uploadUuid: "x", uploadUrl: "/_files/x/content", strategy: ["upload_url"] }),
      },
      mail: {
        send: ({ to }: { to: string }) => ({ to }),
        wait: pending,
        bounce: fail("mail_rejected", "почта не приняла"),
        steps: ({ state }: { state: string }) => (state === "queued" ? queued : state === "entry" ? running() : running({ step: state, phase: "waiting" })),
      },
    },
    shots: [{ path: "/" as const, name: "empty", data: { notes: { list: [] } }, actor: { id: "2", role: "user" as const } }, { path: "/notes/1" as const }],
  };
  const s = createStandIn(preview, KINDS, { ...extra, onEvent: (e) => events.push(e), href: () => "http://127.0.0.1:4178/notes" });
  return { s, p: s.pachca, rows, events, uploads };
}

const value = async <T>(p: ResultAsync<T, unknown>) => (await p)._unsafeUnwrap();
const caught = async <E>(p: ResultAsync<unknown, E>) => (await p)._unsafeUnwrapErr();
const rejected = (p: Promise<unknown>) => p.then(() => undefined, (e: unknown) => e as FunctionError);

describe("подписка", () => {
  test("первое значение после тика, onStatus live сразу, тот же ключ живой даёт значение синхронно", async () => {
    const { p } = stand();
    const got: unknown[] = [];
    const statuses: string[] = [];
    p.subscribe(ref("notes.list"), {}, (v) => got.push(v), { onStatus: (s) => statuses.push(s) });
    expect(statuses).toEqual(["live"]);
    expect(got).toEqual([]);
    await tick();
    expect(got).toEqual([[{ _id: 1, text: "Созвон" }]]);
    const second: unknown[] = [];
    p.subscribe(ref("notes.list"), undefined, (v) => second.push(v)); // аргументы по умолчанию {}: тот же ключ
    expect(second).toEqual([[{ _id: 1, text: "Созвон" }]]);
  });

  test("отписка до первого значения отменяет доставку, повторная подписка (StrictMode) получает значение", async () => {
    const { p, s } = stand();
    const got: unknown[] = [];
    const off = p.subscribe(ref("notes.get"), { id: 1 }, (v) => got.push(v));
    off();
    p.subscribe(ref("notes.get"), { id: 1 }, (v) => got.push(v));
    await s.idle();
    expect(got).toEqual([{ _id: 1, text: "Созвон" }]);
  });

  test("ответ не делится с экраном: правка полученного объекта не меняет пример", async () => {
    const { p, rows } = stand();
    let value: { text: string }[] = [];
    p.subscribe(ref("notes.list"), {}, (v) => (value = v as never));
    await tick();
    value[0]!.text = "чужое";
    expect(rows[0]!.text).toBe("Созвон");
  });

  test("после мутации пересчёт: изменённые запросы получают новое значение, остальные нет", async () => {
    const { p } = stand();
    const list: unknown[] = [];
    const one: unknown[] = [];
    p.subscribe(ref("notes.count"), {}, (v) => list.push(v));
    p.subscribe(ref("notes.get"), { id: 1 }, (v) => one.push(v));
    await tick();
    expect(await value(p.mutation(ref("notes.add"), { text: "Вода" }))).toBe(2);
    expect(list).toEqual([1, 2]);
    expect(one).toHaveLength(1);
  });

  test("ответ снимка поверх общих и сотрудник снимка", async () => {
    const { p, s } = stand({ shot: "empty" });
    expect(s.shot).toBe("empty");
    const got: unknown[] = [];
    p.subscribe(ref("notes.list"), {}, (v) => got.push(v));
    await tick();
    expect(got).toEqual([[]]);
    expect(stand({ shot: "nope" }).s.shot).toBeUndefined();
    expect(stand({ shot: "notes-1" }).s.shot).toBe("notes-1");
  });

  test("pending: запрос в загрузке, значения нет, idle его не ждёт", async () => {
    const { p, s } = stand();
    const got: unknown[] = [];
    p.subscribe(ref("notes.slow"), {}, (v) => got.push(v));
    await s.idle();
    expect(got).toEqual([]);
    expect(s.held()).toBe(1);
    void p.mutation(ref("notes.hang"), {});
    await s.idle();
  });

  test("held: запрос, мутация и задание, которым пример ответил pending, держат экран в загрузке нарочно; отменённое задание нет", async () => {
    const { p, s } = stand();
    expect(s.held()).toBe(0);
    p.subscribe(ref("notes.slow"), {}, () => {});
    await s.idle();
    expect(s.held()).toBe(1);
    // Кнопка мутации с ответом pending занята навсегда: снимок дождался экрана, а не недогрузил его
    void p.mutation(ref("notes.hang"), {});
    await s.idle();
    expect(s.held()).toBe(2);
    const job = await value(p.mutation(ref("mail.wait"), {}));
    expect(s.held()).toBe(3);
    await p.mutation(ref("mail.send"), { to: "a@b" });
    expect(s.held()).toBe(3);
    expect(await value(p.mutation(ref("_jobs.cancel"), { id: job }))).toBe(true);
    expect(s.held()).toBe(2);
  });
});

describe("отказы", () => {
  test("нет примера запроса: 400 preview_missing и событие missing с аргументами", async () => {
    const { p, events } = stand();
    const errors: FunctionError[] = [];
    p.subscribe(ref("notes.missing"), { month: "2026-12" }, () => {}, { onError: (e) => errors.push(e) });
    await tick();
    expect(errors).toHaveLength(1);
    expect(errors[0]).toBeInstanceOf(p.FunctionError);
    expect(errors[0]).toMatchObject({ name: "FunctionError", status: 400, code: "preview_missing", message: "Нет примера для notes.missing в preview.ts" });
    expect(events).toContainEqual({ kind: "missing", name: "notes.missing", args: { month: "2026-12" } });
    const once = await caught(p.query(ref("notes.missing"), {}));
    expect(once?.code).toBe("preview_missing");
  });

  test("fail и функция с fail: FunctionError со статусом и кодом, другая ошибка 500 function_error и событие sample", async () => {
    const { p, events } = stand();
    expect(await caught(p.mutation(ref("notes.refuse"), {}))).toMatchObject({ status: 422, code: "bad_text", message: "Пусто" });
    expect(await caught(p.mutation(ref("notes.deny"), {}))).toMatchObject({ status: 403, code: "forbidden", message: "Нельзя" });
    expect(await caught(p.mutation(ref("notes.crash"), {}))).toMatchObject({ status: 500, code: "platform_function_error", message: "boom" });
    expect(events).toContainEqual({ kind: "sample", name: "notes.crash", message: "boom" });
    const errors: FunctionError[] = [];
    p.subscribe(ref("notes.broken"), {}, () => {}, { onError: (e) => errors.push(e) });
    await tick();
    expect(errors[0]).toMatchObject({ status: 500, code: "platform_function_error" });
  });

  test("нет функции: 404 unknown_function, не тот метод: 405 method_not_allowed, оба в событиях refused", async () => {
    const { p, events } = stand();
    expect(await caught(p.query(ref("nope.list"), {}))).toMatchObject({ status: 404, code: "platform_unknown_function" });
    expect(await caught(p.query(ref("notes.add"), {}))).toMatchObject({ status: 405, code: "platform_method_not_allowed" });
    expect(await caught(p.action(ref("notes.add"), {}))).toMatchObject({ status: 405, code: "platform_method_not_allowed" });
    expect(await caught(p.mutation(ref("notes.search"), {}))).toMatchObject({ status: 405, code: "platform_method_not_allowed" });
    const errors: FunctionError[] = [];
    p.subscribe(ref("notes.search"), {}, () => {}, { onError: (e) => errors.push(e) });
    await tick();
    expect(errors[0]?.code).toBe("platform_method_not_allowed");
    expect(events.filter((e) => e.kind === "refused").map((e) => (e as { name: string }).name)).toEqual(["nope.list", "notes.add", "notes.search"]);
  });

  test("мутация и действие без примера: undefined и одна заметка на имя", async () => {
    const { p, events } = stand();
    expect(await value(p.mutation(ref("notes.silent"), {}))).toBeNull();
    expect(await value(p.mutation(ref("notes.silent"), {}))).toBeNull();
    expect(await value(p.action(ref("notes.search"), { q: "x" }))).toBeNull();
    expect(events.filter((e) => e.kind === "unanswered")).toEqual([
      { kind: "unanswered", name: "notes.silent", fn: "mutation" },
      { kind: "unanswered", name: "notes.search", fn: "action" },
    ]);
  });
});

describe("оптимистичные слои", () => {
  const optimistic = (text: string) => (store: OptimisticStore) => {
    const cur = store.getQuery(ref("notes.list"), {}) as { _id: number; text: string }[] | undefined;
    if (cur) store.setQuery(ref("notes.list"), {}, [...cur, { _id: -1, text }]);
  };
  const texts = (v: unknown) => (v as { text: string }[]).map((r) => r.text);

  test("с ответом: слой виден сразу и снимается после пересчёта", async () => {
    const { p } = stand();
    const got: string[][] = [];
    p.subscribe(ref("notes.list"), {}, (v) => got.push(texts(v)));
    await tick();
    const done = p.mutation(ref("notes.touch"), {}, { optimisticUpdate: optimistic("Вода") });
    expect(got.at(-1)).toEqual(["Созвон", "Вода"]);
    await done;
    expect(got.at(-1)).toEqual(["Созвон"]);
  });

  test("без примера слой держится до перезагрузки, при отказе снимается сразу", async () => {
    const { p } = stand();
    const got: string[][] = [];
    p.subscribe(ref("notes.list"), {}, (v) => got.push(texts(v)));
    await tick();
    await p.mutation(ref("notes.silent"), {}, { optimisticUpdate: optimistic("Вода") });
    expect(got.at(-1)).toEqual(["Созвон", "Вода"]);
    await caught(p.mutation(ref("notes.refuse"), {}, { optimisticUpdate: optimistic("Чай") }));
    expect(got.at(-1)).toEqual(["Созвон", "Вода"]);
    expect(got).toContainEqual(["Созвон", "Вода", "Чай"]);
  });

  test("ошибка в optimisticUpdate не ломает экран: слой пропущен, событие optimistic", async () => {
    const { p, events } = stand();
    const got: unknown[] = [];
    p.subscribe(ref("notes.list"), {}, (v) => got.push(v));
    await tick();
    await p.mutation(ref("notes.touch"), {}, {
      optimisticUpdate: () => {
        throw new Error("x is undefined");
      },
    });
    expect(got).toHaveLength(1);
    expect(events.some((e) => e.kind === "optimistic" && e.message.includes("x is undefined"))).toBe(true);
  });
});

describe("задания", () => {
  const get = ref("_jobs.get");
  test("ответ решает статус: success, running, failed; без примера success с null и заметка", async () => {
    const { p, events } = stand();
    const sent = await value(p.mutation(ref("mail.send"), { to: "a@b" }));
    const waiting = await value(p.mutation(ref("mail.wait"), {}));
    const bounced = await value(p.mutation(ref("mail.bounce"), {}));
    const silent = await value(p.mutation(ref("mail.nosample"), {}));
    expect([sent, waiting, bounced, silent]).toEqual([1, 2, 3, 4]);
    expect(await value(p.query(get, { id: sent }))).toMatchObject({ state: "success", result: { to: "a@b" }, error: null });
    expect(await value(p.query(get, { id: waiting }))).toMatchObject({ state: "running", result: null, finishedAt: null });
    expect(await value(p.query(get, { id: bounced }))).toMatchObject({ state: "failed", error: { code: "mail_rejected", message: "почта не приняла" } });
    expect(await value(p.query(get, { id: silent }))).toMatchObject({ state: "success", result: null });
    expect(await value(p.query(get, { id: 99 }))).toBeNull();
    expect(events).toContainEqual({ kind: "unanswered", name: "mail.nosample", fn: "job" });
  });

  test("незаконченное задание: очередь, шаг и чем он занят, отмена", async () => {
    const { p, s } = stand();
    const start = (state: string) => value(p.mutation(ref("mail.steps"), { state }));
    const status = async (state: string) => value(p.query(get, { id: await start(state) }));
    expect(await status("queued")).toMatchObject({ state: "pending", step: null, phase: "ready", startedAt: null, finishedAt: null });
    expect(await status("entry")).toMatchObject({ state: "running", step: null, phase: "running", startedAt: expect.any(Number) });
    expect(await status("save")).toMatchObject({ state: "running", step: "save", phase: "waiting" });
    expect(s.held()).toBe(3);
    const id = await start("queued");
    expect(await value(p.mutation(ref("_jobs.cancel"), { id }))).toBe(true);
    expect(await value(p.query(get, { id }))).toMatchObject({ state: "canceled", step: null, phase: null, startedAt: null, finishedAt: expect.any(Number) });
    expect(s.held()).toBe(3);
  });

  test("отмена: идущее задание canceled и true, законченное false, живой статус обновляется", async () => {
    const { p } = stand();
    const id = await value(p.mutation(ref("mail.wait"), {}));
    const states: string[] = [];
    p.subscribe(get, { id }, (v) => states.push((v as { state: string }).state));
    await tick();
    expect(await value(p.mutation(ref("_jobs.cancel"), { id }))).toBe(true);
    expect(await value(p.mutation(ref("_jobs.cancel"), { id }))).toBe(false);
    expect(states).toEqual(["running", "canceled"]);
  });
});

describe("файлы", () => {
  test("upload: сессию открывает функция загрузки (action или mutation) с описанием файла, uuid по порядку, прогресс 100", async () => {
    const { p, uploads } = stand();
    const f = new File(["x"], "a.txt", { type: "text/plain" });
    const progress: number[] = [];
    expect(await value(p.files.upload(ref("files.upload"), f, { onProgress: (n) => progress.push(n) }))).toBe("00000000-0000-4000-8000-000000000001");
    expect(await value(p.files.upload(ref("files.attach"), f))).toBe("00000000-0000-4000-8000-000000000002");
    expect(progress).toEqual([100]);
    expect(uploads).toEqual([
      { filename: "a.txt", size: 1, contentType: "text/plain" },
      { filename: "a.txt", size: 1, contentType: "text/plain" },
    ]);
  });

  test("upload: отказ функции загрузки FunctionError, без функции или с неизвестной unknown_function, отмена UploadError", async () => {
    const { p } = stand();
    const f = new File(["x"], "a.txt", { type: "text/plain" });
    expect(await caught(p.files.upload(ref("files.session"), f))).toMatchObject({ status: 413, code: "platform_file_too_large" });
    expect(await caught(p.files.upload(ref("files.nope"), f))).toMatchObject({ status: 404, code: "platform_unknown_function" });
    expect(await caught(p.files.upload(f as never, undefined as never))).toMatchObject({ code: "platform_unknown_function" });
    const ctl = new AbortController();
    ctl.abort();
    const aborted = await caught(p.files.upload(ref("files.upload"), f, { signal: ctl.signal }));
    expect(aborted).toBeInstanceOf(p.files.UploadError);
    expect(aborted).toMatchObject({ name: "UploadError", code: "aborted" });
  });

  test("download: адрес как у ctx.files.url с dl=1 и sig; иначе bad_url", async () => {
    const saved: unknown[] = [];
    const s = createStandIn(undefined, {}, { href: () => "http://127.0.0.1:4178/x", save: (t, n) => saved.push([t, n]) });
    const uuid = "0b6f7c1e-8d2a-4c3b-9e4f-5a6b7c8d9e0f";
    expect(await s.pachca.download(`/_files/${uuid}?exp=1&sig=a&dl=1`)).toBe("downloaded");
    expect(saved[0]).toEqual([`http://127.0.0.1:4178/_files/${uuid}?exp=1&sig=a&dl=1`, undefined]);
    await expect(s.pachca.download(`/_files/${uuid}?exp=1&sig=a`)).rejects.toMatchObject({ code: "platform_bad_url", status: 0 });
    await expect(s.pachca.download(`https://example.com/_files/${uuid}?sig=a&dl=1`)).rejects.toMatchObject({ code: "platform_bad_url" });
    expect(s.events.filter((e) => e.kind === "download")).toHaveLength(1);
  });

  test("download Blob: временный файл через функцию загрузки, имя обязательно, Blob без функции bad_url", async () => {
    const { p, s, uploads } = stand();
    const csv = new Blob(["a,b"], { type: "text/csv" });
    expect(await p.download(ref("files.upload"), csv, { filename: "отчёт.csv" })).toBe("downloaded");
    expect(uploads).toEqual([{ filename: "отчёт.csv", size: 3, contentType: "text/csv" }]);
    expect(await rejected(p.download(ref("files.session"), csv, { filename: "a.csv" }))).toMatchObject({ code: "platform_file_too_large" });
    expect(await rejected(p.download(ref("files.upload"), csv, { filename: "" }))).toMatchObject({ code: "platform_bad_filename" });
    expect(await rejected((p.download as (...a: unknown[]) => Promise<unknown>)(csv, { filename: "a.csv" }))).toMatchObject({ code: "platform_bad_url" });
    expect(s.events.filter((e) => e.kind === "download")).toEqual([{ kind: "download", filename: "отчёт.csv" }]);
  });
});

test("window.pachca и классы ошибок заморожены, имена ошибок как у клиента Пачки", () => {
  const { p } = stand();
  expect(Object.isFrozen(p)).toBe(true);
  expect(Object.isFrozen(p.files)).toBe(true);
  expect(Object.isFrozen(p.FunctionError)).toBe(true);
  expect(new FunctionError(400, "x", "y").name).toBe("FunctionError");
});

test("имя снимка по адресу", () => {
  expect(pathSlug("/")).toBe("index");
  expect(pathSlug("/notes/1")).toBe("notes-1");
  expect(pathSlug("/Notes/Мои?tab=2")).toBe("notes");
});

test("виджет на экране загружается по ссылке из api", async () => {
  const block = { blocks: [{ type: "text", text: "Созвон" }] };
  const { pachca } = createStandIn({ data: { card: { note: block } } }, KINDS);
  expect(await value(pachca.action(api.card.note, { id: 1 }))).toEqual(block);
});

test("мутация по ссылке из api не проходит через action без нажатия кнопки", async () => {
  const { p, rows } = stand();
  expect(await caught(p.action(api.notes.add, { text: "План" }))).toMatchObject({ status: 405, code: "platform_method_not_allowed" });
  expect(rows).toHaveLength(1);
});

test("кнопка виджета вызывает мутацию, но не сам виджет", async () => {
  const { p } = stand();
  expect(await value(p.action(button("notes.add"), { text: "План" }))).toBe(2);
  expect(await caught(p.action(button("card.note"), { id: 1 }))).toMatchObject({ status: 405, code: "platform_method_not_allowed" });
});

test("виджет: ответ своего снимка поверх общих, имя по функции, без примера событие missing и отказ", async () => {
  const events: PreviewEvent[] = [];
  const block = (text: string) => ({ blocks: [{ type: "text", text }] });
  const preview = {
    data: { card: { note: ({ id }: { id: number }) => block(`общий ${id}`) } },
    widgets: [
      { fn: ref("card.note"), args: { id: 1 } },
      { fn: ref("card.note"), args: { id: 1 }, name: "mine", actor: { id: "7", role: "user" }, data: { card: { note: (_: unknown, { actor }: { actor: { id: string } }) => block(`свой ${actor.id}`) } } },
    ],
  };
  const open = (shot: string) => createStandIn(preview as never, KINDS, { shot, onEvent: (e) => void events.push(e) }).pachca;
  expect(await value(open("card-note").action(ref("card.note"), { id: 1 }))).toEqual(block("общий 1"));
  expect(await value(open("mine").action(ref("card.note"), { id: 1 }))).toEqual(block("свой 7"));
  expect(await caught(open("card-note").action(ref("card.empty"), {}))).toMatchObject({ code: "preview_missing" });
  expect(events.filter((e) => e.kind === "missing")).toEqual([expect.objectContaining({ kind: "missing", name: "card.empty" })]);
});

describe("аудитории функций", () => {
  const errors = JSON.parse(readFileSync(new URL("../contract/errors.json", import.meta.url), "utf8")) as { function: Record<string, number> };
  const audiences = { "notes.list": ["editors"], "notes.add": ["editors", "admins"], "card.note": ["voters"] };
  const preview = {
    data: { notes: { list: () => [{ _id: 1 }], add: () => 2, search: () => [] }, card: { note: () => ({ blocks: [] }) } },
    actor: { id: "1", role: "admin" as const, audiences: ["admins"] },
    shots: [{ path: "/" as const, name: "outsider", actor: { id: "2", role: "user" as const } }, { path: "/" as const, name: "editor", actor: { id: "3", role: "user" as const, audiences: ["editors"] } }],
  };
  const open = (shot?: string) => {
    const events: PreviewEvent[] = [];
    const s = createStandIn(preview as never, KINDS, { shot, audiences, onEvent: (e) => void events.push(e) });
    return { p: s.pachca, events };
  };

  test("вне аудитории: отказ not_in_audience со статусом из contract/errors.json и одно событие audience на функцию", async () => {
    const { p, events } = open("outsider");
    const refused = await caught(p.query(ref("notes.list"), {}));
    expect(refused).toBeInstanceOf(p.FunctionError);
    expect(refused).toMatchObject({ code: "platform_not_in_audience", status: errors.function.platform_not_in_audience });
    expect(await caught(p.mutation(ref("notes.add"), {}))).toMatchObject({ code: "platform_not_in_audience", status: 403 });
    const failed: FunctionError[] = [];
    p.subscribe(ref("notes.list"), {}, () => {}, { onError: (e) => failed.push(e) });
    await tick();
    expect(failed[0]?.code).toBe("platform_not_in_audience");
    expect(events.filter((e) => e.kind === "audience")).toEqual([
      { kind: "audience", name: "notes.list", audiences: ["editors"], actor: [] },
      { kind: "audience", name: "notes.add", audiences: ["editors", "admins"], actor: [] },
    ]);
    // Функции без audiences открыты всем, кто видит приложение
    expect(await value(p.action(ref("notes.search"), {}))).toEqual([]);
  });

  test("в аудитории или без audiences у функции: вызов как обычно; общий actor действует, пока у снимка нет своего", async () => {
    expect(await value(open("editor").p.query(ref("notes.list"), {}))).toEqual([{ _id: 1 }]);
    const common = open();
    expect(await value(common.p.mutation(ref("notes.add"), {}))).toBe(2);
    expect(await caught(common.p.query(ref("notes.list"), {}))).toMatchObject({ code: "platform_not_in_audience" });
    const all = createStandIn(preview as never, KINDS, { shot: "outsider" }).pachca;
    expect(await value(all.query(ref("notes.list"), {}))).toEqual([{ _id: 1 }]);
  });

  test("кнопка виджета зовёт функцию вне аудитории: тот же отказ, что с экрана", async () => {
    const { p, events } = open("outsider");
    expect(await caught(p.action(button("notes.add"), {}))).toMatchObject({ code: "platform_not_in_audience", status: 403 });
    expect(await caught(p.action(ref("card.note"), {}))).toMatchObject({ code: "platform_not_in_audience" });
    expect(events.map((e) => e.kind)).toEqual(["audience", "audience"]);
  });

  test("неизвестная функция и не тот метод отказывают раньше аудитории", async () => {
    const { p } = open("outsider");
    expect(await caught(p.query(ref("nope.list"), {}))).toMatchObject({ code: "platform_unknown_function" });
    expect(await caught(p.query(ref("notes.add"), {}))).toMatchObject({ code: "platform_method_not_allowed" });
  });

  test("outsideAudience: без audiences у функции открыта, иначе нужна хотя бы одна общая", () => {
    expect(outsideAudience(undefined, [])).toBe(false);
    expect(outsideAudience([], [])).toBe(false);
    expect(outsideAudience(["a"], [])).toBe(true);
    expect(outsideAudience(["a", "b"], ["b"])).toBe(false);
  });
});

test("виджет: preview сообщает путь до неверной даты во вложенном блоке", async () => {
  const events: PreviewEvent[] = [];
  const note = async () => ({ blocks: [{ type: "grid", blocks: [{ type: "steps", items: [{}, { date: "2026-02-31" }] }] }] });
  const preview = { data: { card: { note } } };
  const { pachca } = createStandIn(preview as never, KINDS, { onEvent: (e) => void events.push(e) });
  const message = expect.stringContaining("ответ.blocks[0].blocks[0].items[1].date: ожидается дата");
  expect(await caught(pachca.action(ref("card.note"), {}))).toMatchObject({ code: "platform_function_error", message });
  expect(events).toContainEqual({ kind: "sample", name: "card.note", message });
});

test("виджет: preview отклоняет объект Date до сериализации и принимает toISOString()", async () => {
  const date = new Date("2026-12-17T10:30:00Z");
  const result = (value: unknown) => ({ blocks: [{ type: "steps", ariaLabel: "Шаги", items: [{ title: "Заявка", state: "done", date: value }] }] });
  const preview = { data: { card: { note: () => result(date), empty: () => result(date.toISOString()) } } };
  const { pachca } = createStandIn(preview as never, KINDS, {});
  expect(await caught(pachca.action(ref("card.note"), {}))).toMatchObject({ message: expect.stringContaining("ответ.blocks[0].items[0].date") });
  expect(await value(pachca.action(ref("card.empty"), {}))).toEqual(result(date.toISOString()));
});
