import { err, ok, type Result, type AppFailure, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { action, mutation, query, type Ctx } from "../_generated/server";
import { employee } from "./lib/access";

type Db = Ctx<{ db: { read: ["tags"] } }>;

/** Теги сотрудников по их id. */
export async function tagsOf(ctx: Db, userIds: string[]): Promise<Map<string, string[]>> {
  const tags = await Promise.all(
    [...new Set(userIds)].map(async (id) => {
      const rows = await ctx.db.query("tags").withIndex("by_user", (q) => q.eq("userId", id)).take(100).unwrapOr([]);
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
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    const rows = await ctx.db.query("tags").take(2000).unwrapOr([]);
    return ok([...new Set(rows.map((row) => row.tag))].sort((a, b) => a.localeCompare(b)));
  },
});

/** Экран вызывает при открытии: теги берём из Пачки и держим у себя, запросы в Пачку не ходят. */
export const sync = action({
  docs: "Запоминает теги сотрудника из Пачки, по ним отбирают на шкале",
  callers: { ui: true },
  pachca: { bot: ["users:read"] },
  calls: [internal.tags.save],
  args: {},
  handler: async (ctx): Promise<Result<null, AppFailure>> => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    const { id } = employeeResult.value;
    const getUserResult = await ctx.pachca.bot.users.getUser({ path: { id: Number(id) } });
    if (getUserResult.isErr()) return err(getUserResult.error);
    const { data: user } = getUserResult.value;
    const runMutationResult = await ctx.runMutation(internal.tags.save, { userId: id, tags: user.listTags });
    if (runMutationResult.isErr()) return err(runMutationResult.error);
    return ok();
  },
});

export const save = mutation({
  docs: "Заменяет теги сотрудника: убирает снятые и добавляет новые",
  db: { write: ["tags"] },
  args: { userId: v.string(), tags: v.array(v.string()) },
  handler: async (ctx, { userId, tags }): Promise<Result<null, AppFailure>> => {
    const known = await ctx.db.query("tags").withIndex("by_user", (q) => q.eq("userId", userId)).take(100).unwrapOr([]);
    for (const row of known) if (!tags.includes(row.tag)) {
      const deleteResult = await ctx.db.delete("tags", row._id);
      if (deleteResult.isErr()) return err(deleteResult.error);
    }
    const kept = new Set(known.map((row) => row.tag));
    for (const tag of tags) if (!kept.has(tag)) {
      const insertResult = await ctx.db.insert("tags", { userId, tag });
      if (insertResult.isErr()) return err(insertResult.error);
    }
    return ok();
  },
});
