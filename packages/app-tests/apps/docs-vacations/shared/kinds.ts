/** Виды отсутствия: название, цвет и значок полосы на шкале и статус, который ставится в Пачке. */
export const KINDS = {
  vacation: { name: "Отпуск", tone: "green", icon: "tree-palm", status: { emoji: "🌴", title: "В отпуске" } },
  dayoff: { name: "Дей-офф", tone: "blue", icon: "sun", status: { emoji: "☕️", title: "Дей-офф" } },
  sick: { name: "Больничный", tone: "yellow", icon: "heart", status: { emoji: "🤒", title: "На больничном" } },
} as const;

export type Kind = keyof typeof KINDS;

export const isKind = (text: string): text is Kind => Object.prototype.hasOwnProperty.call(KINDS, text);

/** Записи без вида сделаны до того, как он появился: это отпуска. */
export const kindOf = (kind?: string) => KINDS[kind && isKind(kind) ? kind : "vacation"];
