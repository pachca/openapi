import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { v } from "@pachca/app-sdk/server";
import { dynamicTool, isStepCount, jsonSchema, streamText, type ModelMessage } from "ai";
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

    const ai = createOpenAICompatible({ name: "ai", baseURL: BASE_URL, includeUsage: true, fetch: modelFetch(ctx) });
    const past = start.past.flatMap(({ question, text }): ModelMessage[] => [
      { role: "user", content: question },
      { role: "assistant", content: text },
    ]);
    const result = streamText({
      model: ai(MODEL),
      instructions: RULES,
      messages: [...past, { role: "user", content: start.question }],
      tools: Object.fromEntries(
        tools.map(({ name, description, inputSchema, execute }) => [name, dynamicTool({ description, inputSchema: jsonSchema(inputSchema), execute })])
      ),
      stopWhen: [isStepCount(start.maxSteps), ({ steps }) => steps.reduce((sum, step) => sum + (step.usage.totalTokens ?? 0), 0) >= start.maxTokens],
      prepareStep: ({ stepNumber }) => (stepNumber === start.maxSteps - 1 ? { toolChoice: "none" } : undefined), // последний шаг отвечает
      maxOutputTokens: 2000,
      abortSignal: answer.stop.signal,
      onError: () => {}, // ошибка придёт частью error
    });

    await answer.follow(result.stream, (part) => {
      if (part.type === "text-start" && answer.text) answer.text += "\n\n"; // текст следующего шага с нового абзаца
      if (part.type === "text-delta") answer.text += part.text;
      if (part.type === "finish-step") answer.tokens += part.usage.totalTokens ?? 0;
      if (part.type === "finish" && part.stoppedBy !== "stop-condition" && part.finishReason === "stop") answer.end = "done";
      if (part.type === "error") throw part.error;
    });
  },
});
