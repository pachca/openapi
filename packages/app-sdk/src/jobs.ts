import type { FunctionRef, Id } from "./server.js";

/** Номер задания (`job`) в `_scheduled`. Помнит тип результата задания, чтобы статус был типизирован. */
export type JobId<R = unknown> = Id<"_scheduled"> & { readonly __jobResult?: R };

/** Состояние задания: `pending` ещё не начиналось, `running` от первого старта до конца всех шагов, дальше `success`, `failed` или `canceled`. */
export type JobState = "pending" | "running" | "success" | "failed" | "canceled";

/**
 * Чем занято незаконченное задание: `waiting` ждёт своего срока, срока отложенного шага или вложенное задание, `ready` ждёт
 * места в очереди, `running` обработчик работает.
 */
export type JobPhase = "running" | "ready" | "waiting";

/** Статус задания из встроенного запроса `_jobs.get`. `result` есть после `success`, `error` после `failed`. */
export interface JobStatus<R = unknown> {
  readonly state: JobState;
  /** Имя текущего шага из `steps`, `null` у входа. */
  readonly step: string | null;
  /** Есть, пока задание не закончилось. */
  readonly phase: JobPhase | null;
  readonly result: R | null;
  readonly error: { readonly code: string; readonly message: string } | null;
  readonly runAt: number;
  /** Когда задание начали выполнять. `null`, пока оно ждёт первого запуска. */
  readonly startedAt: number | null;
  readonly finishedAt: number | null;
}

/** Встроенные функции заданий: статус и отмена своего задания (чужое и несуществующее неотличимы: `null` и `false`). */
export interface JobsApi {
  readonly get: FunctionRef<"query", { id: JobId<any> }, JobStatus<unknown> | null>;
  readonly cancel: FunctionRef<"mutation", { id: JobId<any> }, boolean>;
}

/** Что возвращает `mutation`: у мутации её результат, у задания (`job`) номер задания. */
export type MutationResult<K, R> = K extends "job" ? JobId<R> : R;
