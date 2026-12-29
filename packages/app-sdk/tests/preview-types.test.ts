import { ok as success } from "../src/server.ts";
// Типы preview.ts: примеры повторяют api приложения, лишнее и чужая форма не компилируются (проверяет tsc --noEmit в test).
import { expect, test } from "vitest";
import { anyApi } from "../src/api.ts";
import type { JobId, JobsApi } from "../src/jobs.ts";
import { day, definePreview, fail, file, pending, queued, running, type Plain } from "../src/preview/index.ts";
import { createFunctions, defineSchema, defineTable, v, type ApiFromModules, type FileId, type Id } from "../src/server.ts";

const schema = defineSchema({
  notes: defineTable({ owner: v.string(), text: v.string(), photo: v.optional(v.file()) }),
});
const { query, mutation, action, job, widget } = createFunctions<typeof schema>();

const notes = {
  list: query({ docs: "Заметки", callers: { ui: true }, db: { read: ["notes"] }, args: { owner: v.optional(v.string()) }, handler: async (ctx) => ctx.db.query("notes").collect() }),
  get: query({ docs: "Заметка", callers: { ui: true }, db: { read: ["notes"] }, args: { id: v.id("notes") }, handler: async (ctx, { id }) => ctx.db.get("notes", id) }),
  add: mutation({ docs: "Добавить", callers: { ui: true }, db: { write: ["notes"] }, args: { text: v.string() }, handler: async (ctx, { text }) => ctx.db.insert("notes", { owner: "1", text }) }),
  send: job({ docs: "Отправить", type: "action", callers: { ui: true }, args: { text: v.string() }, returns: v.object({ words: v.number() }), handler: async () => success(({ words: 1 })) }),
  hidden: query({ docs: "Скрытая", args: {}, handler: async () => success(1) }),
};
const search = {
  find: action({ docs: "Поиск", callers: { ui: true }, args: { q: v.string() }, handler: async () => success<string[]>([]) }),
  ping: mutation({ docs: "Пинг", callers: { ui: true }, args: {}, handler: async () => { return success(); } }),
};
const card = {
  note: widget({ docs: "Заметка", args: { id: v.id("notes") }, handler: async () => success(({ blocks: [{ type: "text", text: "Созвон" }] })) }),
};
const api = anyApi as unknown as ApiFromModules<{ notes: typeof notes; search: typeof search; card: typeof card }> & { _jobs: JobsApi };

type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
const same = <A, B>(ok: Equal<A, B>) => ok;

// Plain: номера записей и файлов без меток
same<Plain<Id<"notes">>, number>(true);
same<Plain<FileId>, string>(true);
same<Plain<JobId<{ words: number }>>, number>(true);
same<Plain<{ id: Id<"notes">; files: FileId[]; at: number | null }>, { id: number; files: string[]; at: number | null }>(true);

const row = { _id: 1, _creationTime: 0, owner: "1", text: "Созвон" };

const ok = definePreview(api, {
  actor: { id: "1", role: "owner" },
  data: {
    notes: {
      list: [row, { ...row, _id: 2, photo: file("Фото.png").id }],
      // аргументы функции-ответа выводятся из api: id это число
      get: ({ id }) => (id > 0 ? { ...row, _id: id } : null),
      add: ({ text }, { actor }) => (text ? id(actor.id) : fail("bad_text", "Пусто")),
      send: ({ text }) => ({ words: text.split(" ").length }),
    },
  },
  time: "10:30",
  shots: [
    { path: "/", name: "notes", time: "21:40" },
    { path: "/notes/1", actor: { id: "2", role: "user" }, data: { notes: { list: [] } }, click: ["Добавить"] },
  ],
});
const id = (owner: string) => (owner ? 3 : 4);

// Поле результата, где бывает undefined, в примере можно не писать
const optional = { m: { list: query({ docs: "Люди", callers: { ui: true }, args: {}, handler: async () => success([{ name: "Анна", src: undefined as string | undefined }]) }) } };
definePreview(anyApi as unknown as ApiFromModules<typeof optional> & { _jobs: JobsApi }, { data: { m: { list: [{ name: "Анна" }] } } });

