import type { Result } from "@pachca/app-sdk";

// Хост, просмотр и приложение могут включать разные экземпляры neverthrow.
export function isResult(value: unknown): value is Result<unknown, unknown> {
  return typeof value === "object" && value !== null &&
    "isOk" in value && typeof value.isOk === "function" &&
    "isErr" in value && typeof value.isErr === "function";
}

/** Направить отказ в тот же локальный обработчик, что и исключение из кода автора. В массиве, итоге `Promise.all`, это первый отказ. */
export function checkResult(value: unknown): void {
  if (Array.isArray(value)) value.forEach((item) => checkResult(item));
  if (isResult(value) && value.isErr()) throw value.error;
}
