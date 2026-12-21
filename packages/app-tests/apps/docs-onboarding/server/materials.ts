import { AppError, v } from "@pachca/app-sdk/server";
import { mutation, query } from "../_generated/server";
import { KINDS, LIMITS } from "../shared/plans";
import { employee } from "./lib/access";
import { hr } from "./newcomers";

/** Поля материала, проверенные и обрезанные: пустое пояснение не пишется. */
function checked(args: { title: string; kind: string; url: string; note?: string }) {
  const title = args.title.trim();
  const note = args.note?.trim() ?? "";
  if (!title || title.length > LIMITS.title) throw new AppError(`Название от 1 до ${LIMITS.title} символов`, { code: "bad_title" });
  if (!Object.hasOwn(KINDS, args.kind)) throw new AppError("Выберите, курс это или документ", { code: "bad_kind" });
  if (!/^https:\/\/\S+$/.test(args.url.trim())) throw new AppError("Ссылка начинается с https://", { code: "bad_url" });
  if (note.length > 200) throw new AppError("Пояснение до 200 символов", { code: "bad_note" });
  return { title, kind: args.kind, url: args.url.trim(), note: note || undefined };
}

export const list = query({
  docs: "Курсы и документы для новичков",
  callers: { ui: true },
  db: { read: ["materials"] },
  args: {},
  handler: async (ctx) => {
    employee(ctx.actor);
    return ctx.db.query("materials").take(LIMITS.materials);
  },
});

export const add = mutation({
  docs: "Добавляет курс или документ со ссылкой",
  callers: { ui: true },
  audiences: [hr],
  db: { write: ["materials"] },
  args: { title: v.string(), kind: v.string(), url: v.string(), note: v.optional(v.string()) },
  handler: async (ctx, args): Promise<void> => {
    employee(ctx.actor);
    const fields = checked(args);
    if ((await ctx.db.query("materials").take(LIMITS.materials)).length >= LIMITS.materials) {
      throw new AppError(`Материалов не больше ${LIMITS.materials}`, { code: "too_many", status: 409 });
    }
    const { note, ...rest } = fields;
    await ctx.db.insert("materials", { ...rest, ...(note && { note }) });
  },
});

/** Правка материала: название, вид, ссылка и пояснение. Шаги планов ссылаются на него по адресу, поэтому новая ссылка видна сразу. */
export const update = mutation({
  docs: "Меняет название, вид, ссылку и пояснение материала",
  callers: { ui: true },
  audiences: [hr],
  db: { write: ["materials"] },
  args: { id: v.id("materials"), title: v.string(), kind: v.string(), url: v.string(), note: v.optional(v.string()) },
  handler: async (ctx, { id, ...args }): Promise<void> => {
    employee(ctx.actor);
    if (!(await ctx.db.get("materials", id))) throw new AppError("Материал уже убрали", { code: "not_found", status: 404 });
    const fields = checked(args);
    await ctx.db.patch("materials", id, { ...fields, note: fields.note ?? null });
  },
});

export const remove = mutation({
  docs: "Убирает материал",
  callers: { ui: true },
  audiences: [hr],
  db: { write: ["materials"] },
  args: { id: v.id("materials") },
  handler: async (ctx, { id }): Promise<void> => {
    employee(ctx.actor);
    if (await ctx.db.get("materials", id)) await ctx.db.delete("materials", id);
  },
});
