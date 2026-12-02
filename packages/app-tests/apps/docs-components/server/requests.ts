import { AppError, v, type Actor } from "@pachca/app-sdk/server";
import { mutation, query } from "../_generated/server";

/** Сотрудник, который открыл приложение. Гостям оно недоступно. */
function employee(actor: Actor | null): Actor {
  if (!actor || actor.role === "guest" || actor.role === "multi_guest")
    throw new AppError("Приложение доступно только сотрудникам", { code: "forbidden", status: 403 });
  return actor;
}

export const last = query({
  args: {},
  handler: (ctx) => {
    employee(ctx.actor);
    return ctx.db.query("requests").order("desc").first();
  },
});

export const page = query({
  args: { limit: v.number() },
  handler: async (ctx, args) => {
    employee(ctx.actor);
    const limit = Math.min(Math.max(Math.trunc(args.limit), 1), 200);
    const rows = await ctx.db
      .query("requests")
      .order("desc")
      .take(limit + 1);
    return { requests: rows.slice(0, limit), more: rows.length > limit && limit < 200 };
  },
});

export const add = mutation({
  args: {
    title: v.string(),
    reason: v.optional(v.string()),
    days: v.optional(v.number()),
    files: v.optional(v.array(v.file())),
  },
  handler: async (ctx, args): Promise<void> => {
    const { id } = employee(ctx.actor);
    const title = args.title.trim();
    const { reason, days, files = [] } = args;
    if (!title || title.length > 120)
      throw new AppError("Название от 1 до 120 символов", { code: "bad_title" });
    if (reason !== undefined && reason.length > 2000)
      throw new AppError("Пояснение до 2000 символов", { code: "bad_reason" });
    if (days !== undefined && (!Number.isInteger(days) || days < 1 || days > 365))
      throw new AppError("Срок от 1 до 365 дней", { code: "bad_days" });
    if (files.length > 10) throw new AppError("Не больше 10 файлов", { code: "too_many_files" });
    // Файл с экрана принимают, только если его загрузил тот же сотрудник
    for (const file of files) {
      const meta = await ctx.files.metadata(file);
      if (meta?.owner !== id) throw new AppError("Файл не найден", { code: "file_not_found", status: 404 });
    }
    const request = await ctx.db.insert("requests", { title, reason, days, owner: id });
    for (const file of files) await ctx.db.insert("attachments", { request, file });
  },
});

export const remove = mutation({
  args: { id: v.id("requests") },
  handler: async (ctx, { id }): Promise<void> => {
    const me = employee(ctx.actor);
    const request = await ctx.db.get("requests", id);
    if (request?.owner !== me.id)
      throw new AppError("Удалить можно только свою заявку", { code: "forbidden", status: 403 });
    const attachments = await ctx.db
      .query("attachments")
      .withIndex("by_request", (q) => q.eq("request", id))
      .collect();
    for (const a of attachments) {
      await ctx.db.delete("attachments", a._id);
      await ctx.files.delete(a.file);
    }
    await ctx.db.delete("requests", id);
  },
});
