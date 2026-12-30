import { err, ok, type Result, type AppFailure, v, type Doc, type Id } from "@pachca/app-sdk/server";
import { mutation, query, type Ctx } from "../_generated/server";
import { addDays, daysIn, isDate, overlap, shiftMonth, today } from "../shared/dates";
import { clash, hoursPerDay, isTime, LONGEST, monthsOf, onNow } from "../shared/shifts";
import { employee } from "./lib/access";
import schema from "../schema";
import { membersOf } from "./people";
import { coordinators, isMember } from "./teams";

type Read = Ctx<{ db: { read: ["shifts"] } }>;
type Period = { from: string; to: string };
/** Дни и часы дежурства: часов нет у дежурства на весь день. */
type When = Period & { start?: string; end?: string };

/** Дежурства команды, которые задевают период. Дежурство лежит в месяце своего первого дня. */
async function ofTeam(ctx: Read, team: Id<"teams">, period: Period) {
  const months = await Promise.all(monthsOf(period.from, period.to).map((month) => ctx.db.query("shifts").withIndex("by_team", (q) => q.eq("team", team).eq("month", month)).take(100).unwrapOr([])));
  return months.flat().filter((x) => overlap(x, period));
}

/** Своё дежурство сотрудника в эти дни и часы в любой команде: двух сразу у одного человека не бывает. */
export async function busy(ctx: Read, userId: string, when: When, except?: Id<"shifts">) {
  for (const month of monthsOf(when.from, when.to)) {
    const rows = await ctx.db.query("shifts").withIndex("by_user", (q) => q.eq("userId", userId).eq("month", month)).take(100).unwrapOr([]);
    const found = rows.find((x) => x._id !== except && clash(x, when));
    if (found) return found;
  }
  return null;
}

type Shift = Doc<typeof schema, "shifts">;

/** Дежурство для экрана: имена дежурного и резервного, команда и открытая просьба о замене. */
async function shown(ctx: Ctx<{ db: { read: ["swaps", "people", "teams"] } }>, shifts: Shift[]) {
  const names = await membersOf(ctx, shifts.flatMap((x) => [x.userId, ...(x.backup ? [x.backup] : [])]));
  const teams = [...new Set(shifts.map((x) => x.team))];
  const open = (await Promise.all(teams.map((team) => ctx.db.query("swaps").withIndex("by_team", (q) => q.eq("team", team).eq("state", "open")).take(100).unwrapOr([])))).flat();
  const teamNames = new Map(await Promise.all(teams.map(async (team) => [team, (await ctx.db.get("teams", team).unwrapOr(null))?.name ?? "Команда"] as const)));
  return shifts.map((x) => {
    const swap = open.find((s) => s.shift === x._id);
    return {
      _id: x._id,
      team: x.team,
      teamName: teamNames.get(x.team)!,
      userId: x.userId,
      name: names.get(x.userId)!.name,
      photo: names.get(x.userId)!.src,
      backup: x.backup,
      backupName: x.backup ? names.get(x.backup)!.name : undefined,
      backupPhoto: x.backup ? names.get(x.backup)!.src : undefined,
      from: x.from,
      to: x.to,
      start: x.start,
      end: x.end,
      swap: swap && { _id: swap._id, reason: swap.reason },
    };
  });
}

export const inRange = query({
  docs: "Дежурства команды, которые задевают дни с `from` по `to`, с именами и открытой просьбой о замене",
  callers: { ui: true },
  db: { read: ["shifts", "swaps", "people", "teams"] },
  args: { team: v.id("teams"), from: v.string(), to: v.string() },
  handler: async (ctx, { team, from, to }) => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    if (!isDate(from) || !isDate(to) || from > to || daysIn(from, to) > 42) return err({ code: "bad_period", message: "Такого периода нет" });
    return ok(await shown(ctx, await ofTeam(ctx, team, { from, to })));
  },
});

export const get = query({
  docs: "Одно дежурство с именами: для его панели",
  callers: { ui: true },
  db: { read: ["shifts", "swaps", "people", "teams"] },
  args: { id: v.id("shifts") },
  handler: async (ctx, { id }) => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    const shift = await ctx.db.get("shifts", id).unwrapOr(null);
    return ok(shift ? (await shown(ctx, [shift]))[0]! : null);
  },
});

