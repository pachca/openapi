import { toast } from "@pachca/app-react/ui";

/** Настройка сохраняется сразу, без кнопки: уведомление говорит, что новое значение уже действует. Отказ покажет сам переключатель. */
export async function saved(change: Promise<unknown>): Promise<void> {
  await change;
  toast("Изменения сохранены", { tone: "success" });
}
