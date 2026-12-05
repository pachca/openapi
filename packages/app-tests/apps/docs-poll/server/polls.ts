import { AppError, PachcaError, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { internalAction, internalMutation, mutation, query } from "../_generated/server";
import { addDays, isDate, today, until } from "../shared/dates";
import { employee, isAdmin } from "./lib/access";
import { namesOf } from "./people";

/** На сколько сотрудников рассчитан опрос. */
const MAX_PEOPLE = 2000;

/** Последний опрос с ответами. Участники — все сотрудники, которые открывали приложение. */
export const current = query({
  docs: "Последний опрос: варианты, голоса, первые ответившие и сколько ещё ждём",
  callers: { iframe: true },
  db: { read: ["polls", "options", "votes", "people"] },
  args: {},
  handler: async (ctx) => {
    const me = employee(ctx.actor);
    const poll = await ctx.db.query("polls").order("desc").first();
    if (!poll) return null;
    const options = await ctx.db.query("options").withIndex("by_poll", (q) => q.eq("poll", poll._id)).take(10);
    const votes = await ctx.db.query("votes").withIndex("by_poll", (q) => q.eq("poll", poll._id)).take(MAX_PEOPLE);
    const people = await ctx.db.query("people").take(MAX_PEOPLE);
    const voted = new Set(votes.map((vote) => vote.userId));
    const answers = options.map((option) => ({ option, users: votes.filter((vote) => vote.option === option._id).map((vote) => vote.userId) }));
    const names = await namesOf(ctx, answers.flatMap(({ users }) => users.slice(0, 3)));
    return {
      id: poll._id,
      question: poll.question,
      closesOn: poll.closesOn,
      remindedOn: poll.remindedOn ?? null,
      canRemind: poll.author === me.id || isAdmin(me),
      total: votes.length,
      waiting: people.filter((p) => !voted.has(p.userId)).length,
      options: answers.map(({ option, users }) => ({
        id: option._id,
        label: option.label,
        votes: users.length,
        voters: users.slice(0, 3).map((user) => names.get(user) ?? ""),
        mine: users.includes(me.id),
      })),
    };
  },
});

/** Один голос на сотрудника. До конца опроса его можно поменять. */
export const vote = mutation({
  docs: "Голос сотрудника за вариант, до конца опроса его можно поменять",
  callers: { iframe: true },
  db: { read: ["options", "polls"], write: ["votes"] },
  args: { option: v.id("options") },
  handler: async (ctx, args): Promise<void> => {
    const { id: userId } = employee(ctx.actor);
    const option = await ctx.db.get("options", args.option);
    const poll = option && (await ctx.db.get("polls", option.poll));
    if (!option || !poll) throw new AppError("Опрос не найден", { code: "not_found", status: 404 });
    if (poll.closesOn < today()) throw new AppError("Опрос уже закончился", { code: "closed", status: 409 });
    const known = await ctx.db.query("votes").withIndex("by_poll", (q) => q.eq("poll", poll._id).eq("userId", userId)).first();
    if (known) await ctx.db.patch("votes", known._id, { option: args.option });
    else await ctx.db.insert("votes", { poll: poll._id, option: args.option, userId });
  },
});

/** Новый вопрос становится текущим опросом. Прежние ответы остаются в базе. */
export const create = mutation({
  docs: "Новый опрос с вариантами и днём окончания, задаёт администратор",
  callers: { iframe: true },
  who: { roles: ["owner", "admin"] },
  db: { write: ["polls", "options"] },
  args: { question: v.string(), options: v.array(v.string()), closesOn: v.string() },
  handler: async (ctx, args): Promise<void> => {
    const me = employee(ctx.actor);
    if (!isAdmin(me)) throw new AppError("Вопрос задаёт администратор пространства", { code: "forbidden", status: 403 });
    const question = args.question.trim();
    const labels = [...new Set(args.options.map((label) => label.trim()).filter(Boolean))];
    if (!question || question.length > 200) throw new AppError("Вопрос до 200 символов", { code: "bad_question" });
    if (labels.length < 2 || labels.length > 10) throw new AppError("Нужно от двух до десяти разных вариантов", { code: "bad_options" });
    if (labels.some((label) => label.length > 100)) throw new AppError("Вариант до 100 символов", { code: "bad_options" });
    if (!isDate(args.closesOn) || args.closesOn < today()) throw new AppError("День окончания уже прошёл", { code: "bad_date" });
    if (args.closesOn > addDays(today(), 365)) throw new AppError("Опрос идёт не дольше года", { code: "bad_date" });
    const poll = await ctx.db.insert("polls", { question, closesOn: args.closesOn, author: me.id });
    for (const label of labels) await ctx.db.insert("options", { poll, label });
  },
});

/** Напоминание тем, кто открывал опрос и не ответил. Не чаще раза в день. */
export const remind = mutation({
  docs: "Напоминает не ответившим об опросе, не чаще раза в день",
  callers: { iframe: true },
  db: { read: ["votes", "people"], write: ["polls"] },
  calls: ["polls.ping"],
  args: { id: v.id("polls") },
  handler: async (ctx, { id }): Promise<void> => {
    const me = employee(ctx.actor);
    const poll = await ctx.db.get("polls", id);
    if (!poll) throw new AppError("Опрос не найден", { code: "not_found", status: 404 });
    if (poll.author !== me.id && !isAdmin(me)) throw new AppError("Напоминает автор опроса", { code: "forbidden", status: 403 });
    if (poll.closesOn < today()) throw new AppError("Опрос уже закончился", { code: "closed", status: 409 });
    if (poll.remindedOn === today()) throw new AppError("Сегодня уже напоминали", { code: "reminded", status: 409 });
    const votes = await ctx.db.query("votes").withIndex("by_poll", (q) => q.eq("poll", id)).take(MAX_PEOPLE);
    const voted = new Set(votes.map((vote) => vote.userId));
    const people = await ctx.db.query("people").take(MAX_PEOPLE);
    await ctx.db.patch("polls", id, { remindedOn: today() });
    const content = `Ждём ваш ответ: ${poll.question}\nОпрос открыт ${until(poll.closesOn, today())}`;
    const waiting = people.map((p) => p.userId).filter((userId) => !voted.has(userId));
    for (let i = 0; i < waiting.length; i += PORTION) {
      await ctx.scheduler.runAfter(0, internal.polls.ping, { userIds: waiting.slice(i, i + PORTION), content });
    }
  },
});

const PORTION = 20;
const PAUSE_MS = 60_000;

/** Порция напоминаний. Одному написать не удалось, остальным сообщения придут. */
export const ping = internalAction({
  docs: "Пишет напоминание об опросе порции сотрудников. Если Пачка просит подождать, остаток отправляет позже",
  pachca: { bot: ["users:read", "messages:create"] },
  calls: ["polls.forget", "polls.ping"],
  args: { userIds: v.array(v.string()), content: v.string(), attempt: v.optional(v.number()) },
  handler: async (ctx, { userIds, content, attempt = 1 }): Promise<void> => {
    for (const [i, userId] of userIds.entries()) {
      try {
        const { data: user } = await ctx.pachca.bot.users.getUser({ path: { id: Number(userId) } });
        if (user.suspended || user.role === "guest" || user.role === "multi_guest") {
          await ctx.runMutation(internal.polls.forget, { userId });
          continue;
        }
        await ctx.pachca.bot.messages.createMessage({
          body: { message: { entityType: "user", entityId: user.id, content, buttons: [[{ text: "Ответить", url: ctx.app.url }]] } },
        });
      } catch (e) {
        if (!(e instanceof PachcaError)) throw e;
        if (e.status === 404) await ctx.runMutation(internal.polls.forget, { userId });
        if (e.status !== 429) continue;
        // Слишком часто: остаток порции отправим позже, не больше пяти попыток
        if (attempt < 5) await ctx.scheduler.runAfter(PAUSE_MS * attempt, internal.polls.ping, { userIds: userIds.slice(i), content, attempt: attempt + 1 });
        return;
      }
    }
  },
});

/** Сотрудника удалили, приостановили или сделали гостем: ответа от него больше не ждём. */
export const forget = internalMutation({
  docs: "Убирает сотрудника из тех, чей ответ ждём",
  db: { write: ["people"] },
  args: { userId: v.string() },
  handler: async (ctx, { userId }): Promise<void> => {
    const person = await ctx.db.query("people").withIndex("by_user", (q) => q.eq("userId", userId)).first();
    if (person) await ctx.db.delete("people", person._id);
  },
});
