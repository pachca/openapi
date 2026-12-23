// Расписания: объявление `cron` в коде, методы `ctx.scheduler`, исполнитель запуска и `ctx.run`. Что не компилируется, помечено @ts-expect-error.
// Проверяет tsc --noEmit.
import type { PachcaApi } from "../../src/generated/pachca.ts";
import { connector, createFunctions, defineSchema, defineTable, v, type Actor, type ApiFromModules, type FunctionRef, type HelperCtx, type Id, type InternalFromModules } from "../../src/server.ts";

const schema = defineSchema({ notes: defineTable({ text: v.string() }) });
type Names = "digest.post" | "digest.clean" | "digest.other" | "digest.mine";
const { action, cron, internalAction, internalMutation, job, mutation, pachcaEvent, query, webhook, widget } = createFunctions<typeof schema, PachcaApi, Names>();

// Расписание в коде
export const morning = cron({ docs: "Сводка по будням в 9:00", run: "digest.post", args: { chatId: 198, tags: ["a", null] }, as: "bot", cron: "0 9 * * 1-5", timezone: "Europe/Moscow" });
export const cleanup = cron({ docs: "Убирает старое", run: "digest.clean", args: {}, as: "bot", every: { hours: 6 }, missed: "last" });
// @ts-expect-error cron без часового пояса
cron({ docs: "Без пояса", run: "digest.post", args: {}, as: "bot", cron: "0 9 * * *" });
// @ts-expect-error cron и every вместе
cron({ docs: "Оба", run: "digest.post", args: {}, as: "bot", cron: "0 9 * * *", timezone: "UTC", every: { hours: 1 } });
// @ts-expect-error без времени
cron({ docs: "Когда", run: "digest.post", args: {}, as: "bot" });
// @ts-expect-error интервал это minutes или hours
cron({ docs: "Дни", run: "digest.post", args: {}, as: "bot", every: { days: 1 } });
// @ts-expect-error функции нет в приложении
cron({ docs: "Нет такой", run: "digest.none", args: {}, as: "bot", every: { hours: 1 } });
// @ts-expect-error без args
cron({ docs: "Без аргументов", run: "digest.post", as: "bot", every: { hours: 1 } });
// @ts-expect-error аргументы это JSON
cron({ docs: "Дата", run: "digest.post", args: { at: new Date() }, as: "bot", every: { hours: 1 } });
// @ts-expect-error без docs
cron({ run: "digest.post", args: {}, as: "bot", every: { hours: 1 } });
// @ts-expect-error missed только skip и last
cron({ docs: "Все", run: "digest.post", args: {}, as: "bot", every: { hours: 1 }, missed: "all" });
// @ts-expect-error от имени сотрудника расписание из кода не запускается
cron({ docs: "Чьё", run: "digest.post", args: {}, as: "user", every: { hours: 1 } });
// @ts-expect-error без исполнителя
cron({ docs: "Кто", run: "digest.post", args: {}, every: { hours: 1 } });
// @ts-expect-error один запуск только у ctx.scheduler.create
cron({ docs: "Раз", run: "digest.post", args: {}, as: "bot", at: 1 });
// @ts-expect-error один запуск только у ctx.scheduler.create
cron({ docs: "Раз", run: "digest.post", args: {}, as: "bot", after: { hours: 1 } });

// Расписание не функция: в api и internal его нет
declare const api: ApiFromModules<{ digest: { morning: typeof morning } }>;
declare const internal: InternalFromModules<{ digest: { morning: typeof morning } }>;
// @ts-expect-error расписание не вызывают
void api.digest.morning;
// @ts-expect-error расписание не вызывают
void internal.digest.morning;

declare const post: FunctionRef<"action", { chatId: number }, null, "digest.post", false>;
declare const clean: FunctionRef<"mutation", {}, null, "digest.clean", false>;
declare const other: FunctionRef<"job", {}, null, "digest.other", false>;
// Функции нужен сотрудник: у неё pachca.user или коннектор
declare const mine: FunctionRef<"action", { chatId: number }, null, "digest.mine", true>;
declare const count: FunctionRef<"query", {}, number, "digest.clean">;
declare const id: Id<"_schedules">;
declare const run: Id<"_scheduled">;

