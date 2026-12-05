import { AppError, v } from "@pachca/app-sdk/server";
import { mutation, query } from "../_generated/server";
import { CATEGORIES, COLUMNS, FIRST_COLUMN, LAST_COLUMN } from "../shared/board";
import { employee, isAdmin } from "./lib/access";
import { namesOf } from "./people";

/** Доска целиком: из последней колонки сто свежих карточек, из остальных до тысячи. */
export const board = query({
  docs: "Доска заявок по колонкам, все или только свои, с именем автора",
  callers: { iframe: true },
  db: { read: ["requests", "people"] },
  args: { mine: v.boolean() },
  handler: async (ctx, { mine }) => {
    const { id } = employee(ctx.actor);
    const columns = await Promise.all(
      Object.keys(COLUMNS).map((status) => {
        const limit = status === LAST_COLUMN ? 100 : 1000;
        return mine
          ? ctx.db.query("requests").withIndex("by_author", (q) => q.eq("author", id).eq("status", status)).order("desc").take(limit)
          : ctx.db.query("requests").withIndex("by_status", (q) => q.eq("status", status)).order("desc").take(limit);
      })
    );
    const requests = columns.flat();
    const names = await namesOf(ctx, requests.map((r) => r.author));
    return requests.map((r) => ({ ...r, authorName: names.get(r.author) ?? "" }));
  },
});

export const create = mutation({
  docs: "Новая заявка на закупку в первой колонке",
  callers: { iframe: true },
  db: { write: ["requests"] },
  args: { title: v.string(), sum: v.number(), category: v.string() },
  handler: async (ctx, args): Promise<void> => {
    const { id } = employee(ctx.actor);
    const title = args.title.trim();
    if (!title || title.length > 120) throw new AppError("Название от 1 до 120 символов", { code: "bad_title" });
    if (!Number.isInteger(args.sum) || args.sum < 1 || args.sum > 1e9) throw new AppError("Сумма в рублях, без копеек", { code: "bad_sum" });
    if (!Object.hasOwn(CATEGORIES, args.category)) throw new AppError("Выберите категорию", { code: "bad_category" });
    await ctx.db.insert("requests", { title, sum: args.sum, category: args.category, status: FIRST_COLUMN, author: id });
  },
});

/** Решение по заявке принимает владелец или администратор пространства. */
export const move = mutation({
  docs: "Переносит заявку в другую колонку, только администратор",
  callers: { iframe: true },
  who: { roles: ["owner", "admin"] },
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
  callers: { iframe: true },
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
