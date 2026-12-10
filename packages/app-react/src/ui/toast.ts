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
  /** Кнопка в уведомлении */
  action?: ToastAction;
}

/** Короткое уведомление внизу справа по размеру текста, на телефоне тоже. Исчезает само через 5 секунд: `toast("Заявка отправлена", { tone: "success" })`. Закрывает его крестик, а на телефоне ещё и палец, смахнув вправо или вниз. */
export function toast(text: string, options: ToastOptions = {}): void {
  showToast({ text, tone: options.tone, action: options.action });
}
