import type { WidgetBlock } from "@pachca/app-sdk/server";
import { api } from "../_generated/api";
import { when } from "./dates";

/** Что виджету нужно от ответа `polls.get`. */
interface Data {
  question: string;
  closed: boolean;
  closesAt?: number;
  canVote: boolean;
  revote: boolean;
  multiple: boolean;
  showResults: boolean;
  mine: number[];
  voters: number;
  audience: number;
  options: { id: number; label: string; votes?: number; voters?: { id: string }[]; correct?: boolean }[];
}

/** Блоки опроса. Лежат отдельно от функции, чтобы те же блоки показал и просмотр в `preview.ts`. */
export function pollBlocks(id: number, data: Data): WidgetBlock[] {
  const open = data.canVote && !data.closed && (data.revote || data.mine.length === 0);
  const status = data.closed ? "Опрос завершён" : data.closesAt ? `До ${when(data.closesAt)}` : "Открыт";
  return [
    { type: "heading", text: data.question, level: 3, lines: 2 },
    {
      type: "poll",
      ariaLabel: data.question,
      options: data.options.map((option, i) => ({
        value: option.id,
        label: option.label || `Вариант ${i + 1}`, // у варианта с одной картинкой подписи нет
        votes: option.votes,
        voters: option.voters?.map((person) => person.id),
        correct: option.correct,
      })),
      ...(data.multiple ? { multiple: true, value: data.mine } : { value: data.mine[0] }),
      total: data.voters,
      results: data.showResults,
      ...(open ? { action: { fn: api.polls.vote, args: { id } } } : {}),
    },
    { type: "text", text: `${status} · ${data.voters} из ${data.audience}`, tone: "muted", size: "sm" },
  ];
}

/** Высота сообщения с опросом. Пачка занимает её до ответа функции, поэтому считаем с запасом на подписи в две строки. */
export function pollHeight(poll: { options: readonly { label: string }[]; multiple?: boolean }): number {
  const options = poll.options.reduce((sum, option) => sum + (option.label.length > 14 ? 62 : 44), 0);
  return Math.min(118 + options + (poll.multiple ? 46 : 0), 900);
}
