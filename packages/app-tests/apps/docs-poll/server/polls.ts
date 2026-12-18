import { AppError, v, type Doc, type Id } from "@pachca/app-sdk/server";
import { mutation, query, type Ctx } from "../_generated/server";
import type schema from "../schema";
import { OFFSET_HOURS } from "../shared/dates";
import { LIMITS } from "../shared/limits";
import { employee, manages } from "./lib/access";
import { audienceOf, invited, isOpen, membersOf, pollOf } from "./lib/polls";

type Reader = Ctx<{ db: { read: ["votes"] } }>;

const votesOf = (ctx: Reader, poll: Id<"polls">) => ctx.db.query("votes").withIndex("by_poll", (q) => q.eq("poll", poll)).take(LIMITS.people * 3);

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
    const me = employee(ctx.actor);
    const polls = await ctx.db.query("polls").order("desc").take(100);
    const team = (await ctx.db.query("people").take(LIMITS.people)).length;
    const rows = [];
    for (const poll of polls) {
      const mine = poll.author === me.id;
      const canVote = await invited(ctx, poll, me.id);
      if (!canVote && !manages(me, poll.author)) continue;
      const myVotes = await ctx.db.query("votes").withIndex("by_poll", (q) => q.eq("poll", poll._id).eq("userId", me.id)).take(LIMITS.options);
      const closed = !isOpen(poll);
      // То же правило, что на экране опроса: до своего голоса и в анонимном опросе чужих голосов не видно
      const showResults = closed || (!poll.anonymous && !poll.afterClose && (myVotes.length > 0 || !canVote));
      const options = await ctx.db.query("options").withIndex("by_poll", (q) => q.eq("poll", poll._id)).take(LIMITS.options);
      // Лица первых ответивших. У анонимного опроса их нет: по ним видно, кто только что проголосовал
      const first = poll.anonymous ? [] : await ctx.db.query("votes").withIndex("by_poll", (q) => q.eq("poll", poll._id)).take(12);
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
    return rows;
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
    const me = employee(ctx.actor);
    const poll = await pollOf(ctx, id);
    const canVote = await invited(ctx, poll, me.id);
    const canManage = manages(me, poll.author);
    if (!canVote && !canManage) throw new AppError("Этот опрос не для вас: участников выбирает его автор", { code: "forbidden", status: 403 });

    const options = await ctx.db.query("options").withIndex("by_poll", (q) => q.eq("poll", id)).take(LIMITS.options);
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
      answers.push({
        id: option._id,
        label: option.label,
        image: option.image ? await ctx.files.url(option.image) : undefined,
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

    return {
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
    };
  },
});

/** Голос сотрудника с экрана и из сообщения: виджет добавляет выбор полем `value`, у опроса с несколькими ответами это список. Повторный заменяет прежний, если опрос это разрешает. */
export const vote = mutation({
  docs: "Голос сотрудника за один или несколько вариантов",
  callers: { ui: true },
  db: { read: ["invites"], write: ["votes", "polls", "options"] },
  args: { id: v.id("polls"), value: v.union(v.id("options"), v.array(v.id("options"))) },
  handler: async (ctx, args): Promise<void> => {
    const me = employee(ctx.actor);
    const poll = await pollOf(ctx, args.id);
    if (!isOpen(poll)) throw new AppError("Опрос уже завершён", { code: "closed", status: 409 });
    if (!(await invited(ctx, poll, me.id))) throw new AppError("Этот опрос не для вас", { code: "forbidden", status: 403 });

    const chosen = [...new Set(Array.isArray(args.value) ? args.value : [args.value])];
    if (chosen.length === 0 || (!poll.multiple && chosen.length > 1)) throw new AppError("Выберите вариант ответа", { code: "bad_vote" });
    for (const id of chosen) {
      const option = await ctx.db.get("options", id);
      if (option?.poll !== poll._id) throw new AppError("Такого варианта больше нет", { code: "not_found", status: 404 });
    }

    const before = await ctx.db.query("votes").withIndex("by_poll", (q) => q.eq("poll", poll._id).eq("userId", me.id)).take(LIMITS.options);
    if (before.length > 0 && !poll.revote) throw new AppError("В этом опросе голос не меняют", { code: "voted", status: 409 });
    // Оставшиеся варианты не переписываем: по ним считается, когда сотрудник ответил впервые
    const count = async (id: Id<"options">, step: number) => {
      const option = await ctx.db.get("options", id);
      if (option) await ctx.db.patch("options", id, { votes: Math.max(0, option.votes + step) });
    };
    for (const vote of before) {
      if (chosen.includes(vote.option)) continue;
      await ctx.db.delete("votes", vote._id);
      await count(vote.option, -1);
    }
    for (const option of chosen) {
      if (before.some((vote) => vote.option === option)) continue;
      await ctx.db.insert("votes", { poll: poll._id, option, userId: me.id });
      await count(option, 1);
    }
    if (before.length === 0) await ctx.db.patch("polls", poll._id, { voters: poll.voters + 1 });
  },
});

/** Свой вариант участника. */
export const addOption = mutation({
  docs: "Добавляет вариант ответа от участника, если опрос это разрешает",
  callers: { ui: true },
  db: { read: ["invites", "polls"], write: ["options"] },
  args: { id: v.id("polls"), label: v.string() },
  handler: async (ctx, args): Promise<void> => {
    const me = employee(ctx.actor);
    const poll: Doc<typeof schema, "polls"> = await pollOf(ctx, args.id);
    if (!isOpen(poll)) throw new AppError("Опрос уже завершён", { code: "closed", status: 409 });
    if (!poll.addOptions || !(await invited(ctx, poll, me.id))) throw new AppError("Свои варианты здесь не добавляют", { code: "forbidden", status: 403 });
    const label = args.label.trim();
    if (!label || label.length > LIMITS.option) throw new AppError(`Вариант до ${LIMITS.option} символов`, { code: "bad_option" });
    const options = await ctx.db.query("options").withIndex("by_poll", (q) => q.eq("poll", poll._id)).take(LIMITS.options);
    if (options.length >= LIMITS.options) throw new AppError(`Вариантов уже ${LIMITS.options}, больше нельзя`, { code: "full", status: 409 });
    if (options.some((o) => o.label.toLowerCase() === label.toLowerCase())) throw new AppError("Такой вариант уже есть", { code: "taken", status: 409 });
    await ctx.db.insert("options", { poll: poll._id, order: Math.max(...options.map((o) => o.order)) + 1, label, addedBy: me.id, votes: 0 });
  },
});
