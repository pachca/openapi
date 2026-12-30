import { err, ok, connector, v } from "@pachca/app-sdk/server";
import { action } from "../_generated/server";

/** Трекер, в который сотрудник входит сам: его токен хранит платформа и добавляет в запросы, код токена не видит. */
export const tracker = connector({ name: "tracker", hosts: ["tracker.example.com"], scopes: ["issues:read"] });

export const issues = action({
  docs: "Задачи сотрудника в трекере от его имени",
  callers: { ui: true },
  fetch: [tracker],
  args: {},
  returns: v.array(v.object({ id: v.string(), title: v.string() })),
  handler: async (ctx) => {
    if (!ctx.actor) return err({ code: "unauthorized", status: 401, message: "Откройте приложение в Пачке" });
    const result = await ctx.fetch("https://tracker.example.com/api/issues?assignee=me");
    if (result.isErr()) {
      if (result.error.code === "platform_connector_consent_required") return err({ code: "tracker_login", status: 401, message: "Войдите в трекер" });
      return err(result.error);
    }
    const res = result.value;
    if (!res.ok) return err({ code: "tracker_failed", message: "Трекер не ответил" });
    const found = (await res.json()) as { id: string; title: string }[];
    return ok(found.map(({ id, title }) => ({ id, title })));
  },
});
