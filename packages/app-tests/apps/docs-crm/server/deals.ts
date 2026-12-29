import { err, ok, type Result, type AppFailure, audience, v, type Actor, type Id } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { mutation, query, type Ctx } from "../_generated/server";
import { isDate, today } from "../shared/dates";
import { FIRST_STAGE, LIMITS, OPEN_STAGES, STAGES, change } from "../shared/deals";
import { canEdit, employee, isLead } from "./lib/access";
import { membersOf } from "./people";

/** Остальные сотрудники, кому открыто приложение, видят все сделки и правят те, где они ответственные. */
export const leads = audience({ name: "Руководители продаж", docs: "Правят все сделки, назначают ответственных и включают утренние напоминания" });

/** Доска целиком: сделки в работе до тысячи на этап, выигранные и отказы по сто свежих. */
export const board = query({
  docs: "Сделки по этапам с именем ответственного",
  callers: { ui: true },
  db: { read: ["deals", "people"] },
  args: {},
  handler: async (ctx) => {
    const meResult = employee(ctx.actor);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    const open = await Promise.all(OPEN_STAGES.map((stage) => ctx.db.query("deals").withIndex("by_stage", (q) => q.eq("stage", stage)).order("desc").take(1000).unwrapOr([])));
    // Свежие победы первыми: из них экран считает сумму за месяц
    const won = await ctx.db.query("deals").withIndex("by_won").order("desc").take(100).unwrapOr([]);
    const lost = await ctx.db.query("deals").withIndex("by_stage", (q) => q.eq("stage", "lost")).order("desc").take(100).unwrapOr([]);
    const deals = [...open.flat(), ...won.filter((d) => d.stage === "won"), ...lost];
    const members = await membersOf(ctx, deals.map((d) => d.owner));
    return ok({
      lead: isLead(me),
      deals: deals.map((d) => ({ ...d, ownerName: members.get(d.owner)!.name, ownerPhoto: members.get(d.owner)!.src })),
    });
  },
});

/** Сделка с историей. Её видит каждый сотрудник отдела. */
export const get = query({
  docs: "Сделка с историей изменений",
  callers: { ui: true },
  db: { read: ["deals", "history", "people"] },
  args: { id: v.id("deals") },
  handler: async (ctx, { id }) => {
    const meResult = employee(ctx.actor);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    const deal = await ctx.db.get("deals", id).unwrapOr(null);
    if (!deal) return ok(null);
    const history = await ctx.db.query("history").withIndex("by_deal", (q) => q.eq("deal", id)).order("desc").take(100).unwrapOr([]);
    const owners = history.filter((h) => h.field === "owner").flatMap((h) => [h.from ?? "", h.to ?? ""]);
    const members = await membersOf(ctx, [deal.owner, ...history.map((h) => h.author), ...owners]);
    const name = (userId?: string) => (userId ? members.get(userId)?.name : undefined);
    return ok({
      ...deal,
      ownerName: members.get(deal.owner)!.name,
      ownerPhoto: members.get(deal.owner)!.src,
      lead: isLead(me),
      canEdit: canEdit(me, deal),
      history: history.map((h) => ({
        _id: h._id,
        at: h._creationTime,
        text: h.field === "owner" ? change(h.field, name(h.from), name(h.to)) : change(h.field, h.from, h.to),
        authorName: members.get(h.author)!.name,
        authorPhoto: members.get(h.author)!.src,
      })),
    });
  },
});

/** Сотрудники, кого руководитель может назначить ответственным: все, кто открывал приложение. */
export const team = query({
  docs: "Сотрудники, которых можно назначить ответственными",
  callers: { ui: true },
  audiences: [leads],
  db: { read: ["people"] },
  args: {},
  handler: async (ctx) => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    const people = await ctx.db.query("people").take(500).unwrapOr([]);
    return ok(people.map((p) => ({ id: p.userId, name: p.name, src: p.photo })).sort((a, b) => a.name.localeCompare(b.name, "ru")));
  },
});

/** Поля сделки из формы: общие для новой и для изменённой. */
const fields = {
  company: v.string(),
  contact: v.string(),
  email: v.optional(v.string()),
  phone: v.optional(v.string()),
  sum: v.number(),
  step: v.optional(v.string()),
  stepOn: v.optional(v.string()),
  notes: v.optional(v.string()),
};

type Fields = { company: string; contact: string; email?: string; phone?: string; sum: number; step?: string; stepOn?: string; notes?: string };

