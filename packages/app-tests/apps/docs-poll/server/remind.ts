import { AppError, PachcaError, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { job, mutation } from "../_generated/server";
import { when } from "../shared/terms";
import { employee, manages } from "./lib/access";
import { isOpen, pollOf, waitingFor } from "./lib/polls";

const PORTION = 20;
const PAUSE_MS = 60_000;
const BETWEEN_MS = 20 * 3_600_000;

const reminder = (question: string, closesAt: number | undefined) =>
  `Ждём ваш голос: ${question}${closesAt ? `\nОпрос открыт до ${when(closesAt)}` : ""}`;

/** Напоминание тем, кто не ответил: не чаще раза в сутки и не больше двух раз, чтобы не надоедать. */
export const remind = mutation({
  docs: "Пишет в личные сообщения тем, кто ещё не ответил",
  callers: { ui: true },
  db: { read: ["votes", "invites", "people"], write: ["polls"] },
  scheduler: { bot: ["remind.ping"] },
  args: { id: v.id("polls") },
  handler: async (ctx, { id }): Promise<number> => {
    const me = employee(ctx.actor);
    const poll = await pollOf(ctx, id);
    if (!manages(me, poll.author)) throw new AppError("Напоминает автор опроса", { code: "forbidden", status: 403 });
    if (!isOpen(poll)) throw new AppError("Опрос уже завершён", { code: "closed", status: 409 });
    if (poll.reminders >= 2) throw new AppError("Напоминали уже дважды", { code: "reminded", status: 409 });
    if (poll.remindedAt && Date.now() - poll.remindedAt < BETWEEN_MS) throw new AppError("Напоминали меньше суток назад", { code: "reminded", status: 409 });
    const waiting = (await waitingFor(ctx, poll)).filter((userId) => userId !== me.id);
    if (waiting.length === 0) return 0;
    await ctx.db.patch("polls", id, { reminders: poll.reminders + 1, remindedAt: Date.now() });
    const content = reminder(poll.question, poll.closesAt);
    for (let i = 0; i < waiting.length; i += PORTION) {
      await ctx.scheduler.create({ name: "Отложенное задание", as: "bot", delay: 0, handler: internal.remind.ping, args: { userIds: waiting.slice(i, i + PORTION), poll: id, content } });
    }
    return waiting.length;
  },
});

/** Одно напоминание перед концом опроса, если автор его не выключил. */
export const auto = mutation({
  docs: "Напоминает не ответившим незадолго до конца опроса",
  db: { read: ["polls", "votes", "invites", "people"] },
  scheduler: { bot: ["remind.ping"] },
  args: { id: v.id("polls") },
  handler: async (ctx, { id }): Promise<void> => {
    const poll = await ctx.db.get("polls", id);
    if (!poll || !poll.remindsAt || !isOpen(poll)) return;
    const waiting = await waitingFor(ctx, poll);
    const content = reminder(poll.question, poll.closesAt);
    for (let i = 0; i < waiting.length; i += PORTION) {
      await ctx.scheduler.create({ name: "Отложенное задание", as: "bot", delay: 0, handler: internal.remind.ping, args: { userIds: waiting.slice(i, i + PORTION), poll: id, content } });
    }
  },
});

/** Порция напоминаний. Одному написать не удалось, остальным сообщения придут. */
export const ping = job({
  docs: "Пишет напоминание об опросе порции сотрудников. Если Пачка просит подождать, остаток отправляет позже",
  pachca: { bot: ["users:read", "messages:create"] },
  calls: ["remind.forget"], scheduler: { bot: ["remind.ping"] },
  args: { userIds: v.array(v.string()), poll: v.id("polls"), content: v.string(), attempt: v.optional(v.number()) },
  handler: async (ctx, { userIds, poll, content, attempt = 1 }): Promise<void> => {
    for (const [i, userId] of userIds.entries()) {
      try {
        const { data: user } = await ctx.pachca.bot.users.getUser({ path: { id: Number(userId) } });
        if (user.suspended || user.role === "guest" || user.role === "multi_guest") {
          await ctx.runMutation(internal.remind.forget, { userId });
          continue;
        }
        await ctx.pachca.bot.messages.createMessage({
          body: { message: { entityType: "user", entityId: user.id, content, buttons: [[{ text: "Проголосовать", url: `${ctx.app.url}/polls/${poll}` }]] } },
        });
      } catch (e) {
        if (!(e instanceof PachcaError)) throw e;
        if (e.status === 404) await ctx.runMutation(internal.remind.forget, { userId });
        if (e.status !== 429) continue;
        // Слишком часто: остаток порции отправим позже, не больше пяти попыток
        if (attempt < 5) await ctx.scheduler.create({ name: "Отложенное задание", as: "bot", delay: PAUSE_MS * attempt, handler: internal.remind.ping, args: { userIds: userIds.slice(i), poll, content, attempt: attempt + 1 } });
        return;
      }
    }
  },
});

/** Сотрудника удалили, приостановили или сделали гостем: голоса от него больше не ждём. */
export const forget = mutation({
  docs: "Убирает сотрудника из списка команды",
  db: { write: ["people"] },
  args: { userId: v.string() },
  handler: async (ctx, { userId }): Promise<void> => {
    const person = await ctx.db.query("people").withIndex("by_user", (q) => q.eq("userId", userId)).first();
    if (person) await ctx.db.delete("people", person._id);
  },
});

/** Итог автору, когда опрос закрылся по сроку. */
export const report = job({
  docs: "Пишет автору, чем закончился опрос",
  pachca: { bot: ["messages:create"] },
  args: { userId: v.string(), poll: v.id("polls"), content: v.string() },
  handler: async (ctx, { userId, poll, content }): Promise<void> => {
    await ctx.pachca.bot.messages.createMessage({
      body: { message: { entityType: "user", entityId: Number(userId), content, buttons: [[{ text: "Посмотреть итоги", url: `${ctx.app.url}/polls/${poll}` }]] } },
    });
  },
});
