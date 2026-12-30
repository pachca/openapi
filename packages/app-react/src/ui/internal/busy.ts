import { useEffect, useRef, useState } from "react";
import { checkResult } from "./result.js";
import { reportError } from "./toasts.js";

export const isPromise = (value: unknown): value is PromiseLike<unknown> =>
  typeof value === "object" && value !== null && typeof (value as { then?: unknown }).then === "function";

/**
 * Запустить обработчик автора. Пока его промис не завершился, `busy` истинно и повторный запуск не проходит.
 * Отказ показывает `onError`, по умолчанию уведомлением. `run` отвечает, получилось ли.
 */
export function useBusy(onError: (error: unknown) => void = reportError): [boolean, (handler: () => unknown) => Promise<boolean>] {
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const run = async (handler: () => unknown): Promise<boolean> => {
    if (running.current) return false;
    try {
      const result = handler();
      if (!isPromise(result)) {
        checkResult(result);
        return true;
      }
      running.current = true;
      setBusy(true);
      checkResult(await result);
      return true;
    } catch (error) {
      onError(error);
      return false;
    } finally {
      running.current = false;
      if (mounted.current) setBusy(false);
    }
  };
  return [busy, run];
}

/** Для списков, где действий много: обработчик без признака занятости, отказ уведомлением. */
export function runReported(handler: () => unknown): void {
  try {
    const result = handler();
    if (isPromise(result)) void Promise.resolve(result).then(checkResult).catch(reportError);
    else checkResult(result);
  } catch (error) {
    reportError(error);
  }
}
