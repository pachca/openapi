import { AppError, doc, v, type Id } from "@pachca/app-sdk/server";
import { mutation, query } from "../_generated/server";
import { daysIn, isDate, isMonth, monthsIn, overlap } from "../shared/dates";
import { employee } from "./lib/access";
import { namesOf } from "./people";
import schema from "../schema";

/** Отпуска, которые задевают месяц. Их видят все сотрудники. */
export const inMonth = query({
  docs: "Отпуска всех сотрудников, которые задевают месяц, с именами",
  callers: { iframe: true, api: true },
  db: { read: ["months", "vacations", "people"] },
  args: { month: v.string() },
  returns: v.array(v.object({ ...doc(schema, "vacations").fields, ownerName: v.string() })),
  handler: async (ctx, { month }) => {
    employee(ctx.actor);
    if (!isMonth(month)) throw new AppError("Такого месяца нет", { code: "bad_month" });
    const rows = await ctx.db.query("months").withIndex("by_month", (q) => q.eq("month", month)).take(500);
    const found = await Promise.all(rows.map((row) => ctx.db.get("vacations", row.vacation)));
    const vacations = found.filter((x) => x !== null);
    const names = await namesOf(ctx, vacations.map((x) => x.owner));
    return vacations.map((x) => ({ ...x, ownerName: names.get(x.owner) ?? "" }));
  },
});

export const add = mutation({
  docs: "Записывает свой отпуск, если он не пересекается с прежними",
  callers: { iframe: true, api: true },
  db: { write: ["vacations", "months"] },
  args: { from: v.string(), to: v.string() },
  returns: v.id("vacations"),
  handler: async (ctx, { from, to }): Promise<Id<"vacations">> => {
    const { id: owner } = employee(ctx.actor);
    if (!isDate(from) || !isDate(to) || from > to) throw new AppError("Проверьте даты", { code: "bad_period" });
    if (daysIn(from, to) > 60) throw new AppError("Отпуск длиннее 60 дней не записать", { code: "long_period" });
    const months = monthsIn(from, to);
    for (const month of months) {
      const rows = await ctx.db.query("months").withIndex("by_owner", (q) => q.eq("owner", owner).eq("month", month)).take(31);
      for (const row of rows) {
        const other = await ctx.db.get("vacations", row.vacation);
        if (other && overlap(other, { from, to })) throw new AppError("На эти дни у вас уже есть отпуск", { code: "overlap", status: 409 });
      }
    }
    const vacation = await ctx.db.insert("vacations", { owner, from, to });
    for (const month of months) await ctx.db.insert("months", { month, owner, vacation });
    return vacation;
  },
});

export const remove = mutation({
  docs: "Удаляет свой отпуск",
  callers: { iframe: true },
  db: { write: ["vacations", "months"] },
  args: { id: v.id("vacations") },
  handler: async (ctx, { id }): Promise<void> => {
    const me = employee(ctx.actor);
    const vacation = await ctx.db.get("vacations", id);
    if (!vacation || vacation.owner !== me.id) throw new AppError("Отпуск не найден", { code: "not_found", status: 404 });
    const rows = await ctx.db.query("months").withIndex("by_vacation", (q) => q.eq("vacation", id)).take(12);
    for (const row of rows) await ctx.db.delete("months", row._id);
    await ctx.db.delete("vacations", id); // последним: пока на отпуск ссылаются, удалить его нельзя
  },
});
