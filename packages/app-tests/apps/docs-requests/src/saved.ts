import type { ResultAsync, FunctionError } from "@pachca/app-sdk";
import { toast } from "@pachca/app-react/ui";

/** Настройка сохраняется сразу, без кнопки: уведомление говорит, что новое значение уже действует. Отказ покажет сам переключатель. */
export function saved<T>(change: ResultAsync<T, FunctionError>) {
  return change.map(() => toast("Изменения сохранены", { tone: "success" }));
}
