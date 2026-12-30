import { err, ok, type Result, type AppFailure, v, type Id } from "@pachca/app-sdk/server";
import { mutation, query, type Ctx } from "../_generated/server";
import { EMOJIS, LIMITS, MODES, STARTER } from "../shared/requests";
import { employee, manager } from "./lib/access";
import { managers } from "./audiences";
import { isMember, membersOf } from "./people";

/** Согласующие типа по порядку. */
export const routeOf = (ctx: Ctx<{ db: { read: ["approvers"] } }>, type: Id<"types">) =>
  ctx.db.query("approvers").withIndex("by_type", (q) => q.eq("type", type)).take(LIMITS.approvers).unwrapOr([]);

export const list = query({
  docs: "Типовые заявки и кто их согласует. Сотруднику только те, что можно подать, тем, кто ведёт заявки, в настройках все",
  callers: { ui: true },
  db: { read: ["types", "approvers", "people"] },
  args: { manage: v.optional(v.boolean()) },
  handler: async (ctx, { manage }) => {
    const access = manage ? manager(ctx.actor) : employee(ctx.actor);
    if (access.isErr()) return err(access.error);
    const me = access.value;
    const rows = [];
    for (const type of await ctx.db.query("types").take(LIMITS.types).unwrapOr([])) {
      // Свою заявку сотрудник не согласует: в его маршруте его нет
      const route = (await routeOf(ctx, type._id)).filter((r) => manage || r.userId !== me.id);
      if (!manage && (type.hidden || route.length === 0)) continue;
      const members = await membersOf(ctx, route.map((r) => r.userId));
      rows.push({
        id: type._id,
        title: type.title,
        emoji: type.emoji,
        hint: type.hint,
        dates: type.dates,
        sum: type.sum,
        mode: type.mode,
        hidden: !!type.hidden,
        approvers: route.map((r) => ({ id: r.userId, name: members.get(r.userId)!.name })),
      });
    }
    return ok(rows);
  },
});

const titleOf = (title: string): Result<string, AppFailure> => {
  const clean = title.trim();
  if (!clean || clean.length > LIMITS.title) return err({ code: "bad_title", message: `Название от 1 до ${LIMITS.title} символов` });
  return ok(clean);
};

const emojiOf = (emoji: string): Result<string, AppFailure> => {
  if (!EMOJIS.includes(emoji)) return err({ code: "bad_emoji", message: "Выберите значок из списка" });
  return ok(emoji);
};

/** Новый тип сотрудники не видят, пока у него нет согласующих: их назначают на экране типа. */
export const create = mutation({
  docs: "Создаёт типовую заявку без согласующих",
  callers: { ui: true },
  audiences: [managers],
  db: { write: ["types"] },
  args: { title: v.string(), emoji: v.string() },
  returns: v.id("types"),
  handler: async (ctx, args): Promise<Result<Id<"types">, AppFailure>> => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    if ((await ctx.db.query("types").take(LIMITS.types).unwrapOr([])).length >= LIMITS.types) {
      return err({ code: "too_many", message: `Типов заявок не больше ${LIMITS.types}` });
    }
    const titleOfResult = titleOf(args.title);
    if (titleOfResult.isErr()) return err(titleOfResult.error);
    const emojiOfResult = emojiOf(args.emoji);
    if (emojiOfResult.isErr()) return err(emojiOfResult.error);
    return ctx.db.insert("types", { title: titleOfResult.value, emoji: emojiOfResult.value, dates: false, sum: false, mode: "chain" });
  },
});

