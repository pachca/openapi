import { AppError, audience, v, type Actor, type Id } from "@pachca/app-sdk/server";
import { mutation, query, type Ctx } from "../_generated/server";
import { isDate, today } from "../shared/dates";
import { FIRST_STAGE, LIMITS, OPEN_STAGES, STAGES, change } from "../shared/deals";
import { canEdit, employee, isLead } from "./lib/access";
import { keepDigest } from "./digest";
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
    const me = employee(ctx.actor);
    const open = await Promise.all(OPEN_STAGES.map((stage) => ctx.db.query("deals").withIndex("by_stage", (q) => q.eq("stage", stage)).order("desc").take(1000)));
    // Свежие победы первыми: из них экран считает сумму за месяц
    const won = await ctx.db.query("deals").withIndex("by_won").order("desc").take(100);
    const lost = await ctx.db.query("deals").withIndex("by_stage", (q) => q.eq("stage", "lost")).order("desc").take(100);
    const deals = [...open.flat(), ...won.filter((d) => d.stage === "won"), ...lost];
    const members = await membersOf(ctx, deals.map((d) => d.owner));
    return {
      lead: isLead(me),
      deals: deals.map((d) => ({ ...d, ownerName: members.get(d.owner)!.name, ownerPhoto: members.get(d.owner)!.src })),
    };
  },
});

