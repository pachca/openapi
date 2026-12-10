import { AppError, connector, v } from "@pachca/app-sdk/server";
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
    if (!ctx.actor) throw new AppError("Откройте приложение в Пачке", { code: "unauthorized", status: 401 });
    const res = await ctx.fetch("https://tracker.example.com/api/issues?assignee=me").catch((e: unknown) => {
      // Сотрудник ещё не вошёл или трекер отозвал вход: экран покажет вход вместо ошибки
      if ((e as { code?: string }).code === "connector_consent_required") throw new AppError("Войдите в трекер", { code: "tracker_login", status: 401 });
      throw e;
    });
    if (!res.ok) throw new AppError("Трекер не ответил", { code: "tracker_failed" });
    const found = (await res.json()) as { id: string; title: string }[];
    return found.map(({ id, title }) => ({ id, title }));
  },
});
