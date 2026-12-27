import { AppError, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { job, mutation, query } from "../_generated/server";
import { LIMITS } from "../shared/limits";
import { employee } from "./lib/access";
import { boardOf } from "./lib/boards";
import { clean, fieldsOf, itemFields, keyOf, patchFields, rowOf } from "./lib/fields";
import { membersOf } from "./people";

/** Миниатюра доски обновляется не чаще раза в полминуты, сколько бы действий за это время ни пришло. */
const SNAPSHOT_DELAY = 30_000;
/** Файл убранной картинки живёт ещё десять минут: столько у сотрудника есть, чтобы отменить удаление. */
const SWEEP_DELAY = 600_000;
const IMAGE_TYPES = ["image/png", "image/jpeg", "image/gif", "image/webp"];

/** Все элементы доски одним списком. Запрос живой: правку коллеги экран получает сам, как только она сохранилась. */
export const list = query({
  docs: "Элементы доски: стикеры, надписи, фигуры, линии, рисунки, области и штампы, у каждого автор",
  callers: { ui: true },
  db: { read: ["boards", "items", "people"] },
  files: "read",
  args: { board: v.id("boards") },
  handler: async (ctx, args) => {
    employee(ctx.actor);
    const board = await boardOf(ctx, args.board);
    const items = await ctx.db.query("items").withIndex("by_key", (q) => q.eq("board", board._id)).take(LIMITS.items);
    const members = await membersOf(ctx, items.map((item) => item.author));
    // Адрес картинки живёт минуты, поэтому в записи лежит ключ файла, а адрес выдаётся при каждом чтении
    return Promise.all(items.map(async (item) => ({ ...fieldsOf(item), id: item.key, author: members.get(item.author)!, ...(item.image ? { src: await ctx.files.url(item.image) } : {}) })));
  },
});

/** Адрес загрузки картинки. Проверка здесь раньше самой загрузки, чтобы сотрудник не ждал впустую: решает всё равно `apply`. */
export const upload = mutation({
  docs: "Принимает картинку для доски",
  callers: { ui: true },
  files: "write",
  args: { filename: v.string(), size: v.number(), contentType: v.string() },
  handler: async (ctx, args) => {
    employee(ctx.actor);
    if (!IMAGE_TYPES.includes(args.contentType)) throw new AppError("Подойдёт PNG, JPEG, GIF или WebP", { code: "bad_file" });
    if (args.size > LIMITS.image) throw new AppError("Картинка до 5 МБ", { code: "bad_file" });
    return ctx.files.generateUploadUrl(args);
  },
});

/**
 * Одно действие сотрудника: всё, что он сделал, пока не отпустил элемент. Перенос области с двадцатью стикерами это один вызов.
 * Изменения приходят в том же виде, в каком их отдаёт доска. Автора сервер ставит сам, а того, что прислал экран, не читает.
 */
export const apply = mutation({
  docs: "Применяет действие сотрудника на доске: новые элементы, перенос и правка, удаление",
  callers: { ui: true },
  db: { write: ["boards", "items"] },
  files: "read",
  schedules: { bot: [internal.boards.snapshot, internal.items.sweep] },
  args: {
    board: v.id("boards"),
    changes: v.array(
      v.object({
        type: v.string(), // add, set или remove
        id: v.optional(v.string()),
        item: v.optional(v.object({ id: v.string(), ...itemFields, author: v.optional(v.object({ name: v.string(), src: v.optional(v.union(v.string(), v.null())) })) })),
        patch: v.optional(v.object(patchFields)),
      })
    ),
  },
  handler: async (ctx, args): Promise<void> => {
    const me = employee(ctx.actor);
    const board = await boardOf(ctx, args.board);
    if (board.locked) throw new AppError("Доска закрыта для правок", { code: "locked", status: 409 });
    if (args.changes.length > LIMITS.batch) throw new AppError(`За один раз не больше ${LIMITS.batch} изменений`, { code: "too_many" });
    const find = (key: string) => ctx.db.query("items").withIndex("by_key", (q) => q.eq("board", board._id).eq("key", key)).first();
    let [count, draws] = [board.count, board.draws];
    for (const change of args.changes) {
      const key = keyOf(change.item?.id ?? change.id);
      const known = await find(key);
      if (change.type === "add" && change.item) {
        if (known) continue; // тот же вызов пришёл второй раз
        if (count >= LIMITS.items) throw new AppError(`На доске уже ${LIMITS.items} элементов: начните новую доску`, { code: "full", status: 409 });
        // Рисунок от руки весит как десятки стикеров, а всю доску отдаёт один запрос, поэтому рисунков меньше
        const row = rowOf(change.item);
        const drawn = row.type === "draw";
        if (drawn && draws >= LIMITS.draws) throw new AppError(`На доске уже ${LIMITS.draws} рисунков от руки: сотрите лишние или начните новую доску`, { code: "full", status: 409 });
        if (row.image) {
          // Файл должен быть картинкой этого приложения. Кто его загрузил, неважно: копию чужой картинки кладут свободно
          const file = await ctx.files.metadata(row.image);
          if (!file || !IMAGE_TYPES.includes(file.contentType) || file.size > LIMITS.image) throw new AppError("Картинка не загрузилась или уже удалена", { code: "bad_file" });
          const all = await ctx.db.query("items").withIndex("by_key", (q) => q.eq("board", board._id)).take(LIMITS.items);
          if (all.filter((item) => item.type === "image").length >= LIMITS.images) throw new AppError(`На доске уже ${LIMITS.images} картинок: уберите лишние или начните новую доску`, { code: "full", status: 409 });
        }
        await ctx.db.insert("items", { ...row, board: board._id, key, author: me.id });
        count += 1;
        if (drawn) draws += 1;
      } else if (!known) continue; // элемент уже убрал кто-то другой
      else if (change.type === "set" && change.patch) await ctx.db.patch("items", known._id, clean(change.patch, known.type));
      else if (change.type === "remove") {
        await ctx.db.delete("items", known._id);
        count -= 1;
        if (known.type === "draw") draws -= 1;
        // Файл сразу не удаляется: удаление элемента можно отменить, и тогда картинка должна вернуться
        if (known.image) await ctx.schedules.create({ name: "Удалить файл картинки", as: "bot", handler: internal.items.sweep, args: { board: board._id, image: known.image }, delay: SWEEP_DELAY });
      }
    }
    const refresh = board.refresh ?? (await ctx.schedules.create({ name: "Обновить миниатюру доски", as: "bot", handler: internal.boards.snapshot, args: { id: board._id }, delay: SNAPSHOT_DELAY }));
    if (count !== board.count || draws !== board.draws || refresh !== board.refresh) await ctx.db.patch("boards", board._id, { count, draws, refresh });
  },
});

export const sweep = job({
  docs: "Удаляет файл картинки, которой на доске больше нет",
  type: "mutation",
  db: { read: ["items"] },
  files: "write",
  args: { board: v.id("boards"), image: v.string() },
  handler: async (ctx, { board, image }): Promise<void> => {
    const items = await ctx.db.query("items").withIndex("by_key", (q) => q.eq("board", board)).take(LIMITS.items);
    // Удаление отменили или у картинки есть копия: файл ещё нужен
    if (items.some((item) => item.image === image)) return;
    if (await ctx.files.metadata(image)) await ctx.files.delete(image);
  },
});
