// Хелпер с `Ctx<…>`: функция передаёт ему свой ctx, только если у неё есть всё, что хелпер объявил (таблицы, запись,
// функции calls, хосты, скоупы). Права шире хелпера подходят, права уже или другие не компилируются. Проверяет tsc --noEmit.
import type { PachcaApi } from "../../src/generated/pachca.ts";
import { createFunctions, defineSchema, defineTable, v, type CtxDecl, type HelperCtx } from "../../src/server.ts";

const schema = defineSchema({ notes: defineTable({ text: v.string() }), other: defineTable({ text: v.string() }) });
type Names = "t.m" | "t.n";
type Ctx<D extends CtxDecl & { calls?: readonly Names[] }> = HelperCtx<typeof schema, PachcaApi, D>;
const { query, mutation, action } = createFunctions<typeof schema, PachcaApi, Names>();

declare function readNotes(ctx: Ctx<{ db: { read: ["notes"] } }>): void;
declare function writeNotes(ctx: Ctx<{ db: { write: ["notes"] } }>): void;
declare function schedulesM(ctx: Ctx<{ calls: ["t.m"] }>): void;
declare function fetchesA(ctx: Ctx<{ fetch: ["a.example.com"] }>): void;
declare function fetchesAB(ctx: Ctx<{ fetch: ["a.example.com", "b.example.com"] }>): void;
declare function botChats(ctx: Ctx<{ pachca: { bot: ["chats:read"] } }>): void;
declare function readsFiles(ctx: Ctx<{ files: "read" }>): void;
declare function writesFiles(ctx: Ctx<{ files: "write" }>): void;

// Разрешено: у функции то же или шире
export const wide = query({
  docs: "x", callers: { iframe: true }, db: { read: ["notes", "other"] }, files: "read", args: {},
  handler: async (ctx) => { readNotes(ctx); readsFiles(ctx); },
});
export const writer = mutation({
  docs: "x", callers: { iframe: true }, db: { write: ["notes"] }, files: "write", calls: ["t.m", "t.n"], args: {},
  handler: async (ctx) => { readNotes(ctx); writeNotes(ctx); schedulesM(ctx); readsFiles(ctx); writesFiles(ctx); },
});
export const net = action({
  docs: "x", callers: { iframe: true }, fetch: ["a.example.com", "b.example.com"], pachca: { bot: ["chats:read", "messages:create"] }, calls: ["t.m"], args: {},
  handler: async (ctx) => { fetchesA(ctx); fetchesAB(ctx); botChats(ctx); schedulesM(ctx); },
});

// Отказ: у функции другого или меньше
export const otherTable = query({
  docs: "x", callers: { iframe: true }, db: { read: ["other"] }, files: "read", args: {},
  handler: async (ctx) => {
    // @ts-expect-error хелпер читает notes, функция только other
    readNotes(ctx);
    // @ts-expect-error файлы только на чтение
    writesFiles(ctx);
  },
});
export const otherWrite = mutation({
  docs: "x", callers: { iframe: true }, db: { read: ["notes"], write: ["other"] }, args: {},
  handler: async (ctx) => {
    // @ts-expect-error хелпер пишет в notes, функция только читает её
    writeNotes(ctx);
  },
});
export const writeOther = mutation({
  docs: "x", callers: { iframe: true }, db: { write: ["other"] }, args: {},
  handler: async (ctx) => {
    // @ts-expect-error хелпер читает notes, функция пишет только в other
    readNotes(ctx);
  },
});
export const noCalls = mutation({
  docs: "x", callers: { iframe: true }, args: {},
  handler: async (ctx) => {
    // @ts-expect-error у функции нет calls
    schedulesM(ctx);
  },
});
export const otherCalls = mutation({
  docs: "x", callers: { iframe: true }, calls: ["t.n"], args: {},
  handler: async (ctx) => {
    // @ts-expect-error у функции в calls только t.n
    schedulesM(ctx);
  },
});
export const fewerHosts = action({
  docs: "x", callers: { iframe: true }, fetch: ["a.example.com"], pachca: { bot: ["messages:create"] }, args: {},
  handler: async (ctx) => {
    // @ts-expect-error хелпер ходит ещё на b.example.com
    fetchesAB(ctx);
    // @ts-expect-error у функции нет скоупа chats:read
    botChats(ctx);
  },
});
export const otherHost = action({
  docs: "x", callers: { iframe: true }, fetch: ["b.example.com"], args: {},
  handler: async (ctx) => {
    // @ts-expect-error хелпер ходит на a.example.com
    fetchesA(ctx);
  },
});
