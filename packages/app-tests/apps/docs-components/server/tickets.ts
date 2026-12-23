import { paginationOptsValidator, v } from "@pachca/app-sdk/server";
import { query, type Ctx } from "../_generated/server";
import { employee } from "./lib/access";
import { filled } from "./lib/pages";

/** Заявки в одном статусе, без него все, новые сверху. */
const inStatus = (ctx: Ctx<{ db: { read: ["tickets"] } }>, status: string | undefined) =>
  (status === undefined ? ctx.db.query("tickets") : ctx.db.query("tickets").withIndex("by_status", (q) => q.eq("status", status))).order("desc");

const named = (search: string) => {
  const text = search.toLowerCase();
  return (ticket: { title: string }) => ticket.title.toLowerCase().includes(text);
};

export const page = query({
  docs: "Заявки страницами, новые сверху: отбор по статусу и поиск по названию",
  callers: { ui: true },
  db: { read: ["tickets"] },
  args: { status: v.optional(v.string()), search: v.string(), paginationOpts: paginationOptsValidator },
  handler: (ctx, { status, search, paginationOpts }) => {
    employee(ctx.actor);
    return filled(inStatus(ctx, status), paginationOpts, named(search));
  },
});

export const count = query({
  docs: "Сколько заявок подходит под отбор и поиск",
  callers: { ui: true },
  db: { read: ["tickets"] },
  args: { status: v.optional(v.string()), search: v.string() },
  handler: async (ctx, { status, search }) => {
    employee(ctx.actor);
    // На экран уходит одно число, но заявки читаются все. Когда их больше нескольких тысяч, число ведут счётчиком
    return (await inStatus(ctx, status).collect()).filter(named(search)).length;
  },
});
