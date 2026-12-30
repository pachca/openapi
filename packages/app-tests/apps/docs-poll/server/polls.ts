import { err, ok, type Result, type AppFailure, v, type Doc, type Id } from "@pachca/app-sdk/server";
import { mutation, query, type Ctx } from "../_generated/server";
import type schema from "../schema";
import { OFFSET_HOURS } from "../shared/dates";
import { LIMITS } from "../shared/limits";
import { employee, manages } from "./lib/access";
import { audienceOf, invited, isOpen, membersOf, pollOf } from "./lib/polls";

type Reader = Ctx<{ db: { read: ["votes"] } }>;

const votesOf = (ctx: Reader, poll: Id<"polls">) => ctx.db.query("votes").withIndex("by_poll", (q) => q.eq("poll", poll)).take(LIMITS.people * 3).unwrapOr([]);

/** Порядок вариантов «вразнобой»: у каждого сотрудника свой, но при каждом открытии один и тот же. */
function scattered(seed: string): number {
  let hash = 2166136261;
  for (const char of seed) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return hash >>> 0;
}

const dayOf = (ms: number) => new Date(ms + OFFSET_HOURS * 3_600_000).toISOString().slice(0, 10);

/** Все опросы, которые сотруднику видно: свои, на всю команду и те, куда его позвали. Каждый с вариантами для карточки. */
export const list = query({
  docs: "Список опросов: варианты, сколько уже ответили и ответили ли вы",
  callers: { ui: true },
  db: { read: ["polls", "options", "votes", "invites", "people"] },
  args: {},
  handler: async (ctx) => {
    const meResult = employee(ctx.actor);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    const polls = await ctx.db.query("polls").order("desc").take(100).unwrapOr([]);
    const team = (await ctx.db.query("people").take(LIMITS.people).unwrapOr([])).length;
    const rows = [];
    for (const poll of polls) {
      const mine = poll.author === me.id;
      const canVote = await invited(ctx, poll, me.id);
      if (!canVote && !manages(me, poll.author)) continue;
      const myVotes = await ctx.db.query("votes").withIndex("by_poll", (q) => q.eq("poll", poll._id).eq("userId", me.id)).take(LIMITS.options).unwrapOr([]);
      const closed = !isOpen(poll);
      // То же правило, что на экране опроса: до своего голоса и в анонимном опросе чужих голосов не видно
      const showResults = closed || (!poll.anonymous && !poll.afterClose && (myVotes.length > 0 || !canVote));
      const options = await ctx.db.query("options").withIndex("by_poll", (q) => q.eq("poll", poll._id)).take(LIMITS.options).unwrapOr([]);
      // Лица первых ответивших. У анонимного опроса их нет: по ним видно, кто только что проголосовал
      const first = poll.anonymous ? [] : await ctx.db.query("votes").withIndex("by_poll", (q) => q.eq("poll", poll._id)).take(12).unwrapOr([]);
      const faces = [...new Set(first.map((vote) => vote.userId))].slice(0, 3);
      const members = await membersOf(ctx, [poll.author, ...faces]);
      rows.push({
        id: poll._id,
        question: poll.question,
        author: members.get(poll.author)!.name,
        mine,
        closed,
        closesAt: poll.closesAt,
        closedAt: poll.closedAt,
        created: poll._creationTime,
        voters: poll.voters,
        audience: poll.everyone ? team : (await audienceOf(ctx, poll)).length,
        voted: myVotes.length > 0,
        canVote,
        multiple: poll.multiple,
        anonymous: poll.anonymous,
        quiz: poll.quiz,
        showResults,
        options: options.map((option) => ({
          label: option.label,
          votes: showResults ? option.votes : undefined,
          mine: myVotes.some((vote) => vote.option === option._id),
          // Правильный ответ викторины открыт тому, кто ответил, и всем после завершения
          right: poll.quiz && showResults && (myVotes.length > 0 || closed) ? !!option.correct : undefined,
        })),
        faces: faces.map((userId) => ({ name: members.get(userId)!.name, src: members.get(userId)!.src })),
      });
    }
    return ok(rows);
  },
});

