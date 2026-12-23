import { v, type Id } from "@pachca/app-sdk/server";
import { defineTool, modelTools, type ModelToolsOptions } from "@pachca/app-sdk/tools";

/** Код инструментов: его даёт функция ответа, потому что `ctx` есть только у неё. */
export interface Actions {
  find: (args: { status: string }) => Promise<unknown>;
  draft: (args: { request: Id<"requests">; text: string }) => Promise<unknown>;
}

/** Инструменты помощника: названия и описания, по которым модель их выбирает. */
export const assistantTools = (options: ModelToolsOptions, actions: Actions) =>
  modelTools(options, {
    findRequests: defineTool({
      description: "Заявки сотрудника с таким состоянием, до 20",
      args: { status: v.string().describe("open открытые, closed закрытые") },
      run: actions.find,
    }),
    draftMessage: defineTool({
      description: "Готовит сообщение исполнителю заявки. Отправляет его сотрудник, а не ты",
      args: { request: v.id("requests").describe("Номер заявки из findRequests"), text: v.string() },
      run: actions.draft,
    }),
  });
