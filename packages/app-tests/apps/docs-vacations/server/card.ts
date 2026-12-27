import { v, type WidgetResult } from "@pachca/app-sdk/server";
import { api } from "../_generated/api";
import { widget } from "../_generated/server";
import { vacationBlocks } from "../shared/card";

/** Отпуск в сообщении бота. Функция выполняется для каждого, кто смотрит, а решать может только согласующий. */
export const vacation = widget({
  docs: "Отпуск в сообщении: согласующему кнопки решения, остальным статус",
  calls: [api.vacations.get, api.approval.decide],
  args: { id: v.id("vacations") },
  handler: async (ctx, { id }): Promise<WidgetResult> => ({ blocks: vacationBlocks(await ctx.runQuery(api.vacations.get, { id })) }),
});
