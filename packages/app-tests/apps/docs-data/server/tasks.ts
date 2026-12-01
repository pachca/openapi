import { AppError, v } from "@pachca/app-sdk/server";
import { mutation, query } from "../_generated/server";
import { isDate } from "../shared/dates";
import { bump } from "./lib/counters";
import { ownProject, ownTask } from "./lib/projects";

const STATUSES: readonly string[] = ["new", "doing", "done"];

export const inStatus = query({
  args: { project: v.id("projects"), status: v.string() },
  handler: async (ctx, args) => {
    await ownProject(ctx, args.project);
    return ctx.db
      .query("tasks")
      .withIndex("by_status", (q) => q.eq("project", args.project).eq("status", args.status))
      .take(100); // по сроку: "due" третье поле индекса
  },
});

const MAX = 500;

export const page = query({
  args: { project: v.id("projects"), limit: v.number() },
  handler: async (ctx, args) => {
    await ownProject(ctx, args.project);
    const limit = Math.min(Math.max(Math.trunc(args.limit), 1), MAX);
    const rows = await ctx.db
      .query("tasks")
      .withIndex("by_project", (q) => q.eq("project", args.project))
      .order("desc") // сначала новые
      .take(limit + 1); // одна лишняя строка говорит, что список не кончился
    return { tasks: rows.slice(0, limit), more: rows.length > limit && limit < MAX };
  },
});

export const add = mutation({
  args: { project: v.id("projects"), text: v.string() },
  returns: v.id("tasks"),
  handler: async (ctx, args) => {
    await ownProject(ctx, args.project);
    const text = args.text.trim();
    if (!text) throw new AppError("Напишите, что сделать", { code: "bad_text", status: 422 });
    const id = await ctx.db.insert("tasks", { project: args.project, text, status: "new" });
    await bump(ctx, `tasks:${args.project}`, 1);
    return id;
  },
});

export const setDue = mutation({
  args: { id: v.id("tasks"), due: v.string() },
  handler: async (ctx, args) => {
    await ownTask(ctx, args.id);
    if (args.due && !isDate(args.due)) throw new AppError("Срок это дата ГГГГ-ММ-ДД", { code: "bad_due", status: 422 });
    await ctx.db.patch("tasks", args.id, { due: args.due || null }); // пустая строка с экрана очищает поле
  },
});

export const setStatus = mutation({
  args: { id: v.id("tasks"), status: v.string() },
  handler: async (ctx, args) => {
    if (!STATUSES.includes(args.status)) throw new AppError("Нет такого статуса", { code: "bad_status", status: 422 });
    await ownTask(ctx, args.id);
    await ctx.db.patch("tasks", args.id, { status: args.status });
  },
});

export const remove = mutation({
  args: { id: v.id("tasks") },
  handler: async (ctx, args) => {
    const task = await ownTask(ctx, args.id);
    await ctx.db.delete("tasks", args.id);
    await bump(ctx, `tasks:${task.project}`, -1);
  },
});

export const importRows = mutation({
  args: {
    project: v.id("projects"),
    rows: v.array(v.object({ text: v.string(), due: v.optional(v.string()) })),
  },
  returns: v.number(),
  handler: async (ctx, args) => {
    await ownProject(ctx, args.project);
    for (const row of args.rows) {
      if (!row.text.trim()) throw new AppError("Есть строка без текста", { code: "bad_row", status: 422 });
      if (row.due && !isDate(row.due)) throw new AppError(`Неверная дата: ${row.due}`, { code: "bad_row", status: 422 });
      await ctx.db.insert("tasks", { project: args.project, text: row.text.trim(), status: "new", due: row.due });
    }
    await bump(ctx, `tasks:${args.project}`, args.rows.length);
    return args.rows.length;
  },
});
