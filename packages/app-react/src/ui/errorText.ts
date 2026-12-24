import { isFunctionError } from "../index.js";

// Отказы платформы: их текст написан для автора, сотруднику нужен другой
const TEXTS: Record<string, string> = {
  invalid_args: "Проверьте, что заполнено верно",
  invalid_value: "Проверьте, что заполнено верно",
  rate_limited: "Слишком часто. Повторите через несколько секунд",
  conflict: "Данные сейчас меняет кто-то ещё. Повторите",
  connection_lost: "Связь оборвалась. Проверьте, выполнилось ли действие",
  version_changed: "Вышла новая версия. Перезагрузите приложение",
  access_changed: "Доступ к приложению изменился. Перезапустите его",
  caller_forbidden: "Это действие здесь недоступно",
  not_in_audience: "У вас нет доступа к этому действию",
};

// После этих отказов повтор может пройти: частота, чужая правка, обрыв связи
const PASSING = new Set(["rate_limited", "conflict", "connection_lost"]);

/** Что показать сотруднику вместо ошибки: текст отказа платформы, текст `AppError` вашей функции или общую фразу. */
export function errorText(error: unknown): string {
  return ownText(error) ?? (isFunctionError(error) ? "Не получилось. Повторите позже" : "Не получилось. Повторите");
}

/** Свой текст отказа: платформы или `AppError` со статусом 4xx. У сбоя своего текста нет. @internal */
export function ownText(error: unknown): string | undefined {
  if (!isFunctionError(error)) return undefined;
  const expected = error.status >= 400 && error.status < 500;
  return TEXTS[error.code] ?? (expected ? error.message : undefined);
}

/** Поможет ли повтор. Отказ по правилу приложения (`AppError` 4xx) повтор не изменит, сбой и обрыв связи могут пройти. @internal */
export function retryHelps(error: unknown): boolean {
  if (!isFunctionError(error) || PASSING.has(error.code)) return true;
  return !(error.status >= 400 && error.status < 500);
}
