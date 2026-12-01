import { AppError, v, type Actor } from "@pachca/app-sdk/server";
import { action, mutation, query } from "../_generated/server";

const TYPES = ["image/png", "image/jpeg", "application/pdf"];

/** Кто и что загружает. Проверка нужна дважды: до загрузки и при записи документа. */
function checkUpload(actor: Actor | null, contentType?: string): Actor {
  if (!actor) throw new AppError("Откройте приложение в Пачке", { code: "unauthorized", status: 401 });
  if (actor.role === "guest" || actor.role === "multi_guest") {
    throw new AppError("Гости документы не загружают", { code: "guest", status: 403 });
  }
  if (!contentType || !TYPES.includes(contentType)) {
    throw new AppError("Принимаем PNG, JPEG и PDF", { code: "bad_type", status: 422 });
  }
  return actor;
}

export const list = query({
  args: {},
  handler: async (ctx) => {
    const { actor } = ctx;
    if (!actor) throw new AppError("Откройте приложение в Пачке", { code: "unauthorized", status: 401 });
    const documents = await ctx.db
      .query("documents")
      .withIndex("by_owner", (q) => q.eq("owner", actor.id))
      .order("desc")
      .take(50);
    return Promise.all(
      documents.map(async (d) => {
        const meta = await ctx.files.metadata(d.file);
        const image = meta?.contentType.startsWith("image/") ?? false;
        return { _id: d._id, title: d.title, size: meta?.size ?? 0, image: image ? await ctx.files.url(d.file) : null };
      })
    );
  },
});

export const add = mutation({
  args: { title: v.string(), file: v.file() },
  handler: async (ctx, { title, file }) => {
    const meta = await ctx.files.metadata(file);
    const actor = checkUpload(ctx.actor, meta?.contentType);
    return ctx.db.insert("documents", { title, file, owner: actor.id });
  },
});

export const replace = mutation({
  args: { id: v.id("documents"), file: v.file() },
  handler: async (ctx, { id, file }) => {
    const document = await ctx.db.get("documents", id);
    if (!document || document.owner !== ctx.actor?.id) {
      throw new AppError("Документа нет", { code: "document_not_found", status: 404 });
    }
    const meta = await ctx.files.metadata(file);
    checkUpload(ctx.actor, meta?.contentType);
    await ctx.db.patch("documents", id, { file });
    if (document.file !== file) await ctx.files.delete(document.file);
  },
});

export const remove = mutation({
  args: { id: v.id("documents") },
  handler: async (ctx, { id }) => {
    const document = await ctx.db.get("documents", id);
    if (!document || document.owner !== ctx.actor?.id) {
      throw new AppError("Документа нет", { code: "document_not_found", status: 404 });
    }
    await ctx.db.delete("documents", id);
    await ctx.files.delete(document.file);
  },
});

export const downloadUrl = query({
  args: { id: v.id("documents") },
  handler: async (ctx, { id }) => {
    const document = await ctx.db.get("documents", id);
    if (!document || document.owner !== ctx.actor?.id) {
      throw new AppError("Документа нет", { code: "document_not_found", status: 404 });
    }
    return ctx.files.url(document.file, { download: true });
  },
});

export const createUpload = action({
  args: { filename: v.string(), size: v.number(), contentType: v.string() },
  handler: async (ctx, file) => {
    checkUpload(ctx.actor, file.contentType);
    return ctx.files.generateUploadUrl(file);
  },
});

export const discard = mutation({
  args: { file: v.file() },
  handler: async (ctx, { file }) => {
    const meta = await ctx.files.metadata(file);
    if (!meta || meta.owner !== ctx.actor?.id) return;
    const used = await ctx.db.query("documents").withIndex("by_file", (q) => q.eq("file", file)).first();
    if (!used) await ctx.files.delete(file);
  },
});
