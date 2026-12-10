import { showToast } from "./internal/toasts.js";

export interface ToastAction {
  /** Текст кнопки: «Отменить», «Открыть» */
  label: string;
  /** Может вернуть промис: отказ покажет новое уведомление */
  onClick: () => unknown;
}

export interface ToastOptions {
  /** Значок: получилось или нет. Без него уведомление без значка */
  tone?: "success" | "error";
  /** Пояснение под текстом обычным начертанием, не больше трёх строк, как в уведомлениях Пачки: «Ошибка удаления» и под ним причина */
  description?: string;
  /** Кнопка в уведомлении */
  action?: ToastAction;
}

/** Короткое уведомление внизу справа по размеру текста, на телефоне тоже. Исчезает само через 5 секунд: `toast("Заявка отправлена", { tone: "success" })`. Текст жирностью 500, пояснение `description` под ним обычным начертанием. Закрывает его крестик, а на телефоне ещё и палец, смахнув вправо или вниз. */
export function toast(text: string, options: ToastOptions = {}): void {
  showToast({ text, description: options.description, tone: options.tone, action: options.action });
}
