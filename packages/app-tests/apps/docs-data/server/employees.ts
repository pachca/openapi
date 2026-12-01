import { AppError, v } from "@pachca/app-sdk/server";
import { internalMutation, query } from "../_generated/server";

export const save = internalMutation({
  args: {
    people: v.array(v.object({ user: v.string(), name: v.string(), title: v.optional(v.string()), department: v.optional(v.string()) })),
  },
  handler: async (ctx, { people }) => {
    for (const person of people) {
      const row = await ctx.db.query("employees").withIndex("by_user", (q) => q.eq("user", person.user)).first();
      if (!row) {
        await ctx.db.insert("employees", person);
      } else if (row.name !== person.name || row.title !== person.title || row.department !== person.department) {
        await ctx.db.patch("employees", row._id, {
          name: person.name,
          title: person.title ?? null,
          department: person.department ?? null,
        });
      }
    }
  },
});

export const list = query({
  args: {},
  handler: async (ctx) => {
    const role = ctx.actor?.role;
    if (!role) throw new AppError("Откройте приложение в Пачке", { code: "unauthorized", status: 401 });
    if (role === "guest" || role === "multi_guest") throw new AppError("Справочник не для гостей", { code: "guests_denied", status: 403 });
    return ctx.db.query("employees").withIndex("by_name").take(1000);
  },
});
