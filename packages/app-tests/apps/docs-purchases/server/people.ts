import { v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { action, internalMutation, query, type Ctx } from "../_generated/server";
import { employee, isAdmin } from "./lib/access";

type Db = Ctx<{ db: { read: ["people"] } }>;

const person = (ctx: Db, userId: string) => ctx.db.query("people").withIndex("by_user", (q) => q.eq("userId", userId)).first();

/** Имена по id сотрудников. В записях лежит только id, поэтому новое имя видно во всех записях, как только сотрудник снова откроет приложение. */
export async function namesOf(ctx: Db, userIds: string[]): Promise<Map<string, string>> {
  const people = await Promise.all([...new Set(userIds)].map(async (id) => [id, (await person(ctx, id))?.name ?? "Сотрудник"] as const));
  return new Map(people);
}

export const me = query({
  docs: "Кто открыл приложение: id сотрудника и администратор ли он",
  callers: { iframe: true },
  who: { roles: ["owner", "admin", "user"] },
  args: {},
  handler: async (ctx) => {
    const { id } = employee(ctx.actor);
    return { id, isAdmin: isAdmin(ctx.actor) };
  },
});

/** Экран вызывает при открытии: имя берём из Пачки и держим у себя, запросы и мутации в Пачку не ходят. */
export const hello = action({
  docs: "Запоминает имя сотрудника из Пачки, чтобы показывать его в записях",
  callers: { iframe: true },
  who: { roles: ["owner", "admin", "user"] },
  pachca: { bot: ["users:read"] },
  calls: ["people.save"],
  args: {},
  handler: async (ctx): Promise<void> => {
    const { id } = employee(ctx.actor);
    const { data: user } = await ctx.pachca.bot.users.getUser({ path: { id: Number(id) } });
    await ctx.runMutation(internal.people.save, { userId: id, name: [user.firstName, user.lastName].filter(Boolean).join(" ") || user.nickname });
  },
});

export const save = internalMutation({
  docs: "Сохраняет или обновляет имя сотрудника",
  db: { write: ["people"] },
  args: { userId: v.string(), name: v.string() },
  handler: async (ctx, args): Promise<void> => {
    const known = await person(ctx, args.userId);
    if (!known) await ctx.db.insert("people", args);
    else if (known.name !== args.name) await ctx.db.patch("people", known._id, { name: args.name });
  },
});
