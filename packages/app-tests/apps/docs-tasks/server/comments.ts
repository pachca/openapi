import { err, ok, type Result, type AppFailure, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { job, mutation, query } from "../_generated/server";
import { LIMITS } from "../shared/tasks";
import { employee } from "./lib/access";
import { membersOf } from "./people";

/** Сто последних комментариев, старые сверху. */
export const list = query({
  docs: "Комментарии к задаче с именем и фото авторов",
  callers: { ui: true },
  db: { read: ["comments", "people"] },
  args: { task: v.id("tasks") },
  handler: async (ctx, { task }) => {
    const meResult = employee(ctx.actor);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    const comments = await ctx.db.query("comments").withIndex("by_task", (q) => q.eq("task", task)).order("desc").take(100).unwrapOr([]);
    const members = await membersOf(ctx, comments.map((c) => c.author));
    return ok({
      comments: comments.reverse().map((c) => ({ _id: c._id, _creationTime: c._creationTime, text: c.text, authorName: members.get(c.author)!.name, authorPhoto: members.get(c.author)!.src })),
    });
  },
});

/** Комментирует любой сотрудник. Автору и исполнителю задачи бот пишет о чужом комментарии. */
export const add = mutation({
  docs: "Новый комментарий к задаче, автору и исполнителю приходит сообщение от бота",
  callers: { ui: true },
  db: { read: ["people"], write: ["tasks", "comments"] },
  schedules: { bot: [internal.comments.notify] },
  args: { task: v.id("tasks"), text: v.string() },
  handler: async (ctx, args): Promise<Result<null, AppFailure>> => {
    const meResult = employee(ctx.actor);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    const text = args.text.trim();
    if (!text || text.length > LIMITS.comment) return err({ code: "bad_text", message: `Комментарий от 1 до ${LIMITS.comment} символов` });
    const task = await ctx.db.get("tasks", args.task).unwrapOr(null);
    if (!task) return err({ code: "not_found", status: 404, message: "Задачу уже удалили" });
    const insertResult = await ctx.db.insert("comments", { task: task._id, author: me.id, text });
    if (insertResult.isErr()) return err(insertResult.error);
    const patchResult = await ctx.db.patch("tasks", task._id, { comments: task.comments + 1 });
    if (patchResult.isErr()) return err(patchResult.error);
    const to = [...new Set([task.author, task.assignee])].filter((id): id is string => !!id && id !== me.id);
    if (!to.length) return ok();
    const from = (await membersOf(ctx, [me.id])).get(me.id)!.name;
    const createResult = await ctx.schedules.create({ name: "Сообщить о комментарии", as: "bot", handler: internal.comments.notify, args: { to, id: task._id, title: task.title, from, text }, delay: 0 });
    if (createResult.isErr()) return err(createResult.error);
    return ok();
  },
});

export const notify = job({
  docs: "Пишет автору и исполнителю задачи о новом комментарии",
  type: "action",
  pachca: { bot: ["messages:create"] },
  args: { to: v.array(v.string()), id: v.id("tasks"), title: v.string(), from: v.string(), text: v.string() },
  handler: async (ctx, { to, id, title, from, text }): Promise<Result<null, AppFailure>> => {
    for (const user of to) {
      const createMessageResult = await ctx.pachca.bot.messages.createMessage({
        body: {
          message: {
            entityType: "user",
            entityId: Number(user),
            content: `Новый комментарий к задаче «${title}»\n${from}: ${text}`,
            buttons: [[{ text: "Открыть задачу", url: `${ctx.app.url}/tasks/${id}` }]],
          },
        },
      });
      if (createMessageResult.isErr()) return err(createMessageResult.error);
    }
    return ok();
  },
});
