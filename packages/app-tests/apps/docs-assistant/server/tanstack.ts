import { v } from "@pachca/app-sdk/server";
import { chat, combineStrategies, maxIterations, toolDefinition } from "@tanstack/ai";
import { openaiCompatibleText } from "@tanstack/ai-openai/compatible";
import { internal } from "../_generated/api";
import { internalAction } from "../_generated/server";
import { startAnswer } from "./lib/loop";
import { aiApi, BASE_URL, MODEL, modelFetch, RULES } from "./lib/model";
import { assistantTools } from "./lib/tools";

export const answer = internalAction({
  docs: "Отвечает на вопрос: модель сама выбирает, какие заявки прочитать и какие сообщения подготовить",
  timeout: 300,
  fetch: [aiApi],
  calls: ["assistant.begin", "assistant.going", "assistant.save", "assistant.findRequests", "assistant.addDraft"],
  args: { id: v.id("runs") },
  handler: async (ctx, { id }): Promise<void> => {
    const start = await ctx.runQuery(internal.assistant.begin, { id });
    if (!start) return;
    const answer = startAnswer((part) => ctx.runMutation(internal.assistant.save, { id, ...part }));
    const tools = assistantTools(
      { stop: answer.stop, before: () => ctx.runQuery(internal.assistant.going, { id }), onError: answer.onError },
      {
        find: (args) => ctx.runQuery(internal.assistant.findRequests, args),
        draft: (args) => ctx.runMutation(internal.assistant.addDraft, { run: id, ...args }),
      }
    );

    const past = start.past.flatMap(({ question, text }) => [
      { role: "user" as const, content: question },
      { role: "assistant" as const, content: text },
    ]);
    const stream = chat({
      adapter: openaiCompatibleText(MODEL, { baseURL: BASE_URL, apiKey: "platform", fetch: modelFetch(ctx) }), // ключ заменит платформа
      threadId: `run-${id}`,
      systemPrompts: [RULES],
      messages: [...past, { role: "user" as const, content: start.question }],
      tools: tools.map(({ name, description, inputSchema, execute }) => toolDefinition({ name, description, inputSchema }).server(execute)),
      agentLoopStrategy: combineStrategies([maxIterations(start.maxSteps), () => answer.tokens < start.maxTokens]),
      middleware: [
        {
          onConfig: (run) => (run.iteration === start.maxSteps - 1 ? { toolChoice: "none" as const } : undefined), // последний шаг отвечает
          onUsage: (_run, usage) => {
            answer.tokens += usage.totalTokens;
          },
        },
      ],
      modelOptions: { max_tokens: 2000 },
      abortController: answer.stop,
    });

    await answer.follow(stream, (part) => {
      if (part.type === "TEXT_MESSAGE_START" && answer.text) answer.text += "\n\n"; // текст следующего шага с нового абзаца
      if (part.type === "TEXT_MESSAGE_CONTENT") answer.text += part.delta;
      if (part.type === "RUN_FINISHED") {
        const { loopStopped, finishReason } = part.metadata?.tanstack ?? {};
        answer.end = !loopStopped && finishReason === "stop" ? "done" : "limit";
      }
      if (part.type === "RUN_ERROR") throw new Error(part.message);
    });
  },
});
