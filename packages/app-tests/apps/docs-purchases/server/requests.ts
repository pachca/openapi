import { err, ok, type Result, type AppFailure, v } from "@pachca/app-sdk/server";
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
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    const stages = await stagesOf(ctx);
    const columns = await Promise.all(
      stages.map(({ key }) => ctx.db.query("requests").withIndex("by_status", (q) => q.eq("status", key)).order("desc").take(1000).unwrapOr([]))
    );
    const requests = columns.flat();
    const members = await membersOf(ctx, requests.map((r) => r.author));
    return ok({ stages, editor: isEditor(ctx.actor), requests: requests.map((r) => ({ ...r, authorName: members.get(r.author)!.name, authorPhoto: members.get(r.author)!.src })) });
  },
});


/** Поля заявки из формы: общие для новой и для изменённой. */
const fields = { title: v.string(), sum: v.number(), category: v.string(), comment: v.optional(v.string()) };

function checked(args: { title: string; sum: number; category: string; comment?: string }) {
  const title = args.title.trim();
  const comment = args.comment?.trim() ?? "";
  if (!title || title.length > LIMITS.title) return err({ code: "bad_title", message: `Название от 1 до ${LIMITS.title} символов` });
  if (!Number.isInteger(args.sum) || args.sum < 1 || args.sum > 1e9) return err({ code: "bad_sum", message: "Сумма в рублях, без копеек" });
  if (!Object.hasOwn(CATEGORIES, args.category)) return err({ code: "bad_category", message: "Выберите категорию" });
  if (comment.length > LIMITS.explanation) return err({ code: "bad_comment", message: `Пояснение до ${LIMITS.explanation} символов` });
  return ok({ title, sum: args.sum, category: args.category, comment });
}

export const create = mutation({
  docs: "Новая заявка на закупку в любом этапе, по умолчанию в первом",
  callers: { ui: true },
  db: { read: ["stages"], write: ["requests"] },
  args: { ...fields, status: v.optional(v.string()) }, // этап, где заявку добавили с доски
  handler: async (ctx, { status, ...args }): Promise<Result<null, AppFailure>> => {
    const meResult = employee(ctx.actor);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    const stages = await stagesOf(ctx);
    const first = stages[0]!;
    status ??= first.key;
    if (!stages.some((s) => s.key === status)) return err({ code: "bad_status", message: "Такого этапа уже нет" });
    const checkedResult = checked(args);
    if (checkedResult.isErr()) return err(checkedResult.error);
    const { comment, ...request } = checkedResult.value;
    const insertResult = await ctx.db.insert("requests", { ...request, status, author: me.id, comments: 0, ...(comment && { comment }) });
    if (insertResult.isErr()) return err(insertResult.error);
    return ok();
  },
});

/** Заявку правит любой сотрудник: доска общая. */
export const update = mutation({
  docs: "Изменяет заявку",
  callers: { ui: true },
  db: { write: ["requests"] },
  args: { id: v.id("requests"), ...fields },
  handler: async (ctx, { id, ...args }): Promise<Result<null, AppFailure>> => {
    const meResult = employee(ctx.actor);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    const checkedResult = checked(args);
    if (checkedResult.isErr()) return err(checkedResult.error);
    const { comment, ...changed } = checkedResult.value;
    const request = await ctx.db.get("requests", id).unwrapOr(null);
    if (!request) return err({ code: "not_found", status: 404, message: "Заявка не найдена" });
    // пустой комментарий убирает поле: очищает только null
    const patchResult = await ctx.db.patch("requests", id, { ...changed, comment: comment || null });
    if (patchResult.isErr()) return err(patchResult.error);
    return ok();
  },
});

/** Заявку по этапам двигает любой сотрудник. */
export const move = mutation({
  docs: "Переносит заявку в другой этап",
  callers: { ui: true },
  db: { read: ["stages"], write: ["requests"] },
  args: { id: v.id("requests"), status: v.string() },
  handler: async (ctx, { id, status }): Promise<Result<null, AppFailure>> => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    if (!(await stagesOf(ctx)).some((s) => s.key === status)) return err({ code: "bad_status", message: "Такого этапа уже нет" });
    if (!(await ctx.db.get("requests", id).unwrapOr(null))) return err({ code: "not_found", status: 404, message: "Заявка не найдена" });
    const patchResult = await ctx.db.patch("requests", id, { status });
    if (patchResult.isErr()) return err(patchResult.error);
    return ok();
  },
});

/** Убирает заявку вместе с комментариями и счётом. */
export const remove = mutation({
  docs: "Удаляет заявку с комментариями и счётом",
  callers: { ui: true },
  db: { write: ["requests", "comments"] },
  files: "write",
  args: { id: v.id("requests") },
  handler: async (ctx, { id }): Promise<Result<null, AppFailure>> => {
    const meResult = employee(ctx.actor);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    const request = await ctx.db.get("requests", id).unwrapOr(null);
    if (!request) return ok();
    // комментарии ссылаются на заявку: сначала они, потом она
    const comments = await ctx.db.query("comments").withIndex("by_request", (q) => q.eq("request", id)).collect().unwrapOr([]);
    for (const c of comments) {
      const deleteResult = await ctx.db.delete("comments", c._id);
      if (deleteResult.isErr()) return err(deleteResult.error);
    }
    const deleteResult2 = await ctx.db.delete("requests", id);
    if (deleteResult2.isErr()) return err(deleteResult2.error);
    if (request.invoice) {
      const deleteResult3 = await ctx.files.delete(request.invoice);
      if (deleteResult3.isErr()) return err(deleteResult3.error);
    }
    return ok();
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
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    if (!INVOICE_TYPES.includes(file.contentType)) return err({ code: "bad_file", message: "Подойдёт PDF, PNG или JPEG" });
    if (file.size > 10 * 1024 * 1024) return err({ code: "bad_file", message: "Файл до 10 МБ" });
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
  handler: async (ctx, { id, file }): Promise<Result<null, AppFailure>> => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    const request = await ctx.db.get("requests", id).unwrapOr(null);
    if (!request) return err({ code: "not_found", status: 404, message: "Заявка не найдена" });
    const patchResult = await ctx.db.patch("requests", id, { invoice: file });
    if (patchResult.isErr()) return err(patchResult.error);
    if (request.invoice && request.invoice !== file) {
      const deleteResult = await ctx.files.delete(request.invoice);
      if (deleteResult.isErr()) return err(deleteResult.error);
    }
    return ok();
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
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    const request = await ctx.db.get("requests", id).unwrapOr(null);
    const metadataResult = (request?.invoice) ? await ctx.files.metadata(request.invoice) : null;
    if (metadataResult && metadataResult.isErr()) return err(metadataResult.error);
    const meta = metadataResult?.value ?? null;
    if (!request?.invoice || !meta) return ok(null);
    const urlResult = await ctx.files.url(request.invoice, { download: true });
    if (urlResult.isErr()) return err(urlResult.error);
    return ok({ name: meta.name, size: meta.size, url: urlResult.value });
  },
});
