import { err, ok } from "@pachca/app-sdk/server";
import { action } from "../_generated/server";

export const me = action({
  docs: "Имя и фото сотрудника, открывшего приложение",
  callers: { ui: true },
  pachca: { bot: ["users:read"] },
  args: {},
  handler: async (ctx) => {
    if (!ctx.actor) return err({ code: "unauthorized", status: 401, message: "Откройте приложение в Пачке" });
    const getUserResult = await ctx.pachca.bot.users.getUser({ path: { id: Number(ctx.actor.id) } });
    if (getUserResult.isErr()) return err(getUserResult.error);
    const { data } = getUserResult.value;
    return ok({ name: `${data.firstName} ${data.lastName}`, photo: data.imageUrl });
  },
});
