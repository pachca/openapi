import { type Result, type AppFailure, err, ok, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { action, job, mutation, query } from "../_generated/server";
import { nextRunAt } from "./lib/time";

export const post = job({
  docs: "Присылает в чат сводку: сколько напоминаний впереди",
  type: "action",
  pachca: { bot: ["messages:create"] },
  calls: [internal.digest.unsent],
  args: { chatId: v.number() },
  handler: async (ctx, args): Promise<Result<null, AppFailure>> => {
    const countResult = await ctx.runQuery(internal.digest.unsent, {});
    if (countResult.isErr()) return err(countResult.error);
    const count = countResult.value;
    const createMessageResult = await ctx.pachca.bot.messages.createMessage({
      body: { message: { entityId: args.chatId, content: `Напоминаний впереди: ${count}\n${ctx.app.url}` } },
    });
    if (createMessageResult.isErr()) return err(createMessageResult.error);
    return ok();
  },
});

export const unsent = query({
  docs: "Сколько напоминаний ещё не отправлено",
  db: { read: ["reminders"] },
  args: {},
  handler: async (ctx) => ok((await ctx.db.query("reminders").withIndex("by_sent", (q) => q.eq("sent", false)).collect().unwrapOr([])).length),
});

export const enable = action({
  docs: "Включает ежедневную сводку в чат в указанный час по часовому поясу администратора. Включает администратор",
  callers: { ui: true },
  pachca: { bot: ["users:read"] },
  calls: [internal.digest.start],
  args: { chatId: v.number(), hour: v.number() },
  handler: async (ctx, args): Promise<Result<null, AppFailure>> => {
    if (ctx.actor?.role !== "owner" && ctx.actor?.role !== "admin") {
      return err({ code: "forbidden", status: 403, message: "Сводку включает администратор" });
    }
    if (!Number.isInteger(args.hour) || args.hour < 0 || args.hour > 23) {
      return err({ code: "bad_hour", message: "Час это целое число от 0 до 23" });
    }
    const getUserResult = await ctx.pachca.bot.users.getUser({ path: { id: Number(ctx.actor.id) } });
    if (getUserResult.isErr()) return err(getUserResult.error);
    const { data: user } = getUserResult.value;
    const timeZone = user.timeZone ?? "Europe/Moscow"; // личный пояс не задан
    const runMutationResult = await ctx.runMutation(internal.digest.start, { ...args, timeZone });
    if (runMutationResult.isErr()) return err(runMutationResult.error);
    return ok();
  },
});

export const start = mutation({
  docs: "Заменяет прежнюю сводку новой и создаёт её расписание",
  db: { write: ["digests"] },
  schedules: { bot: [internal.digest.post] },
  args: { chatId: v.number(), hour: v.number(), timeZone: v.string() },
  handler: async (ctx, args): Promise<Result<null, AppFailure>> => {
    const old = await ctx.db.query("digests").first().unwrapOr(null);
    if (old?.schedule) {
      const cancelResult = await ctx.schedules.cancel(old.schedule);
      if (cancelResult.isErr()) return err(cancelResult.error);
    }
    if (old) {
      const deleteResult = await ctx.db.delete("digests", old._id);
      if (deleteResult.isErr()) return err(deleteResult.error);
    }
    // Расписание cron считается в UTC: час и минуты берём из ближайшего запуска по поясу администратора
    const first = new Date(nextRunAt(Date.now(), args.hour, args.timeZone));
    const scheduleResult = await ctx.schedules.create({
      name: "Ежедневная сводка",
      as: "bot",
      handler: internal.digest.post,
      args: { chatId: args.chatId },
      cron: `${first.getUTCMinutes()} ${first.getUTCHours()} * * *`,
    });
    if (scheduleResult.isErr()) return err(scheduleResult.error);
    const schedule = scheduleResult.value;
    const insertResult = await ctx.db.insert("digests", { ...args, schedule });
    if (insertResult.isErr()) return err(insertResult.error);
    return ok();
  },
});

export const disable = mutation({
  docs: "Выключает ежедневную сводку. Выключает администратор",
  callers: { ui: true },
  db: { write: ["digests"] },
  args: {},
  handler: async (ctx) => {
    if (ctx.actor?.role !== "owner" && ctx.actor?.role !== "admin") {
      return err({ code: "forbidden", status: 403, message: "Сводку выключает администратор" });
    }
    const digest = await ctx.db.query("digests").first().unwrapOr(null);
    if (!digest) return ok();
    if (digest.schedule) {
      const cancelResult = await ctx.schedules.cancel(digest.schedule);
      if (cancelResult.isErr()) return err(cancelResult.error);
    }
    const deleteResult = await ctx.db.delete("digests", digest._id);
    if (deleteResult.isErr()) return err(deleteResult.error);
    return ok();
  },
});

export const next = query({
  docs: "Когда придёт следующая сводка, или null, если она выключена",
  callers: { ui: true },
  db: { read: ["digests"] },
  schedules: { list: true },
  args: {},
  handler: async (ctx) => {
    const digest = await ctx.db.query("digests").first().unwrapOr(null);
    const getResult = (digest?.schedule) ? await ctx.schedules.get(digest.schedule) : null;
    if (getResult && getResult.isErr()) return err(getResult.error);
    const schedule = getResult?.value;
    return ok(schedule ? (schedule.nextAt ?? null) : null);
  },
});

export const chat = query({
  docs: "В какой чат приходит сводка, или null, если она выключена",
  callers: { ui: true },
  db: { read: ["digests"] },
  schedules: { list: true },
  args: {},
  handler: async (ctx) => {
    const digest = await ctx.db.query("digests").first().unwrapOr(null);
    const getResult = (digest?.schedule) ? await ctx.schedules.get(digest.schedule, internal.digest.post) : null;
    if (getResult && getResult.isErr()) return err(getResult.error);
    const schedule = getResult?.value;
    return ok(schedule ? schedule.args.chatId : null); // тип number из args задания post
  },
});
