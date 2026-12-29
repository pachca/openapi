import { ok as success } from "../../src/server.ts";
// Задания: тип обработчика, шаги со своими правами, переходы `ctx.job.next` и вложенные задания `ctx.job.call`. Проверяет tsc --noEmit.
import type { PachcaApi } from "../../src/generated/pachca.ts";
import {
  err, connector, createFunctions, defineSchema, defineTable, v,
  type ApiFromModules, type FunctionNames, type FunctionRef, type InternalFromModules, type JobCall, type JobNext,
} from "../../src/server.ts";

const schema = defineSchema({ reports: defineTable({ month: v.string(), total: v.number(), owner: v.string() }), other: defineTable({ text: v.string() }) });
const { job, mutation, query, action } = createFunctions<typeof schema, PachcaApi, Names>();
const github = connector({ name: "github", hosts: ["api.github.com"] });

const collect = job({ docs: "Собирает показатели", type: "mutation", args: { month: v.string() }, returns: v.number(), db: { read: ["reports"] }, handler: async () => success(1) });
const latest = query({ docs: "Последний отчёт", args: {}, returns: v.union(v.string(), v.null()), db: { read: ["reports"] }, handler: async () => success(null) });
const mark = mutation({ docs: "Отмечает", args: {}, handler: async () => success(null) });
const load = action({ docs: "Загружает", callers: { ui: true }, args: {}, handler: async () => success(null) });

const build = job({
  docs: "Собирает отчёт за месяц", callers: { ui: true, api: true }, type: "action", args: { month: v.string() }, returns: v.number(),
  calls: [internal("reports.latest"), internal("reports.collect")], pachca: { user: ["messages:create"] },
  handler: async (ctx, { month }) => {
    const { id, attempt, deadline }: { id: number; attempt: number; deadline: number } = ctx.job;
    const step: string | null = ctx.job.step;
    void [id, attempt, deadline, step];
    await ctx.runQuery(internal("reports.latest"), {});
    // @ts-expect-error задание не вызывают через runMutation
    await ctx.runMutation(internal("reports.collect"), { month });
    // @ts-expect-error шага нет
    ctx.job.next("publish", {});
    // @ts-expect-error у шага save обязателен total
    ctx.job.next("save", { month });
    // @ts-expect-error итог задания число, а поле month строка
    ctx.job.next("save", { month: ctx.job.call(internal("reports.collect"), { month }), total: 1 });
    // @ts-expect-error аргументы вложенного задания
    ctx.job.call(internal("reports.collect"), { month: 12 });
    // @ts-expect-error ждать можно задание, а не запрос
    ctx.job.call(internal("reports.latest"), {});
    // @ts-expect-error задержка в миллисекундах числом
    ctx.job.next("poll", { page: 1 }, { delay: "5s" });
    // @ts-expect-error внутри задания новые запуски не ставят
    void ctx.schedules.create;
    // @ts-expect-error чтение правил не объявлено
    void ctx.schedules.list;
    await ctx.schedules.pause("s-1");
    if (attempt > 1) return ctx.job.next("poll", { page: 1 }, { delay: 5000 });
    const next: JobNext = ctx.job.next("save", { month, total: ctx.job.call(internal("reports.collect"), { month }, { delay: 1000 }) });
    return next;
  },
  steps: {
    poll: {
      docs: "Ждёт выгрузку", type: "action", args: { page: v.number() }, fetch: ["api.example.com", github], calls: ["reports.mark"], schedules: { list: true },
      handler: async (ctx, { page }) => {
        const r = (await ctx.fetch("https://api.example.com/export", { signal: AbortSignal.timeout(5000) }))._unsafeUnwrap();
        await ctx.fetch("https://api.github.com/repos");
        await ctx.schedules.list();
        // @ts-expect-error права входа шагу не достаются
        void ctx.pachca;
        // @ts-expect-error collect не объявлен у этого шага
        ctx.job.call(internal("reports.collect"), { month: "2026-12" });
        // Шаг возвращается к себе или к любому шагу задания
        return r.ok ? ctx.job.next("save", { month: "2026-12", total: success(0) }) : ctx.job.next("poll", { page: page + 1 }, { delay: 5000 });
      },
    },
    save: {
      docs: "Сохраняет отчёт", type: "mutation", args: { month: v.string(), total: v.result(v.number()) }, db: { write: ["reports"] },
      handler: async (ctx, report) => {
        if (!ctx.actor) return err({ code: "employee", message: "Отчёт собирают от имени сотрудника" });
        await ctx.db.insert("reports", { month: report.month, total: report.total._unsafeUnwrap(), owner: ctx.actor.id });
        // @ts-expect-error таблица не объявлена у шага
        await ctx.db.insert("other", { text: "x" });
        // @ts-expect-error транзакция не вызывает функции
        void ctx.runQuery;
        return report.total;
      },
    },
  },
});

