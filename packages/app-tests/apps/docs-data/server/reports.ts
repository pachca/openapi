import { err, ok, v } from "@pachca/app-sdk/server";
import { mutation } from "../_generated/server";

export const publish = mutation({
  docs: "Публикует отчёт за месяц и записывает это в историю",
  callers: { ui: true },
  db: { write: ["reports", "history"] },
  args: { month: v.string(), total: v.number() },
  returns: v.object({ report: v.id("reports"), historySaved: v.boolean() }),
  handler: async (ctx, { month, total }) => {
    if (!ctx.actor) return err({ code: "unauthorized", status: 401, message: "Откройте приложение в Пачке" });
    const author = ctx.actor.id;
    const report = await ctx.db.insert("reports", { month, total, author });
    if (report.isErr()) return err(report.error); // без отчёта сохранять нечего
    // История необязательна: если она не записалась, отчёт всё равно сохранится, а экран узнает об этом из ответа
    const history = await ctx.db.insert("history", { report: report.value, author, text: `Отчёт за ${month}` }, { rollback: false });
    return ok({ report: report.value, historySaved: history.isOk() });
  },
});
