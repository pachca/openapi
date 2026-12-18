// Подменный window.pachca без DOM: правила вызовов как у клиента Пачки (ключ подписки, слои, отказы, задания, файлы).
import { describe, expect, test } from "vitest";
import type { FunctionRef, OptimisticStore } from "../src/index.ts";
import { createStandIn, FunctionError, pathSlug, type Kinds, type PreviewEvent } from "../src/preview/bridge.ts";
import { fail, pending } from "../src/preview/index.ts";
import { AppError } from "../src/server.ts";

const ref = (name: string) => ({ _name: name }) as unknown as FunctionRef<any, any, any>;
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
        deny: () => {
          throw new AppError("Нельзя", { code: "forbidden", status: 403 });
        },
        crash: () => {
          throw new Error("boom");
        },
        hang: pending,
      },
      files: {
        session: fail("file_too_large", "Файл больше 10 МБ", 413),
        upload: (r: object) => (uploads.push(r), { uploadUuid: "x", uploadUrl: "/_files/x/content", strategy: ["upload_url"] }),
        attach: (r: object) => (uploads.push(r), { uploadUuid: "x", uploadUrl: "/_files/x/content", strategy: ["upload_url"] }),
      },
      mail: { send: ({ to }: { to: string }) => ({ to }), wait: pending, bounce: fail("mail_rejected", "почта не приняла") },
    },
    shots: [{ path: "/" as const, name: "empty", data: { notes: { list: [] } }, actor: { id: "2", role: "user" as const } }, { path: "/notes/1" as const }],
  };
  const s = createStandIn(preview, KINDS, { ...extra, onEvent: (e) => events.push(e), href: () => "http://127.0.0.1:4178/notes" });
  return { s, p: s.pachca, rows, events, uploads };
}

const caught = (p: Promise<unknown>) => p.then(() => undefined, (e: unknown) => e as FunctionError);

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
    expect(await p.mutation(ref("notes.add"), { text: "Вода" })).toBe(2);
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
    const job = (await p.mutation(ref("mail.wait"), {})) as number;
    expect(s.held()).toBe(3);
    await p.mutation(ref("mail.send"), { to: "a@b" });
    expect(s.held()).toBe(3);
    expect(await p.mutation(ref("_jobs.cancel"), { id: job })).toBe(true);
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

  test("fail и AppError: FunctionError со статусом и кодом, другая ошибка 500 function_error и событие sample", async () => {
    const { p, events } = stand();
    expect(await caught(p.mutation(ref("notes.refuse"), {}))).toMatchObject({ status: 422, code: "bad_text", message: "Пусто" });
    expect(await caught(p.mutation(ref("notes.deny"), {}))).toMatchObject({ status: 403, code: "forbidden", message: "Нельзя" });
    expect(await caught(p.mutation(ref("notes.crash"), {}))).toMatchObject({ status: 500, code: "function_error", message: "boom" });
    expect(events).toContainEqual({ kind: "sample", name: "notes.crash", message: "boom" });
    const errors: FunctionError[] = [];
    p.subscribe(ref("notes.broken"), {}, () => {}, { onError: (e) => errors.push(e) });
    await tick();
    expect(errors[0]).toMatchObject({ status: 500, code: "function_error" });
  });

  test("нет функции: 404 unknown_function, не тот метод: 405 method_not_allowed, оба в событиях refused", async () => {
    const { p, events } = stand();
    expect(await caught(p.query(ref("nope.list"), {}))).toMatchObject({ status: 404, code: "unknown_function" });
    expect(await caught(p.query(ref("notes.add"), {}))).toMatchObject({ status: 405, code: "method_not_allowed" });
    expect(await caught(p.action(ref("notes.add"), {}))).toMatchObject({ status: 405, code: "method_not_allowed" });
    expect(await caught(p.mutation(ref("notes.search"), {}))).toMatchObject({ status: 405, code: "method_not_allowed" });
    const errors: FunctionError[] = [];
    p.subscribe(ref("notes.search"), {}, () => {}, { onError: (e) => errors.push(e) });
    await tick();
    expect(errors[0]?.code).toBe("method_not_allowed");
    expect(events.filter((e) => e.kind === "refused").map((e) => (e as { name: string }).name)).toEqual(["nope.list", "notes.add", "notes.search"]);
  });

  test("мутация и действие без примера: undefined и одна заметка на имя", async () => {
    const { p, events } = stand();
    expect(await p.mutation(ref("notes.silent"), {})).toBeUndefined();
    expect(await p.mutation(ref("notes.silent"), {})).toBeUndefined();
    expect(await p.action(ref("notes.search"), { q: "x" })).toBeUndefined();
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
    const sent = await p.mutation(ref("mail.send"), { to: "a@b" });
    const waiting = await p.mutation(ref("mail.wait"), {});
    const bounced = await p.mutation(ref("mail.bounce"), {});
    const silent = await p.mutation(ref("mail.nosample"), {});
    expect([sent, waiting, bounced, silent]).toEqual([1, 2, 3, 4]);
    expect(await p.query(get, { id: sent })).toMatchObject({ state: "success", result: { to: "a@b" }, error: null });
    expect(await p.query(get, { id: waiting })).toMatchObject({ state: "running", result: null, finishedAt: null });
    expect(await p.query(get, { id: bounced })).toMatchObject({ state: "failed", error: { code: "mail_rejected", message: "почта не приняла" } });
    expect(await p.query(get, { id: silent })).toMatchObject({ state: "success", result: null });
    expect(await p.query(get, { id: 99 })).toBeNull();
    expect(events).toContainEqual({ kind: "unanswered", name: "mail.nosample", fn: "job" });
  });

  test("отмена: идущее задание canceled и true, законченное false, живой статус обновляется", async () => {
    const { p } = stand();
    const id = await p.mutation(ref("mail.wait"), {});
    const states: string[] = [];
    p.subscribe(get, { id }, (v) => states.push((v as { state: string }).state));
    await tick();
    expect(await p.mutation(ref("_jobs.cancel"), { id })).toBe(true);
    expect(await p.mutation(ref("_jobs.cancel"), { id })).toBe(false);
    expect(states).toEqual(["running", "canceled"]);
  });
});

