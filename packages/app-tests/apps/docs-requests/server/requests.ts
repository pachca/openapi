import { AppError, v, type Id, type MutationCtx, type QueryCtx } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { internalMutation, internalQuery, mutation, query } from "../_generated/server";
import type schema from "../schema";
import { addDays, at, isDate, today } from "../shared/dates";
import { KINDS } from "../shared/kinds";
import { admin, employee } from "./lib/access";

export const mine = query({
  args: {},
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
const isApprover = async (ctx: Pick<QueryCtx<typeof schema>, "db">, userId: string): Promise<boolean> =>
  (await ctx.db.query("approvers").withIndex("by_user", (q) => q.eq("userId", userId)).first()) !== null;

export const inbox = query({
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
  args: { kind: v.string(), startsOn: v.string(), endsOn: v.string(), approver: v.string(), comment: v.optional(v.string()) },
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

/** Решение по заявке. Один путь для кнопки под сообщением и для окна приложения. */
async function settle(ctx: MutationCtx<typeof schema>, id: Id<"requests">, userId: string, approve: boolean): Promise<Outcome> {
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
  args: { id: v.id("requests"), approve: v.boolean() },
  handler: async (ctx, args): Promise<void> => {
    const { id: userId } = employee(ctx.actor);
    const outcome = await settle(ctx, args.id, userId, args.approve);
    if (outcome === "foreign") throw new AppError("Заявка не найдена", { code: "not_found", status: 404 });
    if (outcome === "closed") throw new AppError("По заявке уже есть решение", { code: "closed", status: 409 });
  },
});

export const decideByButton = internalMutation({
  args: { id: v.id("requests"), userId: v.string(), approve: v.boolean() },
  handler: (ctx, args): Promise<Outcome> => settle(ctx, args.id, args.userId, args.approve),
});

export const cancel = mutation({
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
  args: {},
  handler: async (ctx) => {
    admin(ctx.actor);
    return ctx.db.query("requests").withIndex("by_status", (q) => q.eq("status", "new")).take(200);
  },
});

/** Согласующего убрали или он в отпуске: заявку решит другой, бот напишет ему заново. */
export const reassign = mutation({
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
  args: { id: v.id("requests") },
  handler: (ctx, args) => ctx.db.get("requests", args.id),
});

export const sent = internalMutation({
  args: { id: v.id("requests"), approver: v.string(), messageId: v.number(), authorName: v.string() },
  handler: async (ctx, args) => {
    const request = await ctx.db.get("requests", args.id);
    if (request?.approver !== args.approver) return; // пока бот писал, согласующего сменили
    await ctx.db.patch("requests", args.id, { messageId: args.messageId, authorName: args.authorName, undelivered: null });
  },
});

export const markUndelivered = internalMutation({
  args: { id: v.id("requests") },
  handler: async (ctx, args) => {
    await ctx.db.patch("requests", args.id, { undelivered: true });
  },
});
