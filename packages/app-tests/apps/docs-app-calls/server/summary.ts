import { err, v } from "@pachca/app-sdk/server";
import { reportsApp } from "../apps";
import { action } from "../_generated/server";

export const month = action({
  docs: "Продажи за месяц для планёрки, из приложения «Отчёты»",
  callers: { ui: true },
  apps: { user: [reportsApp.sales.month] },
  args: { month: v.string() },
  handler: async (ctx, { month }) => {
    const result = await ctx.apps(reportsApp).user.sales.month({ month });
    if (result.isErr() && result.error.code === "platform_not_in_audience") {
      return err({ code: "reports_closed", status: 403, message: "Продажи видят только аналитики. Попросите доступ у администратора" });
    }
    return result;
  },
});
