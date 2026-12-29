import { ok, err, type Result, type AppFailure, audience, v, type Actor } from "@pachca/app-sdk/server";
import { mutation, query, type Ctx } from "../_generated/server";
import { DEFAULT_STAGES, LIMITS, MAX_STAGES, isColor, type Stage } from "../shared/board";
import { employee } from "./lib/access";

/** Редакторы этапов: им открыты настройки доски. Заявки двигает, правит и дополняет счётом любой сотрудник. */
export const editors = audience({ name: "Редакторы этапов", docs: "Меняют этапы доски: добавляют, переименовывают, перекрашивают, переставляют и убирают" });

/** Этапы доски по порядку. Первый: сюда заводят заявку. Последний: оплаченные, там прикладывают счёт. */
export async function stagesOf(ctx: Ctx<{ db: { read: ["stages"] } }>): Promise<Stage[]> {
  const saved = await ctx.db.query("stages").withIndex("by_order").take(MAX_STAGES).unwrapOr([]);
  if (!saved.length) return DEFAULT_STAGES;
  return saved.map((s) => ({ key: s.key, name: s.name, color: s.color }));
}

type Write = Ctx<{ db: { write: ["stages"] } }>;

/** Этапы записями базы: при первой правке переносит туда этапы по умолчанию. */
async function saved(ctx: Write) {
  const rows = await ctx.db.query("stages").withIndex("by_order").take(MAX_STAGES).unwrapOr([]);
  if (rows.length) return ok(rows);
  for (const [order, stage] of DEFAULT_STAGES.entries()) {
    const insertResult = await ctx.db.insert("stages", { ...stage, order });
    if (insertResult.isErr()) return err(insertResult.error);
  }
  return ctx.db.query("stages").withIndex("by_order").take(MAX_STAGES);
}

function admin(actor: Actor | null) {
  const employeeResult = employee(actor);
  if (employeeResult.isErr()) return err(employeeResult.error); // остальное решает аудитория editors у функции
  return ok();
}

function checked(args: { name: string; color: string }) {
  const name = args.name.trim();
  if (!name || name.length > LIMITS.stage) return err({ code: "bad_name", message: `Название этапа от 1 до ${LIMITS.stage} символов` });
  if (!isColor(args.color)) return err({ code: "bad_color", message: "Выберите цвет этапа" });
  return ok({ name, color: args.color });
}

async function find(ctx: Write, key: string) {
  const rowsResult = await saved(ctx);
  if (rowsResult.isErr()) return err(rowsResult.error);
  const rows = rowsResult.value;
  const i = rows.findIndex((s) => s.key === key);
  if (i < 0) return err({ code: "not_found", status: 404, message: "Этап уже удалили" });
  return ok({ rows, i, stage: rows[i]! });
}

/** Этапы для окна «Настройки». */
export const list = query({
  docs: "Этапы доски для окна настроек, только редакторы этапов",
  callers: { ui: true },
  audiences: [editors],
  db: { read: ["stages"] },
  args: {},
  handler: async (ctx) => {
    const adminResult = admin(ctx.actor);
    if (adminResult.isErr()) return err(adminResult.error);
    return ok(await stagesOf(ctx));
  },
});

/** Окно «Настройки»: весь список этапов разом. Строка со своим ключом правит этап, без него добавляет, пропавшая удаляет пустой. */
export const save = mutation({
  docs: "Сохраняет этапы доски из окна настроек: названия, цвета, порядок, новые и удалённые, только редакторы этапов",
  callers: { ui: true },
  audiences: [editors],
  db: { read: ["requests"], write: ["stages"] },
  args: { stages: v.array(v.object({ key: v.string(), name: v.string(), color: v.string() })) },
  handler: async (ctx, { stages }): Promise<Result<null, AppFailure>> => {
    const adminResult = admin(ctx.actor);
    if (adminResult.isErr()) return err(adminResult.error);
    if (!stages.length) return err({ code: "last_stage", message: "На доске должен остаться хотя бы один этап" });
    if (stages.length > MAX_STAGES) return err({ code: "too_many", message: `Максимум ${MAX_STAGES} этапов` });
    const next = [];
    for (const stage of stages) {
      const values = checked(stage);
      if (values.isErr()) return err(values.error);
      next.push({ key: stage.key, ...values.value });
    }
    const rowsResult = await saved(ctx);
    if (rowsResult.isErr()) return err(rowsResult.error);
    const rows = rowsResult.value;
    for (const row of rows) {
      if (next.some((s) => s.key === row.key)) continue;
      // заявки без этапа пропали бы с доски
      const used = await ctx.db.query("requests").withIndex("by_status", (q) => q.eq("status", row.key)).first().unwrapOr(null);
      if (used) return err({ code: "not_empty", status: 409, message: `Сначала перенесите заявки из этапа «${row.name}»` });
      const deleteResult = await ctx.db.delete("stages", row._id);
      if (deleteResult.isErr()) return err(deleteResult.error);
    }
    for (const [order, stage] of next.entries()) {
      const row = rows.find((r) => r.key === stage.key);
      if (row) {
        const patchResult = await ctx.db.patch("stages", row._id, { name: stage.name, color: stage.color, order });
        if (patchResult.isErr()) return err(patchResult.error);
      } else {
        const insertResult = await ctx.db.insert("stages", { key: `s${Math.random().toString(36).slice(2, 10)}`, name: stage.name, color: stage.color, order });
        if (insertResult.isErr()) return err(insertResult.error);
      }
    }
    return ok();
  },
});

