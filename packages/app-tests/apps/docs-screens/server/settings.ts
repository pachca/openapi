import { AppError, PachcaError, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { action, internalMutation, mutation, query } from "../_generated/server";
import { admin } from "./lib/access";

type User = { firstName: string | null; lastName: string | null; nickname: string; bot: boolean; suspended: boolean; role: string | null };

const fullName = (user: User): string => [user.firstName, user.lastName].filter(Boolean).join(" ") || user.nickname;

/** Действующий сотрудник, не гость и не бот. */
const isEmployee = (user: User): boolean => !user.bot && !user.suspended && user.role !== "guest" && user.role !== "multi_guest";

export const get = query({
  args: {},
  handler: async (ctx) => {
    admin(ctx.actor);
    const settings = await ctx.db.query("settings").first();
    return { notify: settings?.notify ?? false, watchers: await ctx.db.query("watchers").withIndex("by_user").take(200) };
  },
});

export const setNotify = mutation({
  args: { on: v.boolean() },
  handler: async (ctx, { on }): Promise<void> => {
    admin(ctx.actor);
    const settings = await ctx.db.query("settings").first();
    if (settings) await ctx.db.patch("settings", settings._id, { notify: on });
    else await ctx.db.insert("settings", { notify: on });
  },
});

export const search = action({
  args: { text: v.string() },
  handler: async (ctx, { text }) => {
    admin(ctx.actor);
    if (!text.trim()) return [];
    const { data } = await ctx.pachca.bot.users.listUsers({ query: { query: text.trim(), limit: 10 } });
    return data.filter(isEmployee).map((u) => ({ userId: String(u.id), name: fullName(u), title: u.title ?? "" }));
  },
});

/** Имя и роль берём из Пачки, а не из аргументов: то, что прислал фронт, мог подменить тот, кто его открыл. */
export const addWatcher = action({
  args: { userId: v.string() },
  handler: async (ctx, { userId }): Promise<void> => {
    admin(ctx.actor);
    try {
      const { data: user } = await ctx.pachca.bot.users.getUser({ path: { id: Number(userId) } });
      if (!isEmployee(user)) throw new AppError("Выбрать можно только сотрудника", { code: "bad_user" });
      await ctx.runMutation(internal.settings.saveWatcher, { userId: String(user.id), name: fullName(user) });
    } catch (e) {
      if (e instanceof PachcaError && e.status === 404) throw new AppError("Сотрудник не найден", { code: "not_found", status: 404 });
      throw e;
    }
  },
});

export const saveWatcher = internalMutation({
  args: { userId: v.string(), name: v.string() },
  handler: async (ctx, args): Promise<void> => {
    const known = await ctx.db
      .query("watchers")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .first();
    if (known) await ctx.db.patch("watchers", known._id, { name: args.name });
    else await ctx.db.insert("watchers", args);
  },
});

export const removeWatcher = mutation({
  args: { id: v.id("watchers") },
  handler: async (ctx, { id }): Promise<void> => {
    admin(ctx.actor);
    await ctx.db.delete("watchers", id);
  },
});
