import { AppError, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { job, mutation, query } from "../_generated/server";

export const refresh = mutation({
  docs: "Запускает обновление списка сотрудников из Пачки. Обновляет администратор",
  callers: { ui: true },
  scheduler: { bot: ["employees.page"] },
  args: {},
  handler: async (ctx): Promise<void> => {
    if (ctx.actor?.role !== "owner" && ctx.actor?.role !== "admin") {
      throw new AppError("Список обновляет администратор пространства", { code: "forbidden", status: 403 });
    }
    await ctx.scheduler.create({ name: "Отложенное задание", as: "bot", delay: 0, handler: internal.employees.page, args: {} });
  },
});

/** Одна страница за запуск: следующую берёт следующее задание, поэтому размер пространства не важен. */
export const page = job({
  docs: "Сохраняет одну страницу сотрудников из Пачки и ставит задание на следующую",
  pachca: { bot: ["users:read"] },
  calls: ["employees.save"], scheduler: { bot: ["employees.page"] },
  args: { cursor: v.optional(v.string()) },
  handler: async (ctx, { cursor }): Promise<void> => {
    const { data, meta } = await ctx.pachca.bot.users.listUsers({ query: { limit: 50, cursor } });
    await ctx.runMutation(internal.employees.save, {
      people: data
        .filter((u) => !u.bot)
        .map((u) => ({
          user: String(u.id),
          name: [u.firstName, u.lastName].filter(Boolean).join(" ") || u.nickname,
          title: u.title ?? undefined,
          department: u.department ?? undefined,
        })),
    });
    if (meta.paginate.hasNext) await ctx.scheduler.create({ name: "Отложенное задание", as: "bot", delay: 0, handler: internal.employees.page, args: { cursor: meta.paginate.nextPage } });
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
      const row = await ctx.db.query("employees").withIndex("by_user", (q) => q.eq("user", person.user)).first();
      if (!row) {
        await ctx.db.insert("employees", person);
      } else if (row.name !== person.name || row.title !== person.title || row.department !== person.department) {
        await ctx.db.patch("employees", row._id, {
          name: person.name,
          title: person.title ?? null,
          department: person.department ?? null,
        });
      }
    }
  },
});

export const all = query({
  docs: "Все сохранённые сотрудники, до 5000",
  db: { read: ["employees"] },
  args: {},
  handler: (ctx) => ctx.db.query("employees").withIndex("by_user").take(5000),
});
