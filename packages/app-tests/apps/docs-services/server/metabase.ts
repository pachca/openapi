import { err, ok, connection, v } from "@pachca/app-sdk/server";
import { action } from "../_generated/server";

const metabase = connection({
  host: "bi.example.com",
  headers: [
    { header: "Authorization", secret: "MB_BASIC", prefix: "Basic " },
    { header: "X-API-Key", secret: "MB_KEY" },
  ],
});

export const cardCount = action({
  docs: "Показывает количество сохранённых вопросов в Metabase",
  callers: { ui: true },
  fetch: [metabase],
  args: {},
  returns: v.number(),
  handler: async (ctx) => {
    if (!ctx.actor) return err({ code: "unauthorized", status: 401, message: "Откройте приложение в Пачке" });
    const resResult = await ctx.fetch("https://bi.example.com/api/card");
    if (resResult.isErr()) return err(resResult.error);
    const res = resResult.value;
    if (!res.ok) return err({ code: "metabase_unavailable", message: "Не удалось получить вопросы Metabase" });
    const cards = await res.json();
    if (!Array.isArray(cards)) return err({ code: "invalid_response", message: "Metabase вернул неожиданный ответ" });
    return ok(cards.length);
  },
});
