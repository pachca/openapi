import { AppError, doc, v, type Id } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { mutation, query, type Ctx } from "../_generated/server";
import { daysIn, endOf, isDate, monthsIn, MOSCOW, overlap, startOf } from "../shared/dates";
import { isKind } from "../shared/kinds";
import { employee } from "./lib/access";
import { membersOf } from "./people";
import { tagsOf } from "./tags";
import schema from "../schema";

/** Отпуска, которые задевают месяц. Их видят все сотрудники. */
export const inRange = query({
  docs: "Отпуска, дей-оффы и больничные всех сотрудников, которые задевают дни с `from` по `to`, с именами и фото",
  callers: { ui: true, api: true },
  db: { read: ["months", "vacations", "people", "tags"] },
  args: {
    from: v.string().describe("Первый день, ГГГГ-ММ-ДД"),
    to: v.string().describe("Последний день, ГГГГ-ММ-ДД"),
  },
  returns: v.array(v.object({ ...doc(schema, "vacations").fields, ownerName: v.string(), ownerPhoto: v.optional(v.string()), ownerTags: v.array(v.string()) })),
  handler: async (ctx, { from, to }) => {
    employee(ctx.actor);
    if (!isDate(from) || !isDate(to) || from > to || daysIn(from, to) > 42) throw new AppError("Такого периода нет", { code: "bad_period" });
    // Отпуск лежит в строке каждого своего месяца: берут месяцы периода и убирают повторы
    const rows = await Promise.all(monthsIn(from, to).map((month) => ctx.db.query("months").withIndex("by_month", (q) => q.eq("month", month)).take(500)));
    const ids = [...new Set(rows.flat().map((row) => row.vacation))];
    const found = await Promise.all(ids.map((id) => ctx.db.get("vacations", id)));
    const vacations = found.filter((x) => x !== null).filter((x) => overlap(x, { from, to }));
    const owners = vacations.map((x) => x.owner);
    const [members, tags] = await Promise.all([membersOf(ctx, owners), tagsOf(ctx, owners)]);
    return vacations.map((x) => ({ ...x, ownerName: members.get(x.owner)!.name, ownerPhoto: members.get(x.owner)!.src, ownerTags: tags.get(x.owner) ?? [] }));
  },
});

