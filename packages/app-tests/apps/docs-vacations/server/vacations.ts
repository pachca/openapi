import { err, ok, type Result, type AppFailure, doc, v, type Id } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { mutation, query, type Ctx } from "../_generated/server";
import { endOf, monthsIn, MOSCOW, needsStatus, startOf } from "../shared/calendar";
import { daysIn, isDate, overlap } from "../shared/dates";
import { isKind, type Kind } from "../shared/kinds";
import { employee, isAdmin } from "./lib/access";
import { membersOf } from "./people";
import { rulesOf } from "./settings";
import { plan } from "./statuses";
import { tagsOf } from "./tags";
import schema from "../schema";

/** Отпуска, которые задевают месяц. Их видят все сотрудники, ждущие согласования тоже, отклонённые нет. */
export const inRange = query({
  docs: "Отпуска, дей-оффы и больничные всех сотрудников, которые задевают дни с `from` по `to`, с именами и фото. Отпуск, который ждёт согласования, отмечен `state: pending`",
  callers: { ui: true, api: true },
  db: { read: ["months", "vacations", "people", "tags"] },
  args: {
    from: v.string().describe("Первый день, ГГГГ-ММ-ДД"),
    to: v.string().describe("Последний день, ГГГГ-ММ-ДД"),
  },
  returns: v.array(v.object({ ...doc(schema, "vacations").fields, ownerName: v.string(), ownerPhoto: v.optional(v.string()), ownerTags: v.array(v.string()) })),
  handler: async (ctx, { from, to }) => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    if (!isDate(from) || !isDate(to) || from > to || daysIn(from, to) > 42) return err({ code: "bad_period", message: "Такого периода нет" });
    // Отпуск лежит в строке каждого своего месяца: берут месяцы периода и убирают повторы
    const rows = await Promise.all(monthsIn(from, to).map((month) => ctx.db.query("months").withIndex("by_month", (q) => q.eq("month", month)).take(500).unwrapOr([])));
    const ids = [...new Set(rows.flat().map((row) => row.vacation))];
    const found = await Promise.all(ids.map((id) => ctx.db.get("vacations", id).unwrapOr(null)));
    const vacations = found.filter((x) => x !== null).filter((x) => x.state !== "rejected" && overlap(x, { from, to }));
    const owners = vacations.map((x) => x.owner);
    const [members, tags] = await Promise.all([membersOf(ctx, owners), tagsOf(ctx, owners)]);
    return ok(vacations.map((x) => ({ ...x, ownerName: members.get(x.owner)!.name, ownerPhoto: members.get(x.owner)!.src, ownerTags: tags.get(x.owner) ?? [] })));
  },
});

export const ofPerson = query({
  docs: "Все отсутствия одного сотрудника, прошедшие тоже: для его карточки. Отклонённые отпуска видит только он сам",
  callers: { ui: true },
  db: { read: ["months", "vacations"] },
  args: { owner: v.string() },
  returns: v.array(v.object(doc(schema, "vacations").fields)),
  handler: async (ctx, { owner }) => {
    const meResult = employee(ctx.actor);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    // С конца: если строк наберётся слишком много, пропадут самые старые
    const rows = await ctx.db.query("months").withIndex("by_owner", (q) => q.eq("owner", owner)).order("desc").take(500).unwrapOr([]);
    const found = await Promise.all([...new Set(rows.map((row) => row.vacation))].map((id) => ctx.db.get("vacations", id).unwrapOr(null)));
    return ok(found
      .filter((x) => x !== null)
      .filter((x) => x.state !== "rejected" || owner === me.id)
      .sort((a, b) => a.from.localeCompare(b.from)));
  },
});

export const get = query({
  docs: "Одна запись с именами сотрудника и согласующего. Отклонённый отпуск видят только его автор, согласующий и администратор",
  callers: { ui: true },
  db: { read: ["vacations", "people", "tags"] },
  args: { id: v.id("vacations") },
  handler: async (ctx, { id }) => {
    const meResult = employee(ctx.actor);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    const x = await ctx.db.get("vacations", id).unwrapOr(null);
    if (!x || (x.state === "rejected" && me.id !== x.owner && me.id !== x.approver && !isAdmin(me))) return ok(null);
    const [members, tags] = await Promise.all([membersOf(ctx, [x.owner, ...(x.approver ? [x.approver] : [])]), tagsOf(ctx, [x.owner])]);
    return ok({
      ...x,
      ownerName: members.get(x.owner)!.name,
      ownerPhoto: members.get(x.owner)!.src,
      ownerTags: tags.get(x.owner) ?? [],
      approverName: x.approver && members.get(x.approver)!.name,
      approverPhoto: x.approver && members.get(x.approver)!.src,
      // Решает только назначенный согласующий: кнопки на экране и в сообщении бота смотрят сюда
      canDecide: x.state === "pending" && x.approver === me.id,
      // Статус ставят от имени самого сотрудника: чужой отпуск кнопку не показывает
      canSetStatus: x.owner === me.id && needsStatus(x),
    });
  },
});

