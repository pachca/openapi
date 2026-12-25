import {
  bot, createFunctions, cron, defineSchema, v,
  type JobContinuation, type ApiFromModules, type InternalFromModules,
} from "../../src/server.ts";
import type { PachcaApi } from "../../src/generated/pachca.ts";

type Apps = { metabase: {
  "reports.today": { args: {}; returns: number; needsUser: true };
  "reports.public": { args: {}; returns: number };
} };
type Names = "reports.next" | "reports.save" | "reports.daily" | "reports.start";
const schema = defineSchema({});
const { action, job, mutation } = createFunctions<typeof schema, PachcaApi, Names, Apps>();
const quiz = bot({ name: "quiz", scopes: ["chats:read"] });
const daily = job({
  docs: "Читает чаты", args: { days: v.number() }, pachca: { user: ["chats:read"] },
  scheduler: { continue: ["reports.next"] },
  handler: async (ctx, { days }): Promise<JobContinuation> => {
    if (ctx.job.startedAt < ctx.job.scheduledAt) throw new Error("Слишком рано");
    return ctx.scheduler.continue({ handler: refs.reports.next, args: { days } });
  },
});
const next = job({ docs: "Продолжает", args: { days: v.number() }, handler: async (_, a) => a.days });
const save = mutation({ docs: "Записывает", args: {}, handler: async () => 1 });
const start = mutation({ docs: "Запуск", callers: { ui: true }, args: {}, handler: async () => 1 });
type Modules = { reports: { daily: typeof daily; next: typeof next; save: typeof save; start: typeof start } };
declare const refs: InternalFromModules<Modules>;
declare const api: ApiFromModules<Modules>;

// @ts-expect-error у внутреннего задания нет точки входа
void api.reports.daily;
// @ts-expect-error в cron нельзя работать с личными правами
cron({ as: "bot", name: "Чаты", interval: 60000, handler: refs.reports.daily, args: { days: 1 } });
cron({ as: "bot", name: "Продолжение", cron: "15 9 * * *", handler: refs.reports.next, args: { days: 1 } });

action({
  docs: "Старт", callers: { ui: true }, args: {},
  scheduler: { user: ["reports.daily"], bot: ["reports.save", "reports.start", "reports.daily"] },
  pachca: { as: { quiz: ["chats:read"] } },
  handler: async (ctx) => {
    ctx.pachca.as(quiz);
    // @ts-expect-error другой бот не объявлен
    ctx.pachca.as(bot({ name: "another", scopes: ["chats:read"] }));
    // @ts-expect-error право бота не выдано
    await ctx.pachca.as(quiz).messages.createMessage({});
    const options = { name: "День", handler: refs.reports.daily, args: { days: 1 }, delay: 5000 };
    // @ts-expect-error передать нужно именно сотрудника
    await ctx.scheduler.create({ ...options, as: "bot" });
    // @ts-expect-error обязательный исполнитель
    await ctx.scheduler.create(options);
    // @ts-expect-error аргумент days должен быть числом
    await ctx.scheduler.create({ ...options, as: "user", args: { days: "один" } });
    // @ts-expect-error только job может продолжиться
    ctx.scheduler.continue({ handler: refs.reports.next, args: { days: 1 } });
    // @ts-expect-error mutation должна быть внутренней
    await ctx.scheduler.create({ ...options, as: "bot", handler: api.reports.start, args: {} });
    await ctx.scheduler.create({ ...options, as: "bot", handler: refs.reports.save, args: {} });
    return ctx.scheduler.create({ ...options, as: "user" });
  },
});

// @ts-expect-error функция доступна только от сотрудника
job({ docs: "Данные", args: {}, apps: { metabase: { bot: ["reports.today"] } }, handler: () => 1 });
