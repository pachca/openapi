import { err, ok, type Result, type AppFailure, doc, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { job, mutation, query } from "../_generated/server";
import schema from "../schema";

const YEAR = 365 * 24 * 60 * 60 * 1000;

export const list = query({
  docs: "Напоминания сотрудника, новые сверху, до 100",
  callers: { ui: true, api: true },
  db: { read: ["reminders"] },
  args: {},
  returns: v.array(doc(schema, "reminders")),
  handler: (ctx) => {
    if (!ctx.actor) return err({ code: "unauthorized", status: 401, message: "Откройте приложение в Пачке" });
    const owner = ctx.actor.id;
    return ctx.db
      .query("reminders")
      .withIndex("by_owner", (q) => q.eq("owner", owner))
      .order("desc")
      .take(100);
  },
});

export const add = mutation({
  docs: "Добавляет напоминание и ставит его отправку на указанное время, не позже чем через год",
  callers: { ui: true, api: true },
  db: { write: ["reminders"] },
  schedules: { bot: [internal.reminders.deliver] },
  args: { text: v.string(), at: v.number() },
  returns: v.id("reminders"),
  handler: async (ctx, args) => {
    if (!ctx.actor) return err({ code: "unauthorized", status: 401, message: "Откройте приложение в Пачке" });
    if (args.at <= Date.now()) return err({ code: "past", message: "Это время уже прошло" });
    if (args.at > Date.now() + YEAR) return err({ code: "too_far", message: "Напомнить можно не позже чем через год" });
    const idResult = await ctx.db.insert("reminders", { text: args.text, at: args.at, owner: ctx.actor.id, sent: false });
    if (idResult.isErr()) return err(idResult.error);
    const id = idResult.value;
    const scheduleResult = await ctx.schedules.create({
      name: "Напоминание",
      as: "bot",
      handler: internal.reminders.deliver,
      args: { id },
      at: args.at,
    });
    if (scheduleResult.isErr()) return err(scheduleResult.error);
    const schedule = scheduleResult.value;
    const patchResult = await ctx.db.patch("reminders", id, { schedule });
    if (patchResult.isErr()) return err(patchResult.error);
    return ok(id);
  },
});

export const remove = mutation({
  docs: "Удаляет своё напоминание, бот его не пришлёт",
  callers: { ui: true },
  db: { write: ["reminders"] },
  args: { id: v.id("reminders") },
  handler: async (ctx, args) => {
    const reminder = await ctx.db.get("reminders", args.id).unwrapOr(null);
    if (!reminder || reminder.owner !== ctx.actor?.id) {
      return err({ code: "not_found", status: 404, message: "Напоминания нет" });
    }
    const deleteResult = await ctx.db.delete("reminders", args.id);
    if (deleteResult.isErr()) return err(deleteResult.error);
    return ok();
  },
});

export const deliver = job({
  docs: "Присылает напоминание сотруднику в личные сообщения от бота",
  type: "action",
  pachca: { bot: ["messages:create"] },
  calls: [internal.reminders.find, internal.reminders.markSent],
  args: { id: v.id("reminders") },
  handler: async (ctx, args): Promise<Result<null, AppFailure>> => {
    const reminderResult = await ctx.runQuery(internal.reminders.find, args);
    if (reminderResult.isErr()) return err(reminderResult.error);
    const reminder = reminderResult.value;
    // Расписание бота сотрудник не отменяет, поэтому задание само смотрит, нужно ли ещё напоминание и его ли это срок
    if (!reminder || reminder.sent || reminder.schedule !== ctx.job.scheduleId) return ok();
    const createMessageResult = await ctx.pachca.bot.messages.createMessage({
      body: { message: { entityType: "user", entityId: Number(reminder.owner), content: reminder.text } },
    });
    if (createMessageResult.isErr()) return err(createMessageResult.error);
    const runMutationResult = await ctx.runMutation(internal.reminders.markSent, args);
    if (runMutationResult.isErr()) return err(runMutationResult.error);
    return ok();
  },
});

export const find = query({
  docs: "Напоминание по номеру",
  db: { read: ["reminders"] },
  args: { id: v.id("reminders") },
  handler: (ctx, args) => ctx.db.get("reminders", args.id),
});

export const markSent = mutation({
  docs: "Отмечает напоминание отправленным, если его ещё не удалили",
  db: { write: ["reminders"] },
  args: { id: v.id("reminders") },
  handler: async (ctx, args) => {
    if (await ctx.db.get("reminders", args.id).unwrapOr(null)) {
      const patchResult = await ctx.db.patch("reminders", args.id, { sent: true });
      if (patchResult.isErr()) return err(patchResult.error);
    }
    return ok();
  },
});
