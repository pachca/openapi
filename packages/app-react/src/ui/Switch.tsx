import type { ReactNode } from "react";
import type { Base } from "./internal/base.js";
import { CheckFrame } from "./internal/check.js";

export interface SwitchProps extends Base<HTMLInputElement> {
  /** Включено ли */
  checked: boolean;
  /** Переключили. Вернули промис: переключатель сам покажет, что сохраняет, и сообщит об отказе */
  onChange: (checked: boolean) => unknown;
  /** Подпись справа. Есть всегда: её читает и экранный диктор */
  label: string;
  /** Спрятать подпись с экрана, когда она понятна из места: переключатель в `SettingsRow` */
  hideLabel?: boolean;
  /** Пояснение под подписью */
  hint?: ReactNode;
  /** Текст ошибки вместо пояснения */
  error?: ReactNode;
  /** Пока не включено, форму не отправить */
  required?: boolean;
  /** Видно, но не изменить */
  disabled?: boolean;
  /** Имя поля, его передаёт `form.check` */
  name?: string;
}

/** Переключатель: настройка или фильтр, которые действуют сразу. */
export function Switch({ ref, ...rest }: SwitchProps) {
  return <CheckFrame {...rest} inputRef={ref} kind="switch" />;
}
