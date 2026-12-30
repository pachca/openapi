import { type Result, type AppFailure, err, ok, v, type WidgetResult } from "@pachca/app-sdk/server";
import { api } from "../_generated/api";
import { widget } from "../_generated/server";
import { requestBlocks } from "../shared/card";

/**
 * Заявка в сообщении бота. Функция выполняется для каждого, кто смотрит: `requests.get` отдаст заявку только автору,
 * её согласующим и администратору, остальные увидят заглушку, а решать может только тот, чьего ответа заявка ждёт.
 */
export const request = widget({
  docs: "Заявка в сообщении: согласующему кнопки решения, остальным статус и ход согласования",
  calls: [api.requests.get, api.approvals.decide],
  args: { id: v.id("requests") },
  handler: async (ctx, { id }): Promise<Result<WidgetResult, AppFailure>> => {
    const runQueryResult = await ctx.runQuery(api.requests.get, { id });
    if (runQueryResult.isErr()) return err(runQueryResult.error);
    return ok({ blocks: requestBlocks(runQueryResult.value) });
  },
});
