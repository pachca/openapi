import { err, ok, type Result, type AppFailure, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { action, mutation, query, type Ctx } from "../_generated/server";
import { employee, isAdmin } from "./lib/access";

type Db = Ctx<{ db: { read: ["people"] } }>;

const person = (ctx: Db, userId: string) => ctx.db.query("people").withIndex("by_user", (q) => q.eq("userId", userId)).first().unwrapOr(null);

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
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    const { id } = employeeResult.value;
    return ok({ id, isAdmin: isAdmin(ctx.actor) });
  },
});

/** Экран вызывает при открытии: имя и фото берём из Пачки и держим у себя, запросы и мутации в Пачку не ходят. */
export const hello = action({
  docs: "Запоминает имя и фото сотрудника из Пачки, чтобы показывать их в записях",
  callers: { ui: true },
  pachca: { bot: ["users:read"] },
  calls: [internal.people.save],
  args: {},
  handler: async (ctx): Promise<Result<null, AppFailure>> => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    const { id } = employeeResult.value;
    const getUserResult = await ctx.pachca.bot.users.getUser({ path: { id: Number(id) } });
    if (getUserResult.isErr()) return err(getUserResult.error);
    const { data: user } = getUserResult.value;
    const runMutationResult = await ctx.runMutation(internal.people.save, {
      userId: id,
      name: [user.firstName, user.lastName].filter(Boolean).join(" ") || user.nickname,
      photo: user.imageUrl ?? undefined, // у кого фото нет, у того инициалы
    });
    if (runMutationResult.isErr()) return err(runMutationResult.error);
    return ok();
  },
});

export const save = mutation({
  docs: "Сохраняет или обновляет имя и фото сотрудника",
  db: { write: ["people"] },
  args: { userId: v.string(), name: v.string(), photo: v.optional(v.string()) },
  handler: async (ctx, args): Promise<Result<null, AppFailure>> => {
    const known = await person(ctx, args.userId);
    if (!known) {
      const insertResult = await ctx.db.insert("people", args);
      if (insertResult.isErr()) return err(insertResult.error);
    } else if (known.name !== args.name || known.photo !== args.photo) {
      const patchResult = await ctx.db.patch("people", known._id, { name: args.name, photo: args.photo ?? null });
      if (patchResult.isErr()) return err(patchResult.error);
    }
    return ok();
  },
});
