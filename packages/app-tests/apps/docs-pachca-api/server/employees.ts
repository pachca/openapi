import { err, ok, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { job, mutation, query } from "../_generated/server";

/** Одна страница за шаг: следующую берёт тот же шаг с новым курсором, поэтому размер пространства не важен. */
export const refresh = job({
  docs: "Обновляет список сотрудников из Пачки. Обновляет администратор",
  type: "action",
  callers: { ui: true },
  args: {},
  returns: v.null(),
  handler: (ctx) => {
    if (ctx.actor?.role !== "owner" && ctx.actor?.role !== "admin") {
      return err({ code: "forbidden", status: 403, message: "Список обновляет администратор пространства" });
    }
    return ctx.job.next("page", {});
  },
  steps: {
    page: {
      docs: "Сохраняет одну страницу сотрудников",
      type: "action",
      pachca: { bot: ["users:read"] },
      calls: [internal.employees.save],
      args: { cursor: v.optional(v.string()) },
      handler: async (ctx, { cursor }) => {
        const listUsersResult = await ctx.pachca.bot.users.listUsers({ query: { limit: 50, cursor } });
        if (listUsersResult.isErr()) return err(listUsersResult.error);
        const { data, meta } = listUsersResult.value;
        const runMutationResult = await ctx.runMutation(internal.employees.save, {
          people: data
            .filter((u) => !u.bot)
            .map((u) => ({
              user: String(u.id),
              name: [u.firstName, u.lastName].filter(Boolean).join(" ") || u.nickname,
              title: u.title ?? undefined,
              department: u.department ?? undefined,
            })),
        });
        if (runMutationResult.isErr()) return err(runMutationResult.error);
        return meta.paginate.hasNext ? ctx.job.next("page", { cursor: meta.paginate.nextPage }) : ok(null);
      },
    },
  },
});

export const save = mutation({
  docs: "Сохраняет сотрудников: новых добавляет, у знакомых обновляет имя, должность и отдел",
  db: { write: ["employees"] },
  args: {
    people: v.array(v.object({ user: v.string(), name: v.string(), title: v.optional(v.string()), department: v.optional(v.string()) })),
  },
  handler: async (ctx, { people }) => {
    for (const person of people) {
      const row = await ctx.db.query("employees").withIndex("by_user", (q) => q.eq("user", person.user)).first().unwrapOr(null);
      if (!row) {
        const insertResult = await ctx.db.insert("employees", person);
        if (insertResult.isErr()) return err(insertResult.error);
      } else if (row.name !== person.name || row.title !== person.title || row.department !== person.department) {
        const patchResult = await ctx.db.patch("employees", row._id, {
          name: person.name,
          title: person.title ?? null,
          department: person.department ?? null,
        });
        if (patchResult.isErr()) return err(patchResult.error);
      }
    }
    return ok();
  },
});

export const all = query({
  docs: "Все сохранённые сотрудники, до 5000",
  db: { read: ["employees"] },
  args: {},
  handler: (ctx) => ctx.db.query("employees").withIndex("by_user").take(5000),
});
