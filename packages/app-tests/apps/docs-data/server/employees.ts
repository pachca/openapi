import { err, ok, doc, v } from "@pachca/app-sdk/server";
import { mutation, query } from "../_generated/server";
import schema from "../schema";

export const save = mutation({
  docs: "Сохраняет сотрудников в справочник: новых добавляет, у знакомых обновляет имя, должность и отдел",
  db: { write: ["employees"] },
  args: {
    people: v.array(v.object({ user: v.string(), name: v.string(), title: v.optional(v.string()), department: v.optional(v.string()) })),
  },
  handler: async (ctx, { people }) => {
    for (const person of people) {
      const row = await ctx.db.query("employees").withIndex("by_user", (q) => q.eq("user", person.user)).first().unwrapOr(null);
      if (!row) {
        const insertResult = await ctx.db.insert("employees", person);
        if (insertResult.isErr()) return err(insertResult.error);
      } else if (row.name !== person.name || row.title !== person.title || row.department !== person.department) {
        const patchResult = await ctx.db.patch("employees", row._id, {
          name: person.name,
          title: person.title ?? null,
          department: person.department ?? null,
        });
        if (patchResult.isErr()) return err(patchResult.error);
      }
    }
    return ok();
  },
});

export const list = query({
  docs: "Справочник сотрудников по имени, до 1000. Гостям недоступен",
  callers: { ui: true, api: true },
  db: { read: ["employees"] },
  args: {},
  returns: v.array(doc(schema, "employees")),
  handler: async (ctx) => {
    const role = ctx.actor?.role;
    if (!role) return err({ code: "unauthorized", status: 401, message: "Откройте приложение в Пачке" });
    if (role === "guest" || role === "multi_guest") return err({ code: "guests_denied", status: 403, message: "Справочник не для гостей" });
    return ctx.db.query("employees").withIndex("by_name").take(1000);
  },
});
