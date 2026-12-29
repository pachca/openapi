import { err, ok, type Result, type AppFailure, doc, v } from "@pachca/app-sdk/server";
import { action, mutation, query } from "../_generated/server";
import { employee } from "./lib/access";
import schema from "../schema";

export const last = query({
  docs: "Последняя заявка",
  callers: { ui: true },
  db: { read: ["requests"] },
  args: {},
  handler: (ctx) => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    return ctx.db.query("requests").order("desc").first();
  },
});

export const page = query({
  docs: "Начало списка заявок, новые сверху, до 200, и признак, что есть ещё",
  callers: { ui: true, api: true },
  db: { read: ["requests"] },
  args: { limit: v.number() },
  returns: v.object({ requests: v.array(doc(schema, "requests")), more: v.boolean() }),
  handler: async (ctx, args) => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    const limit = Math.min(Math.max(Math.trunc(args.limit), 1), 200);
    const rows = await ctx.db
      .query("requests")
      .order("desc")
      .take(limit + 1).unwrapOr([]);
    return ok({ requests: rows.slice(0, limit), more: rows.length > limit && limit < 200 });
  },
});

export const add = mutation({
  docs: "Добавляет заявку с пояснением, сроком и файлами, которые загрузил тот же сотрудник",
  callers: { ui: true, api: true },
  db: { write: ["requests", "attachments"] },
  files: "read",
  args: {
    title: v.string(),
    reason: v.optional(v.string()),
    days: v.optional(v.number()),
    files: v.optional(v.array(v.file())),
  },
  returns: v.id("requests"),
  handler: async (ctx, args) => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    const { id } = employeeResult.value;
    const title = args.title.trim();
    const { reason, days, files = [] } = args;
    if (!title || title.length > 120)
      return err({ code: "bad_title", message: "Название от 1 до 120 символов" });
    if (reason !== undefined && reason.length > 2000)
      return err({ code: "bad_reason", message: "Пояснение до 2000 символов" });
    if (days !== undefined && (!Number.isInteger(days) || days < 1 || days > 365))
      return err({ code: "bad_days", message: "Срок от 1 до 365 дней" });
    if (files.length > 10) return err({ code: "too_many_files", message: "Не больше 10 файлов" });
    // Файл с экрана принимают, только если его загрузил тот же сотрудник
    for (const file of files) {
      const metaResult = await ctx.files.metadata(file);
      if (metaResult.isErr()) return err(metaResult.error);
      const meta = metaResult.value;
      if (meta?.owner !== id) return err({ code: "file_not_found", status: 404, message: "Файл не найден" });
    }
    const requestResult = await ctx.db.insert("requests", { title, reason, days, owner: id });
    if (requestResult.isErr()) return err(requestResult.error);
    const request = requestResult.value;
    for (const file of files) {
      const insertResult = await ctx.db.insert("attachments", { request, file });
      if (insertResult.isErr()) return err(insertResult.error);
    }
    return ok(request);
  },
});

export const upload = action({
  docs: "Открывает загрузку файла к заявке",
  callers: { ui: true },
  files: "write",
  args: { filename: v.string(), size: v.number(), contentType: v.string() },
  handler: async (ctx, file) => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    return ctx.files.generateUploadUrl(file);
  },
});

export const remove = mutation({
  docs: "Удаляет свою заявку вместе с файлами",
  callers: { ui: true },
  db: { write: ["requests", "attachments"] },
  files: "write",
  args: { id: v.id("requests") },
  handler: async (ctx, { id }): Promise<Result<null, AppFailure>> => {
    const meResult = employee(ctx.actor);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    const request = await ctx.db.get("requests", id).unwrapOr(null);
    if (request?.owner !== me.id)
      return err({ code: "forbidden", status: 403, message: "Удалить можно только свою заявку" });
    const attachments = await ctx.db
      .query("attachments")
      .withIndex("by_request", (q) => q.eq("request", id))
      .collect().unwrapOr([]);
    for (const a of attachments) {
      const deleteResult = await ctx.db.delete("attachments", a._id);
      if (deleteResult.isErr()) return err(deleteResult.error);
      const deleteResult2 = await ctx.files.delete(a.file);
      if (deleteResult2.isErr()) return err(deleteResult2.error);
    }
    const deleteResult3 = await ctx.db.delete("requests", id);
    if (deleteResult3.isErr()) return err(deleteResult3.error);
    return ok();
  },
});
