import { type Result, type AppFailure, err, ok, PachcaError, v } from "@pachca/app-sdk/server";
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
  schedules: { bot: [internal.remind.ping] },
  args: { id: v.id("polls") },
  handler: async (ctx, { id }): Promise<Result<number, AppFailure>> => {
    const meResult = employee(ctx.actor);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    const pollResult = await pollOf(ctx, id);
    if (pollResult.isErr()) return err(pollResult.error);
    const poll = pollResult.value;
    if (!manages(me, poll.author)) return err({ code: "forbidden", status: 403, message: "Напоминает автор опроса" });
    if (!isOpen(poll)) return err({ code: "closed", status: 409, message: "Опрос уже завершён" });
    if (poll.reminders >= 2) return err({ code: "reminded", status: 409, message: "Напоминали уже дважды" });
    if (poll.remindedAt && Date.now() - poll.remindedAt < BETWEEN_MS) return err({ code: "reminded", status: 409, message: "Напоминали меньше суток назад" });
    const waiting = (await waitingFor(ctx, poll)).filter((userId) => userId !== me.id);
    if (waiting.length === 0) return ok(0);
    const patchResult = await ctx.db.patch("polls", id, { reminders: poll.reminders + 1, remindedAt: Date.now() });
    if (patchResult.isErr()) return err(patchResult.error);
    const content = reminder(poll.question, poll.closesAt);
    const createResult = await ctx.schedules.create({ name: "Напомнить об опросе", as: "bot", handler: internal.remind.ping, args: { userIds: waiting, poll: id, content }, delay: 0 });
    if (createResult.isErr()) return err(createResult.error);
    return ok(waiting.length);
  },
});

/** Одно напоминание перед концом опроса, если автор его не выключил. */
export const auto = job({
  docs: "Напоминает не ответившим незадолго до конца опроса",
  type: "mutation",
  db: { read: ["polls", "votes", "invites", "people"] },
  calls: [internal.remind.ping],
  args: { id: v.id("polls") },
  returns: v.null(),
  handler: async (ctx, { id }) => {
    const poll = await ctx.db.get("polls", id).unwrapOr(null);
    if (!poll || poll.reminding !== ctx.job.scheduleId || !isOpen(poll)) return ok(null); // напоминание выключили или сменили срок
    const waiting = await waitingFor(ctx, poll);
    return waiting.length ? ctx.job.call(internal.remind.ping, { userIds: waiting, poll: id, content: reminder(poll.question, poll.closesAt) }) : ok(null);
  },
});

/** Напоминания уходят порциями. Одному написать не удалось, остальным сообщения придут. */
export const ping = job({
  docs: "Пишет сотрудникам напоминание об опросе. Если Пачка просит подождать, остаток отправляет позже",
  type: "action",
  args: { userIds: v.array(v.string()), poll: v.id("polls"), content: v.string() },
  returns: v.null(),
  handler: (ctx, args) => ctx.job.next("portion", { ...args, attempt: 1 }),
  steps: {
    portion: {
      docs: "Отправляет одну порцию напоминаний",
      type: "action",
      pachca: { bot: ["users:read", "messages:create"] },
      calls: [internal.remind.forget],
      args: { userIds: v.array(v.string()), poll: v.id("polls"), content: v.string(), attempt: v.number() },
      handler: async (ctx, { userIds, poll, content, attempt }) => {
        for (const [i, userId] of userIds.slice(0, PORTION).entries()) {
          const getUserResult = await ctx.pachca.bot.users.getUser({ path: { id: Number(userId) } });
          const user = getUserResult.isOk() ? getUserResult.value.data : undefined;
          if (user && (user.suspended || user.role === "guest" || user.role === "multi_guest")) {
            const remove = await ctx.runMutation(internal.remind.forget, { userId });
            if (remove.isErr()) return err(remove.error);
            continue;
          }
          const sent = user
            ? await ctx.pachca.bot.messages.createMessage({
                body: { message: { entityType: "user", entityId: user.id, content, buttons: [[{ text: "Проголосовать", url: `${ctx.app.url}/polls/${poll}` }]] } },
              })
            : getUserResult;
          if (sent.isOk()) continue;
          const e = sent.error;
          if (!(e instanceof PachcaError)) return err(e);
          if (e.status === 404) {
            const runMutationResult2 = await ctx.runMutation(internal.remind.forget, { userId });
            if (runMutationResult2.isErr()) return err(runMutationResult2.error);
          }
          if (e.status !== 429) continue;
          // Слишком часто: остаток отправим через минуту, не больше пяти попыток
          return attempt < 5 ? ctx.job.next("portion", { userIds: userIds.slice(i), poll, content, attempt: attempt + 1 }, { delay: PAUSE_MS }) : ok(null);
        }
        const rest = userIds.slice(PORTION);
        return rest.length ? ctx.job.next("portion", { userIds: rest, poll, content, attempt }) : ok(null);
      },
    },
  },
});

/** Сотрудника удалили, приостановили или сделали гостем: голоса от него больше не ждём. */
export const forget = mutation({
  docs: "Убирает сотрудника из списка команды",
  db: { write: ["people"] },
  args: { userId: v.string() },
  handler: async (ctx, { userId }): Promise<Result<null, AppFailure>> => {
    const person = await ctx.db.query("people").withIndex("by_user", (q) => q.eq("userId", userId)).first().unwrapOr(null);
    if (person) {
      const deleteResult = await ctx.db.delete("people", person._id);
      if (deleteResult.isErr()) return err(deleteResult.error);
    }
    return ok();
  },
});
