import { err, http, ok, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { job, pachcaEvent, query } from "../_generated/server";
import { ask, model, readChoice } from "./lib/model";

const MAX_TURNS = 5;

/** Событие только ставит работу в очередь: у обработчика пять секунд, а модель думает дольше. */
export const onMention = pachcaEvent({
  docs: "Принимает вопрос сотрудника к боту и ставит ответ в очередь",
  match: { event: "message.new", addressing: ["mention", "reply"] },
  pachca: { bot: ["messages:create", "reactions:write"] },
  schedules: { bot: [internal.agent.run] },
  handler: async (ctx, event) => {
    if (!ctx.actor) return ok(); // написал другой бот
    const queued = await ctx.schedules.create({
      name: "Ответ на вопрос",
      as: "bot",
      handler: internal.agent.run,
      args: { question: event.content, chatId: event.chat_id, messageId: event.id },
      delay: 0,
    });
    if (queued.isErr()) {
      const content = "Сейчас не получилось принять вопрос. Повторите через минуту.";
      return ctx.pachca.bot.messages
        .createMessage({ body: { message: { entityType: "discussion", entityId: event.chat_id, parentMessageId: event.id, content } } })
        .map(() => null);
    }
    // Вопрос уже принят, поэтому без реакции можно обойтись
    await ctx.pachca.bot.reactions.addReaction({ path: { id: event.id }, body: { code: "⏳" } }).unwrapOr(null);
    return ok();
  },
});

/** Модель отвечает сама или просит узнать дежурного. Ход разговора живёт в аргументах шага. */
export const run = job({
  docs: "Отвечает на вопрос сотрудника с помощью модели",
  type: "action",
  fetch: [model],
  args: { question: v.string(), chatId: v.number(), messageId: v.number() },
  returns: v.null(),
  handler: (ctx, args) =>
    ctx.job.next("think", { ...args, facts: [], turn: 1, reply: ctx.job.call(http.fetch, { ...ask(args.question, []), timeout: 120_000 }) }),
  steps: {
    think: {
      docs: "Разбирает ответ модели, узнаёт дежурного по её просьбе и спрашивает снова",
      type: "action",
      fetch: [model],
      calls: [internal.agent.onDuty],
      args: {
        question: v.string(),
        chatId: v.number(),
        messageId: v.number(),
        facts: v.array(v.string()),
        turn: v.number(),
        reply: v.result(v.fetchResponse()),
      },
      handler: async (ctx, { reply, turn, ...args }) => {
        const to = { chatId: args.chatId, messageId: args.messageId };
        const choice = reply.isOk() && reply.value.ok ? await readChoice(reply.value) : null;
        if (choice?.answer) return ctx.job.next("answer", { ...to, text: choice.answer });
        if (!choice?.day || turn >= MAX_TURNS) return ctx.job.next("answer", { ...to, text: "Не получилось ответить. Спросите иначе или повторите позже." });
        const names = await ctx.runQuery(internal.agent.onDuty, { day: choice.day });
        if (names.isErr()) return err(names.error);
        const facts = [...args.facts, `${choice.day} дежурит: ${names.value.join(", ") || "никто"}`];
        return ctx.job.next("think", { ...args, facts, turn: turn + 1, reply: ctx.job.call(http.fetch, { ...ask(args.question, facts), timeout: 120_000 }) });
      },
    },
    answer: {
      docs: "Отвечает на сообщение сотрудника",
      type: "action",
      pachca: { bot: ["messages:create"] },
      args: { chatId: v.number(), messageId: v.number(), text: v.string() },
      handler: (ctx, { chatId, messageId, text }) =>
        ctx.pachca.bot.messages
          .createMessage({ body: { message: { entityType: "discussion", entityId: chatId, parentMessageId: messageId, content: text } } })
          .map(() => null),
    },
  },
});

export const onDuty = query({
  docs: "Кто дежурит в этот день",
  db: { read: ["duties"] },
  args: { day: v.string() },
  handler: (ctx, { day }) =>
    ctx.db
      .query("duties")
      .withIndex("by_day", (q) => q.eq("day", day))
      .take(20)
      .map((rows) => rows.map((row) => row.name)),
});

export const queue = query({
  docs: "Сколько вопросов помощник разбирает и сколько ждут очереди. Без текстов вопросов",
  callers: { ui: true },
  db: { read: ["_scheduled"] },
  args: {},
  handler: async (ctx) => {
    const inState = (state: string) => ctx.db.query("_scheduled").withIndex("by_state", (q) => q.eq("state", state)).take(1000);
    const running = await inState("running");
    if (running.isErr()) return err(running.error);
    const pending = await inState("pending");
    if (pending.isErr()) return err(pending.error);
    const count = (rows: typeof running.value) => rows.filter((row) => row.fn === "agent.run").length;
    return ok({ working: count(running.value), waiting: count(pending.value) });
  },
});
