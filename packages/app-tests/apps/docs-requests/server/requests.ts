import { AppError, doc, v, type Id } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { internalMutation, internalQuery, mutation, query, type Ctx } from "../_generated/server";
import { addDays, at, isDate, today } from "../shared/dates";
import { KINDS } from "../shared/kinds";
import { admin, employee } from "./lib/access";
import schema from "../schema";

export const mine = query({
  docs: "Заявки сотрудника, новые сверху, до 100",
  callers: { iframe: true, api: true },
  db: { read: ["requests"] },
  args: {},
  returns: v.array(doc(schema, "requests")),
  handler: async (ctx) => {
    const { id } = employee(ctx.actor);
    return ctx.db
      .query("requests")
      .withIndex("by_author", (q) => q.eq("author", id))
      .order("desc")
      .take(100);
  },
});

/** Убрали из согласующих, значит, присланные раньше заявки он тоже не видит и не решает. */
const isApprover = async (ctx: Ctx<{ db: { read: ["approvers"] } }>, userId: string): Promise<boolean> =>
  (await ctx.db.query("approvers").withIndex("by_user", (q) => q.eq("userId", userId)).first()) !== null;

export const inbox = query({
  docs: "Заявки, которые ждут решения согласующего",
  callers: { iframe: true },
  db: { read: ["approvers", "requests"] },
  args: {},
  handler: async (ctx) => {
    const { id } = employee(ctx.actor);
    if (!(await isApprover(ctx, id))) return [];
    return ctx.db
      .query("requests")
      .withIndex("by_approver", (q) => q.eq("approver", id).eq("status", "new"))
      .take(100);
  },
});

export const create = mutation({
  docs: "Создаёт заявку и ставит сообщение согласующему",
  callers: { iframe: true, api: true },
  db: { read: ["approvers"], write: ["requests"] },
  calls: ["notify.ask"],
  args: { kind: v.string(), startsOn: v.string(), endsOn: v.string(), approver: v.string(), comment: v.optional(v.string()) },
  returns: v.id("requests"),
  handler: async (ctx, args): Promise<Id<"requests">> => {
    const { id: author } = employee(ctx.actor);
    if (!Object.hasOwn(KINDS, args.kind)) throw new AppError("Выберите тип заявки", { code: "bad_kind" });
    if (!isDate(args.startsOn) || !isDate(args.endsOn)) throw new AppError("Укажите даты", { code: "bad_dates" });
    if (args.startsOn < today()) throw new AppError("Дата начала уже прошла", { code: "bad_dates" });
    if (args.endsOn < args.startsOn) throw new AppError("Дата окончания раньше даты начала", { code: "bad_dates" });
    if (args.startsOn > addDays(today(), 365)) throw new AppError("Заявку подают не раньше чем за год", { code: "bad_dates" });
    if ((args.comment ?? "").length > 500) throw new AppError("Комментарий до 500 символов", { code: "bad_comment" });
    if (args.approver === author) throw new AppError("Себе заявку отправить нельзя", { code: "bad_approver" });
    if (!(await isApprover(ctx, args.approver))) throw new AppError("Выберите согласующего из списка", { code: "bad_approver" });

    const id = await ctx.db.insert("requests", {
      author,
      approver: args.approver,
      kind: args.kind,
      startsOn: args.startsOn,
      endsOn: args.endsOn,
      comment: args.comment?.trim() || undefined,
      status: "new",
    });
    await ctx.scheduler.runAfter(0, internal.notify.ask, { id });
    return id;
  },
});

type Outcome = "done" | "foreign" | "closed";

type SettleCtx = Ctx<{ db: { read: ["approvers"]; write: ["requests"] }; calls: ["notify.remind", "notify.changed"] }>;

/** Решение по заявке. Один путь для кнопки под сообщением и для окна приложения. */
async function settle(ctx: SettleCtx, id: Id<"requests">, userId: string, approve: boolean): Promise<Outcome> {
  const request = await ctx.db.get("requests", id);
  if (!request || request.approver !== userId || !(await isApprover(ctx, userId))) return "foreign";
  if (request.status !== "new") return "closed";
  const eve = at(addDays(request.startsOn, -1), 9);
  if (approve && eve > Date.now()) {
    const reminder = await ctx.scheduler.runAt(eve, internal.notify.remind, { id });
    await ctx.db.patch("requests", id, { status: "approved", reminder });
  } else {
    await ctx.db.patch("requests", id, { status: approve ? "approved" : "rejected" });
  }
  await ctx.scheduler.runAfter(0, internal.notify.changed, { id });
  return "done";
}

export const decide = mutation({
  docs: "Согласует или отклоняет заявку из окна приложения",
  callers: { iframe: true },
  db: { read: ["approvers"], write: ["requests"] },
  calls: ["notify.remind", "notify.changed"],
  args: { id: v.id("requests"), approve: v.boolean() },
  handler: async (ctx, args): Promise<void> => {
    const { id: userId } = employee(ctx.actor);
    const outcome = await settle(ctx, args.id, userId, args.approve);
    if (outcome === "foreign") throw new AppError("Заявка не найдена", { code: "not_found", status: 404 });
    if (outcome === "closed") throw new AppError("По заявке уже есть решение", { code: "closed", status: 409 });
  },
});

