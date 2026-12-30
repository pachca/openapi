import { ok, err, type Result, type AppFailure, v, type WidgetResult } from "@pachca/app-sdk/server";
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
    const row = await ctx.db.query("glasses").withIndex("by_owner", (q) => q.eq("owner", owner)).first().unwrapOr(null);
    return ok(row?.count ?? 0);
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
    const row = await ctx.db.query("glasses").withIndex("by_owner", (q) => q.eq("owner", owner)).first().unwrapOr(null);
    if ((row?.count ?? 0) !== seen) return ok(); // это нажатие уже учтено
    if (row) {
      const patchResult = await ctx.db.patch("glasses", row._id, { count: seen + 1 });
      if (patchResult.isErr()) return err(patchResult.error);
    } else {
      const insertResult = await ctx.db.insert("glasses", { owner, count: 1 });
      if (insertResult.isErr()) return err(insertResult.error);
    }
    return ok();
  },
});

export const card = widget({
  docs: "Счётчик воды с кнопкой",
  calls: [api.water.mine, api.water.drink],
  args: {},
  handler: async (ctx): Promise<Result<WidgetResult, AppFailure>> => {
    const seenResult = await ctx.runQuery(api.water.mine, {});
    if (seenResult.isErr()) return err(seenResult.error);
    const seen = seenResult.value;
    return ok({
      blocks: [
        { type: "stat", label: "Стаканов воды", value: seen },
        { type: "button", text: "Ещё стакан", action: { fn: api.water.drink, args: { seen } } },
      ],
    });
  },
});
