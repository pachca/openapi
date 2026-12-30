import { err, ok, PachcaError, v } from "@pachca/app-sdk/server";
import { action } from "../_generated/server";
import { requireEmployee } from "./lib/access";

export const card = action({
  docs: "Имя и фото сотрудника из Пачки",
  callers: { ui: true },
  pachca: { bot: ["users:read"] },
  args: { user: v.string() },
  returns: v.object({ name: v.string(), photo: v.optional(v.string()) }),
  handler: async (ctx, args) => {
    const requireEmployeeResult = requireEmployee(ctx);
    if (requireEmployeeResult.isErr()) return err(requireEmployeeResult.error);
    const getUserResult = await ctx.pachca.bot.users.getUser({ path: { id: Number(args.user) } });
    if (getUserResult.isErr()) {
      const e = getUserResult.error;
      if (e instanceof PachcaError && e.status === 404) return err({ code: "not_found", status: 404, message: "Сотрудник не найден" });
      return err(e);
    }
    const { data: person } = getUserResult.value;
    return ok({
      name: [person.firstName, person.lastName].filter(Boolean).join(" ") || person.nickname,
      photo: person.imageUrl ?? undefined,
    });
  },
});
