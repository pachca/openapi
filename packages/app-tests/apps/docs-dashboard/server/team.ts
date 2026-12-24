import { PachcaError, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { job, mutation } from "../_generated/server";

/** Список команды по странице за запуск: уволенных, гостей и ботов в нём нет. */
export const sync = job({
  docs: "Запоминает имена и фото сотрудников пространства: по ним сводка показывает исполнителей",
  pachca: { bot: ["users:read"] },
  calls: ["team.save"], scheduler: { bot: ["team.sync"] },
  args: { cursor: v.optional(v.string()), attempt: v.optional(v.number()) },
  handler: async (ctx, { cursor, attempt = 1 }): Promise<void> => {
    let page;
    try {
      page = await ctx.pachca.bot.users.listUsers({ query: { limit: 50, cursor } });
    } catch (e) {
      // Пачка не ответила: ту же страницу спросим через минуту, иначе список останется неполным до следующей сверки
      if (e instanceof PachcaError && attempt < 5) await ctx.scheduler.create({ name: "Отложенное задание", as: "bot", delay: 60_000, handler: internal.team.sync, args: { cursor, attempt: attempt + 1 } });
      throw e;
    }
    const { data, meta } = page;
    if (data.length === 0) return;
    await ctx.runMutation(internal.team.save, {
      users: data.map((user) => ({
        userId: String(user.id),
        name: [user.firstName, user.lastName].filter(Boolean).join(" ") || user.nickname,
        photo: user.imageUrl ?? "",
        active: !user.bot && !user.suspended && user.role !== "guest" && user.role !== "multi_guest",
      })),
    });
    if (meta.paginate.nextPage) await ctx.scheduler.create({ name: "Отложенное задание", as: "bot", delay: 1000, handler: internal.team.sync, args: { cursor: meta.paginate.nextPage } });
  },
});

export const save = mutation({
  docs: "Добавляет и обновляет сотрудников по странице из Пачки",
  db: { write: ["people"] },
  args: { users: v.array(v.object({ userId: v.string(), name: v.string(), photo: v.string(), active: v.boolean() })) },
  handler: async (ctx, { users }): Promise<void> => {
    for (const { userId, name, photo, active } of users) {
      const known = await ctx.db.query("people").withIndex("by_user", (q) => q.eq("userId", userId)).first();
      // Уволенных, гостей и ботов не добавляем, но и не убираем: их имена остаются в прежних записях
      if (!active) continue;
      if (!known) await ctx.db.insert("people", { userId, name, photo: photo || undefined });
      else if (known.name !== name || (known.photo ?? "") !== photo) await ctx.db.patch("people", known._id, { name, photo: photo || null });
    }
  },
});
