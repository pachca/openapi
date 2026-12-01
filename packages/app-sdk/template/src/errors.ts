import { isFunctionError } from "@pachca/app-react";

// Отказы платформы: их текст написан для автора, сотруднику нужен другой
const TEXTS: Record<string, string> = {
  invalid_args: "Проверьте, что заполнено верно",
  rate_limited: "Слишком часто. Повторите через несколько секунд",
  conflict: "Данные сейчас меняет кто-то ещё. Повторите",
  connection_lost: "Связь оборвалась. Проверьте, выполнилось ли действие",
  version_changed: "Вышла новая версия. Перезагрузите приложение",
};

/** Что показать сотруднику: текст кода, текст AppError или общую фразу. */
export function errorText(e: unknown): string {
  if (!isFunctionError(e)) return "Не получилось. Повторите";
  const expected = e.status >= 400 && e.status < 500;
  return TEXTS[e.code] ?? (expected ? e.message : "Не получилось. Повторите позже");
}
