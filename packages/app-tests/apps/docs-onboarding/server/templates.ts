import { type Result, type AppFailure, err, ok, v, type Id } from "@pachca/app-sdk/server";
import { mutation, query, type Ctx } from "../_generated/server";
import { LIMITS, STAGES } from "../shared/plans";
import { employee } from "./lib/access";
import { hr } from "./newcomers";

type Steps = Ctx<{ db: { read: ["steps"] } }>;

const stepsOf = (ctx: Steps, template: Id<"templates">) => ctx.db.query("steps").withIndex("by_template", (q) => q.eq("template", template)).take(LIMITS.steps).unwrapOr([]);

function checkedTitle(raw: string): Result<string, AppFailure> {
  const title = raw.trim();
  if (!title || title.length > LIMITS.title) return err({ code: "bad_title", message: `Название от 1 до ${LIMITS.title} символов` });
  return ok(title);
}

/** Поля шага из формы: общие для нового и изменённого. */
const fields = { stage: v.string(), title: v.string(), minutes: v.number(), text: v.string() };

function checkedStep(args: { stage: string; title: string; minutes: number; text: string }) {
  if (!Object.hasOwn(STAGES, args.stage)) return err({ code: "bad_stage", message: "Выберите этап" });
  if (!Number.isInteger(args.minutes) || args.minutes < 5 || args.minutes > LIMITS.minutes) {
    return err({ code: "bad_minutes", message: `Длительность от 5 до ${LIMITS.minutes} минут` });
  }
  const text = args.text.trim();
  if (text.length > LIMITS.text) return err({ code: "bad_text", message: `Описание до ${LIMITS.text} символов` });
  const checkedTitleResult = checkedTitle(args.title);
  if (checkedTitleResult.isErr()) return err(checkedTitleResult.error);
  return ok({ stage: args.stage, title: checkedTitleResult.value, minutes: args.minutes, text });
}

export const list = query({
  docs: "Шаблоны планов: сколько в каждом шагов и времени",
  callers: { ui: true },
  audiences: [hr],
  db: { read: ["templates", "steps"] },
  args: {},
  handler: async (ctx) => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    const templates = await ctx.db.query("templates").take(LIMITS.templates).unwrapOr([]);
    return ok(await Promise.all(
      templates.map(async (t) => {
        const steps = await stepsOf(ctx, t._id);
        return { id: t._id, title: t.title, steps: steps.length, minutes: steps.reduce((sum, s) => sum + s.minutes, 0) };
      })
    ));
  },
});

export const get = query({
  docs: "Шаблон плана с шагами по порядку",
  callers: { ui: true },
  audiences: [hr],
  db: { read: ["templates", "steps"] },
  args: { id: v.id("templates") },
  handler: async (ctx, { id }) => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    const template = await ctx.db.get("templates", id).unwrapOr(null);
    return ok(template && { ...template, steps: await stepsOf(ctx, id) });
  },
});

export const create = mutation({
  docs: "Новый шаблон плана без шагов",
  callers: { ui: true },
  audiences: [hr],
  db: { write: ["templates"] },
  args: { title: v.string() },
  handler: async (ctx, { title }) => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    if ((await ctx.db.query("templates").take(LIMITS.templates).unwrapOr([])).length >= LIMITS.templates) {
      return err({ code: "too_many", status: 409, message: `Шаблонов не больше ${LIMITS.templates}` });
    }
    const checkedTitleResult = checkedTitle(title);
    if (checkedTitleResult.isErr()) return err(checkedTitleResult.error);
    return ctx.db.insert("templates", { title: checkedTitleResult.value });
  },
});

export const rename = mutation({
  docs: "Меняет название шаблона",
  callers: { ui: true },
  audiences: [hr],
  db: { write: ["templates"] },
  args: { id: v.id("templates"), title: v.string() },
  handler: async (ctx, { id, title }): Promise<Result<null, AppFailure>> => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    if (!(await ctx.db.get("templates", id).unwrapOr(null))) return err({ code: "not_found", status: 404, message: "Шаблон удалили" });
    const checkedTitleResult = checkedTitle(title);
    if (checkedTitleResult.isErr()) return err(checkedTitleResult.error);
    const patchResult = await ctx.db.patch("templates", id, { title: checkedTitleResult.value });
    if (patchResult.isErr()) return err(patchResult.error);
    return ok();
  },
});

