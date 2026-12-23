import { AppError, v, type Actor } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { cron, internalAction, mutation, query } from "../_generated/server";

export const morning = cron({
  docs: "Сводка напоминаний в чат отдела по будням в 9:00",
  run: "digest.post",
  args: { chatId: 198 },
  as: "bot",
  cron: "0 9 * * 1-5",
  timezone: "Europe/Moscow",
});

export const post = internalAction({
  docs: "Присылает в чат сводку: сколько напоминаний впереди",
  pachca: { bot: ["messages:create"] },
  calls: ["reminders.unsent"],
  args: { chatId: v.number() },
  handler: async (ctx, args): Promise<void> => {
    const count = await ctx.runQuery(internal.reminders.unsent, {});
    // день сводки по плановому времени и поясу расписания: сервер живёт по UTC, и запуск может начаться позже срока
    const timeZone = ctx.run?.schedule?.timezone ?? "Europe/Moscow";
    const day = new Date(ctx.run?.runAt ?? Date.now()).toLocaleDateString("ru", { timeZone, day: "numeric", month: "long" });
    await ctx.pachca.bot.messages.createMessage({
      body: { message: { entityId: args.chatId, content: `Сводка на ${day}. Напоминаний впереди: ${count}\n${ctx.app.url}` } },
    });
  },
});

function checkAdmin(actor: Actor | null) {
  if (actor?.role !== "owner" && actor?.role !== "admin") {
    throw new AppError("Сводки настраивает администратор", { code: "forbidden", status: 403 });
  }
}

export const save = mutation({
  docs: "Включает сводку в чат по будням или меняет её час. Доступно администратору",
  callers: { ui: true },
  db: { read: ["_schedules"] },
  calls: ["digest.post"],
  args: { chatId: v.number(), hour: v.number(), timezone: v.string() },
  handler: async (ctx, args): Promise<void> => {
    checkAdmin(ctx.actor);
    if (!Number.isInteger(args.hour) || args.hour < 0 || args.hour > 23) {
      throw new AppError("Час это целое число от 0 до 23", { code: "bad_hour" });
    }
    const name = `digest:${args.chatId}`; // одна сводка на чат
    const time = { cron: `0 ${args.hour} * * 1-5`, timezone: args.timezone };
    const old = await ctx.db
      .query("_schedules")
      .withIndex("by_name", (q) => q.eq("source", "app").eq("name", name))
      .first();
    if (old) await ctx.scheduler.update(old._id, time);
    else await ctx.scheduler.create({ name, title: "Сводка в чат", as: "bot", run: internal.digest.post, args: { chatId: args.chatId }, ...time });
  },
});

export const list = query({
  docs: "Расписания приложения и последний запуск каждого. Видит администратор",
  callers: { ui: true },
  db: { read: ["_schedules", "_scheduled"] },
  args: {},
  handler: async (ctx) => {
    checkAdmin(ctx.actor);
    const schedules = await ctx.db.query("_schedules").collect();
    return Promise.all(
      schedules.map(async ({ _id, name, title, state, nextRunAt }) => {
        const last = await ctx.db
          .query("_scheduled")
          .withIndex("by_schedule", (q) => q.eq("schedule", _id))
          .order("desc")
          .first();
        return { _id, title: title ?? name, state, nextRunAt, failed: last?.state === "failed" ? last.error : undefined };
      })
    );
  },
});

export const setPaused = mutation({
  docs: "Ставит расписание на паузу или возобновляет. Доступно администратору",
  callers: { ui: true },
  calls: ["digest.post"], // меняет только расписания функций из calls
  args: { id: v.id("_schedules"), paused: v.boolean() },
  handler: (ctx, args) => {
    checkAdmin(ctx.actor);
    return args.paused ? ctx.scheduler.pause(args.id) : ctx.scheduler.resume(args.id);
  },
});
