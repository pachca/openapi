import { err, ok, doc, v } from "@pachca/app-sdk/server";
import { mutation, query } from "../_generated/server";
import { requireEmployee, requireManager } from "./lib/access";
import schema from "../schema";

export const list = query({
  docs: "Свои заявки сотрудника, новые сверху",
  callers: { ui: true, api: true },
  db: { read: ["requests"] },
  args: {},
  returns: v.array(doc(schema, "requests")),
  handler: async (ctx) => {
    const meResult = requireEmployee(ctx);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    return ctx.db
      .query("requests")
      .withIndex("by_owner", (q) => q.eq("owner", me.id))
      .order("desc")
      .take(100);
  },
});

export const add = mutation({
  docs: "Добавляет заявку от имени сотрудника",
  callers: { ui: true, api: true },
  db: { write: ["requests"] },
  args: { text: v.string() },
  returns: v.id("requests"),
  handler: async (ctx, args) => {
    const meResult = requireEmployee(ctx);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    if (!args.text.trim()) return err({ code: "bad_text", status: 422, message: "Напишите, что нужно" });
    return ctx.db.insert("requests", { owner: me.id, text: args.text.trim(), status: "new" });
  },
});

export const remove = mutation({
  docs: "Удаляет свою заявку",
  callers: { ui: true },
  db: { write: ["requests"] },
  args: { id: v.id("requests") },
  handler: async (ctx, args) => {
    const meResult = requireEmployee(ctx);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    const request = await ctx.db.get("requests", args.id).unwrapOr(null);
    if (!request || request.owner !== me.id) return err({ code: "not_found", status: 404, message: "Заявка не найдена" });
    const deleteResult = await ctx.db.delete("requests", args.id);
    if (deleteResult.isErr()) return err(deleteResult.error);
    return ok();
  },
});

export const waiting = query({
  docs: "Заявки, которые ждут согласования, только для руководителя",
  callers: { ui: true },
  db: { read: ["requests", "members"] },
  args: {},
  handler: async (ctx) => {
    const requireManagerResult = await requireManager(ctx);
    if (requireManagerResult.isErr()) return err(requireManagerResult.error);
    return ctx.db.query("requests").withIndex("by_status", (q) => q.eq("status", "new")).take(200);
  },
});

export const approve = mutation({
  docs: "Согласует чужую заявку, только для руководителя",
  callers: { ui: true },
  db: { read: ["members"], write: ["requests"] },
  args: { id: v.id("requests") },
  handler: async (ctx, args) => {
    const meResult = await requireManager(ctx);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    const request = await ctx.db.get("requests", args.id).unwrapOr(null);
    if (!request) return err({ code: "not_found", status: 404, message: "Заявка не найдена" });
    if (request.owner === me.id) return err({ code: "own_request", status: 409, message: "Свою заявку согласует другой руководитель" });
    const patchResult = await ctx.db.patch("requests", args.id, { status: "approved" });
    if (patchResult.isErr()) return err(patchResult.error);
    return ok();
  },
});
