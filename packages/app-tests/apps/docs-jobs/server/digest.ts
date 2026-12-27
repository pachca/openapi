import { AppError, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { action, job, mutation, query } from "../_generated/server";
import { nextRunAt } from "./lib/time";

export const post = job({
  docs: "Присылает в чат сводку: сколько напоминаний впереди",
  type: "action",
  pachca: { bot: ["messages:create"] },
  calls: [internal.digest.unsent],
  args: { chatId: v.number() },
  handler: async (ctx, args): Promise<void> => {
    const count = await ctx.runQuery(internal.digest.unsent, {});
    await ctx.pachca.bot.messages.createMessage({
      body: { message: { entityId: args.chatId, content: `Напоминаний впереди: ${count}\n${ctx.app.url}` } },
    });
  },
});

export const unsent = query({
  docs: "Сколько напоминаний ещё не отправлено",
  db: { read: ["reminders"] },
  args: {},
  handler: async (ctx) => (await ctx.db.query("reminders").withIndex("by_sent", (q) => q.eq("sent", false)).collect()).length,
});

export const enable = action({
  docs: "Включает ежедневную сводку в чат в указанный час по часовому поясу администратора. Включает администратор",
  callers: { ui: true },
  pachca: { bot: ["users:read"] },
  calls: [internal.digest.start],
  args: { chatId: v.number(), hour: v.number() },
  handler: async (ctx, args): Promise<void> => {
    if (ctx.actor?.role !== "owner" && ctx.actor?.role !== "admin") {
      throw new AppError("Сводку включает администратор", { code: "forbidden", status: 403 });
    }
    if (!Number.isInteger(args.hour) || args.hour < 0 || args.hour > 23) {
      throw new AppError("Час это целое число от 0 до 23", { code: "bad_hour" });
    }
    const { data: user } = await ctx.pachca.bot.users.getUser({ path: { id: Number(ctx.actor.id) } });
    const timeZone = user.timeZone ?? "Europe/Moscow"; // личный пояс не задан
    await ctx.runMutation(internal.digest.start, { ...args, timeZone });
  },
});

export const start = mutation({
  docs: "Заменяет прежнюю сводку новой и создаёт её расписание",
  db: { write: ["digests"] },
  schedules: { bot: [internal.digest.post] },
  args: { chatId: v.number(), hour: v.number(), timeZone: v.string() },
  handler: async (ctx, args): Promise<void> => {
    const old = await ctx.db.query("digests").first();
    if (old?.schedule) await ctx.schedules.cancel(old.schedule);
    if (old) await ctx.db.delete("digests", old._id);
    // Расписание cron считается в UTC: час и минуты берём из ближайшего запуска по поясу администратора
    const first = new Date(nextRunAt(Date.now(), args.hour, args.timeZone));
    const schedule = await ctx.schedules.create({
      name: "Ежедневная сводка",
      as: "bot",
      handler: internal.digest.post,
      args: { chatId: args.chatId },
      cron: `${first.getUTCMinutes()} ${first.getUTCHours()} * * *`,
    });
    await ctx.db.insert("digests", { ...args, schedule });
  },
});

export const disable = mutation({
  docs: "Выключает ежедневную сводку. Выключает администратор",
  callers: { ui: true },
  db: { write: ["digests"] },
  args: {},
  handler: async (ctx) => {
    if (ctx.actor?.role !== "owner" && ctx.actor?.role !== "admin") {
      throw new AppError("Сводку выключает администратор", { code: "forbidden", status: 403 });
    }
    const digest = await ctx.db.query("digests").first();
    if (!digest) return;
    if (digest.schedule) await ctx.schedules.cancel(digest.schedule);
    await ctx.db.delete("digests", digest._id);
  },
});

export const next = query({
  docs: "Когда придёт следующая сводка, или null, если она выключена",
  callers: { ui: true },
  db: { read: ["digests"] },
  schedules: { list: true },
  args: {},
  handler: async (ctx) => {
    const digest = await ctx.db.query("digests").first();
    const schedule = digest?.schedule && (await ctx.schedules.get(digest.schedule));
    return schedule ? (schedule.nextAt ?? null) : null;
  },
});

export const chat = query({
  docs: "В какой чат приходит сводка, или null, если она выключена",
  callers: { ui: true },
  db: { read: ["digests"] },
  schedules: { list: true },
  args: {},
  handler: async (ctx) => {
    const digest = await ctx.db.query("digests").first();
    const schedule = digest?.schedule && (await ctx.schedules.get(digest.schedule, internal.digest.post));
    return schedule ? schedule.args.chatId : null; // тип number из args задания post
  },
});
