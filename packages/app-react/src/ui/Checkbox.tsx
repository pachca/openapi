import { useEffect, type ReactNode } from "react";
import type { Base } from "./internal/base.js";
import { CheckFrame } from "./internal/check.js";
import { TickMarks } from "./internal/choice.js";
import { useOwnRef } from "./internal/refs.js";

export interface CheckboxProps extends Base<HTMLInputElement> {
  /** Отмечен ли флажок */
  checked: boolean;
  /** Флажок переключили. Вернули промис: флажок сам покажет, что сохраняет, и сообщит об отказе */
  onChange: (checked: boolean) => unknown;
  /** Подпись справа. Есть всегда: её читает и экранный диктор */
  label: string;
  /** Спрятать подпись с экрана, когда она понятна из места: флажок в строке таблицы */
  hideLabel?: boolean;
  /** Пояснение под подписью */
  hint?: ReactNode;
  /** Текст ошибки вместо пояснения */
  error?: ReactNode;
  /** Черта вместо галочки: в группе отмечена только часть */
  indeterminate?: boolean;
  /** Без отметки форму не отправить */
  required?: boolean;
  /** Видно, но не изменить */
  disabled?: boolean;
  /** Имя поля, его передаёт `form.check` */
  name?: string;
}

/** Флажок с подписью: согласие или один из нескольких независимых пунктов. Для настройки, которая действует сразу, берите `Switch`. */
export function Checkbox({ indeterminate = false, ref, ...rest }: CheckboxProps) {
  const [input, attach] = useOwnRef(ref);
  useEffect(() => {
    if (input.current) input.current.indeterminate = indeterminate;
  });
  return (
    <CheckFrame {...rest} inputRef={attach} kind="checkbox">
      <TickMarks />
    </CheckFrame>
  );
}
