import { AppCallError, AppError, v } from "@pachca/app-sdk/server";
import { reportsApp } from "../apps";
import { action } from "../_generated/server";

export const month = action({
  docs: "Продажи за месяц для планёрки, из приложения «Отчёты»",
  callers: { ui: true },
  apps: { reports: { user: ["sales.month"] } },
  args: { month: v.string() },
  handler: async (ctx, { month }) => {
    try {
      return await ctx.apps(reportsApp).user.sales.month({ month });
    } catch (e) {
      if (!(e instanceof AppCallError)) throw e;
      if (e.code === "not_in_audience") {
        throw new AppError("Продажи видят только аналитики. Попросите доступ у администратора", { code: "reports_closed", status: 403 });
      }
      throw e;
    }
  },
});
