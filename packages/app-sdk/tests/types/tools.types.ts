// Инструменты модели: аргументы `run` выведены из метода и `only`, а метод без скоупа в объявлении функции не вызвать и отсюда.
import { createTask, listTasks, pinMessage } from "../../src/generated/tools.ts";
import type { PachcaApi, PaginationMeta, Task } from "../../src/generated/pachca.ts";
import { createFunctions, defineSchema, defineTable, v, type Id } from "../../src/server.ts";
import { defineTool, modelTools, type ToolSource } from "../../src/tools.ts";

const schema = defineSchema({ notes: defineTable({ text: v.string() }) });
type Apps = { metabase: { "reports.sql": { args: { question: string; limit?: number }; returns: { rows: number } }; "reports.saved": { args: Record<string, never>; returns: string[] } } };
const metabase = { kind: "app", name: "metabase" } as const;
declare const metabaseTools: { [F in keyof Apps["metabase"]]: ToolSource<Apps["metabase"][F]["args"], Apps["metabase"][F]["returns"]> };
const { action } = createFunctions<typeof schema, PachcaApi, "t.m", Apps>();

export const answer = action({
  docs: "x", callers: { ui: true }, pachca: { user: ["tasks:read"] }, apps: { metabase: { user: ["reports.sql"] } }, args: {},
  handler: async (ctx) => {
    modelTools({ stop: new AbortController() }, {
      tasks: defineTool(listTasks, { only: ["query.status", "query.limit"], run: ({ query }) => ctx.pachca.user.tasks.listTasks({ query: { ...query, performerIds: [7] } }) }),
      // @ts-expect-error скоупа tasks:create у функции нет
      create: defineTool(createTask, { only: ["body"], run: ({ body }) => ctx.pachca.user.tasks.createTask({ body }) }),
      // @ts-expect-error бота у функции нет
      pin: defineTool(pinMessage, { only: ["path"], run: ({ path }) => ctx.pachca.bot.messages.pinMessage({ path }) }),
      sql: defineTool(metabaseTools["reports.sql"], { only: ["question"], run: ({ question }) => ctx.apps(metabase).user.reports.sql({ question }) }),
      // @ts-expect-error функции reports.saved нет в объявлении
      saved: defineTool(metabaseTools["reports.saved"], { only: [], run: () => ctx.apps(metabase).user.reports.saved({}) }),
    });
  },
});

// only: пути полей метода, остальных полей в аргументах run нет
defineTool(listTasks, { only: ["query.status"], run: ({ query }) => query?.status satisfies "done" | "undone" | undefined });
// @ts-expect-error такого поля у метода нет
defineTool(listTasks, { only: ["query.state"], run: () => 1 });
// @ts-expect-error performerIds не из only
defineTool(listTasks, { only: ["query.status"], run: ({ query }) => query?.performerIds });
defineTool(createTask, { only: ["body.task.content"], run: ({ body }) => body.task.content satisfies string | undefined });
// @ts-expect-error без only не видно, что заполняет модель
defineTool(listTasks, { run: () => 1 });

// result: пути полей ответа, массив в пути не пишут, а run возвращает ответ метода целиком
defineTool(listTasks, { only: [], result: ["data.content", "data.customProperties.name", "meta"], run: () => ({}) as { data: Task[]; meta: PaginationMeta } });
// @ts-expect-error такого поля в ответе нет
defineTool(listTasks, { only: [], result: ["data.state"], run: () => ({}) as { data: Task[]; meta: PaginationMeta } });
// @ts-expect-error с result нельзя вернуть своё
defineTool(listTasks, { only: [], result: ["data.content"], run: () => [1] });
defineTool(metabaseTools["reports.sql"], { only: ["question"], result: ["rows"], run: () => ({ rows: 1 }) });
// @ts-expect-error у пустого ответа полей нет
defineTool(pinMessage, { only: [], result: ["data"], run: () => undefined });

// Свой инструмент: аргументы по описанию v
defineTool({ description: "x", args: { id: v.id("notes"), text: v.optional(v.string()) }, run: ({ id, text }) => [id satisfies Id<"notes">, text satisfies string | undefined] });
// @ts-expect-error у своего инструмента нужно описание
defineTool({ args: {}, run: () => 1 });
