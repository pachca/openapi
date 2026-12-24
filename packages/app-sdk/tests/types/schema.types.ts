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

// Ограничения значений: длина и диапазон на тип не влияют, v.literal даёт точную строку, v.union из них список
const status = v.union(v.literal("open"), v.literal("done"));
const limited = defineSchema({
  cards: defineTable({
    title: v.string({ min: 1, max: 200 }),
    percent: v.number({ min: 0, max: 100, integer: true }),
    status,
    mark: v.optional(v.union(v.literal("red"), v.literal("green"))),
    kind: v.literal("card"),
  }).index("by_status", ["status"]),
});
declare const cards: DbWriter<typeof limited>;
declare const anyText: string;
export async function limits() {
  const id = await cards.insert("cards", { title: "Отчёт", percent: 10, status: "open", kind: "card" });
  await cards.patch("cards", id, { status: "done", mark: null });
  const card = await cards.query("cards").withIndex("by_status", (q) => q.eq("status", "open")).first();
  const status: "open" | "done" | undefined = card?.status;
  const mark: "red" | "green" | undefined = card?.mark;
  // @ts-expect-error строки нет в списке
  await cards.insert("cards", { title: "Отчёт", percent: 10, status: "closed", kind: "card" });
  // @ts-expect-error произвольная строка не значение из списка
  await cards.patch("cards", id, { status: anyText });
  // @ts-expect-error в условие по индексу тоже только значение из списка
  await cards.query("cards").withIndex("by_status", (q) => q.eq("status", "closed")).first();
  return [status, mark];
}
type Exact<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
type ValueOf<V> = V extends Validator<infer T, boolean> ? T : never;
const STATUSES = ["open", "done"] as const;
const nullable = v.union(status, v.null());
const flat = v.union(v.literal("open"), v.literal("done"), v.null());
const mapped = v.union(...STATUSES.map((s) => v.literal(s)));
const scope = v.union(v.literal("all"), v.id("projects"));
const nested = v.object({ list: v.array(status), one: v.optional(v.literal("open")) });
export const exact: [
  Exact<ValueOf<typeof status>, "open" | "done">,
  Exact<ValueOf<typeof nullable>, "open" | "done" | null>,
  Exact<ValueOf<typeof flat>, "open" | "done" | null>,
  Exact<ValueOf<typeof mapped>, "open" | "done">,
  Exact<ValueOf<typeof scope>, "all" | Id<"projects">>,
  Exact<ValueOf<typeof nested>["list"], ("open" | "done")[]>,
  Exact<ValueOf<typeof nested>["one"], "open" | undefined>,
] = [true, true, true, true, true, true, true];
// @ts-expect-error границы строки это min и max
v.string({ maxLength: 200 });
// @ts-expect-error литерал это только строка
v.literal(1);
// @ts-expect-error и не true или false
v.literal(true);
// @ts-expect-error необязательным бывает поле целиком, а не вариант
v.union(v.literal("open"), v.optional(v.literal("done")));

declare const maybeParent: Id<"tasks"> | undefined;
export async function reads() {
  await db.query("tasks").withIndex("by_parent", (q) => q.eq("parent", taskId).eq("project", projectId)).first();
  if (maybeParent) await db.query("tasks").withIndex("by_parent", (q) => q.eq("parent", maybeParent)).first();
  // @ts-expect-error undefined в условие не передать: необязательное поле проверяют до запроса
  await db.query("tasks").withIndex("by_parent", (q) => q.eq("parent", maybeParent)).first();
  // @ts-expect-error поле не с начала индекса
  await db.query("tasks").withIndex("by_parent", (q) => q.eq("project", projectId)).first();
}
