import { ok as success } from "../../src/server.ts";
// Хелпер с `Ctx<…>`: функция передаёт ему свой ctx, только если у неё есть всё, что хелпер объявил (таблицы, запись,
// функции calls, хосты, скоупы, функции других приложений). Права шире хелпера подходят, права уже или другие не компилируются. Проверяет tsc --noEmit.
import type { PachcaApi } from "../../src/generated/pachca.ts";
import {
  app, AppCallError, createFunctions, defineSchema, defineTable, v,
  type ApiFromModules, type CtxDecl, type FunctionNames, type HelperCtx, type InternalFromModules, type JobCall, type Validator,
} from "../../src/server.ts";

/** Как `_generated/apps.ts`: функции других приложений из контрактов `apps.ts`. */
declare module "../../src/server.ts" {
  interface AppContracts {
    lzvwvexo2ccq: {
      reports: {
        /** Выполняет вопрос */
        sql: { kind: "action"; args: { question: Validator<string, false>; limit: Validator<number, true> }; returns: Validator<{ rows: number }, false>; needsUser: true };
        saved: { kind: "query"; args: {}; returns: Validator<string[], false> };
        refresh: { kind: "job"; args: { day: Validator<string, false> }; returns: Validator<{ rows: number }, false> };
      };
    };
    crmcrmcrmcr1: { deals: { count: { kind: "query"; args: { stage: Validator<string, true> }; returns: Validator<number, false> } } };
  }
}
const metabaseApp = app({ id: "lzvwvexo2ccq" });
const crmApp = app({ id: "crmcrmcrmcr1" });

const schema = defineSchema({ notes: defineTable({ text: v.string() }), other: defineTable({ text: v.string() }) });
const { query, mutation, action, job, webhook, pachcaEvent } = createFunctions<typeof schema, PachcaApi, Names>();
const one = job({ docs: "x", type: "action", args: {}, handler: async () => success(null) });
const two = job({ docs: "x", type: "mutation", args: {}, handler: async () => success(null) });
const save = mutation({ docs: "x", args: { text: v.string() }, handler: async () => success(null) });
type Modules = { t: { one: typeof one; two: typeof two; save: typeof save } };
type Names = FunctionNames<Modules>;
declare const internal: InternalFromModules<Modules>;
export declare const api: ApiFromModules<Modules>;
type Ctx<D extends CtxDecl<Names>> = HelperCtx<typeof schema, PachcaApi, D>;

declare function readNotes(ctx: Ctx<{ db: { read: ["notes"] } }>): void;
declare function writeNotes(ctx: Ctx<{ db: { write: ["notes"] } }>): void;
declare function schedulesOne(ctx: Ctx<{ schedules: { bot: [typeof internal.t.one] } }>): void;
declare function readsSchedules(ctx: Ctx<{ schedules: { list: true } }>): void;
declare function saves(ctx: Ctx<{ calls: [typeof internal.t.save] }>): void;
declare function fetchesA(ctx: Ctx<{ fetch: ["a.example.com"] }>): void;
declare function fetchesAB(ctx: Ctx<{ fetch: ["a.example.com", "b.example.com"] }>): void;
declare function botChats(ctx: Ctx<{ pachca: { bot: ["chats:read"] } }>): void;
declare function readsFiles(ctx: Ctx<{ files: "read" }>): void;
declare function writesFiles(ctx: Ctx<{ files: "write" }>): void;

// Разрешено: у функции то же или шире
export const wide = query({
  docs: "x", callers: { ui: true }, db: { read: ["notes", "other"] }, files: "read", args: {},
  handler: async (ctx) => { readNotes(ctx); readsFiles(ctx);  return success(); },
});
export const writer = mutation({
  docs: "x", callers: { ui: true }, db: { write: ["notes"] }, files: "write", schedules: { list: true, bot: [internal.t.one, "t.two"] }, args: {},
  handler: async (ctx) => { readNotes(ctx); writeNotes(ctx); schedulesOne(ctx); readsFiles(ctx); writesFiles(ctx); readsSchedules(ctx);  return success(); },
});
export const net = action({
  docs: "x", callers: { ui: true }, fetch: ["a.example.com", "b.example.com"], pachca: { bot: ["chats:read", "messages:create"] }, schedules: { bot: [internal.t.one] }, calls: [internal.t.save], args: {},
  handler: async (ctx) => { fetchesA(ctx); fetchesAB(ctx); botChats(ctx); schedulesOne(ctx); saves(ctx);  return success(); },
});

