import type { WidgetBlock } from "@pachca/app-sdk/server";
import { api } from "../_generated/api";
import { today } from "./dates";
import { COLUMNS, dueText, PROJECTS } from "./tasks";

/** Что виджету нужно от ответа `tasks.get`. */
interface Data {
  _id: number;
  number: number;
  title: string;
  status: string;
  project: string;
  urgent: boolean;
  dueOn?: string;
  checks: number;
  checked: number;
  canChange: boolean;
}

const TONES = { todo: "gray", doing: "blue", done: "green" } as const;

/** Следующий шаг задачи кнопкой: из планов в работу, из работы в готовые. */
const NEXT: Record<string, { status: string; text: string }> = { todo: { status: "doing", text: "Взять в работу" }, doing: { status: "done", text: "Готово" } };

/**
 * Блоки задачи в сообщении бота: номер и название, проект и срок, статус, чек-лист. Автор и исполнитель двигают задачу кнопкой
 * прямо из чата, нажатие мимо кнопки открывает задачу в приложении. Лежат отдельно от функции, чтобы те же блоки показал `preview.ts`.
 */
export function taskBlocks(t: Data | null): WidgetBlock[] {
  if (!t) return [{ type: "banner", title: "Задачу удалили" }];
  const next = t.canChange ? NEXT[t.status] : undefined;
  return [
    { type: "heading", text: `#${t.number} ${t.title}`, level: 3, lines: 2, description: [PROJECTS[t.project]?.name, t.dueOn && dueText(t.dueOn, today())].filter(Boolean).join(" · ") },
    {
      type: "row",
      gap: 4,
      blocks: [{ type: "badge", text: COLUMNS[t.status] ?? t.status, tone: TONES[t.status as keyof typeof TONES] }, ...(t.urgent ? [{ type: "badge", text: "Срочный", tone: "red" } as const] : [])],
    },
    ...(t.checks > 0 ? [{ type: "progress", label: "Чек-лист", value: t.checked, max: t.checks, segments: t.checks <= 10 } as const] : []),
    ...(next ? [{ type: "button", text: next.text, size: "sm", action: { fn: api.tasks.move, args: { id: t._id, status: next.status } } } as const] : []),
  ];
}

/** Высота сообщения: заголовок в две строки, плашки, чек-лист и кнопка, если они есть. */
export function taskHeight(t: Pick<Data, "checks" | "status" | "canChange">): number {
  return 112 + (t.checks > 0 ? 44 : 0) + (t.canChange && NEXT[t.status] ? 44 : 0);
}