export const now = query({
  docs: "Кто дежурит в команде сейчас: дежурство, которое идёт в эти часы, или на весь день",
  callers: { ui: true },
  db: { read: ["shifts", "swaps", "people", "teams"] },
  args: { team: v.id("teams") },
  handler: async (ctx, { team }) => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    const shift = await current(ctx, team);
    return ok(shift ? (await shown(ctx, [shift]))[0]! : null);
  },
});

export const history = query({
  docs: "Кто кому передавал дежурство и почему, свежие сверху",
  callers: { ui: true },
  db: { read: ["swaps", "people"] },
  args: { shift: v.id("shifts") },
  handler: async (ctx, { shift }) => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    const swaps = (await ctx.db.query("swaps").withIndex("by_shift", (q) => q.eq("shift", shift)).take(50).unwrapOr([])).filter((x) => x.state === "taken");
    const names = await membersOf(ctx, swaps.flatMap((x) => [x.from, x.takenBy!]));
    return ok(swaps
      .map((x) => ({ _id: x._id, from: names.get(x.from)!.name, fromPhoto: names.get(x.from)!.src, to: names.get(x.takenBy!)!.name, photo: names.get(x.takenBy!)!.src, reason: x.reason, at: x.closedAt! }))
      .sort((a, b) => b.at - a.at));
  },
});

/** Даты и часы по порядку, дежурный и резервный из команды, это время не занято ни в команде, ни у самого дежурного. */
async function check(ctx: Ctx<{ db: { read: ["shifts", "members", "teams"] } }>, args: { team: Id<"teams">; userId: string; backup?: string } & When, except?: Id<"shifts">) {
  const { team, userId, backup, from, to, start, end } = args;
  if (!(await ctx.db.get("teams", team).unwrapOr(null))) return err({ code: "not_found", status: 404, message: "Команда не найдена" });
  if (!isDate(from) || !isDate(to) || from > to) return err({ code: "bad_period", message: "Проверьте даты" });
  if (Boolean(start) !== Boolean(end) || (start && (!isTime(start) || !isTime(end!) || hoursPerDay(args)! <= 0))) {
    return err({ code: "bad_hours", message: "Проверьте часы дежурства: начало раньше конца, «00:00» в конце это полночь" });
  }
  if (daysIn(from, to) > LONGEST) return err({ code: "long_period", message: "Дежурство не длиннее четырёх недель" });
  if (!(await isMember(ctx, team, userId))) return err({ code: "not_member", message: "Дежурный не из этой команды" });
  if (backup && (backup === userId || !(await isMember(ctx, team, backup)))) return err({ code: "bad_backup", message: "Резервным назначьте другого человека из команды" });
  if ((await ofTeam(ctx, team, args)).some((x) => x._id !== except && clash(x, args))) return err({ code: "overlap", status: 409, message: "В эти дни и часы в команде уже есть дежурный" });
  if (await busy(ctx, userId, args, except)) return err({ code: "busy", status: 409, message: "В эти дни и часы у него уже есть дежурство" });
  return ok();
}

const fields = {
  userId: v.string(),
  backup: v.optional(v.string()),
  from: v.string(),
  to: v.string(),
  start: v.optional(v.string()),
  end: v.optional(v.string()),
};

/** Пустые часы значат дежурство на весь день. */
const hours = (args: { start?: string; end?: string }) => (args.start && args.end ? { start: args.start, end: args.end } : {});

export const add = mutation({
  docs: "Назначает дежурного на дни, на весь день или по часам, если это время свободно в команде и у него самого",
  callers: { ui: true },
  audiences: [coordinators],
  db: { read: ["members", "teams"], write: ["shifts"] },
  args: { team: v.id("teams"), ...fields },
  handler: async (ctx, args): Promise<Result<Id<"shifts">, AppFailure>> => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    const shift = { team: args.team, userId: args.userId, backup: args.backup || undefined, from: args.from, to: args.to, ...hours(args) };
    const checkResult = await check(ctx, shift);
    if (checkResult.isErr()) return err(checkResult.error);
    return ctx.db.insert("shifts", { ...shift, month: args.from.slice(0, 7) });
  },
});