export const update = mutation({
  docs: "Меняет название и цвет этапа, только редакторы этапов",
  callers: { ui: true },
  audiences: [editors],
  db: { write: ["stages"] },
  args: { key: v.string(), name: v.string(), color: v.string() },
  handler: async (ctx, { key, ...args }): Promise<Result<null, AppFailure>> => {
    const adminResult = admin(ctx.actor);
    if (adminResult.isErr()) return err(adminResult.error);
    const changedResult = checked(args);
    if (changedResult.isErr()) return err(changedResult.error);
    const changed = changedResult.value;
    const findResult = await find(ctx, key);
    if (findResult.isErr()) return err(findResult.error);
    const { stage } = findResult.value;
    const patchResult = await ctx.db.patch("stages", stage._id, changed);
    if (patchResult.isErr()) return err(patchResult.error);
    return ok();
  },
});

/** Этап меняется местами с соседним. Новые заявки попадают в тот, что встал первым. */
export const reorder = mutation({
  docs: "Ставит этап на новое место на доске, только редакторы этапов",
  callers: { ui: true },
  audiences: [editors],
  db: { write: ["stages"] },
  args: { key: v.string(), to: v.number() }, // новое место с нуля
  handler: async (ctx, { key, to }): Promise<Result<null, AppFailure>> => {
    const adminResult = admin(ctx.actor);
    if (adminResult.isErr()) return err(adminResult.error);
    const findResult = await find(ctx, key);
    if (findResult.isErr()) return err(findResult.error);
    const { rows, i, stage } = findResult.value;
    if (!Number.isInteger(to) || to < 0 || to >= rows.length) return err({ code: "bad_place", message: "Такого места на доске нет" });
    const next = rows.filter((_, j) => j !== i);
    next.splice(to, 0, stage);
    for (const [order, row] of next.entries()) if (row.order !== order) {
      const patchResult = await ctx.db.patch("stages", row._id, { order });
      if (patchResult.isErr()) return err(patchResult.error);
    }
    return ok();
  },
});

/** Удалить можно только пустой этап: заявки без этапа пропали бы с доски. */
export const remove = mutation({
  docs: "Удаляет этап без заявок, только редакторы этапов",
  callers: { ui: true },
  audiences: [editors],
  db: { read: ["requests"], write: ["stages"] },
  args: { key: v.string() },
  handler: async (ctx, { key }): Promise<Result<null, AppFailure>> => {
    const adminResult = admin(ctx.actor);
    if (adminResult.isErr()) return err(adminResult.error);
    const findResult = await find(ctx, key);
    if (findResult.isErr()) return err(findResult.error);
    const { rows, stage } = findResult.value;
    if (rows.length === 1) return err({ code: "last_stage", message: "На доске должен остаться хотя бы один этап" });
    if (await ctx.db.query("requests").withIndex("by_status", (q) => q.eq("status", key)).first().unwrapOr(null)) {
      return err({ code: "not_empty", status: 409, message: `Сначала перенесите заявки из этапа «${stage.name}»` });
    }
    const deleteResult = await ctx.db.delete("stages", stage._id);
    if (deleteResult.isErr()) return err(deleteResult.error);
    return ok();
  },
});
