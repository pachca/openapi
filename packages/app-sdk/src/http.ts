/** Запрос для ctx.job.call(http.fetch, request). Время ожидания в миллисекундах. */
export interface FetchRequest {
  readonly url: string;
  readonly method?: string;
  readonly headers?: Record<string, string>;
  readonly body?: string | Uint8Array | ArrayBuffer;
  readonly timeout?: number;
}

/** Ссылка на отложенный запрос. Исполнение начнётся только после фиксации перехода. */
export const http = Object.freeze({ fetch: Symbol.for("pachca.http.fetch") });
