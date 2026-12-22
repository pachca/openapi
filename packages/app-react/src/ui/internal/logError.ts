import { isFunctionError } from "../../index.js";

/** Ошибка вашего кода через `reportError` браузера: так она видна и в консоли, и в журнале приложения. Отказ функции платформа записывает сама. */
export function reportOwn(error: unknown): boolean {
  if (!(error instanceof Error) || isFunctionError(error) || typeof globalThis.reportError !== "function") return false;
  globalThis.reportError(error);
  return true;
}

/** Ошибка целиком для автора: сотруднику компонент покажет её понятным текстом. */
export function logError(error: unknown): void {
  if (!reportOwn(error)) console.error(error);
}
