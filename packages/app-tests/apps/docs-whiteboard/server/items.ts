import { AppError, v } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { mutation, query } from "../_generated/server";
import { LIMITS } from "../shared/limits";
import { employee } from "./lib/access";
import { boardOf } from "./lib/boards";
import { clean, fieldsOf, itemFields, keyOf, patchFields, typeOf } from "./lib/fields";
import { namesOf } from "./people";

/** Миниатюра доски обновляется не чаще раза в полминуты, сколько бы действий за это время ни пришло. */
const SNAPSHOT_DELAY = 30_000;

/** Все элементы доски одним списком. Запрос живой: правку коллеги экран получает сам, как только она сохранилась. */
export const list = query({
  docs: "Элементы доски: стикеры, надписи, фигуры, линии, рисунки, области и штампы, у каждого автор",
  callers: { ui: true },
  db: { read: ["boards", "items", "people"] },
  args: { board: v.id("boards") },
  handler: async (ctx, args) => {
    employee(ctx.actor);
    const board = await boardOf(ctx, args.board);
    const items = await ctx.db.query("items").withIndex("by_key", (q) => q.eq("board", board._id)).take(LIMITS.items);
    const names = await namesOf(ctx, items.map((item) => item.author));
    return items.map((item) => ({ ...fieldsOf(item), id: item.key, author: { name: names.get(item.author) ?? "" } }));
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
  calls: ["boards.snapshot"],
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
        const drawn = typeOf(change.item.type) === "draw";
        if (drawn && draws >= LIMITS.draws) throw new AppError(`На доске уже ${LIMITS.draws} рисунков от руки: сотрите лишние или начните новую доску`, { code: "full", status: 409 });
        const { x, y, ...rest } = clean(change.item);
        await ctx.db.insert("items", { ...rest, board: board._id, key, author: me.id, type: typeOf(change.item.type), x: x ?? 0, y: y ?? 0 });
        count += 1;
        if (drawn) draws += 1;
      } else if (!known) continue; // элемент уже убрал кто-то другой
      else if (change.type === "set" && change.patch) await ctx.db.patch("items", known._id, clean(change.patch));
      else if (change.type === "remove") {
        await ctx.db.delete("items", known._id);
        count -= 1;
        if (known.type === "draw") draws -= 1;
      }
    }
    const snapJob = board.snapJob ?? (await ctx.scheduler.runAfter(SNAPSHOT_DELAY, internal.boards.snapshot, { id: board._id }));
    if (count !== board.count || draws !== board.draws || snapJob !== board.snapJob) await ctx.db.patch("boards", board._id, { count, draws, snapJob });
  },
});
