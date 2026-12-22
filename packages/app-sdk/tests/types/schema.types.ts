import { defineSchema, defineTable, v, type DbWriter, type Doc, type Id, type Validator } from "../../src/server.ts";

const schema = defineSchema({
  projects: defineTable({ name: v.string() }),
  tasks: defineTable({ project: v.ref("projects"), parent: v.optional(v.ref("tasks")), legacy: v.id("projects") })
    .index("by_parent", ["parent", "project"]),
});
type S = typeof schema;
type Task = Doc<S, "tasks">;

declare const task: Task;
declare const projectId: Id<"projects">;
declare const taskId: Id<"tasks">;

export const same: Id<"projects"> = task.project;
export const legacy: Task["project"] = task.legacy;
export const parent: Id<"tasks"> | undefined = task.parent;
export const ok: Pick<Task, "project" | "legacy"> = { project: projectId, legacy: projectId };
// @ts-expect-error ссылка на другую таблицу
export const wrongTable: Task["project"] = taskId;
// @ts-expect-error число не id
export const plainNumber: Task["project"] = 5;
export const refSchema: { readonly [key: string]: unknown } = v.ref("projects").schema;

declare const db: DbWriter<S>;
export async function writes() {
  await db.insert("tasks", { project: projectId, legacy: projectId });
  await db.patch("tasks", taskId, { parent: taskId });
  await db.patch("tasks", taskId, { parent: null });
  // @ts-expect-error обязательное поле очистить нельзя
  await db.patch("tasks", taskId, { project: null });
  // @ts-expect-error в поле v.ref("projects") id задачи
  await db.insert("tasks", { project: taskId, legacy: projectId });
}

// Ограничения значений: длина и диапазон на тип не влияют, v.enum даёт точные строки
const STATUSES = ["open", "done"] as const;
const limited = defineSchema({
  cards: defineTable({
    title: v.string({ min: 1, max: 200 }),
    percent: v.number({ min: 0, max: 100, integer: true }),
    status: v.enum(STATUSES),
    mark: v.optional(v.enum(["red", "green"])),
  }).index("by_status", ["status"]),
});
declare const cards: DbWriter<typeof limited>;
declare const anyText: string;
export async function limits() {
  const id = await cards.insert("cards", { title: "Отчёт", percent: 10, status: "open" });
  await cards.patch("cards", id, { status: "done", mark: null });
  const card = await cards.query("cards").withIndex("by_status", (q) => q.eq("status", "open")).first();
  const status: "open" | "done" | undefined = card?.status;
  const mark: "red" | "green" | undefined = card?.mark;
  // @ts-expect-error строки нет в списке
  await cards.insert("cards", { title: "Отчёт", percent: 10, status: "closed" });
  // @ts-expect-error произвольная строка не значение из списка
  await cards.patch("cards", id, { status: anyText });
  // @ts-expect-error в условие по индексу тоже только значение из списка
  await cards.query("cards").withIndex("by_status", (q) => q.eq("status", "closed")).first();
  return [status, mark];
}
export const nullable: Validator<"open" | "done" | null, false> = v.union(v.enum(STATUSES), v.null());
// @ts-expect-error границы строки это min и max
v.string({ maxLength: 200 });
// @ts-expect-error в списке хотя бы одно значение
v.enum([]);
declare const loose: string[];
// @ts-expect-error список из переменной объявляют as const, иначе значения это просто string
v.enum(loose);

declare const maybeParent: Id<"tasks"> | undefined;
export async function reads() {
  await db.query("tasks").withIndex("by_parent", (q) => q.eq("parent", taskId).eq("project", projectId)).first();
  if (maybeParent) await db.query("tasks").withIndex("by_parent", (q) => q.eq("parent", maybeParent)).first();
  // @ts-expect-error undefined в условие не передать: необязательное поле проверяют до запроса
  await db.query("tasks").withIndex("by_parent", (q) => q.eq("parent", maybeParent)).first();
  // @ts-expect-error поле не с начала индекса
  await db.query("tasks").withIndex("by_parent", (q) => q.eq("project", projectId)).first();
}