/** Один опрос целиком. Чего сотруднику знать нельзя, того в ответе нет: у анонимного нет ни одного имени. */
export const get = query({
  docs: "Опрос с вариантами, итогами и участием, насколько их можно видеть сотруднику",
  callers: { ui: true },
  db: { read: ["polls", "options", "votes", "invites", "people"] },
  files: "read",
  args: { id: v.id("polls") },
  handler: async (ctx, { id }) => {
    const meResult = employee(ctx.actor);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    const pollResult = await pollOf(ctx, id);
    if (pollResult.isErr()) return err(pollResult.error);
    const poll = pollResult.value;
    const canVote = await invited(ctx, poll, me.id);
    const canManage = manages(me, poll.author);
    if (!canVote && !canManage) return err({ code: "forbidden", status: 403, message: "Этот опрос не для вас: участников выбирает его автор" });

    const options = await ctx.db.query("options").withIndex("by_poll", (q) => q.eq("poll", id)).take(LIMITS.options).unwrapOr([]);
    const votes = await votesOf(ctx, id);
    const mine = votes.filter((vote) => vote.userId === me.id).map((vote) => vote.option);
    const closed = !isOpen(poll);
    const showResults = closed || (!poll.anonymous && !poll.afterClose && (mine.length > 0 || !canVote));
    const named = showResults && !poll.anonymous;
    const audience = await audienceOf(ctx, poll);
    const voters = [...new Set(votes.map((vote) => vote.userId))];
    const members = await membersOf(ctx, [poll.author, ...audience, ...voters, ...options.flatMap((o) => (o.addedBy ? [o.addedBy] : []))]);
    const person = (userId: string) => ({ id: userId, name: members.get(userId)!.name, src: members.get(userId)!.src, tags: members.get(userId)!.tags ?? [] });
    if (poll.shuffle) options.sort((a, b) => scattered(`${me.id}:${a._id}`) - scattered(`${me.id}:${b._id}`));
    const rightIds = options.filter((o) => o.correct).map((o) => o._id);
    const reveal = poll.quiz && showResults && (mine.length > 0 || closed || !canVote);

    const answers = [];
    for (const option of options) {
      const users = votes.filter((vote) => vote.option === option._id).map((vote) => vote.userId);
      const urlResult = (option.image) ? await ctx.files.url(option.image) : null;
      if (urlResult && urlResult.isErr()) return err(urlResult.error);
      answers.push({
        id: option._id,
        label: option.label,
        image: urlResult?.value,
        votes: showResults ? users.length : undefined,
        voters: named ? users.map(person) : undefined,
        correct: reveal ? !!option.correct : undefined,
        addedBy: option.addedBy && !poll.anonymous ? members.get(option.addedBy)!.name : undefined,
      });
    }

    // Сколько человек ответило первыми по дням, накопительно
    const days = new Map<string, number>();
    if (showResults) {
      for (const userId of voters) {
        const day = dayOf(Math.min(...votes.filter((vote) => vote.userId === userId).map((vote) => vote._creationTime)));
        days.set(day, (days.get(day) ?? 0) + 1);
      }
    }
    let total = 0;
    const turnout = [...days.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([day, count]) => ({ day, voters: (total += count) }));

    const sameSet = (chosen: Id<"options">[]) => chosen.length === rightIds.length && rightIds.every((right) => chosen.includes(right));
    const answeredRight = reveal ? voters.filter((userId) => sameSet(votes.filter((vote) => vote.userId === userId).map((vote) => vote.option))).length : undefined;

    return ok({
      id,
      question: poll.question,
      description: poll.description,
      // Пояснение открывается вместе с правильным ответом
      explanation: reveal ? poll.explanation : undefined,
      author: person(poll.author),
      created: poll._creationTime,
      link: `${ctx.app.url}/polls/${id}`,
      everyone: poll.everyone,
      chat: poll.chatId ? { id: poll.chatId, name: poll.chatName ?? "Чат" } : undefined,
      multiple: poll.multiple,
      anonymous: poll.anonymous,
      addOptions: poll.addOptions,
      revote: poll.revote,
      quiz: poll.quiz,
      afterClose: poll.afterClose,
      remindsAt: poll.remindsAt,
      closed,
      closesAt: poll.closesAt,
      closedAt: poll.closedAt,
      canVote,
      canManage,
      reminders: poll.reminders,
      remindedAt: poll.remindedAt,
      mine,
      showResults,
      voters: voters.length,
      audience: audience.length,
      options: answers,
      turnout,
      answeredRight,
      // У анонимного опроса список молчащих выдал бы, кто проголосовал только что, а по нему и за что
      waiting: canManage && !poll.anonymous ? audience.filter((userId) => !voters.includes(userId)).map(person) : undefined,
      waitingCount: audience.filter((userId) => !voters.includes(userId)).length,
    });
  },
});

