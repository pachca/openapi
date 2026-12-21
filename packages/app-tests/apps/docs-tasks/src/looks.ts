import type { BoardColumn } from "@pachca/app-react/ui";
import { COLUMNS, PROJECTS } from "../shared/tasks";

/** Цвет кружка перед названием колонки и плашки статуса. */
export const TONES: Record<string, NonNullable<BoardColumn["tone"]>> = { todo: "gray", doing: "blue", done: "green" };

export const columns = Object.entries(COLUMNS).map(([id, title]) => ({ id, title, tone: TONES[id] }));

export const projects = Object.entries(PROJECTS).map(([value, { name }]) => ({ value, label: name }));

/** Срок коротко, как в CRM: 18 дек., а в другом году 18 дек. 2027 г. */
export function due(date: string, today: string): string {
  return new Date(`${date}T00:00:00`).toLocaleDateString("ru-RU", { day: "numeric", month: "short", ...(date.slice(0, 4) !== today.slice(0, 4) && { year: "numeric" }) });
}

/** Цвет срока: прошёл красный, сегодня жёлтый. У законченной задачи срок уже не важен. */
export function dueTone(date: string, today: string, status: string): "red" | "yellow" | "gray" {
  if (status === "done") return "gray";
  return date < today ? "red" : date === today ? "yellow" : "gray";
}