/** Сделка с историей. Её видит каждый сотрудник отдела. */
export const get = query({
  docs: "Сделка с историей изменений",
  callers: { ui: true },
  db: { read: ["deals", "history", "people"] },
  args: { id: v.id("deals") },
  handler: async (ctx, { id }) => {
    const me = employee(ctx.actor);
    const deal = await ctx.db.get("deals", id);
    if (!deal) return null;
    const history = await ctx.db.query("history").withIndex("by_deal", (q) => q.eq("deal", id)).order("desc").take(100);
    const owners = history.filter((h) => h.field === "owner").flatMap((h) => [h.from ?? "", h.to ?? ""]);
    const members = await membersOf(ctx, [deal.owner, ...history.map((h) => h.author), ...owners]);
    const name = (userId?: string) => (userId ? members.get(userId)?.name : undefined);
    return {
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
    };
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
    employee(ctx.actor);
    const people = await ctx.db.query("people").take(500);
    return people.map((p) => ({ id: p.userId, name: p.name, src: p.photo })).sort((a, b) => a.name.localeCompare(b.name, "ru"));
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
    if (trimmed.length > max) throw new AppError(error, { code: "too_long" });
    return trimmed;
  };
  const company = text(args.company, LIMITS.company, `Название компании до ${LIMITS.company} символов`);
  const contact = text(args.contact, LIMITS.contact, `Имя контакта до ${LIMITS.contact} символов`);
  if (!company) throw new AppError("Напишите название компании", { code: "bad_company" });
  if (!contact) throw new AppError("Напишите, с кем говорим", { code: "bad_contact" });
  const email = text(args.email, LIMITS.email, "Почта слишком длинная");
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new AppError("Проверьте почту", { code: "bad_email" });
  if (!Number.isInteger(args.sum) || args.sum < 0 || args.sum > 1e10) throw new AppError("Сумма в рублях, без копеек", { code: "bad_sum" });
  const stepOn = args.stepOn?.trim() ?? "";
  if (stepOn && !isDate(stepOn)) throw new AppError("Проверьте дату следующего шага", { code: "bad_date" });
  return {
    company,
    contact,
    email,
    phone: text(args.phone, LIMITS.phone, "Телефон слишком длинный"),
    sum: args.sum,
    step: text(args.step, LIMITS.step, `Следующий шаг до ${LIMITS.step} символов`),
    stepOn,
    notes: text(args.notes, LIMITS.notes, `Заметки до ${LIMITS.notes} символов`),
  };
}

/** Ответственным назначают того, кто уже открывал приложение: его имя знает доска. */
async function checkOwner(ctx: Ctx<{ db: { read: ["people"] } }>, me: Actor, owner: string, was?: string) {
  if (owner === was || owner === me.id) return;
  if (!isLead(me)) throw new AppError("Ответственного назначает руководитель продаж", { code: "forbidden", status: 403 });
  const known = await ctx.db.query("people").withIndex("by_user", (q) => q.eq("userId", owner)).first();
  if (!known) throw new AppError("Этот сотрудник ещё не открывал приложение", { code: "bad_owner" });
}

async function found(ctx: Ctx<{ db: { read: ["deals"] } }>, me: Actor, id: Id<"deals">) {
  const deal = await ctx.db.get("deals", id);
  if (!deal) throw new AppError("Сделку уже удалили", { code: "not_found", status: 404 });
  if (!canEdit(me, deal)) throw new AppError("Сделку правит её ответственный или руководитель продаж", { code: "forbidden", status: 403 });
  return deal;
}

export const create = mutation({
  docs: "Новая сделка в этапе «Новые». Ответственный автор, руководитель продаж может назначить другого. Первая сделка запускает утренние напоминания",
  callers: { ui: true },
  db: { read: ["people", "_scheduled"], write: ["deals", "history", "digests"] },
  scheduler: { bot: ["digest.tick"] },
  args: { ...fields, owner: v.optional(v.string()) },
  handler: async (ctx, { owner, ...args }): Promise<Id<"deals">> => {
    const me = employee(ctx.actor);
    const { email, phone, step, stepOn, notes, ...deal } = checked(args);
    await checkOwner(ctx, me, owner || me.id);
    const id = await ctx.db.insert("deals", {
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
    await ctx.db.insert("history", { deal: id, author: me.id, field: "created" });
    await keepDigest(ctx);
    return id;
  },
});

export const update = mutation({
  docs: "Изменяет сделку: ответственный свою, руководитель продаж любую. Сумму и ответственного пишет в историю",
  callers: { ui: true },
  db: { read: ["people"], write: ["deals", "history"] },
  args: { id: v.id("deals"), owner: v.string(), ...fields },
  handler: async (ctx, { id, owner, ...args }): Promise<void> => {
    const me = employee(ctx.actor);
    const deal = await found(ctx, me, id);
    const changed = checked(args);
    await checkOwner(ctx, me, owner, deal.owner);
    // пустое поле убирает значение: очищает только null
    await ctx.db.patch("deals", id, {
      ...changed,
      email: changed.email || null,
      phone: changed.phone || null,
      step: changed.step || null,
      stepOn: changed.stepOn || null,
      notes: changed.notes || null,
      owner,
    });
    if (changed.sum !== deal.sum) await ctx.db.insert("history", { deal: id, author: me.id, field: "sum", from: String(deal.sum), to: String(changed.sum) });
    if (owner !== deal.owner) await ctx.db.insert("history", { deal: id, author: me.id, field: "owner", from: deal.owner, to: owner });
  },
});

/** Перенос в другой этап с доски или из панели. Отказ без причины не проходит. */
export const move = mutation({
  docs: "Переносит сделку в другой этап и пишет это в историю. Для отказа нужна причина",
  callers: { ui: true },
  db: { write: ["deals", "history"] },
  args: { id: v.id("deals"), stage: v.string(), reason: v.optional(v.string()) },
  handler: async (ctx, { id, stage, reason }): Promise<void> => {
    const me = employee(ctx.actor);
    if (!Object.hasOwn(STAGES, stage)) throw new AppError("Такого этапа нет", { code: "bad_stage" });
    const deal = await found(ctx, me, id);
    if (deal.stage === stage) return;
    const why = reason?.trim() ?? "";
    if (stage === "lost" && !why) throw new AppError("Напишите причину отказа", { code: "bad_reason" });
    if (why.length > LIMITS.reason) throw new AppError(`Причина до ${LIMITS.reason} символов`, { code: "bad_reason" });
    await ctx.db.patch("deals", id, {
      stage,
      reason: stage === "lost" ? why : null,
      wonOn: stage === "won" ? today() : null,
    });
    await ctx.db.insert("history", { deal: id, author: me.id, field: "stage", from: deal.stage, to: stage });
  },
});

export const remove = mutation({
  docs: "Удаляет сделку с комментариями и историей: ответственный свою, руководитель продаж любую",
  callers: { ui: true },
  db: { write: ["deals", "comments", "history"] },
  args: { id: v.id("deals") },
  handler: async (ctx, { id }): Promise<void> => {
    const me = employee(ctx.actor);
    const deal = await ctx.db.get("deals", id);
    if (!deal) return;
    if (!canEdit(me, deal)) throw new AppError("Сделку удаляет её ответственный или руководитель продаж", { code: "forbidden", status: 403 });
    // сначала то, что ссылается на сделку, иначе её не удалить
    for (const c of await ctx.db.query("comments").withIndex("by_deal", (q) => q.eq("deal", id)).collect()) await ctx.db.delete("comments", c._id);
    for (const h of await ctx.db.query("history").withIndex("by_deal", (q) => q.eq("deal", id)).collect()) await ctx.db.delete("history", h._id);
    await ctx.db.delete("deals", id);
  },
});
