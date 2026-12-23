import { AppError, paginationOptsValidator, v } from "@pachca/app-sdk/server";
import { mutation, query } from "../_generated/server";
import { employee } from "./lib/access";
import { filled } from "./lib/pages";

type Filter = { paid?: boolean; team?: string; owner?: string };
const fits = ({ paid, team, owner }: Filter) => (invoice: Required<Filter>) =>
  (paid === undefined || paid === invoice.paid) && (team === undefined || team === invoice.team) && (owner === undefined || owner === invoice.owner);

export const page = query({
  docs: "Счета страницами: отбор по оплате, отделу и ответственному, порядок по названию или сумме, иначе новые сверху",
  callers: { ui: true },
  db: { read: ["invoices"] },
  args: {
    paid: v.optional(v.boolean()),
    team: v.optional(v.string()),
    owner: v.optional(v.string()),
    sort: v.optional(v.object({ by: v.string(), direction: v.string() })),
    paginationOpts: paginationOptsValidator,
  },
  handler: (ctx, { paginationOpts, sort, ...filter }) => {
    employee(ctx.actor);
    // Порядок задаёт индекс, поэтому он верен для всего списка, а не только для загруженных строк
    const invoices = ctx.db.query("invoices");
    const sorted = sort?.by === "title" ? invoices.withIndex("by_title") : sort?.by === "sum" ? invoices.withIndex("by_sum") : invoices;
    return filled(sorted.order(sort?.direction === "asc" ? "asc" : "desc"), paginationOpts, fits(filter));
  },
});

export const count = query({
  docs: "Сколько счетов подходит под отбор",
  callers: { ui: true },
  db: { read: ["invoices"] },
  args: { paid: v.optional(v.boolean()), team: v.optional(v.string()), owner: v.optional(v.string()) },
  handler: async (ctx, filter) => {
    employee(ctx.actor);
    return (await ctx.db.query("invoices").collect()).filter(fits(filter)).length;
  },
});

export const remove = mutation({
  docs: "Удаляет отмеченные счета, только для администраторов",
  callers: { ui: true },
  db: { write: ["invoices"] },
  args: { ids: v.array(v.id("invoices")) },
  handler: async (ctx, { ids }): Promise<void> => {
    const { role } = employee(ctx.actor);
    if (role !== "owner" && role !== "admin") throw new AppError("Удалять счета могут только администраторы", { code: "forbidden", status: 403 });
    for (const id of ids) await ctx.db.delete("invoices", id);
  },
});