// Отказ: у функции другого или меньше
export const otherTable = query({
  docs: "x", callers: { ui: true }, db: { read: ["other"] }, files: "read", args: {},
  handler: async (ctx) => {
    // @ts-expect-error хелпер читает notes, функция только other
    readNotes(ctx);
    // @ts-expect-error файлы только на чтение
    writesFiles(ctx);
   return success(); },
});
export const otherWrite = mutation({
  docs: "x", callers: { ui: true }, db: { read: ["notes"], write: ["other"] }, args: {},
  handler: async (ctx) => {
    // @ts-expect-error хелпер пишет в notes, функция только читает её
    writeNotes(ctx);
   return success(); },
});
export const writeOther = mutation({
  docs: "x", callers: { ui: true }, db: { write: ["other"] }, args: {},
  handler: async (ctx) => {
    // @ts-expect-error хелпер читает notes, функция пишет только в other
    readNotes(ctx);
   return success(); },
});
export const noSchedules = mutation({
  docs: "x", callers: { ui: true }, args: {},
  handler: async (ctx) => {
    // @ts-expect-error у функции нет schedules
    schedulesOne(ctx);
   return success(); },
});
export const otherSchedules = mutation({
  docs: "x", callers: { ui: true }, schedules: { bot: [internal.t.two] }, args: {},
  handler: async (ctx) => {
    // @ts-expect-error у функции в schedules только t.two
    schedulesOne(ctx);
   return success(); },
});
export const fewerHosts = action({
  docs: "x", callers: { ui: true }, fetch: ["a.example.com"], pachca: { bot: ["messages:create"] }, args: {},
  handler: async (ctx) => {
    // @ts-expect-error хелпер ходит ещё на b.example.com
    fetchesAB(ctx);
    // @ts-expect-error у функции нет скоупа chats:read
    botChats(ctx);
   return success(); },
});
export const otherHost = action({
  docs: "x", callers: { ui: true }, fetch: ["b.example.com"], args: {},
  handler: async (ctx) => {
    // @ts-expect-error хелпер ходит на a.example.com
    fetchesA(ctx);
   return success(); },
});

export const readerSchedules = query({
  docs: "x", schedules: { list: true }, args: {},
  handler: async (ctx) => {
    readsSchedules(ctx);
    // @ts-expect-error запрос только читает расписания
    schedulesOne(ctx);
   return success(); },
});

// Функции других приложений: ссылки из apps.ts в `apps`, вызов `ctx.apps(приложение).сторона.модуль.функция(…)`
declare function runsReport(ctx: Ctx<{ apps: { user: [typeof metabaseApp.reports.sql] } }>): void;
declare function countsDeals(ctx: Ctx<{ apps: { bot: [typeof crmApp.deals.count] } }>): void;

export const otherApps = action({
  docs: "x", callers: { ui: true }, apps: { user: [metabaseApp.reports.sql, metabaseApp.reports.saved], bot: [metabaseApp.reports.refresh, crmApp.deals.count] }, args: {},
  handler: async (ctx) => {
    const { rows } = (await ctx.apps(metabaseApp).user.reports.sql({ question: "Продажи" }, { idempotencyKey: "k-1" }))._unsafeUnwrap();
    const total: number = rows;
    const saved: string[] = (await ctx.apps(metabaseApp).user.reports.saved({}))._unsafeUnwrap();
    // Задание другого приложения от бота возвращает свой номер
    const id: number = (await ctx.apps(metabaseApp).bot.reports.refresh({ day: "2026-12-02" }))._unsafeUnwrap();
    const deals: number = (await ctx.apps(crmApp).bot.deals.count({}))._unsafeUnwrap();
    // Хелпер, которому нужна часть объявленного, берёт тот же ctx
    runsReport(ctx);
    countsDeals(ctx);
    // @ts-expect-error аргумент не того типа
    await ctx.apps(metabaseApp).user.reports.sql({ question: 1 });
    // @ts-expect-error нет обязательного аргумента
    await ctx.apps(metabaseApp).user.reports.sql({});
    // @ts-expect-error функция объявлена только от имени сотрудника
    await ctx.apps(metabaseApp).bot.reports.sql({ question: "Продажи" });
    // @ts-expect-error стороны user у crm в объявлении нет
    await ctx.apps(crmApp).user.deals.count({});
    // @ts-expect-error такого приложения в объявлении нет
    ctx.apps(app({ id: "salessales12" }));
    // @ts-expect-error приложение это переменная из apps.ts, а не строка
    ctx.apps("metabase");
    // @ts-expect-error ключ повтора это строка
    await ctx.apps(metabaseApp).user.reports.saved({}, { idempotencyKey: 1 });
    return success(total + saved.length + id + deals);
  },
});
export const lessApps = action({
  docs: "x", callers: { ui: true }, apps: { bot: [metabaseApp.reports.saved] }, args: {},
  handler: async (ctx) => {
    // @ts-expect-error хелпер вызывает reports.sql от имени сотрудника, функция только reports.saved от бота
    runsReport(ctx);
    // @ts-expect-error приложения crm в объявлении нет
    countsDeals(ctx);
   return success(); },
});
export const noApps = action({
  docs: "x", callers: { ui: true }, args: {},
  handler: async (ctx) => {
    // @ts-expect-error без apps в объявлении ctx.apps нет
    ctx.apps(metabaseApp);
   return success(); },
});
/** Аргументы и результат другого приложения как описания: своя функция принимает и возвращает то же. */
export const reuse = action({
  docs: "x", callers: { ui: true, api: true }, args: { ...metabaseApp.reports.sql.args, note: v.string() }, returns: metabaseApp.reports.sql.returns, apps: { user: [metabaseApp.reports.sql] },
  handler: async (ctx, { note: _, ...args }) => ctx.apps(metabaseApp).user.reports.sql(args),
});
// @ts-expect-error функции нет в контракте
void metabaseApp.reports.drop;
// @ts-expect-error модуля нет в контракте
void crmApp.reports;
// @ts-expect-error функция с правами сотрудника от бота не вызывается
action({ docs: "x", callers: { ui: true }, apps: { bot: [metabaseApp.reports.sql] }, args: {}, handler: async () => { return success(); } });
// @ts-expect-error функции называют ссылками из apps.ts, а не строками
action({ docs: "x", callers: { ui: true }, apps: { user: ["reports.sql"] }, args: {}, handler: async () => { return success(); } });
// @ts-expect-error функции делят по исполнителю, а не по приложению
action({ docs: "x", callers: { ui: true }, apps: { metabase: { user: [metabaseApp.reports.sql] } }, args: {}, handler: async () => { return success(); } });
// @ts-expect-error у запроса нет других приложений
query({ docs: "x", callers: { ui: true }, apps: { user: [metabaseApp.reports.sql] }, args: {}, handler: async () => { return success(); } });
// @ts-expect-error у мутации нет других приложений
mutation({ docs: "x", callers: { ui: true }, apps: { bot: [metabaseApp.reports.saved] }, args: {}, handler: async () => { return success(); } });

