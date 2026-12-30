import { err, ok, v } from "@pachca/app-sdk/server";
import { query } from "../_generated/server";

export const links = query({
  docs: "Ссылки на приложение, заявку и выполненные заявки",
  callers: { ui: true },
  args: { id: v.id("requests") },
  handler: (ctx, { id }) => {
    if (!ctx.actor) return err({ code: "unauthorized", status: 401, message: "Откройте приложение в Пачке" });
    return ok({
      app: ctx.app.url,
      request: `${ctx.app.url}/requests/${id}`,
      done: `${ctx.app.url}/requests${encodeURIComponent("?status=done")}`,
    });
  },
});
