import { type Result, type AppFailure, ok, err, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { job, mutation, query } from "../_generated/server";
import { remindAt } from "../shared/terms";
import { IMAGE_TYPES, LIMITS } from "../shared/limits";
import { employee, manages } from "./lib/access";
import { isOpen, pollOf } from "./lib/polls";

const YEAR = 365 * 86_400_000;

/** Срок опроса: не в прошлом и не дальше года. */
function checkTerm(now: number, closesAt: number | undefined): Result<null, AppFailure> {
  if (closesAt === undefined) return ok();
  if (closesAt < now + 60_000) return err({ code: "bad_date", message: "Время окончания уже прошло" });
  if (closesAt > now + YEAR) return err({ code: "bad_date", message: "Опрос идёт не дольше года" });
  return ok();
}

/** Адрес загрузки картинки для варианта ответа. */
export const upload = mutation({
  docs: "Принимает картинку варианта ответа",
  callers: { ui: true },
  files: "write",
  args: { filename: v.string(), size: v.number(), contentType: v.string() },
  handler: async (ctx, args) => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    if (!IMAGE_TYPES.includes(args.contentType)) return err({ code: "bad_file", message: "Подойдёт PNG, JPEG, GIF или WebP" });
    if (args.size > LIMITS.image) return err({ code: "bad_file", message: "Картинка до 5 МБ" });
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
    const meResult = employee(ctx.actor);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    const question = args.question.trim();
    const description = args.description?.trim();
    if (!question || question.length > LIMITS.question) return err({ code: "bad_question", message: `Вопрос до ${LIMITS.question} символов` });
    if (description && description.length > LIMITS.description) return err({ code: "bad_question", message: `Описание до ${LIMITS.description} символов` });
    // Пояснение есть только у викторины: в обычном опросе правильного ответа нет
    const explanation = args.quiz ? args.explanation?.trim() : undefined;
    if (explanation && explanation.length > LIMITS.explanation) return err({ code: "bad_question", message: `Пояснение до ${LIMITS.explanation} символов` });

    const options = args.options.map((o) => ({ ...o, label: o.label.trim() })).filter((o) => o.label || o.image);
    if (options.length < 2 || options.length > LIMITS.options) return err({ code: "bad_options", message: `Нужно от двух до ${LIMITS.options} вариантов` });
    if (options.some((o) => o.label.length > LIMITS.option)) return err({ code: "bad_options", message: `Вариант до ${LIMITS.option} символов` });
    const labels = options.filter((o) => o.label && !o.image).map((o) => o.label.toLowerCase());
    if (new Set(labels).size !== labels.length) return err({ code: "bad_options", message: "Есть одинаковые варианты" });
    const right = options.filter((o) => o.correct).length;
    if (args.quiz && (right === 0 || (!args.multiple && right > 1))) return err({ code: "bad_options", message: "Отметьте правильный вариант" });

    const now = Date.now();
    const checkTermResult = checkTerm(now, args.closesAt);
    if (checkTermResult.isErr()) return err(checkTermResult.error);
    const invited = [...new Set([me.id, ...args.invited])];
    const chat = args.everyone ? undefined : args.chat;
    if (!args.everyone && (invited.length < 2 || invited.length > LIMITS.invited)) {
      return err({ code: "bad_audience", message: chat ? "В этом чате, кроме вас, отвечать некому" : "Выберите, кого спрашиваете" });
    }

    // Напомнить получится не всегда: у опроса короче двух часов времени на это нет
    const remindsAt = args.autoRemind && args.closesAt !== undefined ? remindAt(now, args.closesAt) : null;

    const idResult = await ctx.db.insert("polls", {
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
    if (idResult.isErr()) return err(idResult.error);
    const id = idResult.value;
    for (const [order, option] of options.entries()) {
      const insertResult = await ctx.db.insert("options", { poll: id, order, label: option.label, image: option.image, correct: args.quiz ? !!option.correct : undefined, votes: 0 });
      if (insertResult.isErr()) return err(insertResult.error);
    }
    if (!args.everyone) for (const userId of invited) {
      const insertResult2 = await ctx.db.insert("invites", { poll: id, userId });
      if (insertResult2.isErr()) return err(insertResult2.error);
    }
    if (args.closesAt !== undefined) {
      // Расписания лежат в опросе: новый срок отменит их и поставит свои
      const closingResult = await ctx.schedules.create({ name: "Завершить опрос", as: "bot", handler: internal.manage.expire, args: { id, at: args.closesAt }, at: args.closesAt });
      if (closingResult.isErr()) return err(closingResult.error);
      const closing = closingResult.value;
      const createResult = (remindsAt) ? await ctx.schedules.create({ name: "Напомнить об опросе", as: "bot", handler: internal.remind.auto, args: { id }, at: remindsAt }) : null;
      if (createResult && createResult.isErr()) return err(createResult.error);
      const reminding = createResult?.value;
      const patchResult = await ctx.db.patch("polls", id, { closing, reminding });
      if (patchResult.isErr()) return err(patchResult.error);
    }
    return ok(id);
  },
});

/** Заготовка нового опроса из прежнего: автор повторяет его или исправляет опечатку, не набирая всё заново. */
export const template = query({
  docs: "Вопрос, варианты и настройки опроса, чтобы создать такой же",
  callers: { ui: true },
  db: { read: ["polls", "options", "invites"] },
  args: { id: v.id("polls") },
  handler: async (ctx, { id }) => {
    const meResult = employee(ctx.actor);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    const pollResult = await pollOf(ctx, id);
    if (pollResult.isErr()) return err(pollResult.error);
    const poll = pollResult.value;
    if (!manages(me, poll.author)) return err({ code: "forbidden", status: 403, message: "Повторить опрос может его автор" });
    const options = await ctx.db.query("options").withIndex("by_poll", (q) => q.eq("poll", id)).take(LIMITS.options).unwrapOr([]);
    const invites = poll.everyone ? [] : await ctx.db.query("invites").withIndex("by_poll", (q) => q.eq("poll", id)).take(LIMITS.invited).unwrapOr([]);
    return ok({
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
    });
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
    const poll = await ctx.db.get("polls", id).unwrapOr(null);
    if (!poll || poll.closedAt || poll.closesAt !== at) return ok(null);
    const patchResult = await ctx.db.patch("polls", id, { closedAt: at });
    if (patchResult.isErr()) return err(patchResult.error);
    const options = await ctx.db.query("options").withIndex("by_poll", (q) => q.eq("poll", id)).take(LIMITS.options).unwrapOr([]);
    const votes = await ctx.db.query("votes").withIndex("by_poll", (q) => q.eq("poll", id)).take(LIMITS.people * 3).unwrapOr([]);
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
        const createMessageResult = await ctx.pachca.bot.messages.createMessage({
          body: { message: { entityType: "user", entityId: Number(userId), content, buttons: [[{ text: "Посмотреть итоги", url: `${ctx.app.url}/polls/${id}` }]] } },
        });
        if (createMessageResult.isErr()) return err(createMessageResult.error);
        return ok(null);
      },
    },
  },
});

