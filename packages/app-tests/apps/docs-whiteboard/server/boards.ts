import { AppError, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { job, mutation, query } from "../_generated/server";
import { LIMITS } from "../shared/limits";
import { employee, manages } from "./lib/access";
import { boardOf } from "./lib/boards";
import { fieldsOf, itemFields, keyOf, rowOf, type Fields } from "./lib/fields";
import { membersOf } from "./people";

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
    const members = await membersOf(ctx, boards.flatMap((board) => [board.author, ...facesOf(board.faces)]));
    return boards.map((board) => ({
      id: board._id,
      title: board.title,
      author: members.get(board.author)!.name,
      mine: board.author === me.id,
      locked: !!board.locked,
      touched: board.touchedAt,
      count: board.count,
      thumb: JSON.parse(board.thumb) as (Fields & { id: string })[],
      faces: facesOf(board.faces).map((userId) => members.get(userId)!),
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
    const members = await membersOf(ctx, [board.author, me.id]);
    return {
      id,
      title: board.title,
      author: members.get(board.author)!.name,
      // Имя и фото того, кто смотрит: они встают на его новые стикеры, пока сервер не вернул их с автором
      me: members.get(me.id)!,
      canManage: manages(me, board.author),
      locked: !!board.locked,
      // Адрес доски: его отправляют в чат и копируют
      link: `${ctx.app.url}/boards/${id}`,
    };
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
    const me = employee(ctx.actor);
    if ((args.items?.length ?? 0) > LIMITS.batch) throw new AppError(`В шаблоне не больше ${LIMITS.batch} элементов`, { code: "too_many" });
    // Один ключ на один элемент: повтор в списке не должен дать две записи
    const rows = new Map((args.items ?? []).map((item) => [keyOf(item.id), rowOf(item)]));
    // Шаблон собран из стикеров, фигур и линий. Картинку кладут на готовую доску: там проверяется её файл
    if ([...rows.values()].some((row) => row.type === "image")) throw new AppError("Картинки добавляют на готовой доске", { code: "bad_item" });
    const draws = [...rows.values()].filter((row) => row.type === "draw").length;
    const id = await ctx.db.insert("boards", { title: titleOf(args.title), author: me.id, count: rows.size, draws, touchedAt: Date.now(), thumb: "[]", faces: "" });
    for (const [key, row] of rows) await ctx.db.insert("items", { ...row, board: id, key, author: me.id });
    // Миниатюра нужна сразу: доска с шаблоном не должна стоять в списке пустой
    if (rows.size) await ctx.schedules.create({ name: "Обновить миниатюру доски", as: "bot", handler: internal.boards.snapshot, args: { id }, delay: 0 });
    return id;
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
 * Миниатюра для списка досок: области, стикеры, фигуры, надписи, таблицы, картинки и линии без рисунков и штампов.
 * От таблицы в ней только число строк и столбцов, от картинки только место. Её ставит первое действие
 * на доске, и пока она не обновилась, новых заданий нет: сколько бы на доске ни работали, список досок пересчитывается раз в полминуты.
 */
export const snapshot = job({
  docs: "Обновляет миниатюру доски и участников для списка досок",
  type: "mutation",
  db: { read: ["items"], write: ["boards"] },
  args: { id: v.id("boards") },
  handler: async (ctx, { id }): Promise<void> => {
    const board = await ctx.db.get("boards", id);
    if (!board) return;
    const items = await ctx.db.query("items").withIndex("by_key", (q) => q.eq("board", id)).take(LIMITS.items);
    const layer = (type: string) => ["section", "image", "table", "note", "shape", "text", "line"].indexOf(type);
    const thumb = items
      .filter((item) => layer(item.type) >= 0)
      .sort((a, b) => layer(a.type) - layer(b.type) || (a.z ?? 0) - (b.z ?? 0))
      .slice(0, LIMITS.thumb)
      // Текст в миниатюре не рисуется, от надписи нужна только длина первой строки
      .map((item) => ({ ...fieldsOf(item), id: item.key, image: undefined, text: item.type === "text" ? item.text?.slice(0, 40) : item.type === "table" ? item.text?.replace(/[^\t\n]/g, "") : undefined }));
    // Лица: кто клал элементы последним
    const faces = [...new Set([...items].sort((a, b) => b._creationTime - a._creationTime).map((item) => item.author))].slice(0, 4);
    await ctx.db.patch("boards", id, { thumb: JSON.stringify(thumb), faces: faces.join(","), count: items.length, draws: items.filter((item) => item.type === "draw").length, touchedAt: Date.now(), refresh: null });
  },
});

/** Доска удаляется сразу, а её элементы потом, порциями: за одну транзакцию сотни записей можно не успеть. */
export const remove = mutation({
  docs: "Удаляет доску со всеми элементами, это может автор или администратор",
  callers: { ui: true },
  db: { write: ["boards"] },
  schedules: { bot: [internal.boards.wipe] },
  args: { id: v.id("boards") },
  handler: async (ctx, { id }): Promise<void> => {
    const me = employee(ctx.actor);
    const board = await ctx.db.get("boards", id);
    if (!board) return;
    if (!manages(me, board.author)) throw new AppError("Удаляет доску её автор", { code: "forbidden", status: 403 });
    if (board.refresh) await ctx.schedules.cancel(board.refresh);
    await ctx.db.delete("boards", id);
    await ctx.schedules.create({ name: "Удалить элементы доски", as: "bot", handler: internal.boards.wipe, args: { board: id }, delay: 0 });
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
        const items = await ctx.db.query("items").withIndex("by_key", (q) => q.eq("board", board)).take(PORTION);
        for (const item of items) await ctx.db.delete("items", item._id);
        // У копий картинки файл общий: удаляем его один раз и только если он ещё есть
        for (const image of new Set(items.map((item) => item.image))) if (image && (await ctx.files.metadata(image))) await ctx.files.delete(image);
        const threads = await ctx.db.query("threads").withIndex("by_key", (q) => q.eq("board", board)).take(PORTION);
        for (const thread of threads) await ctx.db.delete("threads", thread._id);
        const comments = await ctx.db.query("comments").withIndex("by_thread", (q) => q.eq("board", board)).take(PORTION);
        for (const comment of comments) await ctx.db.delete("comments", comment._id);
        return items.length === PORTION || threads.length === PORTION || comments.length === PORTION ? ctx.job.next("portion", { board }) : null;
      },
    },
  },
});