export const update = mutation({
  docs: "Меняет дежурного, резервного, дни и часы дежурства. Новый дежурный снимает просьбу о замене прежнего",
  callers: { ui: true },
  audiences: [coordinators],
  db: { read: ["members", "teams"], write: ["shifts", "swaps"] },
  args: { id: v.id("shifts"), ...fields },
  handler: async (ctx, { id, ...args }): Promise<Result<null, AppFailure>> => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    const shift = await ctx.db.get("shifts", id).unwrapOr(null);
    if (!shift) return err({ code: "not_found", status: 404, message: "Дежурство не найдено" });
    const { start, end } = hours(args);
    const checkResult = await check(ctx, { userId: args.userId, from: args.from, to: args.to, start, end, team: shift.team, backup: args.backup || undefined }, id);
    if (checkResult.isErr()) return err(checkResult.error);
    if (args.userId !== shift.userId) {
      for (const swap of await ctx.db.query("swaps").withIndex("by_shift", (q) => q.eq("shift", id)).take(50).unwrapOr([])) {
        if (swap.state === "open") {
          const patchResult = await ctx.db.patch("swaps", swap._id, { state: "canceled", closedAt: Date.now() });
          if (patchResult.isErr()) return err(patchResult.error);
        }
      }
    }
    // пустые резервный и часы убирают поле: очищает только null
    const patchResult2 = await ctx.db.patch("shifts", id, { userId: args.userId, from: args.from, to: args.to, backup: args.backup || null, start: start ?? null, end: end ?? null, month: args.from.slice(0, 7) });
    if (patchResult2.isErr()) return err(patchResult2.error);
    return ok();
  },
});

export const remove = mutation({
  docs: "Удаляет дежурство вместе с его историей замен",
  callers: { ui: true },
  audiences: [coordinators],
  db: { write: ["shifts", "swaps"] },
  args: { id: v.id("shifts") },
  handler: async (ctx, { id }): Promise<Result<null, AppFailure>> => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    // Сначала замены: пока они ссылаются на дежурство, удалить его нельзя
    for (const swap of await ctx.db.query("swaps").withIndex("by_shift", (q) => q.eq("shift", id)).take(50).unwrapOr([])) {
      const deleteResult = await ctx.db.delete("swaps", swap._id);
      if (deleteResult.isErr()) return err(deleteResult.error);
    }
    if (await ctx.db.get("shifts", id).unwrapOr(null)) {
      const deleteResult2 = await ctx.db.delete("shifts", id);
      if (deleteResult2.isErr()) return err(deleteResult2.error);
    }
    return ok();
  },
});

/** Кто дежурит в команде сейчас: дежурство сегодняшнего дня, которая идёт в эту минуту. */
export async function current(ctx: Read, team: Id<"teams">) {
  const day = today();
  return (await ofTeam(ctx, team, { from: day, to: day })).find(onNow) ?? null;
}

/** Часы за месяц: у каждого в команде сколько дежурств, рабочих часов и дней дежурства на весь день. Считаются только дни этого месяца. */
export const hoursOfMonth = query({
  docs: "Часы команды за месяц по сотрудникам: дежурства, рабочие часы и дни дежурства на весь день",
  callers: { ui: true },
  db: { read: ["shifts", "members", "people"] },
  args: { team: v.id("teams"), month: v.string() },
  handler: async (ctx, { team, month }) => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    if (!/^\d{4}-\d{2}$/.test(month) || !isDate(`${month}-01`)) return err({ code: "bad_month", message: "Такого месяца нет" });
    const period = { from: `${month}-01`, to: addDays(`${shiftMonth(month, 1)}-01`, -1) };
    const shifts = await ofTeam(ctx, team, period);
    const members = await ctx.db.query("members").withIndex("by_team", (q) => q.eq("team", team)).take(100).unwrapOr([]);
    const ids = [...new Set([...members.map((m) => m.userId), ...shifts.map((x) => x.userId)])];
    const names = await membersOf(ctx, ids);
    // Дни дежурства внутри месяца: дежурство 28 ноября – 4 декабря даёт декабрю четыре дня
    const days = (x: Shift) => daysIn(x.from < period.from ? period.from : x.from, x.to > period.to ? period.to : x.to);
    const people = ids.map((userId) => {
      const own = shifts.filter((x) => x.userId === userId);
      return {
        userId,
        name: names.get(userId)!.name,
        photo: names.get(userId)!.src,
        shifts: own.length,
        hours: own.reduce((sum, x) => sum + (hoursPerDay(x) ?? 0) * days(x), 0),
        allDay: own.filter((x) => hoursPerDay(x) === null).reduce((sum, x) => sum + days(x), 0),
      };
    });
    return ok(people.sort((a, b) => b.hours - a.hours || b.allDay - a.allDay || a.name.localeCompare(b.name, "ru")));
  },
});
