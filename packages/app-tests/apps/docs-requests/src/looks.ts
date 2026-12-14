import type { BadgeProps, StepState } from "@pachca/app-react/ui";

/** Цвета статусов заявки и состояния шагов согласования. */
export const TONES: Record<string, BadgeProps["tone"]> = { pending: "yellow", approved: "green", rejected: "red", canceled: "gray" };

export const STEP_STATES: Record<string, StepState> = {
  queued: "waiting",
  waiting: "current",
  approved: "done",
  rejected: "rejected",
  skipped: "skipped",
  replaced: "skipped",
};

/** Свои слова там, где обычное «Пропущено» не объясняет, что случилось. */
export const STEP_WORDS: Record<string, string | undefined> = { queued: "Ждёт очереди", skipped: "Не понадобилось", replaced: "Заменён" };

const two = (n: number) => String(n).padStart(2, "0");

/** 12.12.2026 */
export const day = (ms: number): string => {
  const date = new Date(ms);
  return `${two(date.getDate())}.${two(date.getMonth() + 1)}.${date.getFullYear()}`;
};

/** Дата и время шага для `Steps`: ГГГГ-ММ-ДДTЧЧ:ММ по часам сотрудника. */
export const moment = (ms: number): string => {
  const date = new Date(ms);
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}T${two(date.getHours())}:${two(date.getMinutes())}`;
};

/** Сколько заявка ждёт: «сегодня», «со вчера», «5 дней». */
export const waitsFor = (since: number, now = Date.now()): string => {
  const days = Math.floor((now - since) / 86_400_000);
  if (days < 1) return "сегодня";
  if (days === 1) return "со вчера";
  const tens = days % 100;
  const ones = days % 10;
  return `${days} ${tens > 10 && tens < 20 ? "дней" : ones === 1 ? "день" : ones > 1 && ones < 5 ? "дня" : "дней"}`;
};

/** «Мария Белова» или «Мария Белова и ещё 2». */
export const namesLine = (names: string[]): string => (names.length > 1 ? `${names[0]} и ещё ${names.length - 1}` : (names[0] ?? ""));