// pending и fail годятся для любого вида, модуль только с мутациями можно не писать
definePreview(api, { data: { notes: { list: pending, get: fail("nope", "Нет", 404), add: pending, send: fail("mail", "Почта") } } });
definePreview(api, { data: { search: { find: pending, ping: fail("x") } } });
definePreview(api, { data: { search: { find: async ({ q }) => [q], ping: () => {} } } });
definePreview(api, { data: { notes: { send: queued } } });
definePreview(api, { data: { notes: { send: ({ text }) => (text ? running({ step: "deliver", phase: "waiting" }) : { words: 0 }) } } });
definePreview(api, { data: {} });

// @ts-expect-error незаконченным бывает только задание
definePreview(api, { data: { notes: { list: queued } } });
// @ts-expect-error фаза не из списка
definePreview(api, { data: { notes: { send: running({ phase: "paused" }) } } });

// @ts-expect-error лишний модуль
definePreview(api, { data: { nope: {} } });
// @ts-expect-error лишняя функция
definePreview(api, { data: { notes: { nope: [] } } });
// @ts-expect-error лишнее поле в ответе
definePreview(api, { data: { notes: { list: [{ ...row, txt: "x" }] } } });
// @ts-expect-error неверный тип поля
definePreview(api, { data: { notes: { list: [{ ...row, text: 1 }] } } });
// @ts-expect-error чужое имя аргумента в функции-ответе
definePreview(api, { data: { notes: { get: ({ ident }) => null } } });
// @ts-expect-error встроенные задания не отвечают примерами
definePreview(api, { data: { _jobs: {} } });
// @ts-expect-error внутренней функции нет в api
definePreview(api, { data: { notes: { hidden: 1 } } });
// @ts-expect-error адрес снимка начинается с /
definePreview(api, { data: {}, shots: [{ path: "notes" }] });
// @ts-expect-error у запроса ответ не промис
definePreview(api, { data: { notes: { list: async () => [] } } });
// @ts-expect-error роль сотрудника из списка ролей Пачки
definePreview(api, { data: {}, actor: { id: "1", role: "boss" } });

definePreview(api, { data: { card: { note: ({ id }) => ({ blocks: [{ type: "text", text: `${id}` }] }) } }, widgets: [{ fn: api.card.note, args: { id: 1 }, height: 200, path: "/notes/1" }] });
// @ts-expect-error аргументы виджета из его функции
definePreview(api, { data: {}, widgets: [{ fn: api.card.note, args: { id: "1" } }] });
// @ts-expect-error в widgets только функции widget
definePreview(api, { data: {}, widgets: [{ fn: api.notes.get, args: { id: 1 } }] });

test("definePreview возвращает примеры как есть, pending и fail узнаются по общим ключам", () => {
  expect(ok.shots?.map((s) => s.path)).toEqual(["/", "/notes/1"]);
  expect((pending as unknown as Record<symbol, unknown>)[Symbol.for("pachca.preview.pending")]).toBe(true);
  expect(Object.isFrozen(pending)).toBe(true);
  expect(fail("x")).toMatchObject({ code: "x", message: "x", status: 400 });
  expect(fail("rate_limited", "Часто", 429)).toMatchObject({ code: "rate_limited", message: "Часто", status: 429 });
  expect(() => fail("x", "y", 600)).toThrow("статус от 0 до 599");
});

test("file: постоянный uuid версии 4 и адрес, который примет pachca.download", () => {
  const a = file("Договор.pdf");
  expect(a).toEqual(file("Договор.pdf"));
  expect(a.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  expect(file("Другой.pdf").id).not.toBe(a.id);
  expect(a.url).toBe(`/_files/${a.id}?exp=4102444800&sig=preview&name=${encodeURIComponent("Договор.pdf")}`);
  expect(a.downloadUrl).toBe(`${a.url}&dl=1`);
});

test("day: дата по часам компьютера со сдвигом", () => {
  const today = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  expect(day()).toBe(`${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`);
  const next = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 40);
  expect(day(40)).toBe(`${next.getFullYear()}-${pad(next.getMonth() + 1)}-${pad(next.getDate())}`);
});
