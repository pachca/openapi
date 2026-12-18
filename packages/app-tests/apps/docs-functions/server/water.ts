import { v, type WidgetResult } from "@pachca/app-sdk/server";
import { api } from "../_generated/api";
import { mutation, query, widget } from "../_generated/server";

export const mine = query({
  docs: "Сколько стаканов воды отметил сотрудник",
  callers: { ui: true },
  db: { read: ["glasses"] },
  args: {},
  handler: async (ctx) => {
    if (!ctx.actor) throw new Error("нужен сотрудник");
    const owner = ctx.actor.id;
    const row = await ctx.db.query("glasses").withIndex("by_owner", (q) => q.eq("owner", owner)).first();
    return row?.count ?? 0;
  },
});

export const drink = mutation({
  docs: "Отмечает ещё один стакан",
  callers: { ui: true },
  db: { write: ["glasses"] },
  args: { seen: v.number() },
  handler: async (ctx, { seen }) => {
    if (!ctx.actor) throw new Error("нужен сотрудник");
    const owner = ctx.actor.id;
    const row = await ctx.db.query("glasses").withIndex("by_owner", (q) => q.eq("owner", owner)).first();
    if ((row?.count ?? 0) !== seen) return; // это нажатие уже учтено
    if (row) await ctx.db.patch("glasses", row._id, { count: seen + 1 });
    else await ctx.db.insert("glasses", { owner, count: 1 });
  },
});

export const card = widget({
  docs: "Счётчик воды с кнопкой",
  size: "s",
  calls: ["water.mine", "water.drink"],
  args: {},
  handler: async (ctx): Promise<WidgetResult> => {
    const seen = await ctx.runQuery(api.water.mine, {});
    return {
      blocks: [
        { type: "stat", label: "Стаканов воды", value: seen },
        { type: "button", text: "Ещё стакан", action: { fn: api.water.drink, args: { seen } } },
      ],
    };
  },
});
