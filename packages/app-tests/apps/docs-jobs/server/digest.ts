import { type Result, type AppFailure, cron, err, ok, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { action, job, mutation, query } from "../_generated/server";
import { nextRunAt } from "./lib/time";

/** Раз в 15 минут, потому что пояса бывают со сдвигом на 30 и 45 минут. Пора ли слать сводку, решает запись в таблице. */
export const everyQuarter = cron({
  name: "Ежедневная сводка",
  as: "bot",
  handler: internal.digest.post,
  args: {},
  cron: "*/15 * * * *",
});

export const post = job({
  docs: "Присылает в чат сводку, сколько напоминаний впереди. Если она выключена или её час не наступил, ничего не делает",
  type: "action",
  pachca: { bot: ["messages:create"] },
  calls: [internal.digest.take, internal.digest.unsent],
  args: {},
  handler: async (ctx): Promise<Result<null, AppFailure>> => {
    const chatResult = await ctx.runMutation(internal.digest.take, {});
    if (chatResult.isErr()) return err(chatResult.error);
    const chatId = chatResult.value;
    if (chatId === null) return ok();
    const countResult = await ctx.runQuery(internal.digest.unsent, {});
    if (countResult.isErr()) return err(countResult.error);
    const createMessageResult = await ctx.pachca.bot.messages.createMessage({
      body: { message: { entityId: chatId, content: `Напоминаний впереди: ${countResult.value}\n${ctx.app.url}` } },
    });
    if (createMessageResult.isErr()) return err(createMessageResult.error);
    return ok();
  },
});

export const take = mutation({
  docs: "Отдаёт чат, если срок сводки наступил, и назначает следующий. Иначе null",
  db: { write: ["digests"] },
  args: {},
  handler: async (ctx) => {
    const digest = await ctx.db.query("digests").first().unwrapOr(null);
    if (!digest || digest.nextAt > Date.now()) return ok(null);
    const patchResult = await ctx.db.patch("digests", digest._id, { nextAt: nextRunAt(Date.now(), digest.hour, digest.timeZone) });
    if (patchResult.isErr()) return err(patchResult.error);
    return ok(digest.chatId);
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
  docs: "Включает сводку: записывает чат, час и ближайший срок",
  db: { write: ["digests"] },
  args: { chatId: v.number(), hour: v.number(), timeZone: v.string() },
  handler: async (ctx, args): Promise<Result<null, AppFailure>> => {
    const digest = { ...args, nextAt: nextRunAt(Date.now(), args.hour, args.timeZone) };
    const old = await ctx.db.query("digests").first().unwrapOr(null);
    const saved = old ? await ctx.db.patch("digests", old._id, digest) : await ctx.db.insert("digests", digest);
    if (saved.isErr()) return err(saved.error);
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
    const deleteResult = await ctx.db.delete("digests", digest._id);
    if (deleteResult.isErr()) return err(deleteResult.error);
    return ok();
  },
});

export const next = query({
  docs: "Когда и в какой чат придёт следующая сводка, или null, если она выключена",
  callers: { ui: true },
  db: { read: ["digests"] },
  args: {},
  handler: async (ctx) => {
    const digest = await ctx.db.query("digests").first().unwrapOr(null);
    return ok(digest && { chatId: digest.chatId, nextAt: digest.nextAt });
  },
});
