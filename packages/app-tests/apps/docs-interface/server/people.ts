import { AppError } from "@pachca/app-sdk/server";
import { action } from "../_generated/server";

export const me = action({
  docs: "Имя и фото сотрудника, открывшего приложение",
  callers: { iframe: true },
  pachca: { bot: ["users:read"] },
  args: {},
  handler: async (ctx) => {
    if (!ctx.actor) throw new AppError("Откройте приложение в Пачке", { code: "unauthorized", status: 401 });
    const { data } = await ctx.pachca.bot.users.getUser({ path: { id: Number(ctx.actor.id) } });
    return { name: `${data.firstName} ${data.lastName}`, photo: data.imageUrl };
  },
});
