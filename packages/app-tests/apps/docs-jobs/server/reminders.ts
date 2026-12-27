import { AppError, doc, v } from "@pachca/app-sdk/server";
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
    if (!ctx.actor) throw new AppError("Откройте приложение в Пачке", { code: "unauthorized", status: 401 });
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
    if (!ctx.actor) throw new AppError("Откройте приложение в Пачке", { code: "unauthorized", status: 401 });
    if (args.at <= Date.now()) throw new AppError("Это время уже прошло", { code: "past" });
    if (args.at > Date.now() + YEAR) throw new AppError("Напомнить можно не позже чем через год", { code: "too_far" });
    const id = await ctx.db.insert("reminders", { text: args.text, at: args.at, owner: ctx.actor.id, sent: false });
    const schedule = await ctx.schedules.create({
      name: "Напоминание",
      as: "bot",
      handler: internal.reminders.deliver,
      args: { id },
      at: args.at,
    });
    await ctx.db.patch("reminders", id, { schedule });
    return id;
  },
});

export const planned = query({
  docs: "Расписания, которые создал сам сотрудник, вместе с теми, что идут от бота",
  callers: { ui: true },
  schedules: { list: true },
  args: {},
  handler: async (ctx) => {
    const all = await ctx.schedules.list();
    return all.filter((s) => s.initiatorId === ctx.actor?.id).map((s) => ({ id: s.id, name: s.name, state: s.state, nextAt: s.nextAt }));
  },
});

export const remove = mutation({
  docs: "Удаляет своё напоминание и снимает его отправку",
  callers: { ui: true },
  db: { write: ["reminders"] },
  args: { id: v.id("reminders") },
  handler: async (ctx, args) => {
    const reminder = await ctx.db.get("reminders", args.id);
    if (!reminder || reminder.owner !== ctx.actor?.id) {
      throw new AppError("Напоминания нет", { code: "not_found", status: 404 });
    }
    if (reminder.schedule) await ctx.schedules.cancel(reminder.schedule);
    await ctx.db.delete("reminders", args.id);
  },
});

export const deliver = job({
  docs: "Присылает напоминание сотруднику в личные сообщения от бота",
  type: "action",
  pachca: { bot: ["messages:create"] },
  calls: [internal.reminders.find, internal.reminders.markSent],
  args: { id: v.id("reminders") },
  handler: async (ctx, args): Promise<void> => {
    const reminder = await ctx.runQuery(internal.reminders.find, args);
    if (!reminder || reminder.sent) return;
    await ctx.pachca.bot.messages.createMessage({
      body: { message: { entityType: "user", entityId: Number(reminder.owner), content: reminder.text } },
    });
    await ctx.runMutation(internal.reminders.markSent, args);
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
    if (await ctx.db.get("reminders", args.id)) await ctx.db.patch("reminders", args.id, { sent: true });
  },
});
