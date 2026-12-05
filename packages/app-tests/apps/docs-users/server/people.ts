import { AppError, PachcaError, v } from "@pachca/app-sdk/server";
import { action } from "../_generated/server";
import { requireEmployee } from "./lib/access";

export const card = action({
  docs: "Имя и фото сотрудника из Пачки",
  callers: { iframe: true },
  pachca: { bot: ["users:read"] },
  args: { user: v.string() },
  returns: v.object({ name: v.string(), photo: v.optional(v.string()) }),
  handler: async (ctx, args) => {
    requireEmployee(ctx);
    try {
      const { data: person } = await ctx.pachca.bot.users.getUser({ path: { id: Number(args.user) } });
      return {
        name: [person.firstName, person.lastName].filter(Boolean).join(" ") || person.nickname,
        photo: person.imageUrl ?? undefined,
      };
    } catch (e) {
      if (e instanceof PachcaError && e.status === 404) throw new AppError("Сотрудник не найден", { code: "not_found", status: 404 });
      throw e;
    }
  },
});
