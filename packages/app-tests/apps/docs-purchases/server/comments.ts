import { AppError, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { job, mutation, query } from "../_generated/server";
import { LIMITS } from "../shared/board";
import { employee } from "./lib/access";
import { membersOf } from "./people";

/** Сто последних комментариев, старые сверху. */
export const list = query({
  docs: "Комментарии к заявке с именем и фото авторов",
  callers: { ui: true },
  db: { read: ["comments", "people"] },
  args: { request: v.id("requests") },
  handler: async (ctx, { request }) => {
    const me = employee(ctx.actor);
    const comments = await ctx.db.query("comments").withIndex("by_request", (q) => q.eq("request", request)).order("desc").take(100);
    const members = await membersOf(ctx, comments.map((c) => c.author));
    return {
      comments: comments.reverse().map((c) => ({ _id: c._id, _creationTime: c._creationTime, text: c.text, authorName: members.get(c.author)!.name, authorPhoto: members.get(c.author)!.src })),
    };
  },
});

/** Комментирует любой сотрудник. Автору заявки бот пишет о чужом комментарии. */
export const add = mutation({
  docs: "Новый комментарий к заявке, автору заявки приходит сообщение от бота",
  callers: { ui: true },
  db: { read: ["people"], write: ["requests", "comments"] },
  schedules: { bot: [internal.comments.notify] },
  args: { request: v.id("requests"), text: v.string() },
  handler: async (ctx, args): Promise<void> => {
    const me = employee(ctx.actor);
    const text = args.text.trim();
    if (!text || text.length > LIMITS.comment) throw new AppError(`Комментарий от 1 до ${LIMITS.comment} символов`, { code: "bad_text" });
    const request = await ctx.db.get("requests", args.request);
    if (!request) throw new AppError("Заявку уже удалили", { code: "not_found", status: 404 });
    await ctx.db.insert("comments", { request: request._id, author: me.id, text });
    await ctx.db.patch("requests", request._id, { comments: request.comments + 1 });
    const to = [request.author].filter((id) => id !== me.id);
    if (!to.length) return;
    const from = (await membersOf(ctx, [me.id])).get(me.id)!.name;
    await ctx.schedules.create({ name: "Сообщить о комментарии", as: "bot", handler: internal.comments.notify, args: { to, id: request._id, title: request.title, from, text }, delay: 0 });
  },
});

export const notify = job({
  docs: "Пишет автору заявки о новом комментарии",
  type: "action",
  pachca: { bot: ["messages:create"] },
  args: { to: v.array(v.string()), id: v.id("requests"), title: v.string(), from: v.string(), text: v.string() },
  handler: async (ctx, { to, id, title, from, text }): Promise<void> => {
    for (const user of to) {
      await ctx.pachca.bot.messages.createMessage({
        body: {
          message: {
            entityType: "user",
            entityId: Number(user),
            content: `Новый комментарий к заявке «${title}»\n${from}: ${text}`,
            buttons: [[{ text: "Открыть заявку", url: `${ctx.app.url}/requests/${id}` }]],
          },
        },
      });
    }
  },
});
