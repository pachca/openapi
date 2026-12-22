import { AppError, doc, v } from "@pachca/app-sdk/server";
import { mutation, query } from "../_generated/server";
import { isDate } from "../shared/dates";
import { bump } from "./lib/counters";
import { ownProject, ownTask } from "./lib/projects";
import schema from "../schema";

const STATUSES: readonly string[] = ["new", "doing", "done"];

export const inStatus = query({
  docs: "Задачи своего проекта в нужном статусе, до 100",
  callers: { ui: true },
  db: { read: ["projects", "tasks"] },
  args: { project: v.id("projects"), status: v.string() },
  handler: async (ctx, args) => {
    await ownProject(ctx, args.project);
    return ctx.db
      .query("tasks")
      .withIndex("by_status", (q) => q.eq("project", args.project).eq("status", args.status))
      .take(100); // по сроку: "due" третье поле индекса
  },
});

export const dueBetween = query({
  docs: "Задачи своего проекта в нужном статусе со сроком в периоде, до 100",
  callers: { ui: true },
  db: { read: ["projects", "tasks"] },
  args: { project: v.id("projects"), status: v.string(), from: v.string(), to: v.string() },
  handler: async (ctx, args) => {
    await ownProject(ctx, args.project);
    return ctx.db
      .query("tasks")
      .withIndex("by_status", (q) =>
        q.eq("project", args.project).eq("status", args.status).gte("due", args.from).lte("due", args.to)
      )
      .take(100); // задач без срока здесь нет
  },
});

const MAX = 500;

export const page = query({
  docs: "Первые задачи своего проекта, новые сверху, и признак, что есть ещё",
  callers: { ui: true, api: true },
  db: { read: ["projects", "tasks"] },
  args: { project: v.id("projects"), limit: v.number() },
  returns: v.object({ tasks: v.array(doc(schema, "tasks")), more: v.boolean() }),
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
  docs: "Добавляет задачу в свой проект и увеличивает счётчик задач",
  callers: { ui: true, api: true },
  db: { read: ["projects"], write: ["tasks", "counters"] },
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
  docs: "Ставит или очищает срок задачи, дата в виде ГГГГ-ММ-ДД",
  callers: { ui: true },
  db: { read: ["projects"], write: ["tasks"] },
  args: { id: v.id("tasks"), due: v.string() },
  handler: async (ctx, args) => {
    await ownTask(ctx, args.id);
    if (args.due && !isDate(args.due)) throw new AppError("Срок это дата ГГГГ-ММ-ДД", { code: "bad_due", status: 422 });
    await ctx.db.patch("tasks", args.id, { due: args.due || null }); // пустая строка с экрана очищает поле
  },
});

export const setStatus = mutation({
  docs: "Меняет статус задачи: new, doing или done",
  callers: { ui: true },
  db: { read: ["projects"], write: ["tasks"] },
  args: { id: v.id("tasks"), status: v.string() },
  handler: async (ctx, args) => {
    if (!STATUSES.includes(args.status)) throw new AppError("Нет такого статуса", { code: "bad_status", status: 422 });
    await ownTask(ctx, args.id);
    await ctx.db.patch("tasks", args.id, { status: args.status });
  },
});

export const remove = mutation({
  docs: "Удаляет задачу из своего проекта и уменьшает счётчик задач",
  callers: { ui: true },
  db: { read: ["projects"], write: ["tasks", "counters"] },
  args: { id: v.id("tasks") },
  handler: async (ctx, args) => {
    const task = await ownTask(ctx, args.id);
    await ctx.db.delete("tasks", args.id);
    await bump(ctx, `tasks:${task.project}`, -1);
  },
});

export const importRows = mutation({
  docs: "Добавляет в свой проект задачи из таблицы одной транзакцией: ошибка в строке отменяет весь импорт",
  callers: { ui: true },
  db: { read: ["projects"], write: ["tasks", "counters"] },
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