export const save = mutation({
  docs: "Настраивает сводку",
  callers: { ui: true },
  db: { read: ["_schedules", "_scheduled"] },
  calls: ["digest.post", "digest.clean", "digest.mine"],
  args: { hour: v.number() },
  handler: async (ctx, { hour }) => {
    const s = ctx.scheduler;
    const created: Id<"_schedules"> = await s.create({ name: "digest-1", title: "Сводка", as: "bot", run: post, args: { chatId: 198 }, cron: `0 ${hour} * * *`, timezone: "Europe/Moscow", missed: "last" });
    await s.create({ name: "clean", as: "bot", run: clean, args: {}, every: { minutes: 15 } });
    // @ts-expect-error функции нет в calls
    await s.create({ name: "other", as: "bot", run: other, args: {}, every: { minutes: 15 } });
    // @ts-expect-error запрос по расписанию не запускают
    await s.create({ name: "count", as: "bot", run: count, args: {}, every: { minutes: 15 } });
    // @ts-expect-error нет обязательного аргумента
    await s.create({ name: "digest-2", as: "bot", run: post, args: {}, every: { minutes: 15 } });
    // @ts-expect-error чужой тип аргумента
    await s.create({ name: "digest-2", as: "bot", run: post, args: { chatId: "198" }, every: { minutes: 15 } });
    // @ts-expect-error без имени
    await s.create({ as: "bot", run: clean, args: {}, every: { minutes: 15 } });
    // @ts-expect-error cron без часового пояса
    await s.create({ name: "clean", as: "bot", run: clean, args: {}, cron: "0 9 * * *" });
    // @ts-expect-error cron и every вместе
    await s.create({ name: "clean", as: "bot", run: clean, args: {}, cron: "0 9 * * *", timezone: "UTC", every: { minutes: 15 } });
    // Один запуск: в назначенный момент или через время
    await s.create({ name: "once", as: "bot", run: clean, args: {}, at: Date.now() + 3_600_000 });
    await s.create({ name: "once", as: "bot", run: clean, args: {}, after: { minutes: 30 }, missed: "skip" });
    // @ts-expect-error дата и задержка вместе
    await s.create({ name: "once", as: "bot", run: clean, args: {}, at: 1, after: { hours: 1 } });
    // @ts-expect-error дата и интервал вместе
    await s.create({ name: "once", as: "bot", run: clean, args: {}, at: 1, every: { hours: 1 } });
    // @ts-expect-error без времени
    await s.create({ name: "once", as: "bot", run: clean, args: {} });
    // @ts-expect-error дата это миллисекунды
    await s.create({ name: "once", as: "bot", run: clean, args: {}, at: new Date() });

    // Исполнитель обязателен: от имени сотрудника годится любая функция, от бота только та, которой сотрудник не нужен
    await s.create({ name: "mine", as: "user", run: mine, args: { chatId: 198 }, cron: "0 9 * * 1-5", timezone: "Europe/Moscow" });
    await s.create({ name: "mine", as: "user", run: clean, args: {}, after: { hours: 1 } });
    // @ts-expect-error функции нужен сотрудник, а расписание от бота
    await s.create({ name: "mine", as: "bot", run: mine, args: { chatId: 198 }, every: { hours: 1 } });
    // @ts-expect-error без исполнителя
    await s.create({ name: "clean", run: clean, args: {}, every: { minutes: 15 } });
    // @ts-expect-error исполнитель только bot или user
    await s.create({ name: "clean", as: "admin", run: clean, args: {}, every: { minutes: 15 } });
    // @ts-expect-error чужой тип аргумента и от имени сотрудника
    await s.create({ name: "mine", as: "user", run: mine, args: { chatId: "198" }, every: { hours: 1 } });

    // Очередь прав сотрудника не передаёт
    await s.runAfter(0, post, { chatId: 1 });
    await s.runAt(Date.now(), clean, {});
    // @ts-expect-error функции нужен сотрудник
    await s.runAfter(0, mine, { chatId: 1 });
    // @ts-expect-error функции нужен сотрудник
    await s.runAt(Date.now(), mine, { chatId: 1 });

    const changed: boolean = await s.update(created, { title: null });
    await s.update(id, { every: { hours: 1 }, missed: "skip" });
    await s.update(id, { cron: "0 9 * * *", timezone: "UTC" });
    await s.update(id, { as: "bot", run: post, args: { chatId: 1 } });
    await s.update(id, { as: "user", run: mine, args: { chatId: 1 } });
    await s.update(id, { after: { hours: 2 } });
    // @ts-expect-error с функцией повторяют исполнителя
    await s.update(id, { run: post, args: { chatId: 1 } });
    // @ts-expect-error без функции исполнителя не меняют
    await s.update(id, { as: "user" });
    // @ts-expect-error функции нужен сотрудник, а расписание от бота
    await s.update(id, { as: "bot", run: mine, args: { chatId: 1 } });
    // @ts-expect-error время меняют целиком
    await s.update(id, { cron: "0 9 * * *" });
    // @ts-expect-error функцию меняют вместе с аргументами
    await s.update(id, { as: "bot", run: post });
    // @ts-expect-error аргументы меняют вместе с функцией
    await s.update(id, { args: { chatId: 1 } });
    // @ts-expect-error функции нет в calls
    await s.update(id, { as: "bot", run: other, args: {} });

    const done: boolean[] = [await s.pause(id), await s.resume(id), await s.remove(id)];
    // @ts-expect-error номер задания это не номер расписания
    await s.pause(run);
    // @ts-expect-error расписания меняют методы ctx.scheduler, а не запись в таблицу
    void ctx.db.patch("_schedules", id, { title: "x" });

    const saved = await ctx.db.query("_schedules").withIndex("by_name", (q) => q.eq("source", "app").eq("name", "digest-1")).first();
    const next: number | undefined = saved?.nextRunAt;
    const once: (number | undefined)[] = [saved?.at, saved?.after];
    const executor: string | undefined = saved?.as;
    // Личные расписания сотрудника: имя у каждого сотрудника своё
    const own = await ctx.db.query("_schedules").withIndex("by_actor", (q) => q.eq("actor", ctx.actor?.id ?? "").eq("name", "mine")).first();
    const history = await ctx.db.query("_scheduled").withIndex("by_schedule", (q) => q.eq("schedule", created)).order("desc").take(20);
    const skipped: (number | undefined)[] = history.map((h) => h.skipped);
    const zones: (string | undefined)[] = history.map((h) => h.timezone ?? h.as);
    return [changed, done.length, next ?? 0, skipped.length, once, executor, own, zones].length;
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
    await ctx.scheduler.create({ name: "clean", as: "bot", run: clean, args: {}, every: { minutes: 15 } });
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

// Кому нужен сотрудник, видно по объявлению: pachca.user или коннектор. Ссылка несёт это в планировщик
const sentry = connector({ name: "sentry", hosts: ["sentry.example.com"] });
export const personal = {
  mine: internalAction({
    docs: "x",
    pachca: { user: ["chats:read"], bot: ["messages:create"] },
    args: {},
    handler: async (ctx) => {
      const actor: Actor = ctx.actor;
      await ctx.pachca.user.chats.listChats({});
      return actor.id;
    },
  }),
  issues: job({
    docs: "x",
    callers: { ui: true },
    fetch: [sentry],
    args: {},
    handler: async (ctx) => {
      const actor: Actor = ctx.actor;
      await ctx.fetch("https://sentry.example.com/api/0/issues/");
      return actor.id;
    },
  }),
  plain: internalAction({
    docs: "x",
    fetch: ["api.example.com"],
    args: {},
    handler: async (ctx) => {
      // @ts-expect-error в работе от бота сотрудника нет
      void ctx.actor.id;
      return ctx.actor?.id ?? null;
    },
  }),
};
declare const inner: InternalFromModules<{ digest: { mine: typeof personal.mine; clean: typeof personal.plain } }>;
declare const open: ApiFromModules<{ digest: { other: typeof personal.issues } }>;
export const plans = mutation({
  docs: "x",
  callers: { ui: true },
  calls: ["digest.mine", "digest.clean", "digest.other"],
  args: {},
  handler: async (ctx) => {
    await ctx.scheduler.create({ name: "a", as: "user", run: inner.digest.mine, args: {}, every: { hours: 1 } });
    await ctx.scheduler.create({ name: "b", as: "user", run: open.digest.other, args: {}, every: { hours: 1 } });
    await ctx.scheduler.create({ name: "c", as: "bot", run: inner.digest.clean, args: {}, every: { hours: 1 } });
    await ctx.scheduler.runAfter(0, inner.digest.clean, {});
    // @ts-expect-error pachca.user
    await ctx.scheduler.create({ name: "a", as: "bot", run: inner.digest.mine, args: {}, every: { hours: 1 } });
    // @ts-expect-error коннектор
    await ctx.scheduler.create({ name: "b", as: "bot", run: open.digest.other, args: {}, every: { hours: 1 } });
    // @ts-expect-error pachca.user
    await ctx.scheduler.runAfter(0, inner.digest.mine, {});
    // @ts-expect-error коннектор
    await ctx.scheduler.runAfter(0, open.digest.other, {});
  },
});

// У вебхука и события Пачки сотрудника нет
export const events = [
  webhook({
    docs: "x",
    allow: ["10.0.0.0/8"],
    handler: async (ctx) => {
      const actor: null = ctx.actor;
      return actor;
    },
  }),
  pachcaEvent("message.new", {
    docs: "x",
    handler: async (ctx) => {
      const actor: null = ctx.actor;
      return actor;
    },
  }),
];
// @ts-expect-error у вебхука нет прав сотрудника
webhook({ docs: "x", allow: ["10.0.0.0/8"], pachca: { user: ["chats:read"] }, handler: async () => {} });
// @ts-expect-error у вебхука нет коннектора
webhook({ docs: "x", allow: ["10.0.0.0/8"], fetch: [sentry], handler: async () => {} });
// @ts-expect-error у события нет прав сотрудника
pachcaEvent("message.new", { docs: "x", pachca: { user: ["chats:read"] }, handler: async () => {} });
