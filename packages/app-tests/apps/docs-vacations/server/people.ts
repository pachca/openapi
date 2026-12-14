import { v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { action, internalMutation, query, type Ctx } from "../_generated/server";
import { employee, isAdmin } from "./lib/access";

type Db = Ctx<{ db: { read: ["people"] } }>;

const person = (ctx: Db, userId: string) => ctx.db.query("people").withIndex("by_user", (q) => q.eq("userId", userId)).first();

export type Member = { name: string; src?: string };

/** Имя и фото по id сотрудников. В записях лежит только id, поэтому новое имя видно во всех записях, как только сотрудник снова откроет приложение. */
export async function membersOf(ctx: Db, userIds: string[]): Promise<Map<string, Member>> {
  const found = await Promise.all(
    [...new Set(userIds)].map(async (id) => {
      const known = await person(ctx, id);
      return [id, { name: known?.name ?? "Сотрудник", src: known?.photo }] as const;
    })
  );
  return new Map(found);
}

export const me = query({
  docs: "Кто открыл приложение: id сотрудника и администратор ли он",
  callers: { ui: true },
  args: {},
  handler: async (ctx) => {
    const { id } = employee(ctx.actor);
    return { id, isAdmin: isAdmin(ctx.actor) };
  },
});

/** Экран вызывает при открытии: имя и фото берём из Пачки и держим у себя, запросы и мутации в Пачку не ходят. */
export const hello = action({
  docs: "Запоминает имя и фото сотрудника из Пачки, чтобы показывать их в записях",
  callers: { ui: true },
  pachca: { bot: ["users:read"] },
  calls: ["people.save"],
  args: {},
  handler: async (ctx): Promise<void> => {
    const { id } = employee(ctx.actor);
    const { data: user } = await ctx.pachca.bot.users.getUser({ path: { id: Number(id) } });
    await ctx.runMutation(internal.people.save, {
      userId: id,
      name: [user.firstName, user.lastName].filter(Boolean).join(" ") || user.nickname,
      photo: user.imageUrl ?? undefined, // у кого фото нет, у того инициалы
    });
  },
});

export const save = internalMutation({
  docs: "Сохраняет или обновляет имя и фото сотрудника",
  db: { write: ["people"] },
  args: { userId: v.string(), name: v.string(), photo: v.optional(v.string()) },
  handler: async (ctx, args): Promise<void> => {
    const known = await person(ctx, args.userId);
    if (!known) await ctx.db.insert("people", args);
    else if (known.name !== args.name || known.photo !== args.photo) await ctx.db.patch("people", known._id, { name: args.name, photo: args.photo ?? null });
  },
});