/** Пояс с устройства сотрудника, а без него или с чужим числом Москва. */
const zone = (offset?: number) => (offset !== undefined && Number.isInteger(offset) && Math.abs(offset) <= 840 ? offset : MOSCOW);
/** Необязательные аргументы записи, общие у `add` и `update`. */
const extra = {
  kind: v.optional(v.string()).describe("vacation, dayoff или sick, по умолчанию vacation"),
  comment: v.optional(v.string()).describe("Комментарий до 500 символов, его увидит тот, кто напишет сотруднику"),
  offset: v.optional(v.number()).describe("Сдвиг пояса в минутах, как у getTimezoneOffset(), для Москвы -180. Без него Москва"),
};

function knownKind(kind: string): Result<Kind, AppFailure> {
  if (!isKind(kind)) return err({ code: "bad_kind", message: "Такого вида отсутствия нет" });
  return ok(kind);
}

/** Даты по порядку, не длиннее 60 дней и не задевают другой отпуск того же сотрудника. `except` это отпуск, который меняют. */
async function checkPeriod(ctx: Ctx<{ db: { read: ["vacations", "months"] } }>, owner: string, from: string, to: string, except?: Id<"vacations">) {
  if (!isDate(from) || !isDate(to) || from > to) return err({ code: "bad_period", message: "Проверьте даты" });
  if (daysIn(from, to) > 60) return err({ code: "long_period", message: "Дольше 60 дней не записать" });
  // Отпуска планируют на год вперёд, дальше это почти всегда опечатка в дате
  if (startOf(from, MOSCOW) - Date.now() > 364 * 86_400_000) return err({ code: "too_far", message: "Записать можно не дальше чем на год вперёд" });
  for (const month of monthsIn(from, to)) {
    const rows = await ctx.db.query("months").withIndex("by_owner", (q) => q.eq("owner", owner).eq("month", month)).take(31).unwrapOr([]);
    for (const row of rows) {
      if (row.vacation === except) continue;
      const other = await ctx.db.get("vacations", row.vacation).unwrapOr(null);
      if (other && other.state !== "rejected" && overlap(other, { from, to })) return err({ code: "overlap", status: 409, message: "На эти дни у вас уже есть запись" });
    }
  }
  return ok();
}

/** Отпуск согласует тот, кого назначил администратор. Свой отпуск согласующий записывает сразу. */
const approverFor = (rules: { approver?: string }, kind: Kind, owner: string) => (kind === "vacation" && rules.approver !== owner ? rules.approver : undefined);

export const add = mutation({
  docs: "Записывает своё отсутствие, если оно не пересекается с прежними. Отпуск уходит согласующему, остальное сразу ставит задание о статусе на первый день",
  callers: { ui: true, api: true },
  db: { write: ["vacations", "months"], read: ["settings"] },
  schedules: { user: [internal.statuses.put], bot: [internal.approval.ask] },
  args: {
    from: v.string().describe("Первый день, ГГГГ-ММ-ДД"),
    to: v.string().describe("Последний день, ГГГГ-ММ-ДД"),
    ...extra,
  },
  returns: v.id("vacations"),
  handler: async (ctx, { from, to, kind = "vacation", comment, offset }): Promise<Result<Id<"vacations">, AppFailure>> => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    const { id: owner } = employeeResult.value;
    const sortResult = knownKind(kind);
    if (sortResult.isErr()) return err(sortResult.error);
    const sort = sortResult.value;
    const checkPeriodResult = await checkPeriod(ctx, owner, from, to);
    if (checkPeriodResult.isErr()) return err(checkPeriodResult.error);
    const rules = await rulesOf(ctx);
    const approver = approverFor(rules, sort, owner);
    const vacationResult = await ctx.db.insert("vacations", {
      owner,
      from,
      to,
      kind: sort,
      offset: zone(offset),
      ...(comment?.trim() && { comment: comment.trim().slice(0, 500) }),
      ...(approver && { state: "pending", approver }),
    });
    if (vacationResult.isErr()) return err(vacationResult.error);
    const vacation = vacationResult.value;
    for (const month of monthsIn(from, to)) {
      const insertResult = await ctx.db.insert("months", { month, owner, vacation });
      if (insertResult.isErr()) return err(insertResult.error);
    }
    // Статус в Пачке встанет только после согласования
    if (approver) {
      const createResult = await ctx.schedules.create({ name: "Попросить согласовать отпуск", as: "bot", handler: internal.approval.ask, args: { id: vacation }, delay: 0 });
      if (createResult.isErr()) return err(createResult.error);
    }
    const planResult = await plan(ctx, vacation, from, zone(offset));
    if (planResult.isErr()) return err(planResult.error);
    return ok(vacation);
  },
});

