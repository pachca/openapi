import { err, ok, type Result, type AppFailure, PachcaError, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { job, mutation, query } from "../_generated/server";
import { hour } from "../shared/dates";
import { LIMITS } from "../shared/limits";
import { employee } from "./lib/access";

export const list = query({
  docs: "Сотрудники, из которых выбирают участников опроса",
  callers: { ui: true },
  db: { read: ["people"] },
  args: {},
  handler: async (ctx) => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    const people = await ctx.db.query("people").take(LIMITS.people).unwrapOr([]);
    return ok(people.map((p) => ({ id: p.userId, name: p.name, src: p.photo, description: p.tags?.split("\n").join(", ") })).sort((a, b) => a.name.localeCompare(b.name, "ru")));
  },
});

/** Экран вызывает при открытии: первый за час запускает сверку списка команды с Пачкой. */
export const refresh = mutation({
  docs: "Раз в час запускает обновление списка команды",
  callers: { ui: true },
  db: { write: ["syncs"] },
  schedules: { bot: [internal.team.sync] },
  args: {},
  handler: async (ctx): Promise<Result<null, AppFailure>> => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    const sync = await ctx.db.query("syncs").first().unwrapOr(null);
    if (sync?.on === hour()) return ok();
    if (sync) {
      const patchResult = await ctx.db.patch("syncs", sync._id, { on: hour() });
      if (patchResult.isErr()) return err(patchResult.error);
    } else {
      const insertResult = await ctx.db.insert("syncs", { on: hour() });
      if (insertResult.isErr()) return err(insertResult.error);
    }
    const createResult = await ctx.schedules.create({ name: "Обновить список сотрудников", as: "bot", handler: internal.team.sync, args: {}, delay: 0 });
    if (createResult.isErr()) return err(createResult.error);
    return ok();
  },
});

/** Список команды по странице за шаг: уволенных, гостей и ботов в нём нет. */
export const sync = job({
  docs: "Переписывает сотрудников пространства в список участников опросов",
  type: "action",
  args: {},
  returns: v.null(),
  handler: (ctx) => ctx.job.next("page", { attempt: 1 }),
  steps: {
    page: {
      docs: "Сохраняет одну страницу сотрудников",
      type: "action",
      pachca: { bot: ["users:read"] },
      calls: [internal.team.save],
      args: { cursor: v.optional(v.string()), attempt: v.number() },
      handler: async (ctx, { cursor, attempt }) => {
        const listUsersResult = await ctx.pachca.bot.users.listUsers({ query: { limit: 50, cursor } });
        if (listUsersResult.isErr()) {
          const e = listUsersResult.error;
          // Пачка не ответила: ту же страницу спросим через минуту, иначе список останется неполным до следующей сверки
          if (!(e instanceof PachcaError) || attempt >= 5) return err(e);
          return ctx.job.next("page", { cursor, attempt: attempt + 1 }, { delay: 60_000 });
        }
        const { data, meta } = listUsersResult.value;
        if (data.length === 0) return ok(null);
        const runMutationResult = await ctx.runMutation(internal.team.save, {
          users: data.map((user) => ({
            userId: String(user.id),
            name: [user.firstName, user.lastName].filter(Boolean).join(" ") || user.nickname,
            photo: user.imageUrl ?? "",
            tags: (user.listTags ?? []).join("\n"),
            active: !user.bot && !user.suspended && user.role !== "guest" && user.role !== "multi_guest",
          })),
        });
        if (runMutationResult.isErr()) return err(runMutationResult.error);
        return meta.paginate.nextPage ? ctx.job.next("page", { cursor: meta.paginate.nextPage, attempt: 1 }, { delay: 1000 }) : ok(null);
      },
    },
  },
});

export const save = mutation({
  docs: "Добавляет, обновляет и убирает сотрудников по странице из Пачки",
  db: { write: ["people"] },
  args: { users: v.array(v.object({ userId: v.string(), name: v.string(), photo: v.string(), tags: v.string(), active: v.boolean() })) },
  handler: async (ctx, { users }): Promise<Result<null, AppFailure>> => {
    for (const { userId, name, photo, tags, active } of users) {
      const known = await ctx.db.query("people").withIndex("by_user", (q) => q.eq("userId", userId)).first().unwrapOr(null);
      if (!active) {
        if (known) {
          const deleteResult = await ctx.db.delete("people", known._id);
          if (deleteResult.isErr()) return err(deleteResult.error);
        }
      } else if (!known) {
        const insertResult = await ctx.db.insert("people", { userId, name, photo: photo || undefined, tags: tags || undefined });
        if (insertResult.isErr()) return err(insertResult.error);
      } else if (known.name !== name || (known.photo ?? "") !== photo || (known.tags ?? "") !== tags) {
        const patchResult = await ctx.db.patch("people", known._id, { name, photo: photo || null, tags: tags || null });
        if (patchResult.isErr()) return err(patchResult.error);
      }
    }
    return ok();
  },
});