type Modules = { reports: { build: typeof build; collect: typeof collect; latest: typeof latest; mark: typeof mark; load: typeof load } };
// Имена пишутся явно: шаг build ссылается на функции своего же файла
type Names = "reports.build" | "reports.collect" | "reports.latest" | "reports.mark" | "reports.load";
type Refs = {
  "reports.collect": FunctionRef<"job", { month: string }, number, "reports.collect">;
  "reports.latest": FunctionRef<"query", {}, string | null, "reports.latest">;
};
declare function internal<N extends keyof Refs>(name: N): Refs[N];
declare const refs: InternalFromModules<Modules>;
declare const api: ApiFromModules<Modules>;

// Ссылки из модулей те же: у открытого задания итог всего задания, а не переход
export const names: FunctionNames<Modules> extends Names ? (Names extends FunctionNames<Modules> ? true : false) : false = true;
export const collectRef: Refs["reports.collect"] = refs.reports.collect;
export const latestRef: Refs["reports.latest"] = refs.reports.latest;
export const buildRef: FunctionRef<"job", { month: string }, number, "reports.build"> & { readonly _needsUser: true } = api.reports.build;

// Без шагов: задание возвращает вложенное, его итог становится итогом задания
const wait = job({ docs: "Ждёт показатели", type: "action", calls: [refs.reports.collect], args: {}, handler: async (ctx) => ctx.job.call(refs.reports.collect, { month: "2026-12" }) });
declare const waited: ApiFromModules<{ w: { wait: typeof open } }>;
const open = job({ docs: "Открытое", type: "action", callers: { ui: true }, calls: [refs.reports.collect], args: {}, handler: async (ctx) => ctx.job.call(refs.reports.collect, { month: "2026-12" }) });
export const waitRef: FunctionRef<"job", {}, number> = waited.w.wait;
void wait;

