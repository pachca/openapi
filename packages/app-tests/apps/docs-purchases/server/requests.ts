import { AppError, v } from "@pachca/app-sdk/server";
import { action, mutation, query } from "../_generated/server";
import { CATEGORIES, LIMITS } from "../shared/board";
import { employee, isEditor } from "./lib/access";
import { membersOf } from "./people";
import { stagesOf } from "./stages";

/** Доска целиком: этапы по порядку и до тысячи свежих заявок в каждом. */
export const board = query({
  docs: "Этапы доски, заявки в них с именем автора и может ли сотрудник их двигать",
  callers: { ui: true },
  db: { read: ["requests", "people", "stages"] },
  args: {},
  handler: async (ctx) => {
    employee(ctx.actor);
    const stages = await stagesOf(ctx);
    const columns = await Promise.all(
      stages.map(({ key }) => ctx.db.query("requests").withIndex("by_status", (q) => q.eq("status", key)).order("desc").take(1000))
    );
    const requests = columns.flat();
    const members = await membersOf(ctx, requests.map((r) => r.author));
    return { stages, editor: isEditor(ctx.actor), requests: requests.map((r) => ({ ...r, authorName: members.get(r.author)!.name, authorPhoto: members.get(r.author)!.src })) };
  },
});


/** Поля заявки из формы: общие для новой и для изменённой. */
const fields = { title: v.string(), sum: v.number(), category: v.string(), comment: v.optional(v.string()) };

function checked(args: { title: string; sum: number; category: string; comment?: string }) {
  const title = args.title.trim();
  const comment = args.comment?.trim() ?? "";
  if (!title || title.length > LIMITS.title) throw new AppError(`Название от 1 до ${LIMITS.title} символов`, { code: "bad_title" });
  if (!Number.isInteger(args.sum) || args.sum < 1 || args.sum > 1e9) throw new AppError("Сумма в рублях, без копеек", { code: "bad_sum" });
  if (!Object.hasOwn(CATEGORIES, args.category)) throw new AppError("Выберите категорию", { code: "bad_category" });
  if (comment.length > LIMITS.explanation) throw new AppError(`Пояснение до ${LIMITS.explanation} символов`, { code: "bad_comment" });
  return { title, sum: args.sum, category: args.category, comment };
}

export const create = mutation({
  docs: "Новая заявка на закупку в любом этапе, по умолчанию в первом",
  callers: { ui: true },
  db: { read: ["stages"], write: ["requests"] },
  args: { ...fields, status: v.optional(v.string()) }, // этап, где заявку добавили с доски
  handler: async (ctx, { status, ...args }): Promise<void> => {
    const me = employee(ctx.actor);
    const stages = await stagesOf(ctx);
    const first = stages[0]!;
    status ??= first.key;
    if (!stages.some((s) => s.key === status)) throw new AppError("Такого этапа уже нет", { code: "bad_status" });
    const { comment, ...request } = checked(args);
    await ctx.db.insert("requests", { ...request, status, author: me.id, comments: 0, ...(comment && { comment }) });
  },
});

/** Заявку правит любой сотрудник: доска общая. */
export const update = mutation({
  docs: "Изменяет заявку",
  callers: { ui: true },
  db: { write: ["requests"] },
  args: { id: v.id("requests"), ...fields },
  handler: async (ctx, { id, ...args }): Promise<void> => {
    const me = employee(ctx.actor);
    const { comment, ...changed } = checked(args);
    const request = await ctx.db.get("requests", id);
    if (!request) throw new AppError("Заявка не найдена", { code: "not_found", status: 404 });
    // пустой комментарий убирает поле: очищает только null
    await ctx.db.patch("requests", id, { ...changed, comment: comment || null });
  },
});

/** Заявку по этапам двигает любой сотрудник. */
export const move = mutation({
  docs: "Переносит заявку в другой этап",
  callers: { ui: true },
  db: { read: ["stages"], write: ["requests"] },
  args: { id: v.id("requests"), status: v.string() },
  handler: async (ctx, { id, status }): Promise<void> => {
    employee(ctx.actor);
    if (!(await stagesOf(ctx)).some((s) => s.key === status)) throw new AppError("Такого этапа уже нет", { code: "bad_status" });
    if (!(await ctx.db.get("requests", id))) throw new AppError("Заявка не найдена", { code: "not_found", status: 404 });
    await ctx.db.patch("requests", id, { status });
  },
});

/** Убирает заявку вместе с комментариями и счётом. */
export const remove = mutation({
  docs: "Удаляет заявку с комментариями и счётом",
  callers: { ui: true },
  db: { write: ["requests", "comments"] },
  files: "write",
  args: { id: v.id("requests") },
  handler: async (ctx, { id }): Promise<void> => {
    const me = employee(ctx.actor);
    const request = await ctx.db.get("requests", id);
    if (!request) return;
    // комментарии ссылаются на заявку: сначала они, потом она
    const comments = await ctx.db.query("comments").withIndex("by_request", (q) => q.eq("request", id)).collect();
    for (const c of comments) await ctx.db.delete("comments", c._id);
    await ctx.db.delete("requests", id);
    if (request.invoice) await ctx.files.delete(request.invoice);
  },
});

const INVOICE_TYPES = ["application/pdf", "image/png", "image/jpeg"];

/** Счёт или чек прикладывает любой сотрудник. */
export const invoiceUpload = action({
  docs: "Адрес загрузки счёта или чека",
  callers: { ui: true },
  files: "write",
  args: { filename: v.string(), size: v.number(), contentType: v.string() },
  handler: async (ctx, file) => {
    employee(ctx.actor);
    if (!INVOICE_TYPES.includes(file.contentType)) throw new AppError("Подойдёт PDF, PNG или JPEG", { code: "bad_file" });
    if (file.size > 10 * 1024 * 1024) throw new AppError("Файл до 10 МБ", { code: "bad_file" });
    return ctx.files.generateUploadUrl(file);
  },
});

/** Счёт или чек прикладывают и убирают в любом этапе. Прежний файл удаляется. */
export const setInvoice = mutation({
  docs: "Прикладывает к заявке счёт или чек или убирает его",
  callers: { ui: true },
  db: { write: ["requests"] },
  files: "write",
  args: { id: v.id("requests"), file: v.union(v.file(), v.null()) },
  handler: async (ctx, { id, file }): Promise<void> => {
    employee(ctx.actor);
    const request = await ctx.db.get("requests", id);
    if (!request) throw new AppError("Заявка не найдена", { code: "not_found", status: 404 });
    await ctx.db.patch("requests", id, { invoice: file });
    if (request.invoice && request.invoice !== file) await ctx.files.delete(request.invoice);
  },
});

/** Название и адрес счёта: скачать его может каждый, кто видит доску. */
export const invoice = query({
  docs: "Счёт или чек заявки: название, размер и адрес скачивания",
  callers: { ui: true },
  db: { read: ["requests"] },
  files: "read",
  args: { id: v.id("requests") },
  handler: async (ctx, { id }) => {
    employee(ctx.actor);
    const request = await ctx.db.get("requests", id);
    const meta = request?.invoice ? await ctx.files.metadata(request.invoice) : null;
    if (!request?.invoice || !meta) return null;
    return { name: meta.name, size: meta.size, url: await ctx.files.url(request.invoice, { download: true }) };
  },
});
