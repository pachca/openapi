import { err, ok, type Result, type AppFailure, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { job, mutation, query } from "../_generated/server";
import { LIMITS } from "../shared/deals";
import { employee } from "./lib/access";
import { membersOf } from "./people";

/** Сто последних комментариев, старые сверху. */
export const list = query({
  docs: "Комментарии к сделке с именем и фото авторов",
  callers: { ui: true },
  db: { read: ["comments", "people"] },
  args: { deal: v.id("deals") },
  handler: async (ctx, { deal }) => {
    const meResult = employee(ctx.actor);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    const comments = await ctx.db.query("comments").withIndex("by_deal", (q) => q.eq("deal", deal)).order("desc").take(100).unwrapOr([]);
    const members = await membersOf(ctx, comments.map((c) => c.author));
    return ok({
      comments: comments.reverse().map((c) => ({ _id: c._id, _creationTime: c._creationTime, text: c.text, authorName: members.get(c.author)!.name, authorPhoto: members.get(c.author)!.src })),
    });
  },
});

/** Обсуждают сделку все в отделе, править её для этого не нужно. Ответственному бот пишет о чужом комментарии. */
export const add = mutation({
  docs: "Новый комментарий к сделке, ответственному приходит сообщение от бота",
  callers: { ui: true },
  db: { read: ["people"], write: ["deals", "comments"] },
  schedules: { bot: [internal.comments.notify] },
  args: { deal: v.id("deals"), text: v.string() },
  handler: async (ctx, args): Promise<Result<null, AppFailure>> => {
    const meResult = employee(ctx.actor);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    const text = args.text.trim();
    if (!text || text.length > LIMITS.comment) return err({ code: "bad_text", message: `Комментарий от 1 до ${LIMITS.comment} символов` });
    const deal = await ctx.db.get("deals", args.deal).unwrapOr(null);
    if (!deal) return err({ code: "not_found", status: 404, message: "Сделку уже удалили" });
    const insertResult = await ctx.db.insert("comments", { deal: deal._id, author: me.id, text });
    if (insertResult.isErr()) return err(insertResult.error);
    const patchResult = await ctx.db.patch("deals", deal._id, { comments: deal.comments + 1 });
    if (patchResult.isErr()) return err(patchResult.error);
    const to = [deal.owner].filter((id) => id !== me.id);
    if (!to.length) return ok();
    const from = (await membersOf(ctx, [me.id])).get(me.id)!.name;
    const createResult = await ctx.schedules.create({ name: "Сообщить о комментарии", as: "bot", handler: internal.comments.notify, args: { to, id: deal._id, title: deal.company, from, text }, delay: 0 });
    if (createResult.isErr()) return err(createResult.error);
    return ok();
  },
});

export const notify = job({
  docs: "Пишет ответственному за сделку о новом комментарии",
  type: "action",
  pachca: { bot: ["messages:create"] },
  args: { to: v.array(v.string()), id: v.id("deals"), title: v.string(), from: v.string(), text: v.string() },
  handler: async (ctx, { to, id, title, from, text }): Promise<Result<null, AppFailure>> => {
    for (const user of to) {
      const createMessageResult = await ctx.pachca.bot.messages.createMessage({
        body: {
          message: {
            entityType: "user",
            entityId: Number(user),
            content: `Новый комментарий к сделке «${title}»\n${from}: ${text}`,
            buttons: [[{ text: "Открыть сделку", url: `${ctx.app.url}/deals/${id}` }]],
          },
        },
      });
      if (createMessageResult.isErr()) return err(createMessageResult.error);
    }
    return ok();
  },
});
