import { err, ok, type Result, type AppFailure, v } from "@pachca/app-sdk/server";
import { mutation, query } from "../_generated/server";
import { LIMITS } from "../shared/limits";
import { employee, manages } from "./lib/access";
import { boardOf } from "./lib/boards";
import { keyOf, pointOf } from "./lib/fields";
import { membersOf } from "./people";

/** Ветки комментариев доски вместе с сообщениями. Запрос живой: ответ коллеги появляется сам. */
export const list = query({
  docs: "Комментарии на доске: ветки с точкой на доске и сообщениями, у каждого сообщения автор и время",
  callers: { ui: true },
  db: { read: ["boards", "threads", "comments", "people"] },
  args: { board: v.id("boards") },
  handler: async (ctx, args) => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    const boardResult = await boardOf(ctx, args.board);
    if (boardResult.isErr()) return err(boardResult.error);
    const board = boardResult.value;
    const threads = await ctx.db.query("threads").withIndex("by_key", (q) => q.eq("board", board._id)).take(LIMITS.threads).unwrapOr([]);
    // Индекс по ветке: сообщения одной ветки идут подряд в том порядке, в каком их написали
    const comments = await ctx.db.query("comments").withIndex("by_thread", (q) => q.eq("board", board._id)).take(LIMITS.comments).unwrapOr([]);
    const members = await membersOf(ctx, comments.map((comment) => comment.author));
    return ok(threads
      .map((thread) => ({
        id: thread.key,
        x: thread.x,
        y: thread.y,
        resolved: !!thread.resolved,
        messages: comments.filter((comment) => comment.thread === thread.key).map((comment) => ({ id: String(comment._id), text: comment.text, author: members.get(comment.author)!, at: comment._creationTime })),
      }))
      .filter((thread) => thread.messages.length > 0));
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
  handler: async (ctx, { board: id, change }): Promise<Result<null, AppFailure>> => {
    const meResult = employee(ctx.actor);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    const boardResult = await boardOf(ctx, id);
    if (boardResult.isErr()) return err(boardResult.error);
    const board = boardResult.value;
    const keyResult = keyOf(change.id);
    if (keyResult.isErr()) return err(keyResult.error);
    const key = keyResult.value;
    const thread = await ctx.db.query("threads").withIndex("by_key", (q) => q.eq("board", board._id).eq("key", key)).first().unwrapOr(null);
    const write = async () => {
      const text = (change.text ?? "").trim();
      if (!text) return err({ code: "empty", message: "Напишите комментарий" });
      if (text.length > LIMITS.comment) return err({ code: "too_long", message: `Комментарий до ${LIMITS.comment} символов` });
      const all = await ctx.db.query("comments").withIndex("by_thread", (q) => q.eq("board", board._id)).take(LIMITS.comments).unwrapOr([]);
      if (all.length >= LIMITS.comments) return err({ code: "full", status: 409, message: `На доске уже ${LIMITS.comments} комментариев: удалите решённые ветки` });
      const insertResult = await ctx.db.insert("comments", { board: board._id, thread: key, author: me.id, text });
      if (insertResult.isErr()) return err(insertResult.error);
      return ok();
    };
    if (change.type === "add") {
      if (thread) return ok(); // тот же вызов пришёл второй раз
      const threads = await ctx.db.query("threads").withIndex("by_key", (q) => q.eq("board", board._id)).take(LIMITS.threads).unwrapOr([]);
      if (threads.length >= LIMITS.threads) return err({ code: "full", status: 409, message: `На доске уже ${LIMITS.threads} веток комментариев: удалите решённые` });
      const pointResult = pointOf(change.x, change.y);
      if (pointResult.isErr()) return err(pointResult.error);
      const point = pointResult.value;
      const writeResult = await write();
      if (writeResult.isErr()) return err(writeResult.error);
      const insertResult = await ctx.db.insert("threads", { board: board._id, key, ...point, author: me.id });
      if (insertResult.isErr()) return err(insertResult.error);
      return ok();
    }
    if (!thread) return err({ code: "not_found", status: 404, message: "Ветку комментариев уже удалили" });
    if (change.type === "reply") {
      const writeResult2 = await write();
      if (writeResult2.isErr()) return err(writeResult2.error);
    } else if (change.type === "resolve") {
      const patchResult = await ctx.db.patch("threads", thread._id, { resolved: !!change.resolved });
      if (patchResult.isErr()) return err(patchResult.error);
    } else if (change.type === "remove") {
      if (thread.author !== me.id && !manages(me, board.author)) return err({ code: "forbidden", status: 403, message: "Удаляет ветку тот, кто её начал, или автор доски" });
      const comments = await ctx.db.query("comments").withIndex("by_thread", (q) => q.eq("board", board._id).eq("thread", key)).take(LIMITS.comments).unwrapOr([]);
      for (const comment of comments) {
        const deleteResult = await ctx.db.delete("comments", comment._id);
        if (deleteResult.isErr()) return err(deleteResult.error);
      }
      const deleteResult2 = await ctx.db.delete("threads", thread._id);
      if (deleteResult2.isErr()) return err(deleteResult2.error);
    } else return err({ code: "bad_change", message: "Доска не приняла действие с комментарием" });
    return ok();
  },
});
