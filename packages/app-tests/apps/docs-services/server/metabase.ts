import { AppError, connection, v } from "@pachca/app-sdk/server";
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
    if (!ctx.actor) throw new AppError("Откройте приложение в Пачке", { code: "unauthorized", status: 401 });
    const res = await ctx.fetch("https://bi.example.com/api/card");
    if (!res.ok) throw new AppError("Не удалось получить вопросы Metabase", { code: "metabase_unavailable" });
    const cards = await res.json();
    if (!Array.isArray(cards)) throw new AppError("Metabase вернул неожиданный ответ", { code: "invalid_response" });
    return cards.length;
  },
});
