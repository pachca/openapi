import { PachcaError, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { job, mutation, query, type Ctx } from "../_generated/server";
import { hour } from "../shared/dates";
import { LIMITS } from "../shared/requests";
import { employee, isAdmin, isManager } from "./lib/access";

type Db = Ctx<{ db: { read: ["people"] } }>;

export type Member = { name: string; src?: string; title?: string };

/** Имя, фото и должность по id сотрудников. В заявках лежит только id, поэтому новое имя видно везде сразу. */
export async function membersOf(ctx: Db, userIds: string[]): Promise<Map<string, Member>> {
  const found = await Promise.all(
    [...new Set(userIds)].map(async (userId) => {
      const person = await ctx.db.query("people").withIndex("by_user", (q) => q.eq("userId", userId)).first();
      return [userId, { name: person?.name ?? "Сотрудник", src: person?.photo, title: person?.title }] as const;
    })
  );
  return new Map(found);
}

/** Кого можно назначить согласующим: действующего сотрудника из списка команды. */
export async function isMember(ctx: Db, userId: string): Promise<boolean> {
  const person = await ctx.db.query("people").withIndex("by_user", (q) => q.eq("userId", userId)).first();
  return person !== null && !person.gone;
}

export const me = query({
  docs: "Кто открыл приложение: id сотрудника, администратор ли он и ведёт ли заявки",
  callers: { ui: true },
  args: {},
  handler: async (ctx) => {
    const { id } = employee(ctx.actor);
    return { id, isAdmin: isAdmin(ctx.actor), manager: isManager(ctx.actor) };
  },
});

export const list = query({
  docs: "Сотрудники, из которых выбирают согласующих",
  callers: { ui: true },
  db: { read: ["people"] },
  args: {},
  handler: async (ctx) => {
    employee(ctx.actor);
    const people = await ctx.db.query("people").take(LIMITS.people);
    return people
      .filter((p) => !p.gone)
      .map((p) => ({ id: p.userId, name: p.name, src: p.photo, description: p.title }))
      .sort((a, b) => a.name.localeCompare(b.name, "ru"));
  },
});

/** Экран вызывает при открытии: первый вызов за час запускает обновление списка команды из Пачки. */
export const refresh = mutation({
  docs: "Раз в час запускает обновление списка сотрудников",
  callers: { ui: true },
  db: { write: ["syncs"] },
  schedules: { bot: [internal.people.sync] },
  args: {},
  handler: async (ctx): Promise<void> => {
    employee(ctx.actor);
    const sync = await ctx.db.query("syncs").first();
    if (sync?.on === hour()) return;
    if (sync) await ctx.db.patch("syncs", sync._id, { on: hour() });
    else await ctx.db.insert("syncs", { on: hour() });
    await ctx.schedules.create({ name: "Обновить список сотрудников", as: "bot", handler: internal.people.sync, args: {}, delay: 0 });
  },
});

/** Список команды по странице за шаг. Запросы и мутации в Пачку не ходят, поэтому имена лежат у приложения. */
export const sync = job({
  docs: "Переписывает сотрудников пространства в список приложения",
  type: "action",
  args: {},
  returns: v.null(),
  handler: (ctx) => ctx.job.next("page", { attempt: 1 }),
  steps: {
    page: {
      docs: "Сохраняет одну страницу сотрудников",
      type: "action",
      pachca: { bot: ["users:read"] },
      calls: [internal.people.save],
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
        await ctx.runMutation(internal.people.save, {
          users: data.map((user) => ({
            userId: String(user.id),
            name: [user.firstName, user.lastName].filter(Boolean).join(" ") || user.nickname,
            photo: user.imageUrl ?? "",
            title: user.title ?? "",
            active: !user.bot && !user.suspended && user.role !== "guest" && user.role !== "multi_guest",
          })),
        });
        return meta.paginate.nextPage ? ctx.job.next("page", { cursor: meta.paginate.nextPage, attempt: 1 }, { delay: 1000 }) : null;
      },
    },
  },
});

/** Уволенный остаётся в списке с пометкой: его имя нужно в старых заявках, а выбрать его согласующим уже нельзя. */
export const save = mutation({
  docs: "Добавляет и обновляет сотрудников по странице из Пачки, ушедших помечает",
  db: { write: ["people"] },
  args: { users: v.array(v.object({ userId: v.string(), name: v.string(), photo: v.string(), title: v.string(), active: v.boolean() })) },
  handler: async (ctx, { users }): Promise<void> => {
    for (const { userId, name, photo, title, active } of users) {
      const known = await ctx.db.query("people").withIndex("by_user", (q) => q.eq("userId", userId)).first();
      if (!known) {
        if (active) await ctx.db.insert("people", { userId, name, photo: photo || undefined, title: title || undefined });
      } else if (known.name !== name || (known.photo ?? "") !== photo || (known.title ?? "") !== title || !!known.gone === active) {
        await ctx.db.patch("people", known._id, { name, photo: photo || null, title: title || null, gone: active ? null : true });
      }
    }
  },
});
