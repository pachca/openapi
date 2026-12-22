// Расписания: объявление `cron` в коде, методы `ctx.scheduler` и `ctx.run`. Что не компилируется, помечено @ts-expect-error.
// Проверяет tsc --noEmit.
import type { PachcaApi } from "../../src/generated/pachca.ts";
import { createFunctions, defineSchema, defineTable, v, type ApiFromModules, type FunctionRef, type HelperCtx, type Id, type InternalFromModules } from "../../src/server.ts";

const schema = defineSchema({ notes: defineTable({ text: v.string() }) });
type Names = "digest.post" | "digest.clean" | "digest.other";
const { action, cron, internalAction, internalMutation, job, mutation, query, webhook, widget } = createFunctions<typeof schema, PachcaApi, Names>();

// Расписание в коде
export const morning = cron({ docs: "Сводка по будням в 9:00", run: "digest.post", args: { chatId: 198, tags: ["a", null] }, cron: "0 9 * * 1-5", timezone: "Europe/Moscow" });
export const cleanup = cron({ docs: "Убирает старое", run: "digest.clean", args: {}, every: { hours: 6 }, missed: "last" });
// @ts-expect-error cron без часового пояса
cron({ docs: "Без пояса", run: "digest.post", args: {}, cron: "0 9 * * *" });
// @ts-expect-error cron и every вместе
cron({ docs: "Оба", run: "digest.post", args: {}, cron: "0 9 * * *", timezone: "UTC", every: { hours: 1 } });
// @ts-expect-error без времени
cron({ docs: "Когда", run: "digest.post", args: {} });
// @ts-expect-error интервал это minutes или hours
cron({ docs: "Дни", run: "digest.post", args: {}, every: { days: 1 } });
// @ts-expect-error функции нет в приложении
cron({ docs: "Нет такой", run: "digest.none", args: {}, every: { hours: 1 } });
// @ts-expect-error без args
cron({ docs: "Без аргументов", run: "digest.post", every: { hours: 1 } });
// @ts-expect-error аргументы это JSON
cron({ docs: "Дата", run: "digest.post", args: { at: new Date() }, every: { hours: 1 } });
// @ts-expect-error без docs
cron({ run: "digest.post", args: {}, every: { hours: 1 } });
// @ts-expect-error missed только skip и last
cron({ docs: "Все", run: "digest.post", args: {}, every: { hours: 1 }, missed: "all" });
// @ts-expect-error от имени сотрудника расписание не запускается
cron({ docs: "Чьё", run: "digest.post", args: {}, every: { hours: 1 }, as: "user" });

// Расписание не функция: в api и internal его нет
declare const api: ApiFromModules<{ digest: { morning: typeof morning } }>;
declare const internal: InternalFromModules<{ digest: { morning: typeof morning } }>;
// @ts-expect-error расписание не вызывают
void api.digest.morning;
// @ts-expect-error расписание не вызывают
void internal.digest.morning;

declare const post: FunctionRef<"action", { chatId: number }, null, "digest.post">;
declare const clean: FunctionRef<"mutation", {}, null, "digest.clean">;
declare const other: FunctionRef<"job", {}, null, "digest.other">;
declare const count: FunctionRef<"query", {}, number, "digest.clean">;
declare const id: Id<"_schedules">;
declare const run: Id<"_scheduled">;

