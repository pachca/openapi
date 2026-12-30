import { ok as success } from "../../src/server.ts";
// Расписания: правило времени, исполнитель и задание из `schedules`, `cron` из кода, подключённый бот. Проверяет tsc --noEmit.
import type { PachcaApi } from "../../src/generated/pachca.ts";
import {
  bot, createFunctions, cron, defineSchema, defineTable, v,
  type ApiFromModules, type FunctionNames, type InternalFromModules, type ScheduleDetails, type ScheduleInfo,
} from "../../src/server.ts";

const schema = defineSchema({ notes: defineTable({ text: v.string() }) });
const { action, job, mutation, query, webhook, widget } = createFunctions<typeof schema, PachcaApi, Names>();
const daily = job({ docs: "Читает чаты сотрудника", type: "action", args: { days: v.number() }, pachca: { user: ["chats:read"] }, handler: async (_, a) => success(a.days) });
const batch = job({
  docs: "Собирает отчёт", type: "action", args: {}, returns: v.null(), handler: async () => success(null),
  steps: { send: { docs: "Отправляет сотруднику", type: "action", args: {}, pachca: { user: ["messages:create"] }, handler: async () => success(null) } },
});
const refresh = job({ docs: "Обновляет показатели", type: "mutation", args: { days: v.number() }, db: { write: ["notes"] }, handler: async () => success(null) });
const open = job({ docs: "Открытое задание", type: "action", callers: { ui: true }, args: {}, handler: async () => success(null) });
const save = mutation({ docs: "Записывает", args: {}, handler: async () => success(1) });
type Modules = { reports: { daily: typeof daily; batch: typeof batch; refresh: typeof refresh; open: typeof open; save: typeof save } };
type Names = FunctionNames<Modules>;
declare const internal: InternalFromModules<Modules>;
declare const api: ApiFromModules<Modules>;

// Ссылки: внутренняя функция в internal, открытая в api
// @ts-expect-error у внутреннего задания нет точки входа
void api.reports.daily._name;
// @ts-expect-error у открытой функции ссылка в api
void internal.reports.open._name;

export const nightly = cron({ name: "Показатели", as: "bot", handler: internal.reports.refresh, args: { days: 1 }, cron: "15 9 * * *" });
export const hourly = cron({ name: "Открытое", as: "bot", handler: api.reports.open, args: {}, interval: 3_600_000 });
// @ts-expect-error задание работает с правами сотрудника, бот его не запустит
cron({ name: "Чаты", as: "bot", handler: internal.reports.daily, args: { days: 1 }, interval: 60_000 });
// @ts-expect-error права сотрудника нужны одному из шагов
cron({ name: "Отчёт", as: "bot", handler: internal.reports.batch, args: {}, interval: 60_000 });
// @ts-expect-error расписание из кода работает только от бота
cron({ name: "Показатели", as: "user", handler: internal.reports.refresh, args: { days: 1 }, interval: 60_000 });
// @ts-expect-error два правила времени
cron({ name: "Показатели", as: "bot", handler: internal.reports.refresh, args: { days: 1 }, interval: 60_000, cron: "15 9 * * *" });
// @ts-expect-error разовый запуск из кода не ставят
cron({ name: "Показатели", as: "bot", handler: internal.reports.refresh, args: { days: 1 }, delay: 0 });
// @ts-expect-error по времени запускают только задания
cron({ name: "Запись", as: "bot", handler: internal.reports.save, args: {}, interval: 60_000 });
// @ts-expect-error аргументы задания
cron({ name: "Показатели", as: "bot", handler: internal.reports.refresh, args: { days: "один" }, interval: 60_000 });

