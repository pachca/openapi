import { AppError, v } from "@pachca/app-sdk/server";
import { mutation, query } from "../_generated/server";
import { LIMITS } from "../shared/limits";
import { employee, manages } from "./lib/access";
import { boardOf } from "./lib/boards";
import { keyOf, pointOf } from "./lib/fields";
import { namesOf } from "./people";

/** Ветки комментариев доски вместе с сообщениями. Запрос живой: ответ коллеги появляется сам. */
export const list = query({
  docs: "Комментарии на доске: ветки с точкой на доске и сообщениями, у каждого сообщения автор и время",
  callers: { ui: true },
  db: { read: ["boards", "threads", "comments", "people"] },
  args: { board: v.id("boards") },
  handler: async (ctx, args) => {
    employee(ctx.actor);
    const board = await boardOf(ctx, args.board);
    const threads = await ctx.db.query("threads").withIndex("by_key", (q) => q.eq("board", board._id)).take(LIMITS.threads);
    // Индекс по ветке: сообщения одной ветки идут подряд в том порядке, в каком их написали
    const comments = await ctx.db.query("comments").withIndex("by_thread", (q) => q.eq("board", board._id)).take(LIMITS.comments);
    const names = await namesOf(ctx, comments.map((comment) => comment.author));
    return threads
      .map((thread) => ({
        id: thread.key,
        x: thread.x,
        y: thread.y,
        resolved: !!thread.resolved,
        messages: comments.filter((comment) => comment.thread === thread.key).map((comment) => ({ id: String(comment._id), text: comment.text, author: { name: names.get(comment.author) ?? "" }, at: comment._creationTime })),
      }))
      .filter((thread) => thread.messages.length > 0);
  },
});

/**
 * Одно действие с веткой в том виде, в каком его отдаёт доска. Комментируют и доску, закрытую для правок:
 * закрывают её от переноса стикеров, а не от вопросов к ним.
 */
export const change = mutation({
  docs: "Действие с комментарием на доске: новая ветка в точке, ответ, отметка «решено» или удаление ветки",
  callers: { ui: true },
  db: { read: ["boards"], write: ["threads", "comments"] },
  args: {
    board: v.id("boards"),
    change: v.object({
      type: v.string(), // add, reply, resolve или remove
      id: v.string(),
      x: v.optional(v.number()),
      y: v.optional(v.number()),
      text: v.optional(v.string()),
      resolved: v.optional(v.boolean()),
    }),
  },
  handler: async (ctx, { board: id, change }): Promise<void> => {
    const me = employee(ctx.actor);
    const board = await boardOf(ctx, id);
    const key = keyOf(change.id);
    const thread = await ctx.db.query("threads").withIndex("by_key", (q) => q.eq("board", board._id).eq("key", key)).first();
    const write = async () => {
      const text = (change.text ?? "").trim();
      if (!text) throw new AppError("Напишите комментарий", { code: "empty" });
      if (text.length > LIMITS.comment) throw new AppError(`Комментарий до ${LIMITS.comment} символов`, { code: "too_long" });
      const all = await ctx.db.query("comments").withIndex("by_thread", (q) => q.eq("board", board._id)).take(LIMITS.comments);
      if (all.length >= LIMITS.comments) throw new AppError(`На доске уже ${LIMITS.comments} комментариев: удалите решённые ветки`, { code: "full", status: 409 });
      await ctx.db.insert("comments", { board: board._id, thread: key, author: me.id, text });
    };
    if (change.type === "add") {
      if (thread) return; // тот же вызов пришёл второй раз
      const threads = await ctx.db.query("threads").withIndex("by_key", (q) => q.eq("board", board._id)).take(LIMITS.threads);
      if (threads.length >= LIMITS.threads) throw new AppError(`На доске уже ${LIMITS.threads} веток комментариев: удалите решённые`, { code: "full", status: 409 });
      const point = pointOf(change.x, change.y);
      await write();
      await ctx.db.insert("threads", { board: board._id, key, ...point, author: me.id });
      return;
    }
    if (!thread) throw new AppError("Ветку комментариев уже удалили", { code: "not_found", status: 404 });
    if (change.type === "reply") await write();
    else if (change.type === "resolve") await ctx.db.patch("threads", thread._id, { resolved: !!change.resolved });
    else if (change.type === "remove") {
      if (thread.author !== me.id && !manages(me, board.author)) throw new AppError("Удаляет ветку тот, кто её начал, или автор доски", { code: "forbidden", status: 403 });
      const comments = await ctx.db.query("comments").withIndex("by_thread", (q) => q.eq("board", board._id).eq("thread", key)).take(LIMITS.comments);
      for (const comment of comments) await ctx.db.delete("comments", comment._id);
      await ctx.db.delete("threads", thread._id);
    } else throw new AppError("Доска не приняла действие с комментарием", { code: "bad_change" });
  },
});
