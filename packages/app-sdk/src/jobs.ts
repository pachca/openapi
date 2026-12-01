import type { FunctionRef, Id } from "./server.js";

/** Номер задания (`job`) в `_scheduled`. Помнит тип результата задания, чтобы статус был типизирован. */
export type JobId<R = unknown> = Id<"_scheduled"> & { readonly __jobResult?: R };

/** Состояние задания: `pending` ждёт запуска, `running` выполняется, дальше `success`, `failed` или `canceled`. */
export type JobState = "pending" | "running" | "success" | "failed" | "canceled";

/** Статус задания из встроенного запроса `_jobs.get`. `result` есть после `success`, `error` после `failed`. */
export interface JobStatus<R = unknown> {
  readonly state: JobState;
  readonly result: R | null;
  readonly error: { readonly code: string; readonly message: string } | null;
  readonly runAt: number;
  readonly finishedAt: number | null;
}

/** Встроенные функции заданий: статус и отмена своего задания (чужое и несуществующее неотличимы: `null` и `false`). */
export interface JobsApi {
  readonly get: FunctionRef<"query", { id: JobId<any> }, JobStatus<unknown> | null>;
  readonly cancel: FunctionRef<"mutation", { id: JobId<any> }, boolean>;
}

/** Что возвращает `mutation`: у мутации её результат, у задания (`job`) номер задания. */
export type MutationResult<K, R> = K extends "job" ? JobId<R> : R;
