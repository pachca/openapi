import { connection, type FetchRequest } from "@pachca/app-sdk/server";

export const model = connection({ host: "llm.example.com", secret: "MODEL_KEY", header: "Authorization", prefix: "Bearer " });

const RULES = `Ты помощник по дежурствам. Отвечай только JSON.
Узнать, кто дежурит в этот день: {"tool":"on_duty","day":"ГГГГ-ММ-ДД"}
Ответить сотруднику: {"answer":"текст"}`;

/** Запрос к модели: вопрос и всё, что уже удалось узнать. */
export function ask(question: string, facts: string[]): FetchRequest {
  const today = new Date().toISOString().slice(0, 10);
  return {
    url: "https://llm.example.com/v1/chat/completions",
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "assistant",
      messages: [
        { role: "system", content: `${RULES}\nСегодня ${today}.` },
        { role: "user", content: [question, ...facts].join("\n") },
      ],
    }),
  };
}

/** Что выбрала модель. Её ответ может быть любым, поэтому непонятный превращается в null. */
export async function readChoice(response: Pick<Response, "json">): Promise<{ answer?: string; day?: string } | null> {
  try {
    const { choices } = (await response.json()) as { choices: { message: { content: string } }[] };
    const choice = JSON.parse(choices[0]!.message.content) as Record<string, unknown>;
    if (typeof choice.answer === "string" && choice.answer.trim()) return { answer: choice.answer.slice(0, 4000) };
    if (choice.tool === "on_duty" && typeof choice.day === "string") return { day: choice.day };
    return null;
  } catch {
    return null;
  }
}
