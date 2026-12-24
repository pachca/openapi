import { AppError, connection, v, type Id } from "@pachca/app-sdk/server";
import { internal } from "../_generated/api";
import { internalAction, internalMutation, mutation, query } from "../_generated/server";

/** Сервис, который пишет ответ по частям: ключ AI_KEY платформа добавит в каждый запрос. */
const aiApi = connection({ host: "ai.example.com", secret: "AI_KEY", header: "Authorization", prefix: "Bearer " });

export const ask = mutation({
  docs: "Записывает вопрос сотрудника и ставит ответ на него в очередь",
  callers: { ui: true },
  db: { write: ["answers"] },
  calls: ["answers.write"],
  args: { question: v.string() },
  handler: async (ctx, { question }): Promise<Id<"answers">> => {
    if (!ctx.actor) throw new AppError("Откройте приложение в Пачке", { code: "unauthorized", status: 401 });
    if (!question.trim() || question.length > 2000) throw new AppError("Напишите от 1 до 2000 символов", { code: "bad_question" });
    const id = await ctx.db.insert("answers", { owner: ctx.actor.id, question, text: "", state: "writing" });
    await ctx.scheduler.runAfter(0, internal.answers.write, { id, question });
    return id;
  },
});

/** Экран подписан на запись, поэтому видит, как текст прибавляется. */
export const get = query({
  docs: "Ответ на свой вопрос: текст, который уже пришёл, и состояние writing, done или failed",
  callers: { ui: true },
  db: { read: ["answers"] },
  args: { id: v.id("answers") },
  handler: async (ctx, { id }) => {
    const answer = await ctx.db.get("answers", id);
    return answer && answer.owner === ctx.actor?.id ? answer : null;
  },
});

/** События из ответа `text/event-stream`: граница куска сети не совпадает с границей события, поэтому хвост ждёт следующего. */
async function* events(body: ReadableStream<Uint8Array<ArrayBuffer>>): AsyncGenerator<string> {
  const decoder = new TextDecoder();
  let rest = "";
  for await (const chunk of body) {
    const parts = (rest + decoder.decode(chunk, { stream: true })).split(/\r?\n\r?\n/);
    rest = parts.pop() ?? "";
    for (const part of parts) {
      const data = part.split(/\r?\n/).flatMap((line) => (line.startsWith("data:") ? [line.slice(5).trim()] : []));
      if (data.length) yield data.join("\n");
    }
  }
}

export const write = internalAction({
  docs: "Получает ответ сервиса по частям и раз в секунду сохраняет пришедший текст",
  fetch: [aiApi],
  calls: ["answers.save"],
  args: { id: v.id("answers"), question: v.string() },
  handler: async (ctx, { id, question }): Promise<void> => {
    let text = "";
    let saved = Date.now();
    try {
      const res = await ctx.fetch("https://ai.example.com/answers", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
        body: JSON.stringify({ question, stream: true }),
      });
      if (!res.ok || !res.body) throw new AppError(`Сервис ответил отказом (${res.status})`, { code: "ai_refused" });
      for await (const data of events(res.body)) {
        if (data === "[DONE]") break;
        text += (JSON.parse(data) as { text: string }).text;
        if (Date.now() - saved < 1000) continue;
        await ctx.runMutation(internal.answers.save, { id, text, state: "writing" });
        saved = Date.now();
      }
    } catch (e) {
      // сервис замолчал или у задания кончается время: пришедший текст остаётся, причина уходит в журнал
      await ctx.runMutation(internal.answers.save, { id, text, state: "failed" });
      throw e;
    }
    await ctx.runMutation(internal.answers.save, { id, text, state: "done" });
  },
});

export const save = internalMutation({
  docs: "Сохраняет пришедший текст ответа",
  db: { write: ["answers"] },
  args: { id: v.id("answers"), text: v.string(), state: v.string() },
  handler: (ctx, { id, text, state }) => ctx.db.patch("answers", id, { text, state }),
});