/** Одна мутация на все строки настроек: приходит только то поле, которое поменяли. */
export const update = mutation({
  docs: "Меняет настройку типовой заявки: название, значок, пояснение, поля, порядок согласования или видимость",
  callers: { ui: true },
  audiences: [managers],
  db: { write: ["types"] },
  args: {
    id: v.id("types"),
    title: v.optional(v.string()),
    emoji: v.optional(v.string()),
    hint: v.optional(v.string()),
    dates: v.optional(v.boolean()),
    sum: v.optional(v.boolean()),
    mode: v.optional(v.string()),
    hidden: v.optional(v.boolean()),
  },
  handler: async (ctx, { id, title, emoji, hint, dates, sum, mode, hidden }): Promise<Result<null, AppFailure>> => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    if (!(await ctx.db.get("types", id).unwrapOr(null))) return err({ code: "not_found", status: 404, message: "Тип заявки не найден" });
    if (hint !== undefined && hint.trim().length > LIMITS.hint) return err({ code: "bad_hint", message: `Пояснение до ${LIMITS.hint} символов` });
    if (mode !== undefined && !Object.hasOwn(MODES, mode)) return err({ code: "bad_mode", message: "Выберите порядок согласования" });
    const titleOfResult = (title !== undefined) ? titleOf(title) : null;
    if (titleOfResult && titleOfResult.isErr()) return err(titleOfResult.error);
    const emojiOfResult = (emoji !== undefined) ? emojiOf(emoji) : null;
    if (emojiOfResult && emojiOfResult.isErr()) return err(emojiOfResult.error);
    const patchResult = await ctx.db.patch("types", id, {
      ...(titleOfResult && { title: titleOfResult.value }),
      ...(emojiOfResult && { emoji: emojiOfResult.value }),
      ...(hint !== undefined && { hint: hint.trim() || null }),
      ...(dates !== undefined && { dates }),
      ...(sum !== undefined && { sum }),
      ...(mode !== undefined && { mode }),
      ...(hidden !== undefined && { hidden: hidden || null }),
    });
    if (patchResult.isErr()) return err(patchResult.error);
    return ok();
  },
});

/** Список приходит целиком и по порядку. Уже поданные заявки идут по прежнему маршруту: он записан в них самих. */
export const setApprovers = mutation({
  docs: "Назначает согласующих типовой заявки по порядку",
  callers: { ui: true },
  audiences: [managers],
  db: { read: ["types", "people"], write: ["approvers"] },
  args: { id: v.id("types"), userIds: v.array(v.string()) },
  handler: async (ctx, { id, userIds }): Promise<Result<null, AppFailure>> => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    if (!(await ctx.db.get("types", id).unwrapOr(null))) return err({ code: "not_found", status: 404, message: "Тип заявки не найден" });
    if (userIds.length > LIMITS.approvers) return err({ code: "too_many", message: `Согласующих не больше ${LIMITS.approvers}` });
    if (new Set(userIds).size !== userIds.length) return err({ code: "bad_approver", message: "Сотрудник согласует один раз" });
    for (const userId of userIds) {
      if (!(await isMember(ctx, userId))) return err({ code: "bad_approver", message: "Согласующим может быть только сотрудник" });
    }
    for (const row of await routeOf(ctx, id)) {
      const deleteResult = await ctx.db.delete("approvers", row._id);
      if (deleteResult.isErr()) return err(deleteResult.error);
    }
    for (const [order, userId] of userIds.entries()) {
      const insertResult = await ctx.db.insert("approvers", { type: id, userId, order });
      if (insertResult.isErr()) return err(insertResult.error);
    }
    return ok();
  },
});

export const remove = mutation({
  docs: "Удаляет типовую заявку вместе со списком согласующих. Поданные заявки остаются",
  callers: { ui: true },
  audiences: [managers],
  db: { write: ["types", "approvers"] },
  args: { id: v.id("types") },
  handler: async (ctx, { id }): Promise<Result<null, AppFailure>> => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    // Сначала строки, которые ссылаются на тип: иначе платформа откажет с ref_in_use
    for (const row of await routeOf(ctx, id)) {
      const deleteResult = await ctx.db.delete("approvers", row._id);
      if (deleteResult.isErr()) return err(deleteResult.error);
    }
    const deleteResult2 = await ctx.db.delete("types", id);
    if (deleteResult2.isErr()) return err(deleteResult2.error);
    return ok();
  },
});

export const seed = mutation({
  docs: "Добавляет готовые типы заявок, если своих ещё нет",
  callers: { ui: true },
  audiences: [managers],
  db: { write: ["types"] },
  args: {},
  handler: async (ctx): Promise<Result<null, AppFailure>> => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    if (await ctx.db.query("types").first().unwrapOr(null)) return ok();
    for (const type of STARTER) {
      const insertResult = await ctx.db.insert("types", { ...type, mode: "chain" });
      if (insertResult.isErr()) return err(insertResult.error);
    }
    return ok();
  },
});