export const close = mutation({
  docs: "Завершает опрос раньше срока, это может автор или администратор",
  callers: { ui: true },
  db: { write: ["polls"] },
  args: { id: v.id("polls") },
  handler: async (ctx, { id }): Promise<Result<null, AppFailure>> => {
    const meResult = employee(ctx.actor);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    const pollResult = await pollOf(ctx, id);
    if (pollResult.isErr()) return err(pollResult.error);
    const poll = pollResult.value;
    if (!manages(me, poll.author)) return err({ code: "forbidden", status: 403, message: "Завершает опрос его автор" });
    if (isOpen(poll)) {
      const patchResult = await ctx.db.patch("polls", id, { closedAt: Date.now() });
      if (patchResult.isErr()) return err(patchResult.error);
    }
    return ok();
  },
});

/** Новый срок идущему опросу или завершённому, который открывают заново. Голоса остаются на месте. */
export const reschedule = mutation({
  docs: "Меняет срок опроса или открывает завершённый заново, это может автор или администратор",
  callers: { ui: true },
  db: { write: ["polls"] },
  schedules: { bot: [internal.manage.expire, internal.remind.auto] },
  args: { id: v.id("polls"), closesAt: v.optional(v.number()), autoRemind: v.boolean() },
  handler: async (ctx, { id, closesAt, autoRemind }): Promise<Result<null, AppFailure>> => {
    const meResult = employee(ctx.actor);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    const pollResult = await pollOf(ctx, id);
    if (pollResult.isErr()) return err(pollResult.error);
    const poll = pollResult.value;
    if (!manages(me, poll.author)) return err({ code: "forbidden", status: 403, message: "Срок меняет автор опроса" });
    // Правильный ответ завершённой викторины уже видели все: открыть её заново значит раздать ответ
    if (poll.quiz && !isOpen(poll)) return err({ code: "bad_date", message: "Викторину заново не открыть: правильный ответ уже видели все" });
    const now = Date.now();
    const checkTermResult = checkTerm(now, closesAt);
    if (checkTermResult.isErr()) return err(checkTermResult.error);
    const remindsAt = autoRemind && closesAt !== undefined ? remindAt(now, closesAt) : null;
    // Расписания прежнего срока отменяем: у нового срока свои
    if (poll.closing) {
      const cancelResult = await ctx.schedules.cancel(poll.closing);
      if (cancelResult.isErr()) return err(cancelResult.error);
    }
    if (poll.reminding) {
      const cancelResult2 = await ctx.schedules.cancel(poll.reminding);
      if (cancelResult2.isErr()) return err(cancelResult2.error);
    }
    const createResult = !(closesAt === undefined) ? await ctx.schedules.create({ name: "Завершить опрос", as: "bot", handler: internal.manage.expire, args: { id, at: closesAt }, at: closesAt }) : null;
    if (createResult && createResult.isErr()) return err(createResult.error);
    const closing = createResult?.value ?? null;
    const createResult2 = (remindsAt) ? await ctx.schedules.create({ name: "Напомнить об опросе", as: "bot", handler: internal.remind.auto, args: { id }, at: remindsAt }) : null;
    if (createResult2 && createResult2.isErr()) return err(createResult2.error);
    const reminding = remindsAt ? createResult2!.value : null;
    const patchResult = await ctx.db.patch("polls", id, { closesAt: closesAt ?? null, closedAt: null, remindsAt, closing, reminding });
    if (patchResult.isErr()) return err(patchResult.error);
    return ok();
  },
});

