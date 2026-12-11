import type { ReactNode } from "react";
import type { Base } from "./internal/base.js";
import { runReported } from "./internal/busy.js";
import { ControlBox } from "./internal/control.js";
import { FieldFrame, useField, type FieldBase } from "./internal/field.js";

export interface InputProps extends FieldBase, Base<HTMLInputElement> {
  /** Текст в поле */
  value: string;
  /** Новый текст после каждой буквы */
  onChange: (value: string) => unknown;
  /** Что вводят: от этого клавиатура телефона и проверка в форме. @default "text" */
  type?: "text" | "email" | "url" | "tel" | "password";
  /** Пример значения, пока поле пустое: «Задачи», «https://» */
  placeholder?: string;
  /** Больше букв не набрать */
  maxLength?: number;
  /** Меньше букв форма не отправит */
  minLength?: number;
  /** Поставить курсор сюда, когда экран открылся */
  autoFocus?: boolean;
  /** Только показать: текст можно выделить, но не поменять */
  readOnly?: boolean;
  /** Слева внутри поля: `<Icon name="link" />` */
  start?: ReactNode;
  /** Справа внутри поля: `IconButton` «Скопировать», `Button` «Применить» (внутри поля он без обводки, как `ghost`) или единица измерения */
  end?: ReactNode;
  /** Подсказка браузеру, что подставить: `email`, `name`, `tel`. @default "off" */
  autoComplete?: string;
  /** Имя поля, его передаёт `form.field` */
  name?: string;
}

/** Поле для одной строки текста: название, почта, ссылка. */
export function Input({
  value,
  onChange,
  type = "text",
  placeholder,
  maxLength,
  minLength,
  autoFocus,
  readOnly,
  start,
  end,
  autoComplete = "off",
  name,
  className,
  style,
  id,
  ref,
  ...field
}: InputProps) {
  const ids = useField(field, id);
  return (
    <FieldFrame {...field} ids={ids} className={className} style={style}>
      <ControlBox invalid={!!ids.error} disabled={field.disabled} readOnly={readOnly} start={start} end={end}>
        <input
          {...ids.control}
          ref={ref}
          className="pui-control-input"
          name={name}
          type={type}
          value={value}
          placeholder={placeholder}
          maxLength={maxLength}
          minLength={minLength}
          required={field.required}
          disabled={field.disabled}
          readOnly={readOnly}
          autoFocus={autoFocus}
          autoComplete={autoComplete}
          onChange={(event) => runReported(() => onChange(event.target.value))}
        />
      </ControlBox>
    </FieldFrame>
  );
}
