import { v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { action, internalMutation, query, type Ctx } from "../_generated/server";
import { employee } from "./lib/access";

type Db = Ctx<{ db: { read: ["tags"] } }>;

/** Теги сотрудников по их id. */
export async function tagsOf(ctx: Db, userIds: string[]): Promise<Map<string, string[]>> {
  const tags = await Promise.all(
    [...new Set(userIds)].map(async (id) => {
      const rows = await ctx.db.query("tags").withIndex("by_user", (q) => q.eq("userId", id)).take(100);
      return [id, rows.map((row) => row.tag)] as const;
    }),
  );
  return new Map(tags);
}

export const list = query({
  docs: "Теги сотрудников, которые открывали приложение: варианты отбора",
  callers: { ui: true },
  db: { read: ["tags"] },
  args: {},
  returns: v.array(v.string()),
  handler: async (ctx) => {
    employee(ctx.actor);
    const rows = await ctx.db.query("tags").take(2000);
    return [...new Set(rows.map((row) => row.tag))].sort((a, b) => a.localeCompare(b));
  },
});

/** Экран вызывает при открытии: теги берём из Пачки и держим у себя, запросы в Пачку не ходят. */
export const sync = action({
  docs: "Запоминает теги сотрудника из Пачки, по ним отбирают на шкале",
  callers: { ui: true },
  pachca: { bot: ["users:read"] },
  calls: ["tags.save"],
  args: {},
  handler: async (ctx): Promise<void> => {
    const { id } = employee(ctx.actor);
    const { data: user } = await ctx.pachca.bot.users.getUser({ path: { id: Number(id) } });
    await ctx.runMutation(internal.tags.save, { userId: id, tags: user.listTags });
  },
});

export const save = internalMutation({
  docs: "Заменяет теги сотрудника: убирает снятые и добавляет новые",
  db: { write: ["tags"] },
  args: { userId: v.string(), tags: v.array(v.string()) },
  handler: async (ctx, { userId, tags }): Promise<void> => {
    const known = await ctx.db.query("tags").withIndex("by_user", (q) => q.eq("userId", userId)).take(100);
    for (const row of known) if (!tags.includes(row.tag)) await ctx.db.delete("tags", row._id);
    const kept = new Set(known.map((row) => row.tag));
    for (const tag of tags) if (!kept.has(tag)) await ctx.db.insert("tags", { userId, tag });
  },
});
