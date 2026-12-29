import { ok, err, type Result, type AppFailure, PachcaError, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { job, mutation } from "../_generated/server";

/** Список команды по странице за шаг: уволенных, гостей и ботов в нём нет. */
export const sync = job({
  docs: "Запоминает имена и фото сотрудников пространства: по ним сводка показывает исполнителей",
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
  docs: "Добавляет и обновляет сотрудников по странице из Пачки",
  db: { write: ["people"] },
  args: { users: v.array(v.object({ userId: v.string(), name: v.string(), photo: v.string(), active: v.boolean() })) },
  handler: async (ctx, { users }): Promise<Result<null, AppFailure>> => {
    for (const { userId, name, photo, active } of users) {
      const known = await ctx.db.query("people").withIndex("by_user", (q) => q.eq("userId", userId)).first().unwrapOr(null);
      // Уволенных, гостей и ботов не добавляем, но и не убираем: их имена остаются в прежних записях
      if (!active) continue;
      if (!known) {
        const insertResult = await ctx.db.insert("people", { userId, name, photo: photo || undefined });
        if (insertResult.isErr()) return err(insertResult.error);
      } else if (known.name !== name || (known.photo ?? "") !== photo) {
        const patchResult = await ctx.db.patch("people", known._id, { name, photo: photo || null });
        if (patchResult.isErr()) return err(patchResult.error);
      }
    }
    return ok();
  },
});