describe("файлы", () => {
  test("upload: сессию открывает функция загрузки (action или mutation) с описанием файла, uuid по порядку, прогресс 100", async () => {
    const { p, uploads } = stand();
    const f = new File(["x"], "a.txt", { type: "text/plain" });
    const progress: number[] = [];
    expect(await p.files.upload(ref("files.upload"), f, { onProgress: (n) => progress.push(n) })).toBe("00000000-0000-4000-8000-000000000001");
    expect(await p.files.upload(ref("files.attach"), f)).toBe("00000000-0000-4000-8000-000000000002");
    expect(progress).toEqual([100]);
    expect(uploads).toEqual([
      { filename: "a.txt", size: 1, contentType: "text/plain" },
      { filename: "a.txt", size: 1, contentType: "text/plain" },
    ]);
  });

  test("upload: отказ функции загрузки FunctionError, без функции или с неизвестной unknown_function, отмена UploadError", async () => {
    const { p } = stand();
    const f = new File(["x"], "a.txt", { type: "text/plain" });
    expect(await caught(p.files.upload(ref("files.session"), f))).toMatchObject({ status: 413, code: "file_too_large" });
    expect(await caught(p.files.upload(ref("files.nope"), f))).toMatchObject({ status: 404, code: "unknown_function" });
    expect(await caught((p.files.upload as (...a: unknown[]) => Promise<unknown>)(f))).toMatchObject({ code: "unknown_function" });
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
    await expect(s.pachca.download(`/_files/${uuid}?exp=1&sig=a`)).rejects.toMatchObject({ code: "bad_url", status: 0 });
    await expect(s.pachca.download(`https://example.com/_files/${uuid}?sig=a&dl=1`)).rejects.toMatchObject({ code: "bad_url" });
    expect(s.events.filter((e) => e.kind === "download")).toHaveLength(1);
  });

  test("download Blob: временный файл через функцию загрузки, имя обязательно, Blob без функции bad_url", async () => {
    const { p, s, uploads } = stand();
    const csv = new Blob(["a,b"], { type: "text/csv" });
    expect(await p.download(ref("files.upload"), csv, { filename: "отчёт.csv" })).toBe("downloaded");
    expect(uploads).toEqual([{ filename: "отчёт.csv", size: 3, contentType: "text/csv" }]);
    expect(await caught(p.download(ref("files.session"), csv, { filename: "a.csv" }))).toMatchObject({ code: "file_too_large" });
    expect(await caught(p.download(ref("files.upload"), csv, { filename: "" }))).toMatchObject({ code: "bad_filename" });
    expect(await caught((p.download as (...a: unknown[]) => Promise<unknown>)(csv, { filename: "a.csv" }))).toMatchObject({ code: "bad_url" });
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
  expect(await open("card-note").action(ref("card.note"), { id: 1 })).toEqual(block("общий 1"));
  expect(await open("mine").action(ref("card.note"), { id: 1 })).toEqual(block("свой 7"));
  await expect(open("card-note").action(ref("card.empty"), {})).rejects.toMatchObject({ code: "preview_missing" });
  expect(events.filter((e) => e.kind === "missing")).toEqual([expect.objectContaining({ kind: "missing", name: "card.empty" })]);
});
