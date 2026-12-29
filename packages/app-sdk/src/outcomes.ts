import { err, ok, ResultAsync, type Result } from "neverthrow";
import type { AppFailure } from "./result.js";
import type { FieldsDef, JsonSchema } from "./values.js";
import type { FetchRequest } from "./http.js";

const platformErrors = new WeakMap<object, string>();
const remember = (e: AppFailure) => {
  if (e.code.startsWith("platform_")) platformErrors.set(e, e.code);
  return e;
};

const faults = new Set(["undeclared", "absent", "bad_url", "scope_missing", "bot_only", "invalid_transition", "invalid_args", "invalid_result", "transaction_lost", "conflict", "read_only"]);

/** Программные сбои должны дойти до платформы, даже когда автор разбирает ожидаемые отказы. */
export function operation<T>(promise: PromiseLike<T> | T, source: "platform" | "function" | "pachca" = "platform") {
  return ResultAsync.fromPromise(Promise.resolve(promise), (reason: unknown) => {
    const e = reason as AppFailure & { name?: string };
    if (typeof e?.code !== "string" || typeof e.message !== "string") throw reason;
    if (source === "pachca" && e.name === "PachcaError") return e;
    if ((source !== "function" || e.code.startsWith("platform_")) && faults.has(e.code.replace(/^platform_/, ""))) throw reason;
    if (source !== "function" && !e.code.startsWith("platform_")) {
      return remember(Object.assign(e, { code: "platform_" + e.code }));
    }
    return remember(e);
  });
}

function isResult(value: unknown): value is Result<unknown, AppFailure> {
  const x = value as Result<unknown, AppFailure> | null;
  return typeof x?.isOk === "function" && typeof x.isErr === "function";
}

export function outcome(value: unknown): unknown {
  if (!isResult(value)) throw Object.assign(new Error("Обработчик должен вернуть ok, err или переход задания"), { code: "platform_invalid_result" });
  if (value.isOk()) return { ok: true, value: value.value ?? null };
  const error = value.error;
  if (typeof error?.code !== "string" || !error.code || typeof error.message !== "string") throw new Error("err ожидает code и message");
  if (error.code.startsWith("platform_") && platformErrors.get(error) !== error.code) throw new Error("Префикс platform_ зарезервирован для отказов платформы");
  return { ok: false, error };
}

export function nextArgs(args: unknown): unknown {
  if (!args || typeof args !== "object" || Array.isArray(args)) return args;
  return Object.fromEntries(Object.entries(args).map(([field, value]) => [field, isResult(value) ? outcome(value) : value]));
}

function response(data: { status: number; statusText?: string; headers: [string, string][]; body?: string }) {
  const bytes = data.body ? Uint8Array.from(atob(data.body), (s) => s.charCodeAt(0)) : null;
  return new Response(bytes, { status: data.status, statusText: data.statusText, headers: data.headers });
}

/** Только поля аргументов шага с v.result. Обычный объект с полем ok остаётся данными. */
export function stepArgs(fields: FieldsDef | undefined, args: unknown): unknown {
  if (!fields || !args || typeof args !== "object") return args;
  const result = { ...args } as Record<string, any>;
  for (const [k, field] of Object.entries(fields)) {
    const data = result[k];
    if (field.schema.type !== "result" || data === undefined) continue;
    const inner = field.schema.value as JsonSchema;
    result[k] = data.ok ? ok(inner.type === "fetchResponse" ? response(data.value) : data.value) : err(remember(data.error));
  }
  return result;
}

export function fetchArgs(request: FetchRequest) {
  const { url, method, headers, timeout, body } = request;
  if (timeout !== undefined && (!Number.isSafeInteger(timeout) || timeout <= 0)) throw new Error("timeout ожидает целое число миллисекунд от 1");
  const input = { url, ...(method === undefined ? {} : { method }), ...(headers === undefined ? {} : { headers }), ...(timeout === undefined ? {} : { timeout }) };
  if (body === undefined) return input;
  if (!(typeof body === "string" || body instanceof Uint8Array || body instanceof ArrayBuffer)) throw new Error("http.fetch принимает строку или байты");
  const bytes = typeof body === "string" ? new TextEncoder().encode(body) : new Uint8Array(body);
  const chunks = [];
  for (let i = 0; i < bytes.length; i += 8192) chunks.push(String.fromCharCode(...bytes.subarray(i, i + 8192)));
  return { ...input, body: btoa(chunks.join("")) };
}
