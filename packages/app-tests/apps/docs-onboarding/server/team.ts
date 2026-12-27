import { PachcaError, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { job, mutation, query } from "../_generated/server";
import { hour } from "../shared/dates";
import { LIMITS } from "../shared/plans";
import { employee } from "./lib/access";
import { hr } from "./newcomers";

export const list = query({
  docs: "Сотрудники, из которых выбирают новичка и наставника",
  callers: { ui: true },
  audiences: [hr],
  db: { read: ["people"] },
  args: {},
  handler: async (ctx) => {
    employee(ctx.actor);
    const people = await ctx.db.query("people").take(LIMITS.people);
    return people.map((p) => ({ id: p.userId, name: p.name, src: p.photo })).sort((a, b) => a.name.localeCompare(b.name, "ru"));
  },
});

/** Экран HR вызывает при открытии: первый за час запускает сверку списка команды с Пачкой. */
export const refresh = mutation({
  docs: "Раз в час запускает обновление списка команды",
  callers: { ui: true },
  audiences: [hr],
  db: { write: ["syncs"] },
  schedules: { bot: [internal.team.sync] },
  args: {},
  handler: async (ctx): Promise<void> => {
    employee(ctx.actor);
    const sync = await ctx.db.query("syncs").first();
    if (sync?.on === hour()) return;
    if (sync) await ctx.db.patch("syncs", sync._id, { on: hour() });
    else await ctx.db.insert("syncs", { on: hour() });
    await ctx.schedules.create({ name: "Обновить список сотрудников", as: "bot", handler: internal.team.sync, args: {}, delay: 0 });
  },
});

/** Список команды по странице за шаг: уволенных, гостей и ботов в нём нет. */
export const sync = job({
  docs: "Переписывает сотрудников пространства в список для выбора новичка и наставника",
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
        let page;
        try {
          page = await ctx.pachca.bot.users.listUsers({ query: { limit: 50, cursor } });
        } catch (e) {
          // Пачка не ответила: ту же страницу спросим через минуту, иначе список останется неполным до следующей сверки
          if (!(e instanceof PachcaError) || attempt >= 5) throw e;
          return ctx.job.next("page", { cursor, attempt: attempt + 1 }, { delay: 60_000 });
        }
        const { data, meta } = page;
        if (data.length === 0) return null;
        await ctx.runMutation(internal.team.save, {
          users: data.map((user) => ({
            userId: String(user.id),
            name: [user.firstName, user.lastName].filter(Boolean).join(" ") || user.nickname,
            photo: user.imageUrl ?? "",
            active: !user.bot && !user.suspended && user.role !== "guest" && user.role !== "multi_guest",
          })),
        });
        return meta.paginate.nextPage ? ctx.job.next("page", { cursor: meta.paginate.nextPage, attempt: 1 }, { delay: 1000 }) : null;
      },
    },
  },
});

export const save = mutation({
  docs: "Добавляет, обновляет и убирает сотрудников по странице из Пачки",
  db: { write: ["people"] },
  args: { users: v.array(v.object({ userId: v.string(), name: v.string(), photo: v.string(), active: v.boolean() })) },
  handler: async (ctx, { users }): Promise<void> => {
    for (const { userId, name, photo, active } of users) {
      const known = await ctx.db.query("people").withIndex("by_user", (q) => q.eq("userId", userId)).first();
      if (!active) {
        if (known) await ctx.db.delete("people", known._id);
      } else if (!known) await ctx.db.insert("people", { userId, name, photo: photo || undefined });
      else if (known.name !== name || (known.photo ?? "") !== photo) await ctx.db.patch("people", known._id, { name, photo: photo || null });
    }
  },
});
