import { AppError, v } from "@pachca/app-sdk/server";
import { query } from "../_generated/server";

export const links = query({
  docs: "Ссылки на приложение, заявку и выполненные заявки",
  callers: { iframe: true },
  args: { id: v.id("requests") },
  handler: (ctx, { id }) => {
    if (!ctx.actor) throw new AppError("Откройте приложение в Пачке", { code: "unauthorized", status: 401 });
    return {
      app: ctx.app.url,
      request: `${ctx.app.url}/requests/${id}`,
      done: `${ctx.app.url}/requests${encodeURIComponent("?status=done")}`,
    };
  },
});
