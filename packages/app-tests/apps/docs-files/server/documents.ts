import { type Result, type AppFailure, err, ok, v, type Actor } from "@pachca/app-sdk/server";
import { action, mutation, query } from "../_generated/server";

const TYPES = ["image/png", "image/jpeg", "application/pdf"];

/** Кто и что загружает. Проверка нужна дважды: до загрузки и при записи документа. */
function checkUpload(actor: Actor | null, contentType?: string): Result<Actor, AppFailure> {
  if (!actor) return err({ code: "unauthorized", status: 401, message: "Откройте приложение в Пачке" });
  if (actor.role === "guest" || actor.role === "multi_guest") {
    return err({ code: "guest", status: 403, message: "Гости документы не загружают" });
  }
  if (!contentType || !TYPES.includes(contentType)) {
    return err({ code: "bad_type", status: 422, message: "Принимаем PNG, JPEG и PDF" });
  }
  return ok(actor);
}

export const list = query({
  docs: "Документы сотрудника, новые сверху, с размером и превью картинок",
  callers: { ui: true },
  db: { read: ["documents"] },
  files: "read",
  args: {},
  handler: async (ctx) => {
    const actor = ctx.actor;
    if (!actor) return err({ code: "unauthorized", status: 401, message: "Откройте приложение в Пачке" });
    const documents = await ctx.db
      .query("documents")
      .withIndex("by_owner", (q) => q.eq("owner", actor.id))
      .order("desc")
      .take(50).unwrapOr([]);
    const rows = [];
    for (const d of documents) {
      const meta = await ctx.files.metadata(d.file);
      if (meta.isErr()) return err(meta.error);
      const image = meta.value?.contentType.startsWith("image/") ? await ctx.files.url(d.file) : null;
      if (image && image.isErr()) return err(image.error);
      rows.push({ _id: d._id, title: d.title, size: meta.value?.size ?? 0, image: image?.value ?? null });
    }
    return ok(rows);
  },
});

export const add = mutation({
  docs: "Сохраняет загруженный файл как документ сотрудника",
  callers: { ui: true },
  db: { write: ["documents"] },
  files: "read",
  args: { title: v.string(), file: v.file() },
  handler: async (ctx, { title, file }) => {
    const metaResult = await ctx.files.metadata(file);
    if (metaResult.isErr()) return err(metaResult.error);
    const meta = metaResult.value;
    const actorResult = checkUpload(ctx.actor, meta?.contentType);
    if (actorResult.isErr()) return err(actorResult.error);
    const actor = actorResult.value;
    return ctx.db.insert("documents", { title, file, owner: actor.id });
  },
});

export const replace = mutation({
  docs: "Заменяет файл своего документа, прежний удаляет",
  callers: { ui: true },
  db: { write: ["documents"] },
  files: "write",
  args: { id: v.id("documents"), file: v.file() },
  handler: async (ctx, { id, file }) => {
    const document = await ctx.db.get("documents", id).unwrapOr(null);
    if (!document || document.owner !== ctx.actor?.id) {
      return err({ code: "document_not_found", status: 404, message: "Документа нет" });
    }
    const metaResult = await ctx.files.metadata(file);
    if (metaResult.isErr()) return err(metaResult.error);
    const meta = metaResult.value;
    const checkUploadResult = checkUpload(ctx.actor, meta?.contentType);
    if (checkUploadResult.isErr()) return err(checkUploadResult.error);
    const patchResult = await ctx.db.patch("documents", id, { file });
    if (patchResult.isErr()) return err(patchResult.error);
    if (document.file !== file) {
      const deleteResult = await ctx.files.delete(document.file);
      if (deleteResult.isErr()) return err(deleteResult.error);
    }
    return ok();
  },
});

export const remove = mutation({
  docs: "Удаляет свой документ вместе с файлом",
  callers: { ui: true },
  db: { write: ["documents"] },
  files: "write",
  args: { id: v.id("documents") },
  handler: async (ctx, { id }) => {
    const document = await ctx.db.get("documents", id).unwrapOr(null);
    if (!document || document.owner !== ctx.actor?.id) {
      return err({ code: "document_not_found", status: 404, message: "Документа нет" });
    }
    const deleteResult = await ctx.db.delete("documents", id);
    if (deleteResult.isErr()) return err(deleteResult.error);
    const deleteResult2 = await ctx.files.delete(document.file);
    if (deleteResult2.isErr()) return err(deleteResult2.error);
    return ok();
  },
});

export const downloadUrl = query({
  docs: "Адрес скачивания своего документа",
  callers: { ui: true },
  db: { read: ["documents"] },
  files: "read",
  args: { id: v.id("documents") },
  handler: async (ctx, { id }) => {
    const document = await ctx.db.get("documents", id).unwrapOr(null);
    if (!document || document.owner !== ctx.actor?.id) {
      return err({ code: "document_not_found", status: 404, message: "Документа нет" });
    }
    return ctx.files.url(document.file, { download: true });
  },
});

export const createUpload = action({
  docs: "Адрес загрузки файла после проверки типа и роли",
  callers: { ui: true },
  files: "write",
  args: { filename: v.string(), size: v.number(), contentType: v.string() },
  handler: async (ctx, file) => {
    const checkUploadResult = checkUpload(ctx.actor, file.contentType);
    if (checkUploadResult.isErr()) return err(checkUploadResult.error);
    return ctx.files.generateUploadUrl(file);
  },
});

export const createExport = action({
  docs: "Временный файл для скачивания выгрузки с экрана",
  callers: { ui: true },
  files: "write",
  args: { filename: v.string(), size: v.number(), contentType: v.string() },
  handler: async (ctx, file) => ctx.files.generateUploadUrl({ ...file, temporary: true }),
});

export const discard = mutation({
  docs: "Удаляет свой загруженный файл, если он не стал документом",
  callers: { ui: true },
  db: { read: ["documents"] },
  files: "write",
  args: { file: v.file() },
  handler: async (ctx, { file }) => {
    const metaResult = await ctx.files.metadata(file);
    if (metaResult.isErr()) return err(metaResult.error);
    const meta = metaResult.value;
    if (!meta || meta.owner !== ctx.actor?.id) return ok();
    const used = await ctx.db.query("documents").withIndex("by_file", (q) => q.eq("file", file)).first().unwrapOr(null);
    if (!used) {
      const deleteResult = await ctx.files.delete(file);
      if (deleteResult.isErr()) return err(deleteResult.error);
    }
    return ok();
  },
});
