import { OTPField } from "@base-ui/react/otp-field";
import { Fragment, useEffect, useRef, useState } from "react";
import { errorText } from "./errorText.js";
import type { Base } from "./internal/base.js";
import { isPromise, runReported, useBusy } from "./internal/busy.js";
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
  /**
   * Код набран целиком: проверьте его. Вернули промис: пока он идёт, ячейки только для чтения и бледнее. Промис выполнился: ячейки
   * зелёные, код принят. Отказ: его текст под полем, ячейки красные и вздрагивают, код стирается для нового набора, первый знак убирает
   * отказ. Так же код входа в вебе Пачки
   */
  onComplete?: (value: string) => unknown;
  /** Поставить курсор в первую ячейку, когда экран открылся */
  autoFocus?: boolean;
  /** Имя поля, его передаёт `form.field` */
  name?: string;
}

/** Поле для кода из СМС или письма: отдельная ячейка на каждый знак, между половинами кода чёрточка, курсор сам идёт дальше, код можно вставить целиком, браузер и телефон подставляют его из сообщения. Поле стоит по центру, как код входа в вебе. В узком месте ячейки сжимаются. */
export function OtpInput({ value, onChange, length = 6, kind = "digits", mask, onComplete, autoFocus, name, className, style, id, ...field }: OtpInputProps) {
  // Отказ проверки под полем, а не уведомлением, как код входа в вебе (widgets/signin): ячейки красные и вздрагивают
  const [refused, setRefused] = useState<string>();
  // Код, который проверка приняла: пока он в поле, ячейки зелёные
  const [accepted, setAccepted] = useState<string>();
  const [shake, setShake] = useState(false);
  const shown = { ...field, error: field.error || refused };
  const ids = useField(shown, id);
  // Пока проверяется набранный код, ячейки только для чтения: как CodeInput веба (readOnly и aria-busy), фокус остаётся на месте
  // После отказа код стирается и курсор встаёт в первую ячейку, как в вебе: код набирают заново, и готовый снова проверяется
  const root = useRef<HTMLDivElement>(null);
  const retype = useRef(false);
  const [busy, run] = useBusy((error) => {
    console.error(error);
    setRefused(errorText(error));
    setShake(true);
    retype.current = true;
    runReported(() => onChange(""));
  });
  useEffect(() => {
    if (!retype.current || value !== "") return;
    retype.current = false;
    root.current?.querySelector<HTMLInputElement>(".pui-otp-cell")?.focus();
  }, [value]);
  // Ошибка от автора тоже вздрагивает, когда появилась или сменилась
  const errorKey = typeof field.error === "string" ? field.error : !!field.error;
  useEffect(() => {
    if (errorKey) setShake(true);
  }, [errorKey]);
  const done = accepted !== undefined && accepted === value && !ids.error;
  return (
    <FieldFrame {...shown} ids={ids} className={cx("pui-field-otp", className)} style={style}>
      <OTPField.Root
        ref={root}
        {...ids.control}
        className={cx("pui-otp", !!ids.error && "pui-otp-invalid", done && "pui-otp-done")}
        data-shake={shake || undefined}
        onAnimationEnd={(event) => {
          if (event.target === event.currentTarget) setShake(false);
        }}
        aria-busy={busy || undefined}
        readOnly={busy}
        length={length}
        value={value}
        mask={mask}
        name={name}
        validationType={kind === "digits" ? "numeric" : "alphanumeric"}
        required={field.required}
        disabled={field.disabled}
        onValueChange={(next) => {
          setRefused(undefined);
          setAccepted(undefined);
          setShake(false);
          runReported(() => onChange(next));
        }}
        onValueComplete={(complete) => {
          let checked = false;
          void run(() => {
            const result = onComplete?.(complete);
            checked = isPromise(result);
            return result;
          }).then((ok) => {
            if (ok && checked) setAccepted(complete);
          });
        }}
      >
        {Array.from({ length }, (_, index) => (
          <Fragment key={index}>
            {/* Каждая ячейка сообщает об ошибке сама, как aria-invalid у ячеек CodeInput веба */}
            <OTPField.Input
              className="pui-otp-cell"
              autoFocus={autoFocus && index === 0}
              aria-label={index === 0 ? undefined : `Символ ${index + 1} из ${length}`}
              aria-invalid={ids.error ? true : undefined}
            />
            {/* Чёрточка между половинами кода чётной длины, как в вебе */}
            {index + 1 === length / 2 && <span className="pui-otp-dash" aria-hidden="true" />}
          </Fragment>
        ))}
      </OTPField.Root>
    </FieldFrame>
  );
}
