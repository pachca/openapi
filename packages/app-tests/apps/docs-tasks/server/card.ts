import { v, type WidgetResult } from "@pachca/app-sdk/server";
import { api } from "../_generated/api";
import { widget } from "../_generated/server";
import { taskBlocks } from "../shared/card";

/** Задача в сообщении бота. Функция выполняется для каждого, кто смотрит: кнопку переноса видят только автор и исполнитель. */
export const task = widget({
  docs: "Задача в сообщении: статус, срок, чек-лист и кнопка следующего шага для автора и исполнителя",
  calls: [api.tasks.get, api.tasks.move],
  args: { id: v.id("tasks") },
  handler: async (ctx, { id }): Promise<WidgetResult> => ({ blocks: taskBlocks(await ctx.runQuery(api.tasks.get, { id })) }),
});
