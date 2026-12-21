/** Этапы сделки по порядку. Ключ лежит в базе, название видно на экране. */
export const STAGES: Record<string, string> = { new: "Новые", offer: "Предложение", contract: "Договор", won: "Выиграно", lost: "Отказ" };

/** Сюда попадает новая сделка. */
export const FIRST_STAGE = "new";

/** Сделки в работе: их суммы и дела считаются, по ним пишет утреннее напоминание. */
export const OPEN_STAGES = ["new", "offer", "contract"];

export const LIMITS = { company: 120, contact: 120, email: 120, phone: 40, step: 120, notes: 2000, reason: 500, comment: 2000 };

export const rubles = (sum: number): string => `${sum.toLocaleString("ru-RU")} ₽`;

/** Строка истории: что поменяли. Ответственного запрос подставляет именем. */
export function change(field: string, from?: string, to?: string): string {
  if (field === "created") return "Сделка создана";
  if (field === "stage") return `Этап: ${STAGES[from ?? ""] ?? "—"} → ${STAGES[to ?? ""] ?? "—"}`;
  if (field === "sum") return `Сумма: ${rubles(Number(from))} → ${rubles(Number(to))}`;
  if (field === "owner") return `Ответственный: ${from ?? "—"} → ${to ?? "—"}`;
  return field;
}

/** Для людей: 16.12. */
export const short = (date: string): string => date.slice(5).split("-").reverse().join(".");