export const update = mutation({
  docs: "Меняет вид, даты и комментарий своей записи и переносит задание о статусе. Отпуск с новыми датами снова уходит на согласование",
  callers: { ui: true },
  db: { write: ["vacations", "months"], read: ["settings"] },
  schedules: { user: [internal.statuses.put, internal.statuses.clear], bot: [internal.approval.ask] },
  args: { id: v.id("vacations"), from: v.string(), to: v.string(), ...extra },
  handler: async (ctx, { id, from, to, kind, comment, offset }): Promise<Result<null, AppFailure>> => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    const { id: owner } = employeeResult.value;
    const vacation = await ctx.db.get("vacations", id).unwrapOr(null);
    if (!vacation || vacation.owner !== owner) return err({ code: "not_found", status: 404, message: "Запись не найдена" });
    const before = vacation.kind ?? "vacation";
    const sortResult = knownKind(kind ?? before);
    if (sortResult.isErr()) return err(sortResult.error);
    const sort = sortResult.value;
    const checkPeriodResult = await checkPeriod(ctx, owner, from, to, id);
    if (checkPeriodResult.isErr()) return err(checkPeriodResult.error);
    const rules = await rulesOf(ctx);
    const moved = from !== vacation.from || to !== vacation.to || sort !== before;
    const needed = approverFor(rules, sort, owner);
    // Новые даты, вид или отклонённый отпуск снова идут на согласование. Ждущий ждёт дальше, согласованный остаётся согласованным
    const ask = needed !== undefined && (moved || vacation.state === "rejected");
    const waits = ask || (needed !== undefined && vacation.state === "pending");
    const rows = await ctx.db.query("months").withIndex("by_vacation", (q) => q.eq("vacation", id)).take(12).unwrapOr([]);
    for (const row of rows) {
      const deleteResult = await ctx.db.delete("months", row._id);
      if (deleteResult.isErr()) return err(deleteResult.error);
    }
    for (const month of monthsIn(from, to)) {
      const insertResult = await ctx.db.insert("months", { month, owner, vacation: id });
      if (insertResult.isErr()) return err(insertResult.error);
    }
    if (vacation.schedule) {
      const cancelResult = await ctx.schedules.cancel(vacation.schedule);
      if (cancelResult.isErr()) return err(cancelResult.error);
    }
    const now = Date.now();
    // Статус уже стоит, а отпуск переехал на другие дни или снова ждёт решения
    if (vacation.statusSet && (waits || !(startOf(from, zone(offset)) <= now && now < endOf(to, zone(offset))))) {
      const createResult = await ctx.schedules.create({ name: "Снять статус отсутствия", as: "user", handler: internal.statuses.clear, args: { userId: owner }, delay: 0 });
      if (createResult.isErr()) return err(createResult.error);
    }
    // пустой комментарий и прежний исход убирают поля: очищает только null
    const patchResult = await ctx.db.patch("vacations", id, {
      from,
      to,
      kind: sort,
      offset: zone(offset),
      comment: comment?.trim().slice(0, 500) || null,
      statusSet: null,
      schedule: null,
      state: waits ? "pending" : null,
      approver: (ask ? needed : moved ? undefined : vacation.approver) ?? null,
      reason: null,
    });
    if (patchResult.isErr()) return err(patchResult.error);
    if (ask) {
      const createResult2 = await ctx.schedules.create({ name: "Попросить согласовать отпуск", as: "bot", handler: internal.approval.ask, args: { id }, delay: 0 });
      if (createResult2.isErr()) return err(createResult2.error);
    }
    const planResult = await plan(ctx, id, from, zone(offset));
    if (planResult.isErr()) return err(planResult.error);
    return ok();
  },
});

export const remove = mutation({
  docs: "Удаляет свою запись, а стоящий из-за неё статус снимает",
  callers: { ui: true },
  db: { write: ["vacations", "months"] },
  schedules: { user: [internal.statuses.clear] },
  args: { id: v.id("vacations") },
  handler: async (ctx, { id }): Promise<Result<null, AppFailure>> => {
    const meResult = employee(ctx.actor);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    const vacation = await ctx.db.get("vacations", id).unwrapOr(null);
    if (!vacation || vacation.owner !== me.id) return err({ code: "not_found", status: 404, message: "Запись не найдена" });
    const rows = await ctx.db.query("months").withIndex("by_vacation", (q) => q.eq("vacation", id)).take(12).unwrapOr([]);
    for (const row of rows) {
      const deleteResult = await ctx.db.delete("months", row._id);
      if (deleteResult.isErr()) return err(deleteResult.error);
    }
    if (vacation.schedule) {
      const cancelResult = await ctx.schedules.cancel(vacation.schedule);
      if (cancelResult.isErr()) return err(cancelResult.error);
    }
    if (vacation.statusSet && Date.now() < endOf(vacation.to, vacation.offset ?? MOSCOW)) {
      const createResult = await ctx.schedules.create({ name: "Снять статус отсутствия", as: "user", handler: internal.statuses.clear, args: { userId: me.id }, delay: 0 });
      if (createResult.isErr()) return err(createResult.error);
    }
    const deleteResult2 = await ctx.db.delete("vacations", id);
    if (deleteResult2.isErr()) return err(deleteResult2.error); // последним: пока на отпуск ссылаются, удалить его нельзя
    return ok();
  },
});
