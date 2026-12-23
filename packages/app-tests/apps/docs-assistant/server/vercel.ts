import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { v, type Id } from "@pachca/app-sdk/server";
import { isStepCount, streamText, tool, type ModelMessage } from "ai";
import { z } from "zod";
import { internal } from "../_generated/api";
import { internalAction } from "../_generated/server";
import { aiApi, BASE_URL, MODEL, modelFetch, RULES } from "./lib/model";

const MAX_STEPS = 6; // обращений к модели на один вопрос
const MAX_TOKENS = 30_000; // дальше новое обращение не начнётся
const MAX_MS = 280_000; // на весь ответ: до конца timeout остаётся 20 секунд, чтобы записать итог
const SILENCE_MS = 60_000; // столько ждём от модели следующую часть, в том числе первую

export const answer = internalAction({
  docs: "Отвечает на вопрос: модель сама выбирает, какие заявки прочитать и какие сообщения подготовить",
  timeout: 300,
  fetch: [aiApi],
  calls: ["assistant.begin", "assistant.save", "assistant.findRequests", "assistant.addDraft"],
  args: { id: v.id("runs") },
  handler: async (ctx, { id }): Promise<void> => {
    const start = await ctx.runQuery(internal.assistant.begin, { id });
    if (!start) return;
    let text = "";
    let tokens = 0;
    let end = "limit"; // done, только если модель закончила ответ сама
    let saved = Date.now();
    const stopped = new AbortController();
    const save = async (final?: string) => {
      saved = Date.now();
      if (await ctx.runMutation(internal.assistant.save, { id, text, tokens, end: final })) stopped.abort("stopped");
    };

    const ai = createOpenAICompatible({ name: "ai", baseURL: BASE_URL, includeUsage: true, fetch: modelFetch(ctx) });
    const past = start.past.flatMap(({ question, text }): ModelMessage[] => [
      { role: "user", content: question },
      { role: "assistant", content: text },
    ]);
    const result = streamText({
      model: ai(MODEL),
      instructions: RULES,
      messages: [...past, { role: "user", content: start.question }],
      tools: {
        findRequests: tool({
          description: "Заявки сотрудника с таким состоянием: open открытые, closed закрытые",
          inputSchema: z.object({ status: z.enum(["open", "closed"]) }),
          execute: ({ status }) => ctx.runQuery(internal.assistant.findRequests, { run: id, status }),
        }),
        draftMessage: tool({
          description: "Готовит сообщение исполнителю заявки. Отправляет его сотрудник, а не ты",
          inputSchema: z.object({ request: z.number().int(), text: z.string() }),
          execute: ({ request, text }) => ctx.runMutation(internal.assistant.addDraft, { run: id, request: request as Id<"requests">, text }),
        }),
      },
      stopWhen: [isStepCount(MAX_STEPS), ({ steps }) => steps.reduce((sum, step) => sum + (step.usage.totalTokens ?? 0), 0) >= MAX_TOKENS],
      prepareStep: ({ stepNumber }) => (stepNumber === MAX_STEPS - 1 ? { toolChoice: "none" } : undefined), // последний шаг отвечает
      maxOutputTokens: 2000,
      abortSignal: stopped.signal,
      onError: () => {}, // ошибка придёт частью error
    });

    const late = () => stopped.abort("late");
    const total = setTimeout(late, MAX_MS);
    let silence = setTimeout(late, SILENCE_MS);
    try {
      for await (const part of result.stream) {
        clearTimeout(silence);
        silence = setTimeout(late, SILENCE_MS);
        if (part.type === "text-start" && text) text += "\n\n"; // текст следующего шага с нового абзаца
        if (part.type === "text-delta") text += part.text;
        if (part.type === "finish-step") tokens += part.usage.totalTokens ?? 0;
        if (part.type === "finish" && part.stoppedBy !== "stop-condition" && part.finishReason === "stop") end = "done";
        if (part.type === "error") throw part.error;
        if (Date.now() - saved >= 1000) await save();
      }
    } catch (e) {
      if (!stopped.signal.aborted) {
        await save("failed"); // пришедший текст остаётся, причина уходит в журнал
        throw e;
      }
    } finally {
      clearTimeout(total);
      clearTimeout(silence);
    }
    if (end !== "done" && stopped.signal.reason === "stopped") end = "stopped";
    await save(end);
  },
});
