/** Лимиты платформы, которые касаются кода приложения. Байты считаются по JSON в UTF-8, время в миллисекундах. */
export interface Limits {
  args_bytes: number;
  result_bytes: number;
  fetch_request_bytes: number;
  fetch_response_bytes: number;
  call_timeout_ms: number;
  job_timeout_ms: number;
  jobs_per_app: number;
  job_calls: number;
  job_depth: number;
}

/** Значения по умолчанию, `contract/limits.json`. */
export const DEFAULT_LIMITS: Limits = {
  args_bytes: 2 << 20,
  result_bytes: 2 << 20,
  fetch_request_bytes: 2 << 20,
  fetch_response_bytes: 2 << 20,
  call_timeout_ms: 5_000,
  job_timeout_ms: 600_000,
  jobs_per_app: 4,
  job_calls: 100,
  job_depth: 5,
};

export const LIMIT_FIELDS = Object.keys(DEFAULT_LIMITS) as (keyof Limits)[];

/** Позже этого момента времени в JavaScript нет. */
export const MAX_TIME = 8_640_000_000_000_000;

/** Размер значения для лимита: байты JSON в UTF-8. */
export const jsonBytes = (value: unknown): number => new TextEncoder().encode(JSON.stringify(value) ?? "").length;

const number = (value: number) => String(Math.round(value * 100) / 100).replace(".", ",");

/** `1 МБ`, `64 КБ`, `900 байт`. */
export const bytesText = (bytes: number): string =>
  bytes >= 1 << 20 ? `${number(bytes / (1 << 20))} МБ` : bytes >= 1 << 10 ? `${number(bytes / (1 << 10))} КБ` : `${bytes} байт`;

/** `10 мин`, `5 с`, `250 мс`. */
export const timeText = (ms: number): string => (ms >= 60_000 ? `${number(ms / 60_000)} мин` : ms >= 1_000 ? `${number(ms / 1_000)} с` : `${ms} мс`);