export const decideByButton = internalMutation({
  docs: "Решение по заявке кнопкой под сообщением бота",
  db: { read: ["approvers"], write: ["requests"] },
  calls: ["notify.remind", "notify.changed"],
  args: { id: v.id("requests"), userId: v.string(), approve: v.boolean() },
  handler: (ctx, args): Promise<Outcome> => settle(ctx, args.id, args.userId, args.approve),
});

export const cancel = mutation({
  docs: "Отзывает свою заявку и снимает напоминание",
  callers: { iframe: true },
  db: { write: ["requests"] },
  calls: ["notify.changed"],
  args: { id: v.id("requests") },
  handler: async (ctx, args): Promise<void> => {
    const { id: userId } = employee(ctx.actor);
    const request = await ctx.db.get("requests", args.id);
    if (!request || request.author !== userId) throw new AppError("Заявка не найдена", { code: "not_found", status: 404 });
    if (request.status !== "new" && request.status !== "approved") return;
    if (request.reminder) await ctx.scheduler.cancel(request.reminder);
    await ctx.db.patch("requests", args.id, { status: "canceled", reminder: null });
    await ctx.scheduler.runAfter(0, internal.notify.changed, { id: args.id });
  },
});

/** Заявки, которые ждут решения. Администратор видит все: по ним он меняет согласующего. */
export const waiting = query({
  docs: "Все заявки, которые ждут решения, до 200",
  callers: { iframe: true },
  db: { read: ["requests"] },
  args: {},
  handler: async (ctx) => {
    admin(ctx.actor);
    return ctx.db.query("requests").withIndex("by_status", (q) => q.eq("status", "new")).take(200);
  },
});

/** Согласующего убрали или он в отпуске: заявку решит другой, бот напишет ему заново. */
export const reassign = mutation({
  docs: "Передаёт заявку другому согласующему и пишет ему заново",
  callers: { iframe: true },
  db: { read: ["approvers"], write: ["requests"] },
  calls: ["notify.ask"],
  args: { id: v.id("requests"), approver: v.string() },
  handler: async (ctx, args): Promise<void> => {
    admin(ctx.actor);
    const request = await ctx.db.get("requests", args.id);
    if (!request) throw new AppError("Заявка не найдена", { code: "not_found", status: 404 });
    if (request.status !== "new") throw new AppError("Заявка решения не ждёт", { code: "closed", status: 409 });
    if (request.approver === args.approver) return;
    if (request.author === args.approver) throw new AppError("Себе заявку не согласуют", { code: "bad_approver" });
    if (!(await isApprover(ctx, args.approver))) throw new AppError("Выберите согласующего из списка", { code: "bad_approver" });
    await ctx.db.patch("requests", args.id, { approver: args.approver, messageId: null, undelivered: null });
    await ctx.scheduler.runAfter(0, internal.notify.ask, { id: args.id });
  },
});

/** Бот не смог написать согласующему: заявитель отправляет заявку ещё раз. */
export const resend = mutation({
  docs: "Отправляет недоставленную заявку согласующему ещё раз",
  callers: { iframe: true },
  db: { write: ["requests"] },
  calls: ["notify.ask"],
  args: { id: v.id("requests") },
  handler: async (ctx, args): Promise<void> => {
    const { id: userId } = employee(ctx.actor);
    const request = await ctx.db.get("requests", args.id);
    if (!request || request.author !== userId) throw new AppError("Заявка не найдена", { code: "not_found", status: 404 });
    if (request.status !== "new" || !request.undelivered) return;
    await ctx.db.patch("requests", args.id, { undelivered: null });
    await ctx.scheduler.runAfter(0, internal.notify.ask, { id: args.id });
  },
});

export const byId = internalQuery({
  docs: "Заявка по id",
  db: { read: ["requests"] },
  args: { id: v.id("requests") },
  handler: (ctx, args) => ctx.db.get("requests", args.id),
});

export const sent = internalMutation({
  docs: "Запоминает сообщение согласующему, если согласующего не сменили",
  db: { write: ["requests"] },
  args: { id: v.id("requests"), approver: v.string(), messageId: v.number(), authorName: v.string() },
  handler: async (ctx, args) => {
    const request = await ctx.db.get("requests", args.id);
    if (request?.approver !== args.approver) return; // пока бот писал, согласующего сменили
    await ctx.db.patch("requests", args.id, { messageId: args.messageId, authorName: args.authorName, undelivered: null });
  },
});

export const markUndelivered = internalMutation({
  docs: "Отмечает, что сообщение согласующему не доставлено",
  db: { write: ["requests"] },
  args: { id: v.id("requests") },
  handler: async (ctx, args) => {
    await ctx.db.patch("requests", args.id, { undelivered: true });
  },
});
