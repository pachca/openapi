// Хелпер с `Ctx<…>`: функция передаёт ему свой ctx, только если у неё есть всё, что хелпер объявил (таблицы, запись,
// функции calls, хосты, скоупы, функции других приложений). Права шире хелпера подходят, права уже или другие не компилируются. Проверяет tsc --noEmit.
import type { PachcaApi } from "../../src/generated/pachca.ts";
import { AppCallError, createFunctions, defineSchema, defineTable, v, type AppsDeclOf, type CtxDecl, type HelperCtx } from "../../src/server.ts";

const schema = defineSchema({ notes: defineTable({ text: v.string() }), other: defineTable({ text: v.string() }) });
type Names = "t.m" | "t.n";
/** Как `_generated/apps.ts`: функции других приложений из контрактов `apps/<имя>.json`. */
type Apps = {
  metabase: {
    "reports.sql": { args: { question: string }; returns: { rows: number } };
    "reports.saved": { args: Record<string, never>; returns: string[] };
    "reports.refresh": { args: { day: string }; returns: number };
  };
  crm: { "deals.count": { args: { stage?: string }; returns: number } };
};
const metabase = { kind: "app", name: "metabase" } as const;
const crm = { kind: "app", name: "crm" } as const;
type Ctx<D extends CtxDecl & { calls?: readonly Names[]; apps?: AppsDeclOf<Apps> }> = HelperCtx<typeof schema, PachcaApi, D, Apps>;
const { query, mutation, action, internalAction, job, webhook, pachcaEvent } = createFunctions<typeof schema, PachcaApi, Names, Apps>();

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
  docs: "x", callers: { ui: true }, db: { read: ["notes", "other"] }, files: "read", args: {},
  handler: async (ctx) => { readNotes(ctx); readsFiles(ctx); },
});
export const writer = mutation({
  docs: "x", callers: { ui: true }, db: { write: ["notes"] }, files: "write", calls: ["t.m", "t.n"], args: {},
  handler: async (ctx) => { readNotes(ctx); writeNotes(ctx); schedulesM(ctx); readsFiles(ctx); writesFiles(ctx); },
});
export const net = action({
  docs: "x", callers: { ui: true }, fetch: ["a.example.com", "b.example.com"], pachca: { bot: ["chats:read", "messages:create"] }, calls: ["t.m"], args: {},
  handler: async (ctx) => { fetchesA(ctx); fetchesAB(ctx); botChats(ctx); schedulesM(ctx); },
});

// Отказ: у функции другого или меньше
export const otherTable = query({
  docs: "x", callers: { ui: true }, db: { read: ["other"] }, files: "read", args: {},
  handler: async (ctx) => {
    // @ts-expect-error хелпер читает notes, функция только other
    readNotes(ctx);
    // @ts-expect-error файлы только на чтение
    writesFiles(ctx);
  },
});
export const otherWrite = mutation({
  docs: "x", callers: { ui: true }, db: { read: ["notes"], write: ["other"] }, args: {},
  handler: async (ctx) => {
    // @ts-expect-error хелпер пишет в notes, функция только читает её
    writeNotes(ctx);
  },
});
export const writeOther = mutation({
  docs: "x", callers: { ui: true }, db: { write: ["other"] }, args: {},
  handler: async (ctx) => {
    // @ts-expect-error хелпер читает notes, функция пишет только в other
    readNotes(ctx);
  },
});
export const noCalls = mutation({
  docs: "x", callers: { ui: true }, args: {},
  handler: async (ctx) => {
    // @ts-expect-error у функции нет calls
    schedulesM(ctx);
  },
});
export const otherCalls = mutation({
  docs: "x", callers: { ui: true }, calls: ["t.n"], args: {},
  handler: async (ctx) => {
    // @ts-expect-error у функции в calls только t.n
    schedulesM(ctx);
  },
});
export const fewerHosts = action({
  docs: "x", callers: { ui: true }, fetch: ["a.example.com"], pachca: { bot: ["messages:create"] }, args: {},
  handler: async (ctx) => {
    // @ts-expect-error хелпер ходит ещё на b.example.com
    fetchesAB(ctx);
    // @ts-expect-error у функции нет скоупа chats:read
    botChats(ctx);
  },
});
export const otherHost = action({
  docs: "x", callers: { ui: true }, fetch: ["b.example.com"], args: {},
  handler: async (ctx) => {
    // @ts-expect-error хелпер ходит на a.example.com
    fetchesA(ctx);
  },
});

// Функции других приложений: `ctx.apps(приложение).сторона.модуль.функция(…)` по объявлению `apps`
declare function runsReport(ctx: Ctx<{ apps: { metabase: { user: ["reports.sql"] } } }>): void;
declare function countsDeals(ctx: Ctx<{ apps: { crm: { bot: ["deals.count"] } } }>): void;