export const ofPerson = query({
  docs: "Все отсутствия одного сотрудника, прошедшие тоже: для его карточки",
  callers: { ui: true },
  db: { read: ["months", "vacations"] },
  args: { owner: v.string() },
  returns: v.array(v.object(doc(schema, "vacations").fields)),
  handler: async (ctx, { owner }) => {
    employee(ctx.actor);
    // С конца: если строк наберётся слишком много, пропадут самые старые
    const rows = await ctx.db.query("months").withIndex("by_owner", (q) => q.eq("owner", owner)).order("desc").take(500);
    const found = await Promise.all([...new Set(rows.map((row) => row.vacation))].map((id) => ctx.db.get("vacations", id)));
    return found.filter((x) => x !== null).sort((a, b) => a.from.localeCompare(b.from));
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

function knownKind(kind: string) {
  if (!isKind(kind)) throw new AppError("Такого вида отсутствия нет", { code: "bad_kind" });
  return kind;
}

/** Даты по порядку, не длиннее 60 дней и не задевают другой отпуск того же сотрудника. `except` это отпуск, который меняют. */
async function checkPeriod(ctx: Ctx<{ db: { read: ["vacations", "months"] } }>, owner: string, from: string, to: string, except?: Id<"vacations">) {
  if (!isDate(from) || !isDate(to) || from > to) throw new AppError("Проверьте даты", { code: "bad_period" });
  if (daysIn(from, to) > 60) throw new AppError("Дольше 60 дней не записать", { code: "long_period" });
  // Задание о статусе ставят не дальше чем на 366 дней
  if (startOf(from, MOSCOW) - Date.now() > 364 * 86_400_000) throw new AppError("Записать можно не дальше чем на год вперёд", { code: "too_far" });
  for (const month of monthsIn(from, to)) {
    const rows = await ctx.db.query("months").withIndex("by_owner", (q) => q.eq("owner", owner).eq("month", month)).take(31);
    for (const row of rows) {
      if (row.vacation === except) continue;
      const other = await ctx.db.get("vacations", row.vacation);
      if (other && overlap(other, { from, to })) throw new AppError("На эти дни у вас уже есть запись", { code: "overlap", status: 409 });
    }
  }
}

export const add = mutation({
  docs: "Записывает своё отсутствие, если оно не пересекается с прежними, и ставит задание о статусе на первый день",
  callers: { ui: true, api: true },
  db: { write: ["vacations", "months"] },
  calls: ["statuses.put"],
  args: {
    from: v.string().describe("Первый день, ГГГГ-ММ-ДД"),
    to: v.string().describe("Последний день, ГГГГ-ММ-ДД"),
    ...extra,
  },
  returns: v.id("vacations"),
  handler: async (ctx, { from, to, kind = "vacation", comment, offset }): Promise<Id<"vacations">> => {
    const { id: owner } = employee(ctx.actor);
    await checkPeriod(ctx, owner, from, to);
    const vacation = await ctx.db.insert("vacations", { owner, from, to, kind: knownKind(kind), offset: zone(offset), ...(comment?.trim() && { comment: comment.trim().slice(0, 500) }) });
    for (const month of monthsIn(from, to)) await ctx.db.insert("months", { month, owner, vacation });
    // Идущий отпуск получит статус сразу, будущий в полночь первого дня
    const job = await ctx.scheduler.runAt(Math.max(startOf(from, zone(offset)), Date.now()), internal.statuses.put, { id: vacation });
    await ctx.db.patch("vacations", vacation, { job });
    return vacation;
  },
});

export const update = mutation({
  docs: "Меняет вид, даты и комментарий своей записи и переносит задание о статусе",
  callers: { ui: true },
  db: { write: ["vacations", "months"] },
  calls: ["statuses.put", "statuses.clear"],
  args: { id: v.id("vacations"), from: v.string(), to: v.string(), ...extra },
  handler: async (ctx, { id, from, to, kind, comment, offset }): Promise<void> => {
    const { id: owner } = employee(ctx.actor);
    const vacation = await ctx.db.get("vacations", id);
    if (!vacation || vacation.owner !== owner) throw new AppError("Запись не найдена", { code: "not_found", status: 404 });
    await checkPeriod(ctx, owner, from, to, id);
    const rows = await ctx.db.query("months").withIndex("by_vacation", (q) => q.eq("vacation", id)).take(12);
    for (const row of rows) await ctx.db.delete("months", row._id);
    for (const month of monthsIn(from, to)) await ctx.db.insert("months", { month, owner, vacation: id });
    if (vacation.job) await ctx.scheduler.cancel(vacation.job);
    const start = startOf(from, zone(offset));
    const now = Date.now();
    // Статус уже стоит, а отпуск переехал на другие дни
    if (vacation.statusSet && !(start <= now && now < endOf(to, zone(offset)))) await ctx.scheduler.runAfter(0, internal.statuses.clear, { userId: owner });
    const job = await ctx.scheduler.runAt(Math.max(start, now), internal.statuses.put, { id });
    // пустой комментарий и прежний исход убирают поля: очищает только null
    await ctx.db.patch("vacations", id, { from, to, kind: knownKind(kind ?? vacation.kind ?? "vacation"), offset: zone(offset), comment: comment?.trim().slice(0, 500) || null, statusSet: null, job });
  },
});

export const remove = mutation({
  docs: "Удаляет свою запись, а стоящий из-за неё статус снимает",
  callers: { ui: true },
  db: { write: ["vacations", "months"] },
  calls: ["statuses.put", "statuses.clear"], // отменяет только задание функции из calls
  args: { id: v.id("vacations") },
  handler: async (ctx, { id }): Promise<void> => {
    const me = employee(ctx.actor);
    const vacation = await ctx.db.get("vacations", id);
    if (!vacation || vacation.owner !== me.id) throw new AppError("Запись не найдена", { code: "not_found", status: 404 });
    const rows = await ctx.db.query("months").withIndex("by_vacation", (q) => q.eq("vacation", id)).take(12);
    for (const row of rows) await ctx.db.delete("months", row._id);
    if (vacation.job) await ctx.scheduler.cancel(vacation.job);
    if (vacation.statusSet && Date.now() < endOf(vacation.to, vacation.offset ?? MOSCOW)) await ctx.scheduler.runAfter(0, internal.statuses.clear, { userId: me.id });
    await ctx.db.delete("vacations", id); // последним: пока на отпуск ссылаются, удалить его нельзя
  },
});