/** Проверенные поля. Пустое необязательное поле приходит пустой строкой. */
function checked(args: Fields) {
  const text = (value: string | undefined, max: number, error: string) => {
    const trimmed = value?.trim() ?? "";
    if (trimmed.length > max) return err({ code: "too_long", message: error });
    return ok(trimmed);
  };
  const companyResult = text(args.company, LIMITS.company, `Название компании до ${LIMITS.company} символов`);
  if (companyResult.isErr()) return err(companyResult.error);
  const company = companyResult.value;
  const contactResult = text(args.contact, LIMITS.contact, `Имя контакта до ${LIMITS.contact} символов`);
  if (contactResult.isErr()) return err(contactResult.error);
  const contact = contactResult.value;
  if (!company) return err({ code: "bad_company", message: "Напишите название компании" });
  if (!contact) return err({ code: "bad_contact", message: "Напишите, с кем говорим" });
  const emailResult = text(args.email, LIMITS.email, "Почта слишком длинная");
  if (emailResult.isErr()) return err(emailResult.error);
  const email = emailResult.value;
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return err({ code: "bad_email", message: "Проверьте почту" });
  if (!Number.isInteger(args.sum) || args.sum < 0 || args.sum > 1e10) return err({ code: "bad_sum", message: "Сумма в рублях, без копеек" });
  const stepOn = args.stepOn?.trim() ?? "";
  if (stepOn && !isDate(stepOn)) return err({ code: "bad_date", message: "Проверьте дату следующего шага" });
  const textResult = text(args.phone, LIMITS.phone, "Телефон слишком длинный");
  if (textResult.isErr()) return err(textResult.error);
  const textResult2 = text(args.step, LIMITS.step, `Следующий шаг до ${LIMITS.step} символов`);
  if (textResult2.isErr()) return err(textResult2.error);
  const textResult3 = text(args.notes, LIMITS.notes, `Заметки до ${LIMITS.notes} символов`);
  if (textResult3.isErr()) return err(textResult3.error);
  return ok({
    company,
    contact,
    email,
    phone: textResult.value,
    sum: args.sum,
    step: textResult2.value,
    stepOn,
    notes: textResult3.value,
  });
}

/** Ответственным назначают того, кто уже открывал приложение: его имя знает доска. */
async function checkOwner(ctx: Ctx<{ db: { read: ["people"] } }>, me: Actor, owner: string, was?: string) {
  if (owner === was || owner === me.id) return ok();
  if (!isLead(me)) return err({ code: "forbidden", status: 403, message: "Ответственного назначает руководитель продаж" });
  const known = await ctx.db.query("people").withIndex("by_user", (q) => q.eq("userId", owner)).first().unwrapOr(null);
  if (!known) return err({ code: "bad_owner", message: "Этот сотрудник ещё не открывал приложение" });
  return ok();
}

async function found(ctx: Ctx<{ db: { read: ["deals"] } }>, me: Actor, id: Id<"deals">) {
  const deal = await ctx.db.get("deals", id).unwrapOr(null);
  if (!deal) return err({ code: "not_found", status: 404, message: "Сделку уже удалили" });
  if (!canEdit(me, deal)) return err({ code: "forbidden", status: 403, message: "Сделку правит её ответственный или руководитель продаж" });
  return ok(deal);
}

export const create = mutation({
  docs: "Новая сделка в этапе «Новые». Ответственный автор, руководитель продаж может назначить другого",
  callers: { ui: true },
  db: { read: ["people"], write: ["deals", "history"] },
  args: { ...fields, owner: v.optional(v.string()) },
  handler: async (ctx, { owner, ...args }): Promise<Result<Id<"deals">, AppFailure>> => {
    const meResult = employee(ctx.actor);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    const checkedResult = checked(args);
    if (checkedResult.isErr()) return err(checkedResult.error);
    const { email, phone, step, stepOn, notes, ...deal } = checkedResult.value;
    const checkOwnerResult = await checkOwner(ctx, me, owner || me.id);
    if (checkOwnerResult.isErr()) return err(checkOwnerResult.error);
    const idResult = await ctx.db.insert("deals", {
      ...deal,
      // пустые поля в базу не пишем
      ...(email && { email }),
      ...(phone && { phone }),
      ...(step && { step }),
      ...(stepOn && { stepOn }),
      ...(notes && { notes }),
      stage: FIRST_STAGE,
      owner: owner || me.id,
      comments: 0,
    });
    if (idResult.isErr()) return err(idResult.error);
    const id = idResult.value;
    const insertResult = await ctx.db.insert("history", { deal: id, author: me.id, field: "created" });
    if (insertResult.isErr()) return err(insertResult.error);
    return ok(id);
  },
});

