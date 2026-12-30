import { err as failure, ok as success, type Ok, type Err } from "neverthrow";

export { Result, ResultAsync, safeTry } from "neverthrow";

/** Отказ операции. Необработанное исключение остаётся сбоем обработчика. */
export interface AppFailure<C extends string = string> {
  readonly code: C;
  readonly message: string;
  readonly status?: number;
  readonly retryAfter?: number;
}

/** На границе функции отсутствие значения передаётся как null. */
export function ok(): Ok<null, never>;
export function ok<T>(value: T): Ok<T, never>;
export function ok<T>(value?: T): Ok<T | null, never> {
  return success(arguments.length ? value! : null);
}

/** Код приложения сохраняется литералом. Отказ платформы можно передать дальше без изменений. */
export function err<const E extends AppFailure>(error: E & (E["code"] extends `platform_${string}` ? never : unknown)): Err<never, E> {
  return failure(error);
}
