import { type AppFailure, err, ok, type Result, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { type Ctx, job, mutation, query } from "../_generated/server";

const HOUR = 60 * 60 * 1000;

function check(text: string, hours: number) {
  if (!text.trim() || text.length > 200) return err({ code: "bad_text", message: "Напишите от 1 до 200 символов" });
  if (!Number.isInteger(hours) || hours < 1 || hours > 168) return err({ code: "bad_period", message: "Период от одного часа до недели" });
  return ok();
}

/** Функции доступны и расписания бота, поэтому id с экрана проверяем: это личное напоминание того, кто вызвал функцию. */
async function own(ctx: Ctx<{ schedules: { list: true } }>, id: string): Promise<Result<null, AppFailure>> {
  const found = await ctx.schedules.get(id);
  if (found.isErr()) return err(found.error);
  if (found.value?.as === "user" && found.value.handler === "mySchedules.remind") return ok(null);
  return err({ code: "not_found", status: 404, message: "Напоминания уже нет" });
}

export const list = query({
  docs: "Личные напоминания сотрудника с текстом, периодом и состоянием",
  callers: { ui: true },
  schedules: { list: true },
  args: {},
  handler: async (ctx) => {
    const all = await ctx.schedules.list();
    if (all.isErr()) return err(all.error);
    const mine = [];
    for (const { id, as, handler } of all.value) {
      if (as !== "user" || handler !== "mySchedules.remind") continue; // в списке есть и расписания бота
      const found = await ctx.schedules.get(id, internal.mySchedules.remind); // ссылка на задание даёт тип args
      if (found.isErr()) return err(found.error);
      if (!found.value) continue;
      const { args, interval, state, nextAt } = found.value;
      mine.push({ id, text: args.text, hours: (interval ?? 0) / HOUR, state, nextAt });
    }
    return ok(mine);
  },
});

export const create = mutation({
  docs: "Включает сотруднику личное напоминание, которое повторяется через заданное число часов",
  callers: { ui: true },
  schedules: { user: [internal.mySchedules.remind] },
  args: { text: v.string(), hours: v.number() },
  handler: async (ctx, { text, hours }) => {
    const checked = check(text, hours);
    if (checked.isErr()) return err(checked.error);
    return ctx.schedules.create({ name: "Личное напоминание", as: "user", handler: internal.mySchedules.remind, args: { text }, interval: hours * HOUR });
  },
});

export const change = mutation({
  docs: "Меняет текст и период своего напоминания",
  callers: { ui: true },
  schedules: { list: true, user: [internal.mySchedules.remind] },
  args: { id: v.string(), text: v.string(), hours: v.number() },
  handler: async (ctx, { id, text, hours }) => {
    const checked = check(text, hours);
    if (checked.isErr()) return err(checked.error);
    const mine = await own(ctx, id);
    if (mine.isErr()) return err(mine.error);
    return ctx.schedules.update(id, { name: "Личное напоминание", as: "user", handler: internal.mySchedules.remind, args: { text }, interval: hours * HOUR });
  },
});

export const pause = mutation({
  docs: "Приостанавливает своё напоминание",
  callers: { ui: true },
  schedules: { list: true },
  args: { id: v.string() },
  handler: async (ctx, { id }) => {
    const mine = await own(ctx, id);
    if (mine.isErr()) return err(mine.error);
    return ctx.schedules.pause(id);
  },
});

export const resume = mutation({
  docs: "Возобновляет своё напоминание со следующего срока",
  callers: { ui: true },
  schedules: { list: true },
  args: { id: v.string() },
  handler: async (ctx, { id }) => {
    const mine = await own(ctx, id);
    if (mine.isErr()) return err(mine.error);
    return ctx.schedules.resume(id);
  },
});

export const cancel = mutation({
  docs: "Отменяет своё напоминание окончательно",
  callers: { ui: true },
  schedules: { list: true },
  args: { id: v.string() },
  handler: async (ctx, { id }) => {
    const mine = await own(ctx, id);
    if (mine.isErr()) return err(mine.error);
    return ctx.schedules.cancel(id);
  },
});

export const remind = job({
  docs: "Присылает сотруднику его напоминание от бота в личные сообщения",
  type: "action",
  pachca: { bot: ["messages:create"] },
  args: { text: v.string() },
  handler: async (ctx, { text }): Promise<Result<null, AppFailure>> => {
    if (!ctx.actor) return ok(null);
    return ctx.pachca.bot.messages
      .createMessage({ body: { message: { entityType: "user", entityId: Number(ctx.actor.id), content: text } } })
      .map(() => null);
  },
});
