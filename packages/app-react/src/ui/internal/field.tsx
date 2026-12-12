import { useContext, useId, type CSSProperties, type ReactNode } from "react";
import { cx } from "./cx.js";
import { FormErrors } from "./formErrors.js";

/** Общее у всех полей: подпись обязательна, подсказка и ошибка по желанию. */
export interface FieldBase {
  /** Подпись поля. Есть всегда: её читает и экранный диктор */
  label: string;
  /** Спрятать подпись с экрана, когда она понятна из места */
  hideLabel?: boolean;
  /** Пояснение под полем */
  hint?: ReactNode;
  /** Текст ошибки вместо пояснения */
  error?: ReactNode;
  /** Без значения форму не отправить */
  required?: boolean;
  /** Видно, но не изменить */
  disabled?: boolean;
}

export interface FieldIds {
  id: string;
  labelId: string;
  /** Ошибка автора или проверки формы */
  error: ReactNode;
  /** Что повесить на сам элемент ввода */
  control: { id: string; "aria-describedby": string | undefined; "aria-invalid": true | undefined; "aria-required": true | undefined };
}

/** Идентификаторы, которыми подпись, подсказка и ошибка связаны с полем. @internal */
export function useField(field: Pick<FieldBase, "hint" | "error" | "required">, own?: string): FieldIds {
  const generated = useId();
  const id = own ?? generated;
  const checked = useContext(FormErrors).get(id);
  const error = field.error || checked;
  const described = error ? `${id}-error` : field.hint ? `${id}-hint` : undefined;
  return {
    id,
    labelId: `${id}-label`,
    error,
    control: {
      id,
      "aria-describedby": described,
      "aria-invalid": error ? true : undefined,
      "aria-required": field.required ? true : undefined,
    },
  };
}

interface FrameProps extends FieldBase {
  ids: FieldIds;
  /** Подпись группы (переключатели, дата): не `label`, а заголовок, на который ссылается `aria-labelledby` */
  group?: boolean;
  className?: string | undefined;
  style?: CSSProperties | undefined;
  children: ReactNode;
}

/** Подпись над полем, само поле, подсказка или ошибка под ним. @internal */
export function FieldFrame({ ids, label, hideLabel, hint, error: own, required, group, className, style, children }: FrameProps) {
  const error = own || ids.error;
  const text = (
    <>
      {label}
      {required && (
        <span className="pui-field-star" aria-hidden="true">
          {" *"}
        </span>
      )}
    </>
  );
  const labelClass = cx("pui-field-label", hideLabel && "pui-hidden");
  return (
    <div className={cx("pui-field", className)} style={style} data-pui-field={ids.id}>
      {group ? (
        <span id={ids.labelId} className={labelClass}>
          {text}
        </span>
      ) : (
        <label id={ids.labelId} htmlFor={ids.id} className={labelClass}>
          {text}
        </label>
      )}
      {children}
      {error ? (
        <p id={`${ids.id}-error`} className="pui-field-error" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p id={`${ids.id}-hint`} className="pui-field-hint">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
