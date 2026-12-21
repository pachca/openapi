import { AppError, v, type Id } from "@pachca/app-sdk/server";
import { mutation, query, type Ctx } from "../_generated/server";
import { EMOJIS, LIMITS, MODES, STARTER } from "../shared/requests";
import { employee, manager } from "./lib/access";
import { managers } from "./audiences";
import { isMember, membersOf } from "./people";

/** Согласующие типа по порядку. */
export const routeOf = (ctx: Ctx<{ db: { read: ["approvers"] } }>, type: Id<"types">) =>
  ctx.db.query("approvers").withIndex("by_type", (q) => q.eq("type", type)).take(LIMITS.approvers);

export const list = query({
  docs: "Типовые заявки и кто их согласует. Сотруднику только те, что можно подать, тем, кто ведёт заявки, в настройках все",
  callers: { ui: true },
  db: { read: ["types", "approvers", "people"] },
  args: { manage: v.optional(v.boolean()) },
  handler: async (ctx, { manage }) => {
    const me = manage ? manager(ctx.actor) : employee(ctx.actor);
    const rows = [];
    for (const type of await ctx.db.query("types").take(LIMITS.types)) {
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
    return rows;
  },
});

const titleOf = (title: string): string => {
  const clean = title.trim();
  if (!clean || clean.length > LIMITS.title) throw new AppError(`Название от 1 до ${LIMITS.title} символов`, { code: "bad_title" });
  return clean;
};

const emojiOf = (emoji: string): string => {
  if (!EMOJIS.includes(emoji)) throw new AppError("Выберите значок из списка", { code: "bad_emoji" });
  return emoji;
};

/** Новый тип сотрудники не видят, пока у него нет согласующих: их назначают на экране типа. */
export const create = mutation({
  docs: "Создаёт типовую заявку без согласующих",
  callers: { ui: true },
  audiences: [managers],
  db: { write: ["types"] },
  args: { title: v.string(), emoji: v.string() },
  returns: v.id("types"),
  handler: async (ctx, args): Promise<Id<"types">> => {
    employee(ctx.actor);
    if ((await ctx.db.query("types").take(LIMITS.types)).length >= LIMITS.types) {
      throw new AppError(`Типов заявок не больше ${LIMITS.types}`, { code: "too_many" });
    }
    return ctx.db.insert("types", { title: titleOf(args.title), emoji: emojiOf(args.emoji), dates: false, sum: false, mode: "chain" });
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
  handler: async (ctx, { id, title, emoji, hint, dates, sum, mode, hidden }): Promise<void> => {
    employee(ctx.actor);
    if (!(await ctx.db.get("types", id))) throw new AppError("Тип заявки не найден", { code: "not_found", status: 404 });
    if (hint !== undefined && hint.trim().length > LIMITS.hint) throw new AppError(`Пояснение до ${LIMITS.hint} символов`, { code: "bad_hint" });
    if (mode !== undefined && !Object.hasOwn(MODES, mode)) throw new AppError("Выберите порядок согласования", { code: "bad_mode" });
    await ctx.db.patch("types", id, {
      ...(title !== undefined && { title: titleOf(title) }),
      ...(emoji !== undefined && { emoji: emojiOf(emoji) }),
      ...(hint !== undefined && { hint: hint.trim() || null }),
      ...(dates !== undefined && { dates }),
      ...(sum !== undefined && { sum }),
      ...(mode !== undefined && { mode }),
      ...(hidden !== undefined && { hidden: hidden || null }),
    });
  },
});

/** Список приходит целиком и по порядку. Уже поданные заявки идут по прежнему маршруту: он записан в них самих. */
export const setApprovers = mutation({
  docs: "Назначает согласующих типовой заявки по порядку",
  callers: { ui: true },
  audiences: [managers],
  db: { read: ["types", "people"], write: ["approvers"] },
  args: { id: v.id("types"), userIds: v.array(v.string()) },
  handler: async (ctx, { id, userIds }): Promise<void> => {
    employee(ctx.actor);
    if (!(await ctx.db.get("types", id))) throw new AppError("Тип заявки не найден", { code: "not_found", status: 404 });
    if (userIds.length > LIMITS.approvers) throw new AppError(`Согласующих не больше ${LIMITS.approvers}`, { code: "too_many" });
    if (new Set(userIds).size !== userIds.length) throw new AppError("Сотрудник согласует один раз", { code: "bad_approver" });
    for (const userId of userIds) {
      if (!(await isMember(ctx, userId))) throw new AppError("Согласующим может быть только сотрудник", { code: "bad_approver" });
    }
    for (const row of await routeOf(ctx, id)) await ctx.db.delete("approvers", row._id);
    for (const [order, userId] of userIds.entries()) await ctx.db.insert("approvers", { type: id, userId, order });
  },
});

export const remove = mutation({
  docs: "Удаляет типовую заявку вместе со списком согласующих. Поданные заявки остаются",
  callers: { ui: true },
  audiences: [managers],
  db: { write: ["types", "approvers"] },
  args: { id: v.id("types") },
  handler: async (ctx, { id }): Promise<void> => {
    employee(ctx.actor);
    // Сначала строки, которые ссылаются на тип: иначе платформа откажет с ref_in_use
    for (const row of await routeOf(ctx, id)) await ctx.db.delete("approvers", row._id);
    await ctx.db.delete("types", id);
  },
});

export const seed = mutation({
  docs: "Добавляет готовые типы заявок, если своих ещё нет",
  callers: { ui: true },
  audiences: [managers],
  db: { write: ["types"] },
  args: {},
  handler: async (ctx): Promise<void> => {
    employee(ctx.actor);
    if (await ctx.db.query("types").first()) return;
    for (const type of STARTER) await ctx.db.insert("types", { ...type, mode: "chain" });
  },
});
