import { type Result, type AppFailure, err, ok, v, type WidgetResult } from "@pachca/app-sdk/server";
import { api } from "../_generated/api";
import { widget } from "../_generated/server";
import { vacationBlocks } from "../shared/card";

/** Отпуск в сообщении бота. Функция выполняется для каждого, кто смотрит, а решать может только согласующий. */
export const vacation = widget({
  docs: "Отпуск в сообщении: согласующему кнопки решения, сотруднику кнопка статуса, если отпуск уже идёт, остальным состояние",
  calls: [api.vacations.get, api.approval.decide, api.statuses.now],
  args: { id: v.id("vacations") },
  handler: async (ctx, { id }): Promise<Result<WidgetResult, AppFailure>> => {
    const runQueryResult = await ctx.runQuery(api.vacations.get, { id });
    if (runQueryResult.isErr()) return err(runQueryResult.error);
    return ok({ blocks: vacationBlocks(runQueryResult.value) });
  },
});
