import { err, ok, type Result, type AppFailure, v } from "@pachca/app-sdk/server";
import { mutation, query } from "../_generated/server";
import { KINDS, LIMITS } from "../shared/plans";
import { employee } from "./lib/access";
import { hr } from "./newcomers";

/** Поля материала, проверенные и обрезанные: пустое пояснение не пишется. */
function checked(args: { title: string; kind: string; url: string; note?: string }) {
  const title = args.title.trim();
  const note = args.note?.trim() ?? "";
  if (!title || title.length > LIMITS.title) return err({ code: "bad_title", message: `Название от 1 до ${LIMITS.title} символов` });
  if (!Object.hasOwn(KINDS, args.kind)) return err({ code: "bad_kind", message: "Выберите, курс это или документ" });
  if (!/^https:\/\/\S+$/.test(args.url.trim())) return err({ code: "bad_url", message: "Ссылка начинается с https://" });
  if (note.length > 200) return err({ code: "bad_note", message: "Пояснение до 200 символов" });
  return ok({ title, kind: args.kind, url: args.url.trim(), note: note || undefined });
}

export const list = query({
  docs: "Курсы и документы для новичков",
  callers: { ui: true },
  db: { read: ["materials"] },
  args: {},
  handler: async (ctx) => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    return ctx.db.query("materials").take(LIMITS.materials);
  },
});

export const add = mutation({
  docs: "Добавляет курс или документ со ссылкой",
  callers: { ui: true },
  audiences: [hr],
  db: { write: ["materials"] },
  args: { title: v.string(), kind: v.string(), url: v.string(), note: v.optional(v.string()) },
  handler: async (ctx, args): Promise<Result<null, AppFailure>> => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    const fieldsResult = checked(args);
    if (fieldsResult.isErr()) return err(fieldsResult.error);
    const fields = fieldsResult.value;
    if ((await ctx.db.query("materials").take(LIMITS.materials).unwrapOr([])).length >= LIMITS.materials) {
      return err({ code: "too_many", status: 409, message: `Материалов не больше ${LIMITS.materials}` });
    }
    const { note, ...rest } = fields;
    const insertResult = await ctx.db.insert("materials", { ...rest, ...(note && { note }) });
    if (insertResult.isErr()) return err(insertResult.error);
    return ok();
  },
});

/** Правка материала: название, вид, ссылка и пояснение. Шаги планов ссылаются на него по адресу, поэтому новая ссылка видна сразу. */
export const update = mutation({
  docs: "Меняет название, вид, ссылку и пояснение материала",
  callers: { ui: true },
  audiences: [hr],
  db: { write: ["materials"] },
  args: { id: v.id("materials"), title: v.string(), kind: v.string(), url: v.string(), note: v.optional(v.string()) },
  handler: async (ctx, { id, ...args }): Promise<Result<null, AppFailure>> => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    if (!(await ctx.db.get("materials", id).unwrapOr(null))) return err({ code: "not_found", status: 404, message: "Материал уже убрали" });
    const fieldsResult = checked(args);
    if (fieldsResult.isErr()) return err(fieldsResult.error);
    const fields = fieldsResult.value;
    const patchResult = await ctx.db.patch("materials", id, { ...fields, note: fields.note ?? null });
    if (patchResult.isErr()) return err(patchResult.error);
    return ok();
  },
});

export const remove = mutation({
  docs: "Убирает материал",
  callers: { ui: true },
  audiences: [hr],
  db: { write: ["materials"] },
  args: { id: v.id("materials") },
  handler: async (ctx, { id }): Promise<Result<null, AppFailure>> => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    if (await ctx.db.get("materials", id).unwrapOr(null)) {
      const deleteResult = await ctx.db.delete("materials", id);
      if (deleteResult.isErr()) return err(deleteResult.error);
    }
    return ok();
  },
});
