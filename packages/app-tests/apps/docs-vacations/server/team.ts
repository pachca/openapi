import { PachcaError, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { job, mutation, query } from "../_generated/server";
/** Сколько сотрудников держит список: больше выбор не покажет. */
const MAX_PEOPLE = 1000;
/** Десятиминутка: в одну сверку попадают все, кто открыл выбор в эти десять минут. */
const slot = (): string => new Date().toISOString().slice(0, 15);
import { employee } from "./lib/access";

export const list = query({
  docs: "Сотрудники пространства, из которых выбирают в форме",
  callers: { ui: true },
  db: { read: ["people"] },
  args: {},
  handler: async (ctx) => {
    employee(ctx.actor);
    const people = await ctx.db.query("people").take(MAX_PEOPLE);
    return people.map((p) => ({ id: p.userId, name: p.name, src: p.photo })).sort((a, b) => a.name.localeCompare(b.name, "ru"));
  },
});

/** Экран вызывает, когда открывают выбор сотрудника: первый за десять минут запускает сверку списка с Пачкой. Без таймера. */
export const refresh = mutation({
  docs: "Обновляет список сотрудников из Пачки, когда открывают выбор: не чаще раза в десять минут",
  callers: { ui: true },
  db: { write: ["syncs"] },
  scheduler: { bot: ["team.sync"] },
  args: {},
  handler: async (ctx): Promise<void> => {
    employee(ctx.actor);
    const sync = await ctx.db.query("syncs").first();
    if (sync?.on === slot()) return;
    if (sync) await ctx.db.patch("syncs", sync._id, { on: slot() });
    else await ctx.db.insert("syncs", { on: slot() });
    await ctx.scheduler.create({ name: "Отложенное задание", as: "bot", delay: 0, handler: internal.team.sync, args: {} });
  },
});

/** Список команды по странице за запуск: уволенных, гостей и ботов в нём нет. */
export const sync = job({
  docs: "Переписывает сотрудников пространства в список для выбора",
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
