import { err, ok, v } from "@pachca/app-sdk/server";
import { action, query } from "../_generated/server";
import { dayOf } from "../shared/dates";
import { MAX_EXPORT } from "../shared/csv";
import { COLUMNS, PROJECTS } from "../shared/tasks";
import { employee } from "./lib/access";
import { membersOf } from "./people";

/** Задачи для экспорта: названия вместо ключей и имена вместо id, как их прочтёт человек или другая программа. Новые сверху. */
export const rows = query({
  docs: "Все задачи для экспорта в CSV: проект, статус, исполнитель, срок, когда завели и завершили",
  callers: { ui: true },
  db: { read: ["tasks", "people"] },
  args: {},
  handler: async (ctx) => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    const tasks = await ctx.db.query("tasks").order("desc").take(MAX_EXPORT).unwrapOr([]);
    const members = await membersOf(ctx, tasks.flatMap((t) => (t.assignee ? [t.assignee] : [])));
    return ok(tasks.map((t) => ({
      number: t.number,
      title: t.title,
      project: PROJECTS[t.project]?.name ?? t.project,
      status: COLUMNS[t.status] ?? t.status,
      urgent: t.urgent,
      dueOn: t.dueOn ?? "",
      assignee: t.assignee ? members.get(t.assignee)!.name : "",
      assigneeId: t.assignee ?? "",
      createdOn: dayOf(t._creationTime),
      doneOn: t.doneOn ?? "",
    })));
  },
});

/** Файл собирает экран, функция только даёт адрес загрузки. Временный файл платформа удалит через час. */
export const createFile = action({
  docs: "Временный файл с экспортом задач в CSV",
  callers: { ui: true },
  files: "write",
  args: { filename: v.string(), size: v.number(), contentType: v.string() },
  handler: async (ctx, file) => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    return ctx.files.generateUploadUrl({ ...file, temporary: true });
  },
});
