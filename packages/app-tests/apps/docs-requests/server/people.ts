import { err, ok, type Result, type AppFailure, PachcaError, v } from "@pachca/app-sdk/server";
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
      const person = await ctx.db.query("people").withIndex("by_user", (q) => q.eq("userId", userId)).first().unwrapOr(null);
      return [userId, { name: person?.name ?? "Сотрудник", src: person?.photo, title: person?.title }] as const;
    })
  );
  return new Map(found);
}

/** Кого можно назначить согласующим: действующего сотрудника из списка команды. */
export async function isMember(ctx: Db, userId: string): Promise<boolean> {
  const person = await ctx.db.query("people").withIndex("by_user", (q) => q.eq("userId", userId)).first().unwrapOr(null);
  return person !== null && !person.gone;
}

export const me = query({
  docs: "Кто открыл приложение: id сотрудника, администратор ли он и ведёт ли заявки",
  callers: { ui: true },
  args: {},
  handler: async (ctx) => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    const { id } = employeeResult.value;
    return ok({ id, isAdmin: isAdmin(ctx.actor), manager: isManager(ctx.actor) });
  },
});

export const list = query({
  docs: "Сотрудники, из которых выбирают согласующих",
  callers: { ui: true },
  db: { read: ["people"] },
  args: {},
  handler: async (ctx) => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    const people = await ctx.db.query("people").take(LIMITS.people).unwrapOr([]);
    return ok(people
      .filter((p) => !p.gone)
      .map((p) => ({ id: p.userId, name: p.name, src: p.photo, description: p.title }))
      .sort((a, b) => a.name.localeCompare(b.name, "ru")));
  },
});

/** Экран вызывает при открытии: первый вызов за час запускает обновление списка команды из Пачки. */
export const refresh = mutation({
  docs: "Раз в час запускает обновление списка сотрудников",
  callers: { ui: true },
  db: { write: ["syncs"] },
  schedules: { bot: [internal.people.sync] },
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
    const createResult = await ctx.schedules.create({ name: "Обновить список сотрудников", as: "bot", handler: internal.people.sync, args: {}, delay: 0 });
    if (createResult.isErr()) return err(createResult.error);
    return ok();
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
        const listUsersResult = await ctx.pachca.bot.users.listUsers({ query: { limit: 50, cursor } });
        if (listUsersResult.isErr()) {
          const e = listUsersResult.error;
          // Пачка не ответила: ту же страницу спросим через минуту, иначе список останется неполным до следующей сверки
          if (!(e instanceof PachcaError) || attempt >= 5) return err(e);
          return ctx.job.next("page", { cursor, attempt: attempt + 1 }, { delay: 60_000 });
        }
        const { data, meta } = listUsersResult.value;
        if (data.length === 0) return ok(null);
        const runMutationResult = await ctx.runMutation(internal.people.save, {
          users: data.map((user) => ({
            userId: String(user.id),
            name: [user.firstName, user.lastName].filter(Boolean).join(" ") || user.nickname,
            photo: user.imageUrl ?? "",
            title: user.title ?? "",
            active: !user.bot && !user.suspended && user.role !== "guest" && user.role !== "multi_guest",
          })),
        });
        if (runMutationResult.isErr()) return err(runMutationResult.error);
        return meta.paginate.nextPage ? ctx.job.next("page", { cursor: meta.paginate.nextPage, attempt: 1 }, { delay: 1000 }) : ok(null);
      },
    },
  },
});

/** Уволенный остаётся в списке с пометкой: его имя нужно в старых заявках, а выбрать его согласующим уже нельзя. */
export const save = mutation({
  docs: "Добавляет и обновляет сотрудников по странице из Пачки, ушедших помечает",
  db: { write: ["people"] },
  args: { users: v.array(v.object({ userId: v.string(), name: v.string(), photo: v.string(), title: v.string(), active: v.boolean() })) },
  handler: async (ctx, { users }): Promise<Result<null, AppFailure>> => {
    for (const { userId, name, photo, title, active } of users) {
      const known = await ctx.db.query("people").withIndex("by_user", (q) => q.eq("userId", userId)).first().unwrapOr(null);
      if (!known) {
        if (active) {
          const insertResult = await ctx.db.insert("people", { userId, name, photo: photo || undefined, title: title || undefined });
          if (insertResult.isErr()) return err(insertResult.error);
        }
      } else if (known.name !== name || (known.photo ?? "") !== photo || (known.title ?? "") !== title || !!known.gone === active) {
        const patchResult = await ctx.db.patch("people", known._id, { name, photo: photo || null, title: title || null, gone: active ? null : true });
        if (patchResult.isErr()) return err(patchResult.error);
      }
    }
    return ok();
  },
});
