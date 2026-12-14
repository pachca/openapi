import { defineSchema, defineTable, v } from "@pachca/app-sdk/server";
import { itemFields } from "./server/lib/fields";

export default defineSchema({
  people: defineTable({ userId: v.string(), name: v.string() }).index("by_user", ["userId"]),
  boards: defineTable({
    title: v.string(),
    author: v.string(),
    locked: v.optional(v.boolean()), // закрыта для правок: смотреть можно, менять нельзя
    count: v.number(), // сколько на доске элементов: по нему работает предел
    draws: v.number(), // сколько из них рисунков от руки: у них свой предел
    touchedAt: v.number(), // когда доску меняли: по нему список ставит свежие первыми
    // Миниатюра и участники для списка досок. Обновляются не с каждым действием, а раз в полминуты работы на доске.
    // В таблице лежат только простые значения, поэтому миниатюра это строка JSON, а участники это id через запятую
    thumb: v.string(),
    faces: v.string(),
    snapJob: v.optional(v.id("_scheduled")), // задание обновить миниатюру уже стоит
  }).index("by_touched", ["touchedAt"]),
  // Элемент доски: ключ придумывает экран, поэтому новый стикер виден сразу и не меняет ключ, когда сервер ответил.
  // Ссылка v.id, а не v.ref: доску удаляют сразу, а её элементы потом, порциями
  items: defineTable({ board: v.id("boards"), key: v.string(), author: v.string(), ...itemFields }).index("by_key", ["board", "key"]),
});