// @ts-expect-error нужен type
job({ docs: "x", args: {}, handler: async () => success(null) });
// @ts-expect-error тип action или mutation
job({ docs: "x", type: "query", args: {}, handler: async () => success(null) });
// @ts-expect-error задание с шагами объявляет итог
job({ docs: "x", type: "action", args: {}, handler: async () => success(null), steps: { save: { docs: "x", type: "mutation", args: {}, handler: async () => success(null) } } });
// @ts-expect-error задание, открытое внешнему API, объявляет итог
job({ docs: "x", type: "action", callers: { api: true }, args: {}, handler: async () => success(1) });
// @ts-expect-error действие не работает с базой напрямую
job({ docs: "x", type: "action", db: { read: ["reports"] }, args: {}, handler: async () => success(null) });
// @ts-expect-error транзакция не ходит в сеть
job({ docs: "x", type: "mutation", fetch: ["api.example.com"], args: {}, handler: async () => success(null) });
// @ts-expect-error транзакция не ходит в Пачку
job({ docs: "x", type: "mutation", pachca: { bot: ["messages:create"] }, args: {}, handler: async () => success(null) });
// @ts-expect-error транзакция вызывает только задания
job({ docs: "x", type: "mutation", calls: [refs.reports.latest], args: {}, handler: async () => success(null) });
// @ts-expect-error чтение правил бывает только у type: "action"
job({ docs: "x", type: "mutation", schedules: { list: true }, args: {}, handler: async () => success(null) });
// @ts-expect-error задание не ставит новых запусков
job({ docs: "x", type: "action", schedules: { bot: [refs.reports.collect] }, args: {}, handler: async () => success(null) });
// @ts-expect-error действие другим действием не вызывают
job({ docs: "x", type: "action", calls: [api.reports.load], args: {}, handler: async () => success(null) });
// @ts-expect-error обработчик возвращает не итог задания
job({ docs: "x", type: "action", args: {}, returns: v.number(), handler: async () => success("x") });
// @ts-expect-error итог вложенного задания не подходит итогу этого
job({ docs: "x", type: "action", calls: [refs.reports.collect], args: {}, returns: v.string(), handler: async (ctx) => ctx.job.call(refs.reports.collect, { month: "x" }) });
// @ts-expect-error вложенное задание стоит только в поле аргументов шага
job({ docs: "x", type: "action", calls: [refs.reports.collect], args: {}, returns: v.array(v.number()), handler: async (ctx) => success([ctx.job.call(refs.reports.collect, { month: "x" })]) });

// @ts-expect-error у шага своих вызывающих нет
job({ docs: "x", type: "action", args: {}, returns: v.null(), handler: async () => success(null), steps: { save: { docs: "x", type: "mutation", callers: { ui: true }, args: {}, handler: async () => success(null) } } });
// @ts-expect-error итог один на всё задание
job({ docs: "x", type: "action", args: {}, returns: v.null(), handler: async () => success(null), steps: { save: { docs: "x", type: "mutation", returns: v.null(), args: {}, handler: async () => success(null) } } });
// @ts-expect-error шагу нужен type
job({ docs: "x", type: "action", args: {}, returns: v.null(), handler: async () => success(null), steps: { save: { docs: "x", args: {}, handler: async () => success(null) } } });
// @ts-expect-error шагу нужен docs
job({ docs: "x", type: "action", args: {}, returns: v.null(), handler: async () => success(null), steps: { save: { type: "mutation", args: {}, handler: async () => success(null) } } });
// @ts-expect-error шагу нужны args
job({ docs: "x", type: "action", args: {}, returns: v.null(), handler: async () => success(null), steps: { save: { docs: "x", type: "mutation", handler: async () => success(null) } } });
// @ts-expect-error у шага-транзакции сети нет
job({ docs: "x", type: "action", args: {}, returns: v.null(), handler: async () => success(null), steps: { save: { docs: "x", type: "mutation", fetch: ["api.example.com"], args: {}, handler: async () => success(null) } } });
// @ts-expect-error у шага-действия базы нет
job({ docs: "x", type: "action", args: {}, returns: v.null(), handler: async () => success(null), steps: { save: { docs: "x", type: "action", db: { write: ["reports"] }, args: {}, handler: async () => success(null) } } });
// @ts-expect-error неизвестное поле внутри db шага
job({ docs: "x", type: "action", args: {}, returns: v.null(), handler: async () => success(null), steps: { save: { docs: "x", type: "mutation", db: { insert: ["reports"] }, args: {}, handler: async () => success(null) } } });
// @ts-expect-error шаг возвращает итог задания
job({ docs: "x", type: "action", args: {}, returns: v.null(), handler: async () => success(null), steps: { save: { docs: "x", type: "mutation", args: {}, handler: async () => success("готово") } } });

// Описание перехода бывает только у задания
mutation({ docs: "x", args: {}, handler: async (ctx) => {
  // @ts-expect-error у мутации нет ctx.job
  return ctx.job;
} });
