import type { AppFailure } from "@pachca/app-sdk";
import { isFunctionError } from "../index.js";

const TEXTS: Record<string, string> = {
  platform_invalid_args: "Проверьте, что заполнено верно",
  platform_rate_limited: "Слишком часто. Повторите через несколько секунд",
  platform_conflict: "Данные сейчас меняет кто-то ещё. Повторите",
  platform_connection_lost: "Связь оборвалась. Проверьте, выполнилось ли действие",
  platform_version_changed: "Вышла новая версия. Перезагрузите приложение",
  platform_access_changed: "Доступ к приложению изменился. Перезапустите его",
  platform_caller_forbidden: "Это действие здесь недоступно",
  platform_not_in_audience: "У вас нет доступа к этому действию",
  platform_quota_exceeded: "Приложение исчерпало доступную квоту",
  platform_file_too_large: "Файл слишком большой",
  platform_timeout: "Время ожидания истекло. Повторите позже",
};

const PASSING = new Set(["platform_rate_limited", "platform_conflict", "platform_connection_lost", "platform_timeout"]);

function isFailure(error: unknown): error is AppFailure {
  return isFunctionError(error) || (typeof error === "object" && error !== null && !(error instanceof Error) &&
    "code" in error && typeof error.code === "string" && "message" in error && typeof error.message === "string");
}

/** Текст ожидаемого отказа или общая фраза при сбое. */
export function errorText(error: unknown): string {
  return ownText(error) ?? (isFailure(error) ? "Не получилось. Повторите позже" : "Не получилось. Повторите");
}

/** Текст, безопасный для показа сотруднику. @internal */
export function ownText(error: unknown): string | undefined {
  if (!isFailure(error)) return undefined;
  if (error.code.startsWith("platform_")) return TEXTS[error.code];
  return error.status === undefined || (error.status >= 400 && error.status < 500) ? error.message : undefined;
}

/** При отказе по правилу приложения повтор не изменит ответ. @internal */
export function retryHelps(error: unknown): boolean {
  if (!isFailure(error) || PASSING.has(error.code)) return true;
  return error.status !== undefined && (error.status < 400 || error.status >= 500);
}
