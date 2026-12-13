import { v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { internalAction, internalMutation, mutation, query } from "../_generated/server";
import { today } from "../shared/dates";
import { LIMITS } from "../shared/limits";
import { employee } from "./lib/access";

export const list = query({
  docs: "Сотрудники, из которых выбирают участников опроса",
  callers: { ui: true },
  db: { read: ["people"] },
  args: {},
  handler: async (ctx) => {
    employee(ctx.actor);
    const people = await ctx.db.query("people").take(LIMITS.people);
    return people.map((p) => ({ id: p.userId, name: p.name, description: p.tags?.split("\n").join(", ") })).sort((a, b) => a.name.localeCompare(b.name, "ru"));
  },
});

/** Экран вызывает при открытии: первый за день запускает сверку списка команды с Пачкой. */
export const refresh = mutation({
  docs: "Раз в день запускает обновление списка команды",
  callers: { ui: true },
  db: { write: ["syncs"] },
  calls: ["team.sync"],
  args: {},
  handler: async (ctx): Promise<void> => {
    employee(ctx.actor);
    const sync = await ctx.db.query("syncs").first();
    if (sync?.on === today()) return;
    if (sync) await ctx.db.patch("syncs", sync._id, { on: today() });
    else await ctx.db.insert("syncs", { on: today() });
    await ctx.scheduler.runAfter(0, internal.team.sync, {});
  },
});

/** Список команды по странице за запуск: уволенных, гостей и ботов в нём нет. */
export const sync = internalAction({
  docs: "Переписывает сотрудников пространства в список участников опросов",
  pachca: { bot: ["users:read"] },
  calls: ["team.save", "team.sync"],
  args: { cursor: v.optional(v.string()) },
  handler: async (ctx, { cursor }): Promise<void> => {
    const { data, meta } = await ctx.pachca.bot.users.listUsers({ query: { limit: 50, cursor } });
    if (data.length === 0) return;
    await ctx.runMutation(internal.team.save, {
      users: data.map((user) => ({
        userId: String(user.id),
        name: [user.firstName, user.lastName].filter(Boolean).join(" ") || user.nickname,
        tags: (user.listTags ?? []).join("\n"),
        active: !user.bot && !user.suspended && user.role !== "guest" && user.role !== "multi_guest",
      })),
    });
    if (meta.paginate.nextPage) await ctx.scheduler.runAfter(1000, internal.team.sync, { cursor: meta.paginate.nextPage });
  },
});

export const save = internalMutation({
  docs: "Добавляет, обновляет и убирает сотрудников по странице из Пачки",
  db: { write: ["people"] },
  args: { users: v.array(v.object({ userId: v.string(), name: v.string(), tags: v.string(), active: v.boolean() })) },
  handler: async (ctx, { users }): Promise<void> => {
    for (const { userId, name, tags, active } of users) {
      const known = await ctx.db.query("people").withIndex("by_user", (q) => q.eq("userId", userId)).first();
      if (!active) {
        if (known) await ctx.db.delete("people", known._id);
      } else if (!known) await ctx.db.insert("people", { userId, name, tags: tags || undefined });
      else if (known.name !== name || (known.tags ?? "") !== tags) await ctx.db.patch("people", known._id, { name, tags: tags || null });
    }
  },
});
