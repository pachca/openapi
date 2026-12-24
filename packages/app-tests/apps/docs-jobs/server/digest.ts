import { AppError, v, type Doc } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { action, job as defineJob, mutation, query, type Ctx } from "../_generated/server";
import type schema from "../schema";
import { nextRunAt } from "./lib/time";

async function plan(ctx: Ctx<{ db: { write: ["digests"] }; scheduler: { bot: ["digest.tick"] } }>, digest: Doc<typeof schema, "digests">): Promise<void> {
  // ставит следующий запуск и запоминает его номер
  const at = nextRunAt(Date.now(), digest.hour, digest.timeZone);
  const job = await ctx.scheduler.create({ name: "Отложенное задание", as: "bot", at: at, handler: internal.digest.tick, args: { id: digest._id } });
  await ctx.db.patch("digests", digest._id, { job });
}

export const tick = mutation({
  docs: "Запуск сводки по расписанию: ставит следующий запуск, потом отправку сводки",
  db: { write: ["digests"] },
  scheduler: { bot: ["digest.tick", "digest.post"] },
  args: { id: v.id("digests") },
  handler: async (ctx, args): Promise<void> => {
    const digest = await ctx.db.get("digests", args.id);
    if (!digest) return; // сводку выключили или включили заново
    await plan(ctx, digest); // сначала следующий запуск
    await ctx.scheduler.create({ name: "Отложенное задание", as: "bot", delay: 0, handler: internal.digest.post, args: { chatId: digest.chatId } }); // потом работа
  },
});

export const post = defineJob({
  docs: "Присылает в чат сводку: сколько напоминаний впереди",
  pachca: { bot: ["messages:create"] },
  calls: ["reminders.unsent"],
  args: { chatId: v.number() },
  handler: async (ctx, args): Promise<void> => {
    const count = await ctx.runQuery(internal.reminders.unsent, {});
    await ctx.pachca.bot.messages.createMessage({
      body: { message: { entityId: args.chatId, content: `Напоминаний впереди: ${count}\n${ctx.app.url}` } },
    });
  },
});

export const enable = action({
  docs: "Включает ежедневную сводку в чат в указанный час по часовому поясу администратора. Включает администратор",
  callers: { ui: true },
  pachca: { bot: ["users:read"] },
  calls: ["digest.start"],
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
  docs: "Заменяет прежнюю сводку новой и ставит её первый запуск",
  db: { write: ["digests"] },
  scheduler: { bot: ["digest.tick"] },
  args: { chatId: v.number(), hour: v.number(), timeZone: v.string() },
  handler: async (ctx, args): Promise<void> => {
    const old = await ctx.db.query("digests").first();
    if (old?.job) await ctx.scheduler.cancel(old.job);
    if (old) await ctx.db.delete("digests", old._id);
    const id = await ctx.db.insert("digests", args);
    const digest = await ctx.db.get("digests", id);
    if (digest) await plan(ctx, digest);
  },
});

export const disable = mutation({
  docs: "Выключает ежедневную сводку и снимает её следующий запуск. Выключает администратор",
  callers: { ui: true },
  db: { write: ["digests"] },
   // отменяет только задание функции из calls
  args: {},
  handler: async (ctx) => {
    if (ctx.actor?.role !== "owner" && ctx.actor?.role !== "admin") {
      throw new AppError("Сводку выключает администратор", { code: "forbidden", status: 403 });
    }
    const digest = await ctx.db.query("digests").first();
    if (!digest) return;
    if (digest.job) await ctx.scheduler.cancel(digest.job);
    await ctx.db.delete("digests", digest._id);
  },
});

/** Когда придёт следующая сводка. null: выключена или цепочка оборвалась, тогда её включают заново. */
export const next = query({
  docs: "Когда придёт следующая сводка, или null, если она выключена",
  callers: { ui: true },
  db: { read: ["digests", "_scheduled"] },
  args: {},
  handler: async (ctx) => {
    const digest = await ctx.db.query("digests").first();
    const job = digest?.job ? await ctx.db.query("_scheduled").withIndex("by_schedule", (q) => q.eq("scheduleId", digest.job!)).first() : null;
    return job?.state === "pending" ? job.runAt : null;
  },
});
