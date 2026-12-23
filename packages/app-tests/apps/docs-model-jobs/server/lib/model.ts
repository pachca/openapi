import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { connection } from "@pachca/app-sdk/server";
import type { ReadyTool } from "@pachca/app-sdk/tools";
import { dynamicTool, generateText, isStepCount, jsonSchema, type ModelMessage } from "ai";
import type { Ctx } from "../../_generated/server";

/** Сервис с API, совместимым с OpenAI. Ключ AI_KEY платформа добавит в каждый запрос сама. */
export const aiApi = connection({ host: "ai.example.com", secret: "AI_KEY", header: "Authorization", prefix: "Bearer " });
const BASE_URL = "https://ai.example.com/v1"; // хост тот же, что в подключении
const MODEL = "example-model";
const MAX_MS = 280_000; // до конца timeout остаётся 20 секунд, чтобы записать итог
const CHECK_MS = 3_000; // как часто узнаём, не остановили ли работу

interface Work {
  rules: string;
  messages: ModelMessage[];
  tools: ReadyTool[];
  stop: AbortController;
  /** Нужна ли ещё работа. Обращение к модели бывает долгим, поэтому спрашиваем и во время него. */
  going?: () => Promise<boolean>;
  limits: { maxSteps: number; maxTokens: number };
  /** Расход записывают после каждого обращения: он не пропадёт, если запуск прервётся. */
  spend: (tokens: number) => Promise<void>;
}

/** Модель работает с инструментами, пока не ответит. null, если её остановили, вышел срок или ответ не закончен. */
export async function runModel(ctx: Ctx<{ fetch: [typeof aiApi] }>, { rules, messages, tools, stop, going, limits, spend }: Work): Promise<string | null> {
  const send = (url: string | URL | Request, init: RequestInit = {}) =>
    ctx.fetch(String(url) as `${typeof BASE_URL}/${string}`, {
      method: init.method,
      headers: Object.fromEntries(new Headers(init.headers)), // библиотека может передать Headers, а нужен объект
      body: init.body as string,
      signal: init.signal ?? undefined,
    });
  const ai = createOpenAICompatible({ name: "ai", baseURL: BASE_URL, fetch: send as unknown as typeof fetch });
  const late = setTimeout(() => stop.abort("late"), MAX_MS);
  // Если проверка сорвалась, работа идёт дальше: следующая будет через три секунды
  const check = going && setInterval(() => void going().then((needed) => needed || stop.abort("stopped"), () => {}), CHECK_MS);
  try {
    const { text, finishReason } = await generateText({
      model: ai(MODEL),
      instructions: rules,
      messages,
      tools: Object.fromEntries(
        tools.map(({ name, description, inputSchema, execute }) => [name, dynamicTool({ description, inputSchema: jsonSchema(inputSchema), execute })])
      ),
      stopWhen: isStepCount(limits.maxSteps),
      // Последнее обращение и всё, что после предела токенов, отвечает без инструментов
      prepareStep: ({ stepNumber, steps }) => {
        const spent = steps.reduce((sum, step) => sum + (step.usage.totalTokens ?? 0), 0);
        return stepNumber === limits.maxSteps - 1 || spent >= limits.maxTokens ? { toolChoice: "none" } : undefined;
      },
      onStepEnd: ({ usage }) => spend(usage.totalTokens ?? 0),
      maxOutputTokens: 4000,
      abortSignal: stop.signal,
    });
    return finishReason === "stop" && text.trim() ? text.trim() : null;
  } catch (e) {
    if (!stop.signal.aborted) throw e;
    if (typeof stop.signal.reason === "string") return null; // остановили сами: вышел срок или работа больше не нужна
    throw stop.signal.reason; // у запуска отняли доступ
  } finally {
    clearTimeout(late);
    clearInterval(check);
  }
}
