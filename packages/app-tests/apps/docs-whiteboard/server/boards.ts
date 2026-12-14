import { AppError, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { internalMutation, mutation, query } from "../_generated/server";
import { LIMITS } from "../shared/limits";
import { employee, manages } from "./lib/access";
import { boardOf } from "./lib/boards";
import { fieldsOf, type Fields } from "./lib/fields";
import { namesOf } from "./people";

function titleOf(value: string): string {
  const title = value.trim();
  if (!title || title.length > LIMITS.title) throw new AppError(`Название до ${LIMITS.title} символов`, { code: "bad_title" });
  return title;
}

/** Участники доски лежат в ней строкой: id через запятую. */
const facesOf = (faces: string): string[] => (faces ? faces.split(",") : []);

/** Доски видны всем сотрудникам, первыми те, на которых работали недавно. Элементы запрос не читает: миниатюра лежит в самой доске. */
export const list = query({
  docs: "Список досок: название, автор, миниатюра, участники и когда доску меняли",
  callers: { ui: true },
  db: { read: ["boards", "people"] },
  args: {},
  handler: async (ctx) => {
    const me = employee(ctx.actor);
    const boards = await ctx.db.query("boards").withIndex("by_touched").order("desc").take(60);
    const names = await namesOf(ctx, boards.flatMap((board) => [board.author, ...facesOf(board.faces)]));
    return boards.map((board) => ({
      id: board._id,
      title: board.title,
      author: names.get(board.author) ?? "",
      mine: board.author === me.id,
      locked: !!board.locked,
      touched: board.touchedAt,
      count: board.count,
      thumb: JSON.parse(board.thumb) as (Fields & { id: string })[],
      faces: facesOf(board.faces).map((userId) => ({ name: names.get(userId) ?? "" })),
    }));
  },
});

export const get = query({
  docs: "Доска: название, автор, закрыта ли она для правок и может ли сотрудник ей распоряжаться",
  callers: { ui: true },
  db: { read: ["boards", "people"] },
  args: { id: v.id("boards") },
  handler: async (ctx, { id }) => {
    const me = employee(ctx.actor);
    const board = await boardOf(ctx, id);
    const names = await namesOf(ctx, [board.author, me.id]);
    return {
      id,
      title: board.title,
      author: names.get(board.author) ?? "",
      // Имя того, кто смотрит: оно встаёт на его новые стикеры, пока сервер не вернул их с автором
      me: names.get(me.id) ?? "",
      canManage: manages(me, board.author),
      locked: !!board.locked,
      // Адрес доски: его отправляют в чат и копируют
      link: `${ctx.app.url}/boards/${id}`,
    };
  },
});

export const create = mutation({
  docs: "Новая пустая доска, её может создать любой сотрудник",
  callers: { ui: true },
  db: { write: ["boards"] },
  args: { title: v.string() },
  handler: async (ctx, args) => {
    const me = employee(ctx.actor);
    return ctx.db.insert("boards", { title: titleOf(args.title), author: me.id, count: 0, draws: 0, touchedAt: Date.now(), thumb: "[]", faces: "" });
  },
});

export const update = mutation({
  docs: "Меняет название доски или закрывает и открывает её для правок, это может автор или администратор",
  callers: { ui: true },
  db: { write: ["boards"] },
  args: { id: v.id("boards"), title: v.optional(v.string()), locked: v.optional(v.boolean()) },
  handler: async (ctx, { id, title, locked }): Promise<void> => {
    const me = employee(ctx.actor);
    const board = await boardOf(ctx, id);
    if (!manages(me, board.author)) throw new AppError("Доской распоряжается её автор", { code: "forbidden", status: 403 });
    await ctx.db.patch("boards", id, { ...(title !== undefined ? { title: titleOf(title) } : {}), ...(locked !== undefined ? { locked } : {}) });
  },
});

/**
 * Миниатюра для списка досок: области, стикеры, фигуры, надписи и линии без рисунков и штампов. Её ставит первое действие
 * на доске, и пока она не обновилась, новых заданий нет: сколько бы на доске ни работали, список досок пересчитывается раз в полминуты.
 */
export const snapshot = internalMutation({
  docs: "Обновляет миниатюру доски и участников для списка досок",
  db: { read: ["items"], write: ["boards"] },
  args: { id: v.id("boards") },
  handler: async (ctx, { id }): Promise<void> => {
    const board = await ctx.db.get("boards", id);
    if (!board) return;
    const items = await ctx.db.query("items").withIndex("by_key", (q) => q.eq("board", id)).take(LIMITS.items);
    const layer = (type: string) => ["section", "note", "shape", "text", "line"].indexOf(type);
    const thumb = items
      .filter((item) => layer(item.type) >= 0)
      .sort((a, b) => layer(a.type) - layer(b.type) || (a.z ?? 0) - (b.z ?? 0))
      .slice(0, LIMITS.thumb)
      // Текст в миниатюре не рисуется, от надписи нужна только длина первой строки
      .map((item) => ({ ...fieldsOf(item), id: item.key, text: item.type === "text" ? item.text?.slice(0, 40) : undefined }));
    // Лица: кто клал элементы последним
    const faces = [...new Set([...items].sort((a, b) => b._creationTime - a._creationTime).map((item) => item.author))].slice(0, 4);
    await ctx.db.patch("boards", id, { thumb: JSON.stringify(thumb), faces: faces.join(","), count: items.length, draws: items.filter((item) => item.type === "draw").length, touchedAt: Date.now(), snapJob: null });
  },
});

/** Доска удаляется сразу, а её элементы потом, порциями: за одну мутацию сотни записей можно не успеть. */
export const remove = mutation({
  docs: "Удаляет доску со всеми элементами, это может автор или администратор",
  callers: { ui: true },
  db: { write: ["boards"] },
  calls: ["boards.wipe"],
  args: { id: v.id("boards") },
  handler: async (ctx, { id }): Promise<void> => {
    const me = employee(ctx.actor);
    const board = await ctx.db.get("boards", id);
    if (!board) return;
    if (!manages(me, board.author)) throw new AppError("Удаляет доску её автор", { code: "forbidden", status: 403 });
    if (board.snapJob) await ctx.scheduler.cancel(board.snapJob);
    await ctx.db.delete("boards", id);
    await ctx.scheduler.runAfter(0, internal.boards.wipe, { board: id });
  },
});

const PORTION = 200;

export const wipe = internalMutation({
  docs: "Удаляет порцию элементов удалённой доски и ставит следующую",
  db: { write: ["items"] },
  calls: ["boards.wipe"],
  args: { board: v.id("boards") },
  handler: async (ctx, { board }): Promise<void> => {
    const items = await ctx.db.query("items").withIndex("by_key", (q) => q.eq("board", board)).take(PORTION);
    for (const item of items) await ctx.db.delete("items", item._id);
    if (items.length === PORTION) await ctx.scheduler.runAfter(0, internal.boards.wipe, { board });
  },
});