/** Голос сотрудника с экрана и из сообщения: виджет добавляет выбор полем `value`, у опроса с несколькими ответами это список. Повторный заменяет прежний, если опрос это разрешает. */
export const vote = mutation({
  docs: "Голос сотрудника за один или несколько вариантов",
  callers: { ui: true },
  db: { read: ["invites"], write: ["votes", "polls", "options"] },
  args: { id: v.id("polls"), value: v.union(v.id("options"), v.array(v.id("options"))) },
  handler: async (ctx, args): Promise<Result<null, AppFailure>> => {
    const meResult = employee(ctx.actor);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    const pollResult = await pollOf(ctx, args.id);
    if (pollResult.isErr()) return err(pollResult.error);
    const poll = pollResult.value;
    if (!isOpen(poll)) return err({ code: "closed", status: 409, message: "Опрос уже завершён" });
    if (!(await invited(ctx, poll, me.id))) return err({ code: "forbidden", status: 403, message: "Этот опрос не для вас" });

    const chosen = [...new Set(Array.isArray(args.value) ? args.value : [args.value])];
    if (chosen.length === 0 || (!poll.multiple && chosen.length > 1)) return err({ code: "bad_vote", message: "Выберите вариант ответа" });
    for (const id of chosen) {
      const option = await ctx.db.get("options", id).unwrapOr(null);
      if (option?.poll !== poll._id) return err({ code: "not_found", status: 404, message: "Такого варианта больше нет" });
    }

    const before = await ctx.db.query("votes").withIndex("by_poll", (q) => q.eq("poll", poll._id).eq("userId", me.id)).take(LIMITS.options).unwrapOr([]);
    if (before.length > 0 && !poll.revote) return err({ code: "voted", status: 409, message: "В этом опросе голос не меняют" });
    // Оставшиеся варианты не переписываем: по ним считается, когда сотрудник ответил впервые
    const count = async (id: Id<"options">, step: number) => {
      const option = await ctx.db.get("options", id).unwrapOr(null);
      if (option) {
        const patchResult = await ctx.db.patch("options", id, { votes: Math.max(0, option.votes + step) });
        if (patchResult.isErr()) return err(patchResult.error);
      }
      return ok();
    };
    for (const vote of before) {
      if (chosen.includes(vote.option)) continue;
      const deleteResult = await ctx.db.delete("votes", vote._id);
      if (deleteResult.isErr()) return err(deleteResult.error);
      const countResult = await count(vote.option, -1);
      if (countResult.isErr()) return err(countResult.error);
    }
    for (const option of chosen) {
      if (before.some((vote) => vote.option === option)) continue;
      const insertResult = await ctx.db.insert("votes", { poll: poll._id, option, userId: me.id });
      if (insertResult.isErr()) return err(insertResult.error);
      const countResult2 = await count(option, 1);
      if (countResult2.isErr()) return err(countResult2.error);
    }
    if (before.length === 0) {
      const patchResult = await ctx.db.patch("polls", poll._id, { voters: poll.voters + 1 });
      if (patchResult.isErr()) return err(patchResult.error);
    }
    return ok();
  },
});

/** Свой вариант участника. */
export const addOption = mutation({
  docs: "Добавляет вариант ответа от участника, если опрос это разрешает",
  callers: { ui: true },
  db: { read: ["invites", "polls"], write: ["options"] },
  args: { id: v.id("polls"), label: v.string() },
  handler: async (ctx, args): Promise<Result<null, AppFailure>> => {
    const meResult = employee(ctx.actor);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    const pollResult = await pollOf(ctx, args.id);
    if (pollResult.isErr()) return err(pollResult.error);
    const poll: Doc<typeof schema, "polls"> = pollResult.value;
    if (!isOpen(poll)) return err({ code: "closed", status: 409, message: "Опрос уже завершён" });
    if (!poll.addOptions || !(await invited(ctx, poll, me.id))) return err({ code: "forbidden", status: 403, message: "Свои варианты здесь не добавляют" });
    const label = args.label.trim();
    if (!label || label.length > LIMITS.option) return err({ code: "bad_option", message: `Вариант до ${LIMITS.option} символов` });
    const options = await ctx.db.query("options").withIndex("by_poll", (q) => q.eq("poll", poll._id)).take(LIMITS.options).unwrapOr([]);
    if (options.length >= LIMITS.options) return err({ code: "full", status: 409, message: `Вариантов уже ${LIMITS.options}, больше нельзя` });
    if (options.some((o) => o.label.toLowerCase() === label.toLowerCase())) return err({ code: "taken", status: 409, message: "Такой вариант уже есть" });
    const insertResult = await ctx.db.insert("options", { poll: poll._id, order: Math.max(...options.map((o) => o.order)) + 1, label, addedBy: me.id, votes: 0 });
    if (insertResult.isErr()) return err(insertResult.error);
    return ok();
  },
});