export const update = mutation({
  docs: "Изменяет сделку: ответственный свою, руководитель продаж любую. Сумму и ответственного пишет в историю",
  callers: { ui: true },
  db: { read: ["people"], write: ["deals", "history"] },
  args: { id: v.id("deals"), owner: v.string(), ...fields },
  handler: async (ctx, { id, owner, ...args }): Promise<Result<null, AppFailure>> => {
    const meResult = employee(ctx.actor);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    const dealResult = await found(ctx, me, id);
    if (dealResult.isErr()) return err(dealResult.error);
    const deal = dealResult.value;
    const changedResult = checked(args);
    if (changedResult.isErr()) return err(changedResult.error);
    const changed = changedResult.value;
    const checkOwnerResult = await checkOwner(ctx, me, owner, deal.owner);
    if (checkOwnerResult.isErr()) return err(checkOwnerResult.error);
    // пустое поле убирает значение: очищает только null
    const patchResult = await ctx.db.patch("deals", id, {
      ...changed,
      email: changed.email || null,
      phone: changed.phone || null,
      step: changed.step || null,
      stepOn: changed.stepOn || null,
      notes: changed.notes || null,
      owner,
    });
    if (patchResult.isErr()) return err(patchResult.error);
    if (changed.sum !== deal.sum) {
      const insertResult = await ctx.db.insert("history", { deal: id, author: me.id, field: "sum", from: String(deal.sum), to: String(changed.sum) });
      if (insertResult.isErr()) return err(insertResult.error);
    }
    if (owner !== deal.owner) {
      const insertResult2 = await ctx.db.insert("history", { deal: id, author: me.id, field: "owner", from: deal.owner, to: owner });
      if (insertResult2.isErr()) return err(insertResult2.error);
    }
    return ok();
  },
});

/** Перенос в другой этап с доски или из панели. Отказ без причины не проходит. */
export const move = mutation({
  docs: "Переносит сделку в другой этап и пишет это в историю. Для отказа нужна причина",
  callers: { ui: true },
  db: { write: ["deals", "history"] },
  args: { id: v.id("deals"), stage: v.string(), reason: v.optional(v.string()) },
  handler: async (ctx, { id, stage, reason }): Promise<Result<null, AppFailure>> => {
    const meResult = employee(ctx.actor);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    if (!Object.hasOwn(STAGES, stage)) return err({ code: "bad_stage", message: "Такого этапа нет" });
    const dealResult = await found(ctx, me, id);
    if (dealResult.isErr()) return err(dealResult.error);
    const deal = dealResult.value;
    if (deal.stage === stage) return ok();
    const why = reason?.trim() ?? "";
    if (stage === "lost" && !why) return err({ code: "bad_reason", message: "Напишите причину отказа" });
    if (why.length > LIMITS.reason) return err({ code: "bad_reason", message: `Причина до ${LIMITS.reason} символов` });
    const patchResult = await ctx.db.patch("deals", id, {
      stage,
      reason: stage === "lost" ? why : null,
      wonOn: stage === "won" ? today() : null,
    });
    if (patchResult.isErr()) return err(patchResult.error);
    const insertResult = await ctx.db.insert("history", { deal: id, author: me.id, field: "stage", from: deal.stage, to: stage });
    if (insertResult.isErr()) return err(insertResult.error);
    return ok();
  },
});

export const remove = mutation({
  docs: "Удаляет сделку с комментариями и историей: ответственный свою, руководитель продаж любую",
  callers: { ui: true },
  db: { write: ["deals", "comments", "history"] },
  args: { id: v.id("deals") },
  handler: async (ctx, { id }): Promise<Result<null, AppFailure>> => {
    const meResult = employee(ctx.actor);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    const deal = await ctx.db.get("deals", id).unwrapOr(null);
    if (!deal) return ok();
    if (!canEdit(me, deal)) return err({ code: "forbidden", status: 403, message: "Сделку удаляет её ответственный или руководитель продаж" });
    // сначала то, что ссылается на сделку, иначе её не удалить
    for (const c of await ctx.db.query("comments").withIndex("by_deal", (q) => q.eq("deal", id)).collect().unwrapOr([])) {
      const deleteResult = await ctx.db.delete("comments", c._id);
      if (deleteResult.isErr()) return err(deleteResult.error);
    }
    for (const h of await ctx.db.query("history").withIndex("by_deal", (q) => q.eq("deal", id)).collect().unwrapOr([])) {
      const deleteResult2 = await ctx.db.delete("history", h._id);
      if (deleteResult2.isErr()) return err(deleteResult2.error);
    }
    const deleteResult3 = await ctx.db.delete("deals", id);
    if (deleteResult3.isErr()) return err(deleteResult3.error);
    return ok();
  },
});
