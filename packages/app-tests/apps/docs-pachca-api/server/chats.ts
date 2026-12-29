import { err, ok } from "@pachca/app-sdk/server";
import { action } from "../_generated/server";

export const mine = action({
  docs: "Групповые чаты, в которых состоит сотрудник, до 200, от его имени",
  callers: { ui: true },
  pachca: { user: ["chats:read"] },
  args: {},
  handler: async (ctx) => {
    if (!ctx.actor) return err({ code: "unauthorized", status: 401, message: "Откройте приложение в Пачке" });
    const chats: { id: number; name: string }[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < 4; page++) {
      const listChatsResult = await ctx.pachca.user.chats.listChats({ query: { personal: false, limit: 50, cursor } });
      if (listChatsResult.isErr()) return err(listChatsResult.error);
      const { data, meta } = listChatsResult.value;
      chats.push(...data.map((c) => ({ id: c.id, name: c.name })));
      if (!meta.paginate.hasNext) break;
      cursor = meta.paginate.nextPage;
    }
    return ok(chats);
  },
});
