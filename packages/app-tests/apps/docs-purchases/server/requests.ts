import { AppError, v } from "@pachca/app-sdk/server";
import { mutation, query } from "../_generated/server";
import { CATEGORIES, COLUMNS, FIRST_COLUMN, LAST_COLUMN } from "../shared/board";
import { employee, isAdmin } from "./lib/access";
import { membersOf } from "./people";

/** Доска целиком: из последней колонки сто свежих карточек, из остальных до тысячи. */
export const board = query({
  docs: "Доска заявок по колонкам с именем автора",
  callers: { ui: true },
  db: { read: ["requests", "people"] },
  args: {},
  handler: async (ctx) => {
    employee(ctx.actor);
    const columns = await Promise.all(
      Object.keys(COLUMNS).map((status) => {
        const limit = status === LAST_COLUMN ? 100 : 1000;
        return ctx.db.query("requests").withIndex("by_status", (q) => q.eq("status", status)).order("desc").take(limit);
      })
    );
    const requests = columns.flat();
    const members = await membersOf(ctx, requests.map((r) => r.author));
    return requests.map((r) => ({ ...r, authorName: members.get(r.author)!.name, authorPhoto: members.get(r.author)!.src }));
  },
});

/** Поля заявки из формы: общие для новой и для изменённой. */
const fields = { title: v.string(), sum: v.number(), category: v.string(), comment: v.optional(v.string()) };

function checked(args: { title: string; sum: number; category: string; comment?: string }) {
  const title = args.title.trim();
  const comment = args.comment?.trim() ?? "";
  if (!title || title.length > 120) throw new AppError("Название от 1 до 120 символов", { code: "bad_title" });
  if (!Number.isInteger(args.sum) || args.sum < 1 || args.sum > 1e9) throw new AppError("Сумма в рублях, без копеек", { code: "bad_sum" });
  if (!Object.hasOwn(CATEGORIES, args.category)) throw new AppError("Выберите категорию", { code: "bad_category" });
  if (comment.length > 500) throw new AppError("Комментарий до 500 символов", { code: "bad_comment" });
  return { title, sum: args.sum, category: args.category, comment };
}

export const create = mutation({
  docs: "Новая заявка на закупку в первой колонке",
  callers: { ui: true },
  db: { write: ["requests"] },
  args: fields,
  handler: async (ctx, args): Promise<void> => {
    const { id } = employee(ctx.actor);
    const { comment, ...request } = checked(args);
    await ctx.db.insert("requests", { ...request, status: FIRST_COLUMN, author: id, ...(comment && { comment }) });
  },
});

/** Автор правит свою заявку, пока её не взяли, администратор любую. */
export const update = mutation({
  docs: "Изменяет заявку: автор свою, пока её не взяли, администратор любую",
  callers: { ui: true },
  db: { write: ["requests"] },
  args: { id: v.id("requests"), ...fields },
  handler: async (ctx, { id, ...args }): Promise<void> => {
    const me = employee(ctx.actor);
    const { comment, ...changed } = checked(args);
    const request = await ctx.db.get("requests", id);
    if (!request) throw new AppError("Заявка не найдена", { code: "not_found", status: 404 });
    const own = request.author === me.id && request.status === FIRST_COLUMN;
    if (!own && !isAdmin(me)) throw new AppError("Заявку уже взяли в работу", { code: "forbidden", status: 403 });
    // пустой комментарий убирает поле: очищает только null
    await ctx.db.patch("requests", id, { ...changed, comment: comment || null });
  },
});

/** Решение по заявке принимает владелец или администратор пространства. */
export const move = mutation({
  docs: "Переносит заявку в другую колонку, только администратор",
  callers: { ui: true },
  db: { write: ["requests"] },
  args: { id: v.id("requests"), status: v.string() },
  handler: async (ctx, { id, status }): Promise<void> => {
    employee(ctx.actor);
    if (!isAdmin(ctx.actor)) throw new AppError("Карточки двигает администратор пространства", { code: "forbidden", status: 403 });
    if (!Object.hasOwn(COLUMNS, status)) throw new AppError("Такой колонки нет", { code: "bad_status" });
    if (!(await ctx.db.get("requests", id))) throw new AppError("Заявка не найдена", { code: "not_found", status: 404 });
    await ctx.db.patch("requests", id, { status });
  },
});

/** Автор убирает свою заявку, пока её не взяли, администратор убирает любую. */
export const remove = mutation({
  docs: "Удаляет заявку: автор свою, пока её не взяли, администратор любую",
  callers: { ui: true },
  db: { write: ["requests"] },
  args: { id: v.id("requests") },
  handler: async (ctx, { id }): Promise<void> => {
    const me = employee(ctx.actor);
    const request = await ctx.db.get("requests", id);
    if (!request) return;
    const own = request.author === me.id && request.status === FIRST_COLUMN;
    if (!own && !isAdmin(me)) throw new AppError("Заявку уже взяли в работу", { code: "forbidden", status: 403 });
    await ctx.db.delete("requests", id);
  },
});