export const otherApps = action({
  docs: "x", callers: { ui: true }, apps: { metabase: { user: ["reports.sql", "reports.saved"], bot: ["reports.refresh"] }, crm: { bot: ["deals.count"] } }, args: {},
  handler: async (ctx) => {
    const { rows } = await ctx.apps(metabase).user.reports.sql({ question: "Продажи" }, { idempotencyKey: "k-1" });
    const total: number = rows;
    const saved: string[] = await ctx.apps(metabase).user.reports.saved({});
    // Задание другого приложения возвращает свой номер
    const id: number = await ctx.apps(metabase).bot.reports.refresh({ day: "2026-12-02" });
    const deals: number = await ctx.apps(crm).bot.deals.count({});
    // Хелпер, которому нужна часть объявленного, берёт тот же ctx
    runsReport(ctx);
    countsDeals(ctx);
    // @ts-expect-error аргумент не того типа
    await ctx.apps(metabase).user.reports.sql({ question: 1 });
    // @ts-expect-error нет обязательного аргумента
    await ctx.apps(metabase).user.reports.sql({});
    // @ts-expect-error функция объявлена только от имени сотрудника
    await ctx.apps(metabase).bot.reports.sql({ question: "Продажи" });
    // @ts-expect-error стороны user у crm в объявлении нет
    await ctx.apps(crm).user.deals.count({});
    // @ts-expect-error такого приложения в объявлении нет
    ctx.apps({ kind: "app", name: "sales" });
    // @ts-expect-error приложение это переменная из _generated/apps, а не строка
    ctx.apps("metabase");
    // @ts-expect-error ключ повтора это строка
    await ctx.apps(metabase).user.reports.saved({}, { idempotencyKey: 1 });
    return total + saved.length + id + deals;
  },
});
export const lessApps = action({
  docs: "x", callers: { ui: true }, apps: { metabase: { bot: ["reports.saved"] } }, args: {},
  handler: async (ctx) => {
    // @ts-expect-error хелпер вызывает reports.sql от имени сотрудника, функция только reports.saved от бота
    runsReport(ctx);
    // @ts-expect-error приложения crm в объявлении нет
    countsDeals(ctx);
  },
});
export const noApps = action({
  docs: "x", callers: { ui: true }, args: {},
  handler: async (ctx) => {
    // @ts-expect-error без apps в объявлении ctx.apps нет
    ctx.apps(metabase);
  },
});
// @ts-expect-error приложения нет среди контрактов apps/*.json
action({ docs: "x", callers: { ui: true }, apps: { sales: { user: ["plan.fact"] } }, args: {}, handler: async () => {} });
// @ts-expect-error функции нет в контракте
action({ docs: "x", callers: { ui: true }, apps: { metabase: { user: ["reports.drop"] } }, args: {}, handler: async () => {} });
// @ts-expect-error у запроса нет других приложений
query({ docs: "x", callers: { ui: true }, apps: { metabase: { user: ["reports.sql"] } }, args: {}, handler: async () => {} });
// @ts-expect-error у мутации нет других приложений
mutation({ docs: "x", callers: { ui: true }, apps: { metabase: { bot: ["reports.saved"] } }, args: {}, handler: async () => {} });

// В фоне сотрудника нет: другие приложения вызывает только бот
export const nightly = internalAction({
  docs: "x", apps: { metabase: { bot: ["reports.refresh"] } }, args: {},
  handler: async (ctx): Promise<void> => {
    await ctx.apps(metabase).bot.reports.refresh({ day: "2026-12-02" });
    // @ts-expect-error стороны user в фоне нет
    ctx.apps(metabase).user;
  },
});
export const jobApps = job({ docs: "x", callers: { ui: true }, apps: { crm: { bot: ["deals.count"] } }, args: {}, handler: async (ctx) => ctx.apps(crm).bot.deals.count({ stage: "new" }) });
export const hookApps = webhook({ docs: "x", allow: ["10.0.0.0/8"], apps: { crm: { bot: ["deals.count"] } }, handler: async (ctx): Promise<void> => void (await ctx.apps(crm).bot.deals.count({})) });
export const eventApps = pachcaEvent("message.new", { docs: "x", apps: { crm: { bot: ["deals.count"] } }, handler: async (ctx): Promise<void> => void (await ctx.apps(crm).bot.deals.count({})) });
// @ts-expect-error у внутреннего действия нет сотрудника
internalAction({ docs: "x", apps: { metabase: { user: ["reports.sql"] } }, args: {}, handler: async () => {} });
// @ts-expect-error у задания нет сотрудника
job({ docs: "x", callers: { ui: true }, apps: { metabase: { user: ["reports.sql"] } }, args: {}, handler: async () => {} });
// @ts-expect-error у вебхука нет сотрудника
webhook({ docs: "x", allow: ["10.0.0.0/8"], apps: { metabase: { user: ["reports.sql"] } }, handler: async () => {} });
// @ts-expect-error у события нет сотрудника
pachcaEvent("message.new", { docs: "x", apps: { metabase: { user: ["reports.sql"] } }, handler: async () => {} });

export const refusal = (e: unknown): string | null => (e instanceof AppCallError ? `${e.app} ${e.fn} ${e.code} ${e.status} ${e.appUrl ?? ""}` : null);
