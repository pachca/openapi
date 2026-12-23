import type { WidgetBlock } from "@pachca/app-sdk/server";

/** Что карточка знает о вопросе. У чужого вопроса нет ни запроса, ни ответа. */
export interface Card {
  text: string;
  mine: boolean;
  state: string;
  round: number;
  sql?: string;
  answer?: string;
  shared: boolean;
}

const ROW = 34; // столько знаков помещается в строке самой узкой карточки
const rows = (text: string) => text.split("\n").reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / ROW)), 0);

/** Высота сообщения с карточкой. Бот правит её вместе с состоянием вопроса. */
export function cardHeight({ sql, answer }: Pick<Card, "sql" | "answer">): number {
  if (!sql && !answer) return 100;
  return Math.min(900, 132 + (sql ? rows(sql) * 16 : 0) + (answer ? rows(answer) * 20 + 12 : 0));
}

/** Запрос текстом, а не блоком кода: длинные строки переносятся, и его видно целиком. */
export const sqlBlock = (sql: string): WidgetBlock => ({ type: "text", text: sql, size: "sm", lines: 40 });
