import { type Result, type AppFailure, err, ok, v, type WidgetResult } from "@pachca/app-sdk/server";
import { api } from "../_generated/api";
import { widget } from "../_generated/server";
import { taskBlocks } from "../shared/card";

/** Задача в сообщении бота. Функция выполняется для каждого, кто смотрит: кнопку переноса видят только автор и исполнитель. */
export const task = widget({
  docs: "Задача в сообщении: статус, срок, чек-лист и кнопка следующего шага для автора и исполнителя",
  calls: [api.tasks.get, api.tasks.move],
  args: { id: v.id("tasks") },
  handler: async (ctx, { id }): Promise<Result<WidgetResult, AppFailure>> => {
    const runQueryResult = await ctx.runQuery(api.tasks.get, { id });
    if (runQueryResult.isErr()) return err(runQueryResult.error);
    return ok({ blocks: taskBlocks(runQueryResult.value) });
  },
});
