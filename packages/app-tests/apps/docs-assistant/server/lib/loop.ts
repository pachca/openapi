import { AppError } from "@pachca/app-sdk/server";

const MAX_MS = 280_000; // на весь ответ: до конца timeout остаётся 20 секунд, чтобы записать итог
const SILENCE_MS = 60_000; // столько ждём от модели следующую часть, в том числе первую
const SAVE_MS = 1_000; // как часто сохраняем текст и узнаём, не остановили ли ответ

/** Сохраняет ответ. Отдаёт true, если сотрудник его остановил. */
type Save = (part: { text: string; tokens: number; problem?: string; end?: string }) => Promise<boolean>;

/** Один ответ модели: копит текст, сохраняет его по часам и закрывает запрос, если вышел срок, модель молчит или ответ остановили. */
export function startAnswer(save: Save) {
  const stop = new AbortController();
  const answer = { text: "", tokens: 0, end: "limit", stop, onError, follow }; // end станет done, только если модель закончила ответ сама
  let problem: string | undefined;

  /** Сбой инструмента: модель получит только короткий текст. Отказ AppError написан для неё, его не запоминаем. */
  function onError(error: unknown, tool: string) {
    if (!(error instanceof AppError)) problem = `${tool}: ${error}`;
  }

  const store = async (end?: string) => {
    if (await save({ text: answer.text, tokens: answer.tokens, problem, end })) stop.abort("stopped");
  };

  /** Читает поток библиотеки до конца. Каждую часть разбирает `read`: у библиотек они устроены по-разному. */
  async function follow<Part>(stream: AsyncIterable<Part>, read: (part: Part) => void): Promise<void> {
    const late = () => stop.abort("late");
    const total = setTimeout(late, MAX_MS);
    let silence = setTimeout(late, SILENCE_MS);
    let saving: Promise<void> | undefined;
    const timer = setInterval(() => {
      // Доступ отозвали: запись откажет, и ответ на этом закончится
      saving ??= store().catch((e) => stop.abort(e)).finally(() => (saving = undefined));
    }, SAVE_MS);
    let failure: unknown;
    try {
      for await (const part of stream) {
        clearTimeout(silence);
        silence = setTimeout(late, SILENCE_MS);
        read(part);
      }
    } catch (e) {
      failure = e;
    } finally {
      clearTimeout(total);
      clearTimeout(silence);
      clearInterval(timer);
    }
    await saving;

    const { aborted, reason } = stop.signal;
    if (aborted) failure = typeof reason === "string" ? undefined : reason; // строкой ответ останавливают срок и сотрудник
    if (failure !== undefined) {
      await store("failed").catch(() => {}); // пришедший текст остаётся, а причина уходит в журнал
      throw failure;
    }
    if (answer.end !== "done" && reason === "stopped") answer.end = "stopped";
    await store(answer.end);
  }

  return answer;
}
