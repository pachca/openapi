import type { ReactNode, Ref } from "react";
import { IconButton } from "./IconButton.js";
import type { IconName } from "./icons.js";
import type { Base } from "./internal/base.js";
import { CheckFrame } from "./internal/check.js";
import { cx } from "./internal/cx.js";

export interface SwitchProps extends Base<HTMLInputElement> {
  /** Включено ли */
  checked: boolean;
  /** Переключили. Вернули промис: переключатель сам покажет, что сохраняет, и сообщит об отказе */
  onChange: (checked: boolean) => unknown;
  /** Подпись справа. Есть всегда: её читает и экранный диктор */
  label: string;
  /** Спрятать подпись с экрана, когда она понятна из места: переключатель в `SettingsRow` */
  hideLabel?: boolean;
  /** Значок вместо переключателя: кнопка «включено или выключено» без подписи, у включённой значок темнее. `label` остаётся именем для диктора и подсказкой. `hint`, `error` и `required` у неё не показываются */
  icon?: IconName;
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

/** Переключатель «включено или выключено»: настройка или фильтр, которые действуют сразу. С `icon` кнопка из одного значка: уведомления, закрепить. */
export function Switch({ ref, icon, ...rest }: SwitchProps) {
  if (icon) {
    const { checked, onChange, label, disabled, name, className, style, id } = rest;
    return <IconButton ref={ref as Ref<HTMLButtonElement>} name={name} icon={icon} label={label} size={36} disabled={disabled} className={cx("pui-switch-icon", className)} style={style} id={id} aria-pressed={checked} onClick={() => onChange(!checked)} />;
  }
  return <CheckFrame {...rest} inputRef={ref} kind="switch" />;
}
