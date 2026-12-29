import { type Result, type AppFailure, err, ok, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { job, mutation, query } from "../_generated/server";
import { LIMITS } from "../shared/limits";
import { employee, manages } from "./lib/access";
import { boardOf } from "./lib/boards";
import { fieldsOf, itemFields, keyOf, rowOf, type Fields } from "./lib/fields";
import { membersOf } from "./people";

function titleOf(value: string): Result<string, AppFailure> {
  const title = value.trim();
  if (!title || title.length > LIMITS.title) return err({ code: "bad_title", message: `Название до ${LIMITS.title} символов` });
  return ok(title);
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
    const meResult = employee(ctx.actor);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    const boards = await ctx.db.query("boards").withIndex("by_touched").order("desc").take(60).unwrapOr([]);
    const members = await membersOf(ctx, boards.flatMap((board) => [board.author, ...facesOf(board.faces)]));
    return ok(boards.map((board) => ({
      id: board._id,
      title: board.title,
      author: members.get(board.author)!.name,
      mine: board.author === me.id,
      locked: !!board.locked,
      touched: board.touchedAt,
      count: board.count,
      thumb: JSON.parse(board.thumb) as (Fields & { id: string })[],
      faces: facesOf(board.faces).map((userId) => members.get(userId)!),
    })));
  },
});

export const get = query({
  docs: "Доска: название, автор, закрыта ли она для правок и может ли сотрудник ей распоряжаться",
  callers: { ui: true },
  db: { read: ["boards", "people"] },
  args: { id: v.id("boards") },
  handler: async (ctx, { id }) => {
    const meResult = employee(ctx.actor);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    const boardResult = await boardOf(ctx, id);
    if (boardResult.isErr()) return err(boardResult.error);
    const board = boardResult.value;
    const members = await membersOf(ctx, [board.author, me.id]);
    return ok({
      id,
      title: board.title,
      author: members.get(board.author)!.name,
      // Имя и фото того, кто смотрит: они встают на его новые стикеры, пока сервер не вернул их с автором
      me: members.get(me.id)!,
      canManage: manages(me, board.author),
      locked: !!board.locked,
      // Адрес доски: его отправляют в чат и копируют
      link: `${ctx.app.url}/boards/${id}`,
    });
  },
});

/**
 * Доска и элементы её шаблона пишутся одной мутацией: либо есть доска с шаблоном, либо нет ничего. Элементы шаблона
 * присылает экран, и проверяются они так же, как любое действие на доске.
 */
export const create = mutation({
  docs: "Новая доска, пустая или с элементами шаблона, её может создать любой сотрудник",
  callers: { ui: true },
  db: { write: ["boards", "items"] },
  schedules: { bot: [internal.boards.snapshot] },
  args: { title: v.string(), items: v.optional(v.array(v.object({ id: v.string(), ...itemFields }))) },
  handler: async (ctx, args) => {
    const meResult = employee(ctx.actor);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    if ((args.items?.length ?? 0) > LIMITS.batch) return err({ code: "too_many", message: `В шаблоне не больше ${LIMITS.batch} элементов` });
    // Один ключ на один элемент: повтор в списке не должен дать две записи
    const rows = new Map<string, Fields>();
    for (const item of args.items ?? []) {
      const key = keyOf(item.id);
      if (key.isErr()) return err(key.error);
      const row = rowOf(item);
      if (row.isErr()) return err(row.error);
      rows.set(key.value, row.value);
    }
    // Шаблон собран из стикеров, фигур и линий. Картинку кладут на готовую доску: там проверяется её файл
    if ([...rows.values()].some((row) => row.type === "image")) return err({ code: "bad_item", message: "Картинки добавляют на готовой доске" });
    const draws = [...rows.values()].filter((row) => row.type === "draw").length;
    const titleOfResult = titleOf(args.title);
    if (titleOfResult.isErr()) return err(titleOfResult.error);
    const idResult = await ctx.db.insert("boards", { title: titleOfResult.value, author: me.id, count: rows.size, draws, touchedAt: Date.now(), thumb: "[]", faces: "" });
    if (idResult.isErr()) return err(idResult.error);
    const id = idResult.value;
    for (const [key, row] of rows) {
      const insertResult = await ctx.db.insert("items", { ...row, board: id, key, author: me.id });
      if (insertResult.isErr()) return err(insertResult.error);
    }
    // Миниатюра нужна сразу: доска с шаблоном не должна стоять в списке пустой
    if (rows.size) {
      const createResult = await ctx.schedules.create({ name: "Обновить миниатюру доски", as: "bot", handler: internal.boards.snapshot, args: { id }, delay: 0 });
      if (createResult.isErr()) return err(createResult.error);
    }
    return ok(id);
  },
});

export const update = mutation({
  docs: "Меняет название доски или закрывает и открывает её для правок, это может автор или администратор",
  callers: { ui: true },
  db: { write: ["boards"] },
  args: { id: v.id("boards"), title: v.optional(v.string()), locked: v.optional(v.boolean()) },
  handler: async (ctx, { id, title, locked }): Promise<Result<null, AppFailure>> => {
    const meResult = employee(ctx.actor);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    const boardResult = await boardOf(ctx, id);
    if (boardResult.isErr()) return err(boardResult.error);
    const board = boardResult.value;
    if (!manages(me, board.author)) return err({ code: "forbidden", status: 403, message: "Доской распоряжается её автор" });
    const titleOfResult = (title !== undefined) ? titleOf(title) : null;
    if (titleOfResult && titleOfResult.isErr()) return err(titleOfResult.error);
    const patchResult = await ctx.db.patch("boards", id, { ...(titleOfResult ? { title: titleOfResult.value } : {}), ...(locked !== undefined ? { locked } : {}) });
    if (patchResult.isErr()) return err(patchResult.error);
    return ok();
  },
});