/** Планы, собранные по шаблону, остаются: шаги в них свои. */
export const remove = mutation({
  docs: "Удаляет шаблон со всеми шагами. Планы новичков не меняются",
  callers: { ui: true },
  audiences: [hr],
  db: { write: ["templates", "steps"] },
  args: { id: v.id("templates") },
  handler: async (ctx, { id }): Promise<Result<null, AppFailure>> => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    for (const step of await stepsOf(ctx, id)) {
      const deleteResult = await ctx.db.delete("steps", step._id);
      if (deleteResult.isErr()) return err(deleteResult.error);
    }
    if (await ctx.db.get("templates", id).unwrapOr(null)) {
      const deleteResult2 = await ctx.db.delete("templates", id);
      if (deleteResult2.isErr()) return err(deleteResult2.error);
    }
    return ok();
  },
});

export const addStep = mutation({
  docs: "Добавляет шаг в конец этапа шаблона",
  callers: { ui: true },
  audiences: [hr],
  db: { write: ["steps"] },
  args: { template: v.id("templates"), ...fields },
  handler: async (ctx, { template, ...args }): Promise<Result<null, AppFailure>> => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    const stepResult = checkedStep(args);
    if (stepResult.isErr()) return err(stepResult.error);
    const step = stepResult.value;
    const steps = await stepsOf(ctx, template);
    if (steps.length >= LIMITS.steps) return err({ code: "too_many", status: 409, message: `В шаблоне не больше ${LIMITS.steps} шагов` });
    const insertResult = await ctx.db.insert("steps", { ...step, template, order: (steps.at(-1)?.order ?? 0) + 1 });
    if (insertResult.isErr()) return err(insertResult.error);
    return ok();
  },
});

export const updateStep = mutation({
  docs: "Меняет шаг шаблона. Шаг, который перенесли в другой этап, встаёт в его конец",
  callers: { ui: true },
  audiences: [hr],
  db: { write: ["steps"] },
  args: { id: v.id("steps"), ...fields },
  handler: async (ctx, { id, ...args }): Promise<Result<null, AppFailure>> => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    const changedResult = checkedStep(args);
    if (changedResult.isErr()) return err(changedResult.error);
    const changed = changedResult.value;
    const step = await ctx.db.get("steps", id).unwrapOr(null);
    if (!step) return err({ code: "not_found", status: 404, message: "Шаг удалили" });
    const last = step.stage === changed.stage ? undefined : (await stepsOf(ctx, step.template)).at(-1);
    const patchResult = await ctx.db.patch("steps", id, { ...changed, ...(last && { order: last.order + 1 }) });
    if (patchResult.isErr()) return err(patchResult.error);
    return ok();
  },
});

/** Порядок меняют кнопками «Выше» и «Ниже»: на телефоне перетаскивания нет. */
export const moveStep = mutation({
  docs: "Меняет шаг местами с соседним в том же этапе",
  callers: { ui: true },
  audiences: [hr],
  db: { write: ["steps"] },
  args: { id: v.id("steps"), up: v.boolean() },
  handler: async (ctx, { id, up }): Promise<Result<null, AppFailure>> => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    const step = await ctx.db.get("steps", id).unwrapOr(null);
    if (!step) return err({ code: "not_found", status: 404, message: "Шаг удалили" });
    const stage = (await stepsOf(ctx, step.template)).filter((s) => s.stage === step.stage);
    const other = stage[stage.findIndex((s) => s._id === id) + (up ? -1 : 1)];
    if (!other) return ok();
    const patchResult = await ctx.db.patch("steps", id, { order: other.order });
    if (patchResult.isErr()) return err(patchResult.error);
    const patchResult2 = await ctx.db.patch("steps", other._id, { order: step.order });
    if (patchResult2.isErr()) return err(patchResult2.error);
    return ok();
  },
});

export const removeStep = mutation({
  docs: "Удаляет шаг из шаблона",
  callers: { ui: true },
  audiences: [hr],
  db: { write: ["steps"] },
  args: { id: v.id("steps") },
  handler: async (ctx, { id }): Promise<Result<null, AppFailure>> => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    if (await ctx.db.get("steps", id).unwrapOr(null)) {
      const deleteResult = await ctx.db.delete("steps", id);
      if (deleteResult.isErr()) return err(deleteResult.error);
    }
    return ok();
  },
});
