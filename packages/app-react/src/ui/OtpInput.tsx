import { OTPField } from "@base-ui/react/otp-field";
import { Fragment } from "react";
import type { Base } from "./internal/base.js";
import { runReported, useBusy } from "./internal/busy.js";
import { cx } from "./internal/cx.js";
import { FieldFrame, useField, type FieldBase } from "./internal/field.js";

export interface OtpInputProps extends FieldBase, Omit<Base<HTMLDivElement>, "ref"> {
  /** Введённые знаки: короче `length`, пока код не набран целиком */
  value: string;
  /** Новое значение после каждого знака, при вставке и стирании */
  onChange: (value: string) => unknown;
  /** Сколько знаков в коде. @default 6 */
  length?: number;
  /** Из чего состоит код: `digits` цифры, `text` буквы и цифры. @default "digits" */
  kind?: "digits" | "text";
  /** Прятать знаки точками, как пароль */
  mask?: boolean;
  /** Код набран целиком: проверьте его. Вернули промис: пока он идёт, ячейки только для чтения и бледнее, как в вебе, отказ покажет уведомление */
  onComplete?: (value: string) => unknown;
  /** Поставить курсор в первую ячейку, когда экран открылся */
  autoFocus?: boolean;
  /** Имя поля, его передаёт `form.field` */
  name?: string;
}

/** Поле для кода из СМС или письма: отдельная ячейка на каждый знак, между половинами кода чёрточка, курсор сам идёт дальше, код можно вставить целиком, браузер и телефон подставляют его из сообщения. В узком месте ячейки сжимаются. */
export function OtpInput({ value, onChange, length = 6, kind = "digits", mask, onComplete, autoFocus, name, className, style, id, ...field }: OtpInputProps) {
  const ids = useField(field, id);
  // Пока проверяется набранный код, ячейки только для чтения: как CodeInput веба (readOnly и aria-busy), фокус остаётся на месте
  const [busy, run] = useBusy();
  return (
    <FieldFrame {...field} ids={ids} className={className} style={style}>
      <OTPField.Root
        {...ids.control}
        className={cx("pui-otp", !!ids.error && "pui-otp-invalid")}
        aria-busy={busy || undefined}
        readOnly={busy}
        length={length}
        value={value}
        mask={mask}
        name={name}
        validationType={kind === "digits" ? "numeric" : "alphanumeric"}
        required={field.required}
        disabled={field.disabled}
        onValueChange={(next) => runReported(() => onChange(next))}
        onValueComplete={(complete) => void run(() => onComplete?.(complete))}
      >
        {Array.from({ length }, (_, index) => (
          <Fragment key={index}>
            <OTPField.Input className="pui-otp-cell" autoFocus={autoFocus && index === 0} aria-label={index === 0 ? undefined : `Символ ${index + 1} из ${length}`} />
            {/* Чёрточка между половинами кода чётной длины, как в вебе */}
            {index + 1 === length / 2 && <span className="pui-otp-dash" aria-hidden="true" />}
          </Fragment>
        ))}
      </OTPField.Root>
    </FieldFrame>
  );
}