/**
 * Миниатюра для списка досок: области, стикеры, фигуры, надписи, таблицы, картинки и линии без рисунков и штампов.
 * От таблицы в ней только число строк и столбцов, от картинки только место. Её ставит первое действие
 * на доске, и пока она не обновилась, новых заданий нет: сколько бы на доске ни работали, список досок пересчитывается раз в полминуты.
 */
export const snapshot = job({
  docs: "Обновляет миниатюру доски и участников для списка досок",
  type: "mutation",
  db: { read: ["items"], write: ["boards"] },
  args: { id: v.id("boards") },
  handler: async (ctx, { id }): Promise<Result<null, AppFailure>> => {
    const board = await ctx.db.get("boards", id).unwrapOr(null);
    if (!board) return ok();
    const items = await ctx.db.query("items").withIndex("by_key", (q) => q.eq("board", id)).take(LIMITS.items).unwrapOr([]);
    const layer = (type: string) => ["section", "image", "table", "note", "shape", "text", "line"].indexOf(type);
    const thumb = items
      .filter((item) => layer(item.type) >= 0)
      .sort((a, b) => layer(a.type) - layer(b.type) || (a.z ?? 0) - (b.z ?? 0))
      .slice(0, LIMITS.thumb)
      // Текст в миниатюре не рисуется, от надписи нужна только длина первой строки
      .map((item) => ({ ...fieldsOf(item), id: item.key, image: undefined, text: item.type === "text" ? item.text?.slice(0, 40) : item.type === "table" ? item.text?.replace(/[^\t\n]/g, "") : undefined }));
    // Лица: кто клал элементы последним
    const faces = [...new Set([...items].sort((a, b) => b._creationTime - a._creationTime).map((item) => item.author))].slice(0, 4);
    const patchResult = await ctx.db.patch("boards", id, { thumb: JSON.stringify(thumb), faces: faces.join(","), count: items.length, draws: items.filter((item) => item.type === "draw").length, touchedAt: Date.now(), refresh: null });
    if (patchResult.isErr()) return err(patchResult.error);
    return ok();
  },
});

/** Доска удаляется сразу, а её элементы потом, порциями: за одну транзакцию сотни записей можно не успеть. */
export const remove = mutation({
  docs: "Удаляет доску со всеми элементами, это может автор или администратор",
  callers: { ui: true },
  db: { write: ["boards"] },
  schedules: { bot: [internal.boards.wipe] },
  args: { id: v.id("boards") },
  handler: async (ctx, { id }): Promise<Result<null, AppFailure>> => {
    const meResult = employee(ctx.actor);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    const board = await ctx.db.get("boards", id).unwrapOr(null);
    if (!board) return ok();
    if (!manages(me, board.author)) return err({ code: "forbidden", status: 403, message: "Удаляет доску её автор" });
    if (board.refresh) {
      const cancelResult = await ctx.schedules.cancel(board.refresh);
      if (cancelResult.isErr()) return err(cancelResult.error);
    }
    const deleteResult = await ctx.db.delete("boards", id);
    if (deleteResult.isErr()) return err(deleteResult.error);
    const createResult = await ctx.schedules.create({ name: "Удалить элементы доски", as: "bot", handler: internal.boards.wipe, args: { board: id }, delay: 0 });
    if (createResult.isErr()) return err(createResult.error);
    return ok();
  },
});

const PORTION = 200;

export const wipe = job({
  docs: "Удаляет элементы и комментарии удалённой доски вместе с файлами картинок",
  type: "mutation",
  args: { board: v.id("boards") },
  returns: v.null(),
  handler: (ctx, args) => ctx.job.next("portion", args),
  steps: {
    portion: {
      docs: "Удаляет одну порцию",
      type: "mutation",
      db: { write: ["items", "threads", "comments"] },
      files: "write",
      args: { board: v.id("boards") },
      handler: async (ctx, { board }) => {
        const items = await ctx.db.query("items").withIndex("by_key", (q) => q.eq("board", board)).take(PORTION).unwrapOr([]);
        for (const item of items) {
          const deleteResult = await ctx.db.delete("items", item._id);
          if (deleteResult.isErr()) return err(deleteResult.error);
        }
        // У копий картинки файл общий: удаляем его один раз и только если он ещё есть
        for (const image of new Set(items.map((item) => item.image))) {
          if (!image) continue;
          const metadata = await ctx.files.metadata(image);
          if (metadata.isErr()) return err(metadata.error);
          if (!metadata.value) continue;
          const removed = await ctx.files.delete(image);
          if (removed.isErr()) return err(removed.error);
        }
        const threads = await ctx.db.query("threads").withIndex("by_key", (q) => q.eq("board", board)).take(PORTION).unwrapOr([]);
        for (const thread of threads) {
          const deleteResult3 = await ctx.db.delete("threads", thread._id);
          if (deleteResult3.isErr()) return err(deleteResult3.error);
        }
        const comments = await ctx.db.query("comments").withIndex("by_thread", (q) => q.eq("board", board)).take(PORTION).unwrapOr([]);
        for (const comment of comments) {
          const deleteResult4 = await ctx.db.delete("comments", comment._id);
          if (deleteResult4.isErr()) return err(deleteResult4.error);
        }
        return items.length === PORTION || threads.length === PORTION || comments.length === PORTION ? ctx.job.next("portion", { board }) : ok(null);
      },
    },
  },
});
