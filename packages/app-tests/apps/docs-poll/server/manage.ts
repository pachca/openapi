import { AppError, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { job, mutation, query } from "../_generated/server";
import { remindAt } from "../shared/terms";
import { IMAGE_TYPES, LIMITS } from "../shared/limits";
import { employee, manages } from "./lib/access";
import { isOpen, pollOf } from "./lib/polls";

const YEAR = 365 * 86_400_000;

/** Срок опроса: не в прошлом и не дальше года. */
function checkTerm(now: number, closesAt: number | undefined): void {
  if (closesAt === undefined) return;
  if (closesAt < now + 60_000) throw new AppError("Время окончания уже прошло", { code: "bad_date" });
  if (closesAt > now + YEAR) throw new AppError("Опрос идёт не дольше года", { code: "bad_date" });
}

/** Адрес загрузки картинки для варианта ответа. */
export const upload = mutation({
  docs: "Принимает картинку варианта ответа",
  callers: { ui: true },
  files: "write",
  args: { filename: v.string(), size: v.number(), contentType: v.string() },
  handler: async (ctx, args) => {
    employee(ctx.actor);
    if (!IMAGE_TYPES.includes(args.contentType)) throw new AppError("Подойдёт PNG, JPEG, GIF или WebP", { code: "bad_file" });
    if (args.size > LIMITS.image) throw new AppError("Картинка до 5 МБ", { code: "bad_file" });
    return ctx.files.generateUploadUrl(args);
  },
});

/** Опрос создаёт любой сотрудник. */
export const create = mutation({
  docs: "Новый опрос с вариантами и настройками",
  callers: { ui: true },
  db: { write: ["polls", "options", "invites"] },
  schedules: { bot: [internal.manage.expire, internal.remind.auto] },
  args: {
    question: v.string(),
    description: v.optional(v.string()),
    explanation: v.optional(v.string()),
    options: v.array(v.object({ label: v.string(), image: v.optional(v.file()), correct: v.optional(v.boolean()) })),
    everyone: v.boolean(),
    invited: v.array(v.string()),
    chat: v.optional(v.object({ id: v.string(), name: v.string() })),
    multiple: v.boolean(),
    anonymous: v.boolean(),
    addOptions: v.boolean(),
    revote: v.boolean(),
    shuffle: v.boolean(),
    quiz: v.boolean(),
    afterClose: v.boolean(),
    autoRemind: v.boolean(),
    closesAt: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const me = employee(ctx.actor);
    const question = args.question.trim();
    const description = args.description?.trim();
    if (!question || question.length > LIMITS.question) throw new AppError(`Вопрос до ${LIMITS.question} символов`, { code: "bad_question" });
    if (description && description.length > LIMITS.description) throw new AppError(`Описание до ${LIMITS.description} символов`, { code: "bad_question" });
    // Пояснение есть только у викторины: в обычном опросе правильного ответа нет
    const explanation = args.quiz ? args.explanation?.trim() : undefined;
    if (explanation && explanation.length > LIMITS.explanation) throw new AppError(`Пояснение до ${LIMITS.explanation} символов`, { code: "bad_question" });

    const options = args.options.map((o) => ({ ...o, label: o.label.trim() })).filter((o) => o.label || o.image);
    if (options.length < 2 || options.length > LIMITS.options) throw new AppError(`Нужно от двух до ${LIMITS.options} вариантов`, { code: "bad_options" });
    if (options.some((o) => o.label.length > LIMITS.option)) throw new AppError(`Вариант до ${LIMITS.option} символов`, { code: "bad_options" });
    const labels = options.filter((o) => o.label && !o.image).map((o) => o.label.toLowerCase());
    if (new Set(labels).size !== labels.length) throw new AppError("Есть одинаковые варианты", { code: "bad_options" });
    const right = options.filter((o) => o.correct).length;
    if (args.quiz && (right === 0 || (!args.multiple && right > 1))) throw new AppError("Отметьте правильный вариант", { code: "bad_options" });

    const now = Date.now();
    checkTerm(now, args.closesAt);
    const invited = [...new Set([me.id, ...args.invited])];
    const chat = args.everyone ? undefined : args.chat;
    if (!args.everyone && (invited.length < 2 || invited.length > LIMITS.invited)) {
      throw new AppError(chat ? "В этом чате, кроме вас, отвечать некому" : "Выберите, кого спрашиваете", { code: "bad_audience" });
    }

    // Напомнить получится не всегда: у опроса короче двух часов времени на это нет
    const remindsAt = args.autoRemind && args.closesAt !== undefined ? remindAt(now, args.closesAt) : null;

    const id = await ctx.db.insert("polls", {
      question,
      description: description || undefined,
      explanation: explanation || undefined,
      author: me.id,
      everyone: args.everyone,
      chatId: chat?.id,
      chatName: chat && (chat.name.trim().slice(0, 255) || "Чат"),
      multiple: args.multiple,
      anonymous: args.anonymous,
      // В викторине правильный ответ один раз и из готовых вариантов, в анонимном опросе итоги только в конце
      addOptions: args.addOptions && !args.quiz,
      revote: args.revote && !args.quiz,
      shuffle: args.shuffle,
      quiz: args.quiz,
      afterClose: args.afterClose || args.anonymous,
      remindsAt: remindsAt ?? undefined,
      closesAt: args.closesAt,
      voters: 0,
      reminders: 0,
    });
    for (const [order, option] of options.entries()) {
      await ctx.db.insert("options", { poll: id, order, label: option.label, image: option.image, correct: args.quiz ? !!option.correct : undefined, votes: 0 });
    }
    if (!args.everyone) for (const userId of invited) await ctx.db.insert("invites", { poll: id, userId });
    if (args.closesAt !== undefined) {
      // Расписания лежат в опросе: новый срок отменит их и поставит свои
      const closing = await ctx.schedules.create({ name: "Завершить опрос", as: "bot", handler: internal.manage.expire, args: { id, at: args.closesAt }, at: args.closesAt });
      const reminding = remindsAt ? await ctx.schedules.create({ name: "Напомнить об опросе", as: "bot", handler: internal.remind.auto, args: { id }, at: remindsAt }) : undefined;
      await ctx.db.patch("polls", id, { closing, reminding });
    }
    return id;
  },
});

/** Заготовка нового опроса из прежнего: автор повторяет его или исправляет опечатку, не набирая всё заново. */
export const template = query({
  docs: "Вопрос, варианты и настройки опроса, чтобы создать такой же",
  callers: { ui: true },
  db: { read: ["polls", "options", "invites"] },
  args: { id: v.id("polls") },
  handler: async (ctx, { id }) => {
    const me = employee(ctx.actor);
    const poll = await pollOf(ctx, id);
    if (!manages(me, poll.author)) throw new AppError("Повторить опрос может его автор", { code: "forbidden", status: 403 });
    const options = await ctx.db.query("options").withIndex("by_poll", (q) => q.eq("poll", id)).take(LIMITS.options);
    const invites = poll.everyone ? [] : await ctx.db.query("invites").withIndex("by_poll", (q) => q.eq("poll", id)).take(LIMITS.invited);
    return {
      question: poll.question,
      description: poll.description,
      explanation: poll.explanation,
      // Картинки в заготовку не идут: файл принадлежит прежнему опросу и удаляется вместе с ним
      options: options.filter((o) => o.label).map((o) => ({ label: o.label, correct: !!o.correct })),
      pictures: options.some((o) => o.image),
      everyone: poll.everyone,
      chat: poll.chatId,
      invited: invites.map((invite) => invite.userId).filter((userId) => userId !== me.id),
      multiple: poll.multiple,
      anonymous: poll.anonymous,
      addOptions: poll.addOptions,
      revote: poll.revote,
      shuffle: poll.shuffle,
      quiz: poll.quiz,
      afterClose: poll.afterClose,
    };
  },
});

/** Срок вышел: закрываем и пишем автору итог. */
export const expire = job({
  docs: "Завершает опрос в назначенное время и пишет автору, чем он закончился",
  type: "mutation",
  db: { read: ["options", "votes"], write: ["polls"] },
  args: { id: v.id("polls"), at: v.number() },
  returns: v.null(),
  handler: async (ctx, { id, at }) => {
    const poll = await ctx.db.get("polls", id);
    if (!poll || poll.closedAt || poll.closesAt !== at) return null;
    await ctx.db.patch("polls", id, { closedAt: at });
    const options = await ctx.db.query("options").withIndex("by_poll", (q) => q.eq("poll", id)).take(LIMITS.options);
    const votes = await ctx.db.query("votes").withIndex("by_poll", (q) => q.eq("poll", id)).take(LIMITS.people * 3);
    const counts = options.map((o) => ({ label: o.label || `Вариант ${o.order + 1}`, votes: votes.filter((vote) => vote.option === o._id).length }));
    const best = Math.max(...counts.map((c) => c.votes));
    const leaders = best ? counts.filter((c) => c.votes === best).map((c) => c.label) : [];
    const result = !best ? "Никто не ответил." : `${leaders.length > 1 ? "Поровну" : "Больше всего"}: ${leaders.join(", ")} (${best}).`;
    return ctx.job.next("report", { userId: poll.author, id, content: `Опрос завершён: ${poll.question}\nОтветили ${poll.voters}. ${result}` });
  },
  steps: {
    report: {
      docs: "Пишет автору итог опроса",
      type: "action",
      pachca: { bot: ["messages:create"] },
      args: { userId: v.string(), id: v.id("polls"), content: v.string() },
      handler: async (ctx, { userId, id, content }) => {
        await ctx.pachca.bot.messages.createMessage({
          body: { message: { entityType: "user", entityId: Number(userId), content, buttons: [[{ text: "Посмотреть итоги", url: `${ctx.app.url}/polls/${id}` }]] } },
        });
        return null;
      },
    },
  },
});

export const close = mutation({
  docs: "Завершает опрос раньше срока, это может автор или администратор",
  callers: { ui: true },
  db: { write: ["polls"] },
  args: { id: v.id("polls") },
  handler: async (ctx, { id }): Promise<void> => {
    const me = employee(ctx.actor);
    const poll = await pollOf(ctx, id);
    if (!manages(me, poll.author)) throw new AppError("Завершает опрос его автор", { code: "forbidden", status: 403 });
    if (isOpen(poll)) await ctx.db.patch("polls", id, { closedAt: Date.now() });
  },
});

/** Новый срок идущему опросу или завершённому, который открывают заново. Голоса остаются на месте. */
export const reschedule = mutation({
  docs: "Меняет срок опроса или открывает завершённый заново, это может автор или администратор",
  callers: { ui: true },
  db: { write: ["polls"] },
  schedules: { bot: [internal.manage.expire, internal.remind.auto] },
  args: { id: v.id("polls"), closesAt: v.optional(v.number()), autoRemind: v.boolean() },
  handler: async (ctx, { id, closesAt, autoRemind }): Promise<void> => {
    const me = employee(ctx.actor);
    const poll = await pollOf(ctx, id);
    if (!manages(me, poll.author)) throw new AppError("Срок меняет автор опроса", { code: "forbidden", status: 403 });
    // Правильный ответ завершённой викторины уже видели все: открыть её заново значит раздать ответ
    if (poll.quiz && !isOpen(poll)) throw new AppError("Викторину заново не открыть: правильный ответ уже видели все", { code: "bad_date" });
    const now = Date.now();
    checkTerm(now, closesAt);
    const remindsAt = autoRemind && closesAt !== undefined ? remindAt(now, closesAt) : null;
    // Расписания прежнего срока отменяем: у нового срока свои
    if (poll.closing) await ctx.schedules.cancel(poll.closing);
    if (poll.reminding) await ctx.schedules.cancel(poll.reminding);
    const closing = closesAt === undefined ? null : await ctx.schedules.create({ name: "Завершить опрос", as: "bot", handler: internal.manage.expire, args: { id, at: closesAt }, at: closesAt });
    const reminding = remindsAt ? await ctx.schedules.create({ name: "Напомнить об опросе", as: "bot", handler: internal.remind.auto, args: { id }, at: remindsAt }) : null;
    await ctx.db.patch("polls", id, { closesAt: closesAt ?? null, closedAt: null, remindsAt, closing, reminding });
  },
});

export const remove = mutation({
  docs: "Удаляет опрос с голосами и картинками, это может автор или администратор",
  callers: { ui: true },
  db: { write: ["polls", "options", "votes", "invites"] },
  files: "write",
  args: { id: v.id("polls") },
  handler: async (ctx, { id }): Promise<void> => {
    const me = employee(ctx.actor);
    const poll = await pollOf(ctx, id);
    if (!manages(me, poll.author)) throw new AppError("Удаляет опрос его автор", { code: "forbidden", status: 403 });
    for (const vote of await ctx.db.query("votes").withIndex("by_poll", (q) => q.eq("poll", id)).collect()) await ctx.db.delete("votes", vote._id);
    for (const invite of await ctx.db.query("invites").withIndex("by_poll", (q) => q.eq("poll", id)).collect()) await ctx.db.delete("invites", invite._id);
    for (const option of await ctx.db.query("options").withIndex("by_poll", (q) => q.eq("poll", id)).collect()) {
      await ctx.db.delete("options", option._id);
      if (option.image) await ctx.files.delete(option.image);
    }
    await ctx.db.delete("polls", id);
  },
});
