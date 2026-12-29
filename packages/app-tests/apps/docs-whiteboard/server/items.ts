import { err, ok, type Result, type AppFailure, v } from "@pachca/app-sdk/server";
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
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    const boardResult = await boardOf(ctx, args.board);
    if (boardResult.isErr()) return err(boardResult.error);
    const board = boardResult.value;
    const items = await ctx.db.query("items").withIndex("by_key", (q) => q.eq("board", board._id)).take(LIMITS.items).unwrapOr([]);
    const members = await membersOf(ctx, items.map((item) => item.author));
    // Адрес картинки живёт минуты, поэтому в записи лежит ключ файла, а адрес выдаётся при каждом чтении
    const rows = [];
    for (const item of items) {
      const image = item.image ? await ctx.files.url(item.image) : null;
      if (image && image.isErr()) return err(image.error);
      rows.push({ ...fieldsOf(item), id: item.key, author: members.get(item.author)!, ...(image ? { src: image.value } : {}) });
    }
    return ok(rows);
  },
});

/** Адрес загрузки картинки. Проверка здесь раньше самой загрузки, чтобы сотрудник не ждал впустую: решает всё равно `apply`. */
export const upload = mutation({
  docs: "Принимает картинку для доски",
  callers: { ui: true },
  files: "write",
  args: { filename: v.string(), size: v.number(), contentType: v.string() },
  handler: async (ctx, args) => {
    const employeeResult = employee(ctx.actor);
    if (employeeResult.isErr()) return err(employeeResult.error);
    if (!IMAGE_TYPES.includes(args.contentType)) return err({ code: "bad_file", message: "Подойдёт PNG, JPEG, GIF или WebP" });
    if (args.size > LIMITS.image) return err({ code: "bad_file", message: "Картинка до 5 МБ" });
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
  handler: async (ctx, args): Promise<Result<null, AppFailure>> => {
    const meResult = employee(ctx.actor);
    if (meResult.isErr()) return err(meResult.error);
    const me = meResult.value;
    const boardResult = await boardOf(ctx, args.board);
    if (boardResult.isErr()) return err(boardResult.error);
    const board = boardResult.value;
    if (board.locked) return err({ code: "locked", status: 409, message: "Доска закрыта для правок" });
    if (args.changes.length > LIMITS.batch) return err({ code: "too_many", message: `За один раз не больше ${LIMITS.batch} изменений` });
    const find = (key: string) => ctx.db.query("items").withIndex("by_key", (q) => q.eq("board", board._id).eq("key", key)).first().unwrapOr(null);
    let [count, draws] = [board.count, board.draws];
    for (const change of args.changes) {
      const keyResult = keyOf(change.item?.id ?? change.id);
      if (keyResult.isErr()) return err(keyResult.error);
      const key = keyResult.value;
      const known = await find(key);
      if (change.type === "add" && change.item) {
        if (known) continue; // тот же вызов пришёл второй раз
        if (count >= LIMITS.items) return err({ code: "full", status: 409, message: `На доске уже ${LIMITS.items} элементов: начните новую доску` });
        // Рисунок от руки весит как десятки стикеров, а всю доску отдаёт один запрос, поэтому рисунков меньше
        const rowResult = rowOf(change.item);
        if (rowResult.isErr()) return err(rowResult.error);
        const row = rowResult.value;
        const drawn = row.type === "draw";
        if (drawn && draws >= LIMITS.draws) return err({ code: "full", status: 409, message: `На доске уже ${LIMITS.draws} рисунков от руки: сотрите лишние или начните новую доску` });
        if (row.image) {
          // Файл должен быть картинкой этого приложения. Кто его загрузил, неважно: копию чужой картинки кладут свободно
          const fileResult = await ctx.files.metadata(row.image);
          if (fileResult.isErr()) return err(fileResult.error);
          const file = fileResult.value;
          if (!file || !IMAGE_TYPES.includes(file.contentType) || file.size > LIMITS.image) return err({ code: "bad_file", message: "Картинка не загрузилась или уже удалена" });
          const all = await ctx.db.query("items").withIndex("by_key", (q) => q.eq("board", board._id)).take(LIMITS.items).unwrapOr([]);
          if (all.filter((item) => item.type === "image").length >= LIMITS.images) return err({ code: "full", status: 409, message: `На доске уже ${LIMITS.images} картинок: уберите лишние или начните новую доску` });
        }
        const insertResult = await ctx.db.insert("items", { ...row, board: board._id, key, author: me.id });
        if (insertResult.isErr()) return err(insertResult.error);
        count += 1;
        if (drawn) draws += 1;
      } else if (!known) continue; // элемент уже убрал кто-то другой
      else if (change.type === "set" && change.patch) {
        const cleanResult = clean(change.patch, known.type);
        if (cleanResult.isErr()) return err(cleanResult.error); const patchResult = await ctx.db.patch("items", known._id, cleanResult.value); if (patchResult.isErr()) return err(patchResult.error);
      } else if (change.type === "remove") {
        const deleteResult = await ctx.db.delete("items", known._id);
        if (deleteResult.isErr()) return err(deleteResult.error);
        count -= 1;
        if (known.type === "draw") draws -= 1;
        // Файл сразу не удаляется: удаление элемента можно отменить, и тогда картинка должна вернуться
        if (known.image) {
          const createResult = await ctx.schedules.create({ name: "Удалить файл картинки", as: "bot", handler: internal.items.sweep, args: { board: board._id, image: known.image }, delay: SWEEP_DELAY });
          if (createResult.isErr()) return err(createResult.error);
        }
      }
    }
    let refresh = board.refresh;
    if (!refresh) {
      const createResult2 = await ctx.schedules.create({ name: "Обновить миниатюру доски", as: "bot", handler: internal.boards.snapshot, args: { id: board._id }, delay: SNAPSHOT_DELAY });
      if (createResult2.isErr()) return err(createResult2.error);
      refresh = createResult2.value;
    }
    if (count !== board.count || draws !== board.draws || refresh !== board.refresh) {
      const patchResult2 = await ctx.db.patch("boards", board._id, { count, draws, refresh });
      if (patchResult2.isErr()) return err(patchResult2.error);
    }
    return ok();
  },
});

export const sweep = job({
  docs: "Удаляет файл картинки, которой на доске больше нет",
  type: "mutation",
  db: { read: ["items"] },
  files: "write",
  args: { board: v.id("boards"), image: v.string() },
  handler: async (ctx, { board, image }): Promise<Result<null, AppFailure>> => {
    const items = await ctx.db.query("items").withIndex("by_key", (q) => q.eq("board", board)).take(LIMITS.items).unwrapOr([]);
    // Удаление отменили или у картинки есть копия: файл ещё нужен
    if (items.some((item) => item.image === image)) return ok();
    const metadataResult = await ctx.files.metadata(image);
    if (metadataResult.isErr()) return err(metadataResult.error);
    if (metadataResult.value) {
      const deleteResult = await ctx.files.delete(image);
      if (deleteResult.isErr()) return err(deleteResult.error);
    }
    return ok();
  },
});
