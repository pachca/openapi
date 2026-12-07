import { AppError, doc, v } from "@pachca/app-sdk/server";
import { mutation, query } from "../_generated/server";
import { requireEmployee, requireManager } from "./lib/access";
import schema from "../schema";

export const list = query({
  docs: "Свои заявки сотрудника, новые сверху",
  callers: { iframe: true, api: true },
  db: { read: ["requests"] },
  args: {},
  returns: v.array(doc(schema, "requests")),
  handler: async (ctx) => {
    const me = requireEmployee(ctx);
    return ctx.db
      .query("requests")
      .withIndex("by_owner", (q) => q.eq("owner", me.id))
      .order("desc")
      .take(100);
  },
});

export const add = mutation({
  docs: "Добавляет заявку от имени сотрудника",
  callers: { iframe: true, api: true },
  db: { write: ["requests"] },
  args: { text: v.string() },
  returns: v.id("requests"),
  handler: async (ctx, args) => {
    const me = requireEmployee(ctx);
    if (!args.text.trim()) throw new AppError("Напишите, что нужно", { code: "bad_text", status: 422 });
    return ctx.db.insert("requests", { owner: me.id, text: args.text.trim(), status: "new" });
  },
});

export const remove = mutation({
  docs: "Удаляет свою заявку",
  callers: { iframe: true },
  db: { write: ["requests"] },
  args: { id: v.id("requests") },
  handler: async (ctx, args) => {
    const me = requireEmployee(ctx);
    const request = await ctx.db.get("requests", args.id);
    if (!request || request.owner !== me.id) throw new AppError("Заявка не найдена", { code: "not_found", status: 404 });
    await ctx.db.delete("requests", args.id);
  },
});

export const waiting = query({
  docs: "Заявки, которые ждут согласования, только для руководителя",
  callers: { iframe: true },
  db: { read: ["requests", "members"] },
  args: {},
  handler: async (ctx) => {
    await requireManager(ctx);
    return ctx.db.query("requests").withIndex("by_status", (q) => q.eq("status", "new")).take(200);
  },
});

export const approve = mutation({
  docs: "Согласует чужую заявку, только для руководителя",
  callers: { iframe: true },
  db: { read: ["members"], write: ["requests"] },
  args: { id: v.id("requests") },
  handler: async (ctx, args) => {
    const me = await requireManager(ctx);
    const request = await ctx.db.get("requests", args.id);
    if (!request) throw new AppError("Заявка не найдена", { code: "not_found", status: 404 });
    if (request.owner === me.id) throw new AppError("Свою заявку согласует другой руководитель", { code: "own_request", status: 409 });
    await ctx.db.patch("requests", args.id, { status: "approved" });
  },
});
