import { AppError, v, type Actor, type QueryCtx } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { mutation, query } from "../_generated/server";
import type schema from "../schema";
import { STATUSES } from "../shared/items";
import { employee, isAdmin } from "./lib/access";
import { namesOf } from "./people";

/** Больше этого список не читает за раз. */
const MAX = 500;

/** Видят записи все сотрудники, меняет автор или администратор. */
const canEdit = (me: Actor, item: { owner: string }): boolean => item.owner === me.id || isAdmin(me);

/** Имя автора и право менять у каждой записи. */
async function named<T extends { owner: string }>(ctx: Pick<QueryCtx<typeof schema>, "db">, me: Actor, items: T[]) {
  const names = await namesOf(ctx, items.map((x) => x.owner));
  return items.map((x) => ({ ...x, ownerName: names.get(x.owner) ?? "", canEdit: canEdit(me, x) }));
}

const missing = () => new AppError("Запись не найдена", { code: "not_found", status: 404 });
const foreign = () => new AppError("Менять можно только свои записи", { code: "forbidden", status: 403 });

/** Записи одним списком, не больше `MAX`: доске и сводке нужны все сразу. */
export const list = query({
  args: {},
  handler: async (ctx) => {
    const me = employee(ctx.actor);
    return named(ctx, me, await ctx.db.query("items").order("desc").take(MAX));
  },
});

/** Начало списка, от новых к старым: экран растит `limit`, когда список долистали до конца. Лишняя строка говорит, что список не кончился. */
export const page = query({
  args: { status: v.string(), limit: v.number() },
  handler: async (ctx, args) => {
    const me = employee(ctx.actor);
    const limit = Math.min(Math.max(Math.trunc(args.limit), 1), MAX);
    const all = ctx.db.query("items");
    const chosen = args.status === "all" ? all : all.withIndex("by_status", (q) => q.eq("status", args.status));
    const rows = await chosen.order("desc").take(limit + 1);
    return { items: await named(ctx, me, rows.slice(0, limit)), more: rows.length > limit && limit < MAX };
  },
});

export const get = query({
  args: { id: v.id("items") },
  handler: async (ctx, { id }) => {
    const me = employee(ctx.actor);
    const item = await ctx.db.get("items", id);
    if (!item) return null;
    const names = await namesOf(ctx, [item.owner]);
    const file = item.file ? await ctx.files.metadata(item.file) : null;
    return { ...item, ownerName: names.get(item.owner) ?? "", fileName: file?.name, canEdit: canEdit(me, item) };
  },
});

/** Адрес живёт несколько минут, поэтому экран просит его в момент нажатия. */
export const fileUrl = query({
  args: { id: v.id("items") },
  handler: async (ctx, { id }) => {
    employee(ctx.actor);
    const item = await ctx.db.get("items", id);
    if (!item?.file) throw missing();
    return ctx.files.url(item.file, { download: true });
  },
});

export const add = mutation({
  args: { title: v.string(), sum: v.number(), dueOn: v.optional(v.string()), file: v.optional(v.file()) },
  handler: async (ctx, args): Promise<void> => {
    const { id } = employee(ctx.actor);
    const title = args.title.trim();
    if (!title || title.length > 120) throw new AppError("Название от 1 до 120 символов", { code: "bad_title" });
    await ctx.db.insert("items", { ...args, title, status: "new", owner: id });
    const settings = await ctx.db.query("settings").first();
    if (settings?.notify) await ctx.scheduler.runAfter(0, internal.notify.added, { title });
  },
});

/** Запись не добавилась: экран удаляет уже загруженный файл. Только свой и только тот, на который не ссылается ни одна запись. */
export const discard = mutation({
  args: { file: v.file() },
  handler: async (ctx, { file }): Promise<void> => {
    const meta = await ctx.files.metadata(file);
    if (!meta || meta.owner !== ctx.actor?.id) return;
    const used = await ctx.db.query("items").withIndex("by_file", (q) => q.eq("file", file)).first();
    if (!used) await ctx.files.delete(file);
  },
});

export const setStatus = mutation({
  args: { id: v.id("items"), status: v.string() },
  handler: async (ctx, { id, status }): Promise<void> => {
    const me = employee(ctx.actor);
    const item = await ctx.db.get("items", id);
    if (!item) throw missing();
    if (!canEdit(me, item)) throw foreign();
    if (!Object.hasOwn(STATUSES, status)) throw new AppError("Такого статуса нет", { code: "bad_status" });
    await ctx.db.patch("items", id, { status });
  },
});

export const remove = mutation({
  args: { id: v.id("items") },
  handler: async (ctx, { id }): Promise<void> => {
    const me = employee(ctx.actor);
    const item = await ctx.db.get("items", id);
    if (!item) throw missing();
    if (!canEdit(me, item)) throw foreign();
    await ctx.db.delete("items", id);
    if (item.file) await ctx.files.delete(item.file);
  },
});
