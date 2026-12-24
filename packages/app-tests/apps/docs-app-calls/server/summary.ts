import { AppCallError, AppError, v } from "@pachca/app-sdk/server";
import { reportsApp } from "../_generated/apps";
import { action } from "../_generated/server";

export const month = action({
  docs: "Продажи за месяц для планёрки, из приложения «Отчёты»",
  callers: { ui: true },
  apps: { reports: { user: ["sales.month"] } },
  args: { month: v.string() },
  handler: async (ctx, { month }) => {
    try {
      const sales = await ctx.apps(reportsApp).user.sales.month({ month });
      return { sales, openUrl: null };
    } catch (e) {
      if (!(e instanceof AppCallError)) throw e;
      // Сотрудник ещё не дал согласие «Отчётам»: экран покажет кнопку со ссылкой на них
      if (e.code === "consent_required") return { sales: null, openUrl: e.appUrl };
      if (e.code === "not_in_audience") {
        throw new AppError("Продажи видят только аналитики. Попросите доступ у администратора", { code: "reports_closed", status: 403 });
      }
      throw e;
    }
  },
});
