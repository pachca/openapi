import { AppError } from "@pachca/app-sdk/server";
import { action } from "../_generated/server";

export const mine = action({
  docs: "Групповые чаты, в которых состоит сотрудник, до 200, от его имени",
  callers: { iframe: true },
  pachca: { user: ["chats:read"] },
  args: {},
  handler: async (ctx) => {
    if (!ctx.actor) throw new AppError("Откройте приложение в Пачке", { code: "unauthorized", status: 401 });
    const chats: { id: number; name: string }[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < 4; page++) {
      const { data, meta } = await ctx.pachca.user.chats.listChats({ query: { personal: false, limit: 50, cursor } });
      chats.push(...data.map((c) => ({ id: c.id, name: c.name })));
      if (!meta.paginate.hasNext) break;
      cursor = meta.paginate.nextPage;
    }
    return chats;
  },
});