export const start = mutation({
  docs: "Настраивает напоминания", callers: { ui: true }, args: { id: v.string() },
  schedules: { list: true, user: [internal.reports.daily], bot: [internal.reports.refresh, "reports.open"] },
  handler: async (ctx, { id }) => {
    const rule = { name: "День", args: { days: 1 } };
    const created: string = (await ctx.schedules.create({ ...rule, as: "user", handler: internal.reports.daily, delay: 5000, expiresAt: Date.now() + 60_000, idempotencyKey: "k-1" }))._unsafeUnwrap();
    await ctx.schedules.create({ ...rule, as: "bot", handler: internal.reports.refresh, at: Date.now() });
    await ctx.schedules.create({ name: "Открытое", as: "bot", handler: "reports.open", args: {}, cron: "0 6 * * 1" });
    const changed: boolean = (await ctx.schedules.update(id, { ...rule, as: "user", handler: internal.reports.daily, interval: 60_000 }))._unsafeUnwrap();
    const stopped: boolean[] = [(await ctx.schedules.pause(id))._unsafeUnwrap(), (await ctx.schedules.resume(id))._unsafeUnwrap(), (await ctx.schedules.cancel(id))._unsafeUnwrap()];
    const rules: readonly ScheduleInfo[] = (await ctx.schedules.list())._unsafeUnwrap();
    void [created, changed, stopped, rules[0]?.run?.phase === "waiting"];
    // @ts-expect-error аргументов в списке нет
    void rules[0]?.args;
    // Ссылка на задание задаёт тип аргументов, без неё он неизвестен
    const typed = (await ctx.schedules.get(id, internal.reports.daily))._unsafeUnwrap();
    const days: number | undefined = typed?.args.days;
    const plain: ScheduleDetails | null = (await ctx.schedules.get(id))._unsafeUnwrap();
    // @ts-expect-error тип аргументов без ссылки неизвестен
    void plain?.args.days;
    // @ts-expect-error расписание запускает только задания
    await ctx.schedules.get(id, internal.reports.save);
    void [days, ((await ctx.schedules.get(id, api.reports.open))._unsafeUnwrap())?.name];
    // @ts-expect-error задание сотрудника не объявлено боту
    await ctx.schedules.create({ ...rule, as: "bot", handler: internal.reports.daily, delay: 0 });
    // @ts-expect-error задание бота не объявлено сотруднику
    await ctx.schedules.create({ ...rule, as: "user", handler: internal.reports.refresh, delay: 0 });
    // @ts-expect-error исполнитель обязателен
    await ctx.schedules.create({ ...rule, handler: internal.reports.daily, delay: 0 });
    // @ts-expect-error название правила обязательно
    await ctx.schedules.create({ as: "user", handler: internal.reports.daily, args: { days: 1 }, delay: 0 });
    // @ts-expect-error аргумент days это число
    await ctx.schedules.create({ ...rule, as: "user", handler: internal.reports.daily, args: { days: "один" }, delay: 0 });
    // @ts-expect-error правило времени обязательно
    await ctx.schedules.create({ ...rule, as: "user", handler: internal.reports.daily });
    // @ts-expect-error правило времени одно
    await ctx.schedules.create({ ...rule, as: "user", handler: internal.reports.daily, delay: 0, interval: 60_000 });
    // @ts-expect-error повторяющееся правило не истекает
    await ctx.schedules.create({ ...rule, as: "user", handler: internal.reports.daily, interval: 60_000, expiresAt: 1 });
    // @ts-expect-error задания нет в объявлении
    await ctx.schedules.create({ name: "x", as: "bot", handler: internal.reports.batch, args: {}, delay: 0 });
   return success(); },
});

export const noRights = mutation({
  docs: "Отменяет", args: { id: v.string() },
  handler: async (ctx, { id }) => {
    // @ts-expect-error чтение правил объявляют: schedules: { list: true }
    await ctx.schedules.list();
    // @ts-expect-error и одно правило тоже
    await ctx.schedules.get(id);
    return ctx.schedules.cancel(id);
  },
});
// @ts-expect-error по времени запускают только задания
mutation({ docs: "x", args: {}, schedules: { bot: [internal.reports.save] }, handler: async () => { return success(); } });
// @ts-expect-error чтение объявляют только включённым
mutation({ docs: "x", args: {}, schedules: { list: false }, handler: async () => { return success(); } });
// @ts-expect-error у вебхука нет сотрудника
webhook({ docs: "x", allow: ["10.0.0.1"], schedules: { user: [internal.reports.daily] }, handler: async () => { return success(); } });
export const onOrder = webhook({ docs: "Заказ", allow: ["10.0.0.1"], schedules: { bot: [internal.reports.refresh] },
  handler: (ctx) => ctx.schedules.create({ name: "Заказ", as: "bot", handler: internal.reports.refresh, args: { days: 1 }, delay: 0 }) });

export const mine = query({ docs: "Мои расписания", callers: { ui: true }, args: {}, schedules: { list: true }, handler: async (ctx) => {
  // @ts-expect-error запрос не отменяет правила
  void ctx.schedules.cancel;
  const own = ((await ctx.schedules.list())._unsafeUnwrap()).filter((s) => s.initiatorId === ctx.actor?.id);
  // @ts-expect-error создателя может не быть
  own[0]?.initiatorId.length;
  return success(own.map((s) => ({ name: s.name, state: s.state, next: s.nextAt })));
} });
// @ts-expect-error запрос не создаёт правила
query({ docs: "x", args: {}, schedules: { bot: [internal.reports.refresh] }, handler: async () => success(1) });
export const card = widget({ docs: "Расписания", args: {}, schedules: { list: true }, handler: async (ctx) => success(({ blocks: [{ type: "text", text: String(((await ctx.schedules.list())._unsafeUnwrap()).length) }] })) });
// @ts-expect-error виджет не создаёт правила
widget({ docs: "x", args: {}, schedules: { user: [internal.reports.daily] }, handler: async () => success(({ blocks: [] })) });

// Бот другого приложения: его права и права, объявленные функцией
const quiz = bot({ name: "quiz", scopes: ["chats:read"] });
// @ts-expect-error такого права у API Пачки нет
bot({ name: "typo", scopes: ["chat:read"] });
export const viaBot = action({
  docs: "Читает чаты бота", callers: { ui: true }, args: {}, pachca: { as: { quiz: ["chats:read"] } },
  handler: async (ctx) => {
    // @ts-expect-error другой бот не объявлен
    ctx.pachca.as(bot({ name: "another", scopes: ["chats:read"] }));
    // @ts-expect-error право боту не объявлено
    await ctx.pachca.as(quiz).messages.createMessage({});
    return success(((await ctx.pachca.as(quiz).chats.listChats({}))._unsafeUnwrap()).data.length);
  },
});
