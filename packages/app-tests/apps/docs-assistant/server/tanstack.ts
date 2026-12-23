import { v, type Id } from "@pachca/app-sdk/server";
import { chat, combineStrategies, maxIterations, toolDefinition } from "@tanstack/ai";
import { openaiCompatibleText } from "@tanstack/ai-openai/compatible";
import { z } from "zod";
import { internal } from "../_generated/api";
import { internalAction } from "../_generated/server";
import { aiApi, BASE_URL, MODEL, modelFetch, RULES } from "./lib/model";

const MAX_STEPS = 6; // обращений к модели на один вопрос
const MAX_TOKENS = 30_000; // дальше новое обращение не начнётся
const MAX_MS = 280_000; // на весь ответ: до конца timeout остаётся 20 секунд, чтобы записать итог
const SILENCE_MS = 60_000; // столько ждём от модели следующую часть, в том числе первую

const findRequests = toolDefinition({
  name: "findRequests",
  description: "Заявки сотрудника с таким состоянием: open открытые, closed закрытые",
  inputSchema: z.object({ status: z.enum(["open", "closed"]) }),
});
const draftMessage = toolDefinition({
  name: "draftMessage",
  description: "Готовит сообщение исполнителю заявки. Отправляет его сотрудник, а не ты",
  inputSchema: z.object({ request: z.number().int(), text: z.string() }),
});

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

    const past = start.past.flatMap(({ question, text }) => [
      { role: "user" as const, content: question },
      { role: "assistant" as const, content: text },
    ]);
    const stream = chat({
      adapter: openaiCompatibleText(MODEL, { baseURL: BASE_URL, apiKey: "platform", fetch: modelFetch(ctx) }), // ключ заменит платформа
      threadId: `run-${id}`,
      systemPrompts: [RULES],
      messages: [...past, { role: "user" as const, content: start.question }],
      tools: [
        findRequests.server(({ status }) => ctx.runQuery(internal.assistant.findRequests, { run: id, status })),
        draftMessage.server(({ request, text }) => ctx.runMutation(internal.assistant.addDraft, { run: id, request: request as Id<"requests">, text })),
      ],
      agentLoopStrategy: combineStrategies([maxIterations(MAX_STEPS), () => tokens < MAX_TOKENS]),
      middleware: [
        {
          onConfig: (run) => (run.iteration === MAX_STEPS - 1 ? { toolChoice: "none" as const } : undefined), // последний шаг отвечает
          onUsage: (_run, usage) => {
            tokens += usage.totalTokens;
          },
        },
      ],
      modelOptions: { max_tokens: 2000 },
      abortController: stopped,
    });

    const late = () => stopped.abort("late");
    const total = setTimeout(late, MAX_MS);
    let silence = setTimeout(late, SILENCE_MS);
    try {
      for await (const part of stream) {
        clearTimeout(silence);
        silence = setTimeout(late, SILENCE_MS);
        if (part.type === "TEXT_MESSAGE_START" && text) text += "\n\n"; // текст следующего шага с нового абзаца
        if (part.type === "TEXT_MESSAGE_CONTENT") text += part.delta;
        if (part.type === "RUN_FINISHED") {
          const { loopStopped, finishReason } = part.metadata?.tanstack ?? {};
          end = !loopStopped && finishReason === "stop" ? "done" : "limit";
        }
        if (part.type === "RUN_ERROR") throw new Error(part.message);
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