export const save = mutation({
  docs: "Настраивает сводку",
  callers: { ui: true },
  db: { read: ["_schedules", "_scheduled"] },
  calls: ["digest.post", "digest.clean"],
  args: { hour: v.number() },
  handler: async (ctx, { hour }) => {
    const s = ctx.scheduler;
    const created: Id<"_schedules"> = await s.create({ name: "digest-1", title: "Сводка", run: post, args: { chatId: 198 }, cron: `0 ${hour} * * *`, timezone: "Europe/Moscow", missed: "last" });
    await s.create({ name: "clean", run: clean, args: {}, every: { minutes: 15 } });
    // @ts-expect-error функции нет в calls
    await s.create({ name: "other", run: other, args: {}, every: { minutes: 15 } });
    // @ts-expect-error запрос по расписанию не запускают
    await s.create({ name: "count", run: count, args: {}, every: { minutes: 15 } });
    // @ts-expect-error нет обязательного аргумента
    await s.create({ name: "digest-2", run: post, args: {}, every: { minutes: 15 } });
    // @ts-expect-error чужой тип аргумента
    await s.create({ name: "digest-2", run: post, args: { chatId: "198" }, every: { minutes: 15 } });
    // @ts-expect-error без имени
    await s.create({ run: clean, args: {}, every: { minutes: 15 } });
    // @ts-expect-error cron без часового пояса
    await s.create({ name: "clean", run: clean, args: {}, cron: "0 9 * * *" });
    // @ts-expect-error cron и every вместе
    await s.create({ name: "clean", run: clean, args: {}, cron: "0 9 * * *", timezone: "UTC", every: { minutes: 15 } });
    // @ts-expect-error от имени сотрудника расписание не запускается
    await s.create({ name: "clean", run: clean, args: {}, every: { minutes: 15 }, as: "user" });

    const changed: boolean = await s.update(created, { title: null });
    await s.update(id, { every: { hours: 1 }, missed: "skip" });
    await s.update(id, { cron: "0 9 * * *", timezone: "UTC" });
    await s.update(id, { run: post, args: { chatId: 1 } });
    // @ts-expect-error время меняют целиком
    await s.update(id, { cron: "0 9 * * *" });
    // @ts-expect-error функцию меняют вместе с аргументами
    await s.update(id, { run: post });
    // @ts-expect-error аргументы меняют вместе с функцией
    await s.update(id, { args: { chatId: 1 } });
    // @ts-expect-error функции нет в calls
    await s.update(id, { run: other, args: {} });

    const done: boolean[] = [await s.pause(id), await s.resume(id), await s.remove(id)];
    // @ts-expect-error номер задания это не номер расписания
    await s.pause(run);
    // @ts-expect-error расписания меняют методы ctx.scheduler, а не запись в таблицу
    void ctx.db.patch("_schedules", id, { title: "x" });

    const mine = await ctx.db.query("_schedules").withIndex("by_name", (q) => q.eq("source", "app").eq("name", "digest-1")).first();
    const next: number | undefined = mine?.nextRunAt;
    const history = await ctx.db.query("_scheduled").withIndex("by_schedule", (q) => q.eq("schedule", created)).order("desc").take(20);
    const skipped: (number | undefined)[] = history.map((h) => h.skipped);
    return [changed, done.length, next ?? 0, skipped.length].length;
  },
});

export const noCalls = internalMutation({
  docs: "Без calls",
  args: {},
  handler: async (ctx) => {
    // @ts-expect-error нужна функция расписания в calls
    await ctx.scheduler.pause(id);
    // @ts-expect-error нужна функция расписания в calls
    await ctx.scheduler.resume(id);
    // @ts-expect-error нужна функция расписания в calls
    await ctx.scheduler.remove(id);
    // @ts-expect-error функции нет в calls
    await ctx.scheduler.create({ name: "clean", run: clean, args: {}, every: { minutes: 15 } });
  },
});

// ctx.run: у мутаций, действий и фоновых функций, у запросов поля нет
export const report = internalAction({
  docs: "Отчёт за плановый день",
  args: {},
  handler: async (ctx) => {
    const planned: number = ctx.run?.runAt ?? ctx.run?.startedAt ?? 0;
    const key: Id<"_scheduled"> | undefined = ctx.run?.id;
    const zone: string | null | undefined = ctx.run?.schedule?.timezone;
    const from: string | undefined = ctx.run?.schedule?.name;
    // @ts-expect-error функцию вызывают и не из очереди: run бывает null
    void ctx.run.runAt;
    // @ts-expect-error у задания не из расписания schedule равен null
    void ctx.run?.schedule.name;
    return `${planned}${key}${zone}${from}`;
  },
});
export const everyKind = [
  mutation({ docs: "x", callers: { ui: true }, args: {}, handler: async (ctx) => ctx.run?.runAt ?? 0 }),
  action({ docs: "x", callers: { ui: true }, args: {}, handler: async (ctx) => ctx.run?.runAt ?? 0 }),
  job({ docs: "x", callers: { ui: true }, args: {}, handler: async (ctx) => ctx.run?.runAt ?? 0 }),
  webhook({ docs: "x", allow: ["10.0.0.0/8"], handler: async (ctx) => ctx.run?.runAt ?? 0 }),
  widget({ docs: "x", args: {}, handler: async (ctx) => ({ blocks: [{ type: "text", text: String(ctx.run) }] }) }),
];
// @ts-expect-error у запроса нет ctx.run
query({ docs: "x", callers: { ui: true }, args: {}, handler: async (ctx) => ctx.run });
// @ts-expect-error у хелпера с Ctx<…> нет ctx.run: плановое время передают аргументом
export const helper = (ctx: HelperCtx<typeof schema, PachcaApi, { calls: ["digest.post"] }>) => ctx.run;
// @ts-expect-error в служебную таблицу расписаний приложение не пишет
internalMutation({ docs: "x", db: { write: ["_schedules"] }, args: {}, handler: async () => {} });