// Чужое задание внутри своего: описание для ctx.job.call, прямого вызова нет
export const nightly = job({
  docs: "x", type: "action", apps: { user: [metabaseApp.reports.sql], bot: [metabaseApp.reports.refresh, crmApp.deals.count] }, args: {},
  handler: async (ctx) => {
    const deals: number = (await ctx.apps(crmApp).bot.deals.count({ stage: "new" }))._unsafeUnwrap();
    // @ts-expect-error задание другого приложения не вызвать напрямую
    ctx.apps(metabaseApp).bot.reports.refresh({ day: "2026-12-02" });
    // @ts-expect-error аргументы задания другого приложения
    ctx.job.call(ctx.apps(metabaseApp).bot.reports.refresh, { day: deals });
    // @ts-expect-error ждать можно задание, а не действие
    ctx.job.call(ctx.apps(metabaseApp).user.reports.sql, { question: "Продажи" });
    const call: JobCall<{ rows: number }> = ctx.job.call(ctx.apps(metabaseApp).bot.reports.refresh, { day: "2026-12-02" });
    return call;
  },
});
export const jobUser = action({
  docs: "x", callers: { ui: true }, apps: { user: [metabaseApp.reports.refresh] }, args: {},
  handler: async (ctx) => {
    // @ts-expect-error от имени сотрудника задание другого приложения ждут из своего job
    await ctx.apps(metabaseApp).user.reports.refresh({ day: "2026-12-02" });
   return success(); },
});
// @ts-expect-error транзакция вызывает у других приложений только задания
job({ docs: "x", type: "mutation", apps: { bot: [crmApp.deals.count] }, args: {}, handler: async () => { return success(); } });
job({ docs: "x", type: "mutation", apps: { bot: [metabaseApp.reports.refresh] }, args: {}, handler: async (ctx) => ctx.job.call(ctx.apps(metabaseApp).bot.reports.refresh, { day: "2026-12-02" }) });

// Вебхук и фоновое событие работают без сотрудника, прямое обращение с ним
export const hookApps = webhook({ docs: "x", allow: ["10.0.0.0/8"], apps: { bot: [crmApp.deals.count] }, handler: async (ctx) => success(void ((await ctx.apps(crmApp).bot.deals.count({}))._unsafeUnwrap())) });
export const eventApps = pachcaEvent({ docs: "x", match: { event: "message.new", addressing: "none" }, apps: { bot: [crmApp.deals.count] }, handler: async (ctx) => success(void ((await ctx.apps(crmApp).bot.deals.count({}))._unsafeUnwrap())) });
export const clickApps = pachcaEvent({
  docs: "x", match: { event: "button.click", data: "report" }, apps: { user: [metabaseApp.reports.sql] },
  handler: async (ctx) => success(void ((await ctx.apps(metabaseApp).user.reports.sql({ question: "Продажи" }))._unsafeUnwrap())),
});
// @ts-expect-error у вебхука нет сотрудника
webhook({ docs: "x", allow: ["10.0.0.0/8"], apps: { user: [metabaseApp.reports.sql] }, handler: async () => { return success(); } });
// @ts-expect-error у фонового события нет сотрудника
pachcaEvent({ docs: "x", match: { event: "message.new", addressing: "none" }, apps: { user: [metabaseApp.reports.sql] }, handler: async () => { return success(); } });

export const refusal = (e: unknown): string | null => (e instanceof AppCallError ? `${e.app} ${e.fn} ${e.code} ${e.status} ${e.appUrl ?? ""}` : null);
