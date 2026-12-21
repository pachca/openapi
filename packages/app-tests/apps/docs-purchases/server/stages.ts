import { AppError, audience, v, type Actor } from "@pachca/app-sdk/server";
import { mutation, query, type Ctx } from "../_generated/server";
import { DEFAULT_STAGES, LIMITS, MAX_STAGES, isColor, type Stage } from "../shared/board";
import { employee } from "./lib/access";

/** Редакторы этапов: им открыты настройки доски. Заявки двигает, правит и дополняет счётом любой сотрудник. */
export const editors = audience({ name: "Редакторы этапов", docs: "Меняют этапы доски: добавляют, переименовывают, перекрашивают, переставляют и убирают" });

/** Этапы доски по порядку. Первый: сюда заводят заявку. Последний: оплаченные, там прикладывают счёт. */
export async function stagesOf(ctx: Ctx<{ db: { read: ["stages"] } }>): Promise<Stage[]> {
  const saved = await ctx.db.query("stages").withIndex("by_order").take(MAX_STAGES);
  if (!saved.length) return DEFAULT_STAGES;
  return saved.map((s) => ({ key: s.key, name: s.name, color: s.color }));
}

type Write = Ctx<{ db: { write: ["stages"] } }>;

/** Этапы записями базы: при первой правке переносит туда этапы по умолчанию. */
async function saved(ctx: Write) {
  const rows = await ctx.db.query("stages").withIndex("by_order").take(MAX_STAGES);
  if (rows.length) return rows;
  for (const [order, stage] of DEFAULT_STAGES.entries()) await ctx.db.insert("stages", { ...stage, order });
  return ctx.db.query("stages").withIndex("by_order").take(MAX_STAGES);
}

function admin(actor: Actor | null) {
  employee(actor); // остальное решает аудитория editors у функции
}

function checked(args: { name: string; color: string }) {
  const name = args.name.trim();
  if (!name || name.length > LIMITS.stage) throw new AppError(`Название этапа от 1 до ${LIMITS.stage} символов`, { code: "bad_name" });
  if (!isColor(args.color)) throw new AppError("Выберите цвет этапа", { code: "bad_color" });
  return { name, color: args.color };
}

async function find(ctx: Write, key: string) {
  const rows = await saved(ctx);
  const i = rows.findIndex((s) => s.key === key);
  if (i < 0) throw new AppError("Этап уже удалили", { code: "not_found", status: 404 });
  return { rows, i, stage: rows[i]! };
}

/** Этапы для окна «Настройки». */
export const list = query({
  docs: "Этапы доски для окна настроек, только редакторы этапов",
  callers: { ui: true },
  audiences: [editors],
  db: { read: ["stages"] },
  args: {},
  handler: async (ctx) => {
    admin(ctx.actor);
    return stagesOf(ctx);
  },
});

/** Окно «Настройки»: весь список этапов разом. Строка со своим ключом правит этап, без него добавляет, пропавшая удаляет пустой. */
export const save = mutation({
  docs: "Сохраняет этапы доски из окна настроек: названия, цвета, порядок, новые и удалённые, только редакторы этапов",
  callers: { ui: true },
  audiences: [editors],
  db: { read: ["requests"], write: ["stages"] },
  args: { stages: v.array(v.object({ key: v.string(), name: v.string(), color: v.string() })) },
  handler: async (ctx, { stages }): Promise<void> => {
    admin(ctx.actor);
    if (!stages.length) throw new AppError("На доске должен остаться хотя бы один этап", { code: "last_stage" });
    if (stages.length > MAX_STAGES) throw new AppError(`Максимум ${MAX_STAGES} этапов`, { code: "too_many" });
    const next = stages.map((s) => ({ key: s.key, ...checked(s) }));
    const rows = await saved(ctx);
    for (const row of rows) {
      if (next.some((s) => s.key === row.key)) continue;
      // заявки без этапа пропали бы с доски
      const used = await ctx.db.query("requests").withIndex("by_status", (q) => q.eq("status", row.key)).first();
      if (used) throw new AppError(`Сначала перенесите заявки из этапа «${row.name}»`, { code: "not_empty", status: 409 });
      await ctx.db.delete("stages", row._id);
    }
    for (const [order, stage] of next.entries()) {
      const row = rows.find((r) => r.key === stage.key);
      if (row) await ctx.db.patch("stages", row._id, { name: stage.name, color: stage.color, order });
      else await ctx.db.insert("stages", { key: `s${Math.random().toString(36).slice(2, 10)}`, name: stage.name, color: stage.color, order });
    }
  },
});

export const update = mutation({
  docs: "Меняет название и цвет этапа, только редакторы этапов",
  callers: { ui: true },
  audiences: [editors],
  db: { write: ["stages"] },
  args: { key: v.string(), name: v.string(), color: v.string() },
  handler: async (ctx, { key, ...args }): Promise<void> => {
    admin(ctx.actor);
    const changed = checked(args);
    const { stage } = await find(ctx, key);
    await ctx.db.patch("stages", stage._id, changed);
  },
});

/** Этап меняется местами с соседним. Новые заявки попадают в тот, что встал первым. */
export const reorder = mutation({
  docs: "Ставит этап на новое место на доске, только редакторы этапов",
  callers: { ui: true },
  audiences: [editors],
  db: { write: ["stages"] },
  args: { key: v.string(), to: v.number() }, // новое место с нуля
  handler: async (ctx, { key, to }): Promise<void> => {
    admin(ctx.actor);
    const { rows, i, stage } = await find(ctx, key);
    if (!Number.isInteger(to) || to < 0 || to >= rows.length) throw new AppError("Такого места на доске нет", { code: "bad_place" });
    const next = rows.filter((_, j) => j !== i);
    next.splice(to, 0, stage);
    for (const [order, row] of next.entries()) if (row.order !== order) await ctx.db.patch("stages", row._id, { order });
  },
});

/** Удалить можно только пустой этап: заявки без этапа пропали бы с доски. */
export const remove = mutation({
  docs: "Удаляет этап без заявок, только редакторы этапов",
  callers: { ui: true },
  audiences: [editors],
  db: { read: ["requests"], write: ["stages"] },
  args: { key: v.string() },
  handler: async (ctx, { key }): Promise<void> => {
    admin(ctx.actor);
    const { rows, stage } = await find(ctx, key);
    if (rows.length === 1) throw new AppError("На доске должен остаться хотя бы один этап", { code: "last_stage" });
    if (await ctx.db.query("requests").withIndex("by_status", (q) => q.eq("status", key)).first()) {
      throw new AppError(`Сначала перенесите заявки из этапа «${stage.name}»`, { code: "not_empty", status: 409 });
    }
    await ctx.db.delete("stages", stage._id);
  },
});