export const remove = mutation({
  docs: "Удаляет опрос с голосами и картинками, это может автор или администратор",
  callers: { ui: true },
  db: { write: ["polls", "options", "votes", "invites"] },
  files: "write",
  args: { id: v.id("polls") },
  handler: async (ctx, { id }): Promise<Result<null, AppFailure>> => {
    const meResult = employee(ctx.actor);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    const pollResult = await pollOf(ctx, id);
    if (pollResult.isErr()) return err(pollResult.error);
    const poll = pollResult.value;
    if (!manages(me, poll.author)) return err({ code: "forbidden", status: 403, message: "Удаляет опрос его автор" });
    for (const vote of await ctx.db.query("votes").withIndex("by_poll", (q) => q.eq("poll", id)).collect().unwrapOr([])) {
      const deleteResult = await ctx.db.delete("votes", vote._id);
      if (deleteResult.isErr()) return err(deleteResult.error);
    }
    for (const invite of await ctx.db.query("invites").withIndex("by_poll", (q) => q.eq("poll", id)).collect().unwrapOr([])) {
      const deleteResult2 = await ctx.db.delete("invites", invite._id);
      if (deleteResult2.isErr()) return err(deleteResult2.error);
    }
    for (const option of await ctx.db.query("options").withIndex("by_poll", (q) => q.eq("poll", id)).collect().unwrapOr([])) {
      const deleteResult3 = await ctx.db.delete("options", option._id);
      if (deleteResult3.isErr()) return err(deleteResult3.error);
      if (option.image) {
        const deleteResult4 = await ctx.files.delete(option.image);
        if (deleteResult4.isErr()) return err(deleteResult4.error);
      }
    }
    const deleteResult5 = await ctx.db.delete("polls", id);
    if (deleteResult5.isErr()) return err(deleteResult5.error);
    return ok();
  },
});
