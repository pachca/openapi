import { AppError, v, type Id } from "@pachca/app-sdk/server";
import { mutation, query, type Ctx } from "../_generated/server";
import { LIMITS, STAGES } from "../shared/plans";
import { employee } from "./lib/access";
import { hr } from "./newcomers";

type Steps = Ctx<{ db: { read: ["steps"] } }>;

const stepsOf = (ctx: Steps, template: Id<"templates">) => ctx.db.query("steps").withIndex("by_template", (q) => q.eq("template", template)).take(LIMITS.steps);

function checkedTitle(raw: string): string {
  const title = raw.trim();
  if (!title || title.length > LIMITS.title) throw new AppError(`Название от 1 до ${LIMITS.title} символов`, { code: "bad_title" });
  return title;
}

/** Поля шага из формы: общие для нового и изменённого. */
const fields = { stage: v.string(), title: v.string(), minutes: v.number(), text: v.string() };

function checkedStep(args: { stage: string; title: string; minutes: number; text: string }) {
  if (!Object.hasOwn(STAGES, args.stage)) throw new AppError("Выберите этап", { code: "bad_stage" });
  if (!Number.isInteger(args.minutes) || args.minutes < 5 || args.minutes > LIMITS.minutes) {
    throw new AppError(`Длительность от 5 до ${LIMITS.minutes} минут`, { code: "bad_minutes" });
  }
  const text = args.text.trim();
  if (text.length > LIMITS.text) throw new AppError(`Описание до ${LIMITS.text} символов`, { code: "bad_text" });
  return { stage: args.stage, title: checkedTitle(args.title), minutes: args.minutes, text };
}

export const list = query({
  docs: "Шаблоны планов: сколько в каждом шагов и времени",
  callers: { ui: true },
  audiences: [hr],
  db: { read: ["templates", "steps"] },
  args: {},
  handler: async (ctx) => {
    employee(ctx.actor);
    const templates = await ctx.db.query("templates").take(LIMITS.templates);
    return Promise.all(
      templates.map(async (t) => {
        const steps = await stepsOf(ctx, t._id);
        return { id: t._id, title: t.title, steps: steps.length, minutes: steps.reduce((sum, s) => sum + s.minutes, 0) };
      })
    );
  },
});

export const get = query({
  docs: "Шаблон плана с шагами по порядку",
  callers: { ui: true },
  audiences: [hr],
  db: { read: ["templates", "steps"] },
  args: { id: v.id("templates") },
  handler: async (ctx, { id }) => {
    employee(ctx.actor);
    const template = await ctx.db.get("templates", id);
    return template && { ...template, steps: await stepsOf(ctx, id) };
  },
});

export const create = mutation({
  docs: "Новый шаблон плана без шагов",
  callers: { ui: true },
  audiences: [hr],
  db: { write: ["templates"] },
  args: { title: v.string() },
  handler: async (ctx, { title }) => {
    employee(ctx.actor);
    if ((await ctx.db.query("templates").take(LIMITS.templates)).length >= LIMITS.templates) {
      throw new AppError(`Шаблонов не больше ${LIMITS.templates}`, { code: "too_many", status: 409 });
    }
    return ctx.db.insert("templates", { title: checkedTitle(title) });
  },
});

export const rename = mutation({
  docs: "Меняет название шаблона",
  callers: { ui: true },
  audiences: [hr],
  db: { write: ["templates"] },
  args: { id: v.id("templates"), title: v.string() },
  handler: async (ctx, { id, title }): Promise<void> => {
    employee(ctx.actor);
    if (!(await ctx.db.get("templates", id))) throw new AppError("Шаблон удалили", { code: "not_found", status: 404 });
    await ctx.db.patch("templates", id, { title: checkedTitle(title) });
  },
});

/** Планы, собранные по шаблону, остаются: шаги в них свои. */
export const remove = mutation({
  docs: "Удаляет шаблон со всеми шагами. Планы новичков не меняются",
  callers: { ui: true },
  audiences: [hr],
  db: { write: ["templates", "steps"] },
  args: { id: v.id("templates") },
  handler: async (ctx, { id }): Promise<void> => {
    employee(ctx.actor);
    for (const step of await stepsOf(ctx, id)) await ctx.db.delete("steps", step._id);
    if (await ctx.db.get("templates", id)) await ctx.db.delete("templates", id);
  },
});

export const addStep = mutation({
  docs: "Добавляет шаг в конец этапа шаблона",
  callers: { ui: true },
  audiences: [hr],
  db: { write: ["steps"] },
  args: { template: v.id("templates"), ...fields },
  handler: async (ctx, { template, ...args }): Promise<void> => {
    employee(ctx.actor);
    const step = checkedStep(args);
    const steps = await stepsOf(ctx, template);
    if (steps.length >= LIMITS.steps) throw new AppError(`В шаблоне не больше ${LIMITS.steps} шагов`, { code: "too_many", status: 409 });
    await ctx.db.insert("steps", { ...step, template, order: (steps.at(-1)?.order ?? 0) + 1 });
  },
});

export const updateStep = mutation({
  docs: "Меняет шаг шаблона. Шаг, который перенесли в другой этап, встаёт в его конец",
  callers: { ui: true },
  audiences: [hr],
  db: { write: ["steps"] },
  args: { id: v.id("steps"), ...fields },
  handler: async (ctx, { id, ...args }): Promise<void> => {
    employee(ctx.actor);
    const changed = checkedStep(args);
    const step = await ctx.db.get("steps", id);
    if (!step) throw new AppError("Шаг удалили", { code: "not_found", status: 404 });
    const last = step.stage === changed.stage ? undefined : (await stepsOf(ctx, step.template)).at(-1);
    await ctx.db.patch("steps", id, { ...changed, ...(last && { order: last.order + 1 }) });
  },
});

/** Порядок меняют кнопками «Выше» и «Ниже»: на телефоне перетаскивания нет. */
export const moveStep = mutation({
  docs: "Меняет шаг местами с соседним в том же этапе",
  callers: { ui: true },
  audiences: [hr],
  db: { write: ["steps"] },
  args: { id: v.id("steps"), up: v.boolean() },
  handler: async (ctx, { id, up }): Promise<void> => {
    employee(ctx.actor);
    const step = await ctx.db.get("steps", id);
    if (!step) throw new AppError("Шаг удалили", { code: "not_found", status: 404 });
    const stage = (await stepsOf(ctx, step.template)).filter((s) => s.stage === step.stage);
    const other = stage[stage.findIndex((s) => s._id === id) + (up ? -1 : 1)];
    if (!other) return;
    await ctx.db.patch("steps", id, { order: other.order });
    await ctx.db.patch("steps", other._id, { order: step.order });
  },
});

export const removeStep = mutation({
  docs: "Удаляет шаг из шаблона",
  callers: { ui: true },
  audiences: [hr],
  db: { write: ["steps"] },
  args: { id: v.id("steps") },
  handler: async (ctx, { id }): Promise<void> => {
    employee(ctx.actor);
    if (await ctx.db.get("steps", id)) await ctx.db.delete("steps", id);
  },
});
