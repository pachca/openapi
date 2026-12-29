import { err, ok, doc, v } from "@pachca/app-sdk/server";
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
    const ownProjectResult = await ownProject(ctx, args.project);
    if (ownProjectResult.isErr()) return err(ownProjectResult.error);
    return ctx.db
      .query("tasks")
      .withIndex("by_status", (q) => q.eq("project", args.project).eq("status", args.status))
      .take(100); // по сроку: "due" третье поле индекса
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
    const ownProjectResult = await ownProject(ctx, args.project);
    if (ownProjectResult.isErr()) return err(ownProjectResult.error);
    const limit = Math.min(Math.max(Math.trunc(args.limit), 1), MAX);
    const rows = await ctx.db
      .query("tasks")
      .withIndex("by_project", (q) => q.eq("project", args.project))
      .order("desc") // сначала новые
      .take(limit + 1).unwrapOr([]); // одна лишняя строка говорит, что список не кончился
    return ok({ tasks: rows.slice(0, limit), more: rows.length > limit && limit < MAX });
  },
});

export const add = mutation({
  docs: "Добавляет задачу в свой проект и увеличивает счётчик задач",
  callers: { ui: true, api: true },
  db: { read: ["projects"], write: ["tasks", "counters"] },
  args: { project: v.id("projects"), text: v.string() },
  returns: v.id("tasks"),
  handler: async (ctx, args) => {
    const ownProjectResult = await ownProject(ctx, args.project);
    if (ownProjectResult.isErr()) return err(ownProjectResult.error);
    const text = args.text.trim();
    if (!text) return err({ code: "bad_text", status: 422, message: "Напишите, что сделать" });
    const idResult = await ctx.db.insert("tasks", { project: args.project, text, status: "new" });
    if (idResult.isErr()) return err(idResult.error);
    const id = idResult.value;
    const bumpResult = await bump(ctx, `tasks:${args.project}`, 1);
    if (bumpResult.isErr()) return err(bumpResult.error);
    return ok(id);
  },
});

export const setDue = mutation({
  docs: "Ставит или очищает срок задачи, дата в виде ГГГГ-ММ-ДД",
  callers: { ui: true },
  db: { read: ["projects"], write: ["tasks"] },
  args: { id: v.id("tasks"), due: v.string() },
  handler: async (ctx, args) => {
    const ownTaskResult = await ownTask(ctx, args.id);
    if (ownTaskResult.isErr()) return err(ownTaskResult.error);
    if (args.due && !isDate(args.due)) return err({ code: "bad_due", status: 422, message: "Срок это дата ГГГГ-ММ-ДД" });
    const patchResult = await ctx.db.patch("tasks", args.id, { due: args.due || null });
    if (patchResult.isErr()) return err(patchResult.error); // пустая строка с экрана очищает поле
    return ok();
  },
});

export const setStatus = mutation({
  docs: "Меняет статус задачи: new, doing или done",
  callers: { ui: true },
  db: { read: ["projects"], write: ["tasks"] },
  args: { id: v.id("tasks"), status: v.string() },
  handler: async (ctx, args) => {
    if (!STATUSES.includes(args.status)) return err({ code: "bad_status", status: 422, message: "Нет такого статуса" });
    const ownTaskResult = await ownTask(ctx, args.id);
    if (ownTaskResult.isErr()) return err(ownTaskResult.error);
    const patchResult = await ctx.db.patch("tasks", args.id, { status: args.status });
    if (patchResult.isErr()) return err(patchResult.error);
    return ok();
  },
});

export const remove = mutation({
  docs: "Удаляет задачу из своего проекта и уменьшает счётчик задач",
  callers: { ui: true },
  db: { read: ["projects"], write: ["tasks", "counters"] },
  args: { id: v.id("tasks") },
  handler: async (ctx, args) => {
    const taskResult = await ownTask(ctx, args.id);
    if (taskResult.isErr()) return err(taskResult.error);
    const task = taskResult.value;
    const deleteResult = await ctx.db.delete("tasks", args.id);
    if (deleteResult.isErr()) return err(deleteResult.error);
    const bumpResult = await bump(ctx, `tasks:${task.project}`, -1);
    if (bumpResult.isErr()) return err(bumpResult.error);
    return ok();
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
    const ownProjectResult = await ownProject(ctx, args.project);
    if (ownProjectResult.isErr()) return err(ownProjectResult.error);
    for (const row of args.rows) {
      if (!row.text.trim()) return err({ code: "bad_row", status: 422, message: "Есть строка без текста" });
      if (row.due && !isDate(row.due)) return err({ code: "bad_row", status: 422, message: `Неверная дата: ${row.due}` });
      const insertResult = await ctx.db.insert("tasks", { project: args.project, text: row.text.trim(), status: "new", due: row.due });
      if (insertResult.isErr()) return err(insertResult.error);
    }
    const bumpResult = await bump(ctx, `tasks:${args.project}`, args.rows.length);
    if (bumpResult.isErr()) return err(bumpResult.error);
    return ok(args.rows.length);
  },
});
