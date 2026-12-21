import { addDays, type BadgeProps } from "@pachca/app-react/ui";

/** Цвет этапа: серый ждёт, синий идёт, жёлтый у подписи, зелёный выиграно, красный отказ. */
export const TONES: Record<string, BadgeProps["tone"]> = { new: "gray", offer: "blue", contract: "yellow", won: "green", lost: "red" };

/**
 * Срок следующего шага словами, без цвета: на доске с десятками карточек цветные сроки мигают пятнами. Просрочку говорит слово:
 * «Просрочено, 18 дек.».
 */
export function due(stepOn: string, today: string): string {
  if (stepOn === today) return "Сегодня";
  if (stepOn === addDays(today, 1)) return "завтра";
  const date = new Date(`${stepOn}T00:00:00`).toLocaleDateString("ru-RU", { day: "numeric", month: "short", ...(stepOn.slice(0, 4) !== today.slice(0, 4) && { year: "numeric" }) });
  return stepOn < today ? `Просрочено, ${date}` : date;
}

/** «18 дек., 14:30»: время записи истории. */
export const moment = (at: number): string =>
  new Date(at).toLocaleString("ru-RU", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** Срок на карточке доски: текст без слова «Просрочено» и тон, просроченный красным, как у задач. */
export function dueBadge(stepOn: string, today: string): { text: string; tone: "red" | "yellow" | "gray" } {
  const text = due(stepOn, today).replace("Просрочено, ", "");
  return { text, tone: stepOn < today ? "red" : stepOn === today ? "yellow" : "gray" };
}
