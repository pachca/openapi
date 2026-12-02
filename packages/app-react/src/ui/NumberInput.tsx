import { useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import type { Base } from "./internal/base.js";
import { isPromise, runReported } from "./internal/busy.js";
import { ControlBox } from "./internal/control.js";
import { FieldFrame, useField, type FieldBase } from "./internal/field.js";
import { cleanNumber, decimals, formatNumber, parseNumber } from "./internal/numbers.js";
import { useOwnRef } from "./internal/refs.js";

export interface NumberInputProps extends FieldBase, Base<HTMLInputElement> {
  /** Число или `null`, пока поле пустое */
  value: number | null;
  /** Новое число, `null` когда поле очистили */
  onChange: (value: number | null) => unknown;
  /** Меньше форма не отправит. Для отрицательных чисел задайте `min` меньше нуля: тогда на телефоне откроется обычная клавиатура, в цифровой клавиатуре iPhone минуса нет */
  min?: number;
  /** Больше форма не отправит */
  max?: number;
  /** Шаг: `1` только целые, `0.01` для рублей с копейками. @default 1 */
  step?: number;
  /** Единица справа: «₽», «дней», «%» */
  unit?: string;
  /** Пример значения, пока поле пустое */
  placeholder?: string;
  /** Поставить курсор сюда, когда экран открылся */
  autoFocus?: boolean;
  /** Только показать: число можно выделить, но не поменять */
  readOnly?: boolean;
  /** Имя поля, его передаёт `form.field` */
  name?: string;
}

/** Поле для числа: запятая отделяет дробную часть, стрелки вверх и вниз меняют значение на шаг. */
export function NumberInput({
  value,
  onChange,
  min,
  max,
  step = 1,
  unit,
  placeholder,
  autoFocus,
  readOnly,
  name,
  className,
  style,
  id,
  ref,
  ...field
}: NumberInputProps) {
  const [own, attach] = useOwnRef(ref);
  const [draft, setDraft] = useState<string | null>(null); // текст, пока его набирают: «1,» ещё не число
  const [touched, setTouched] = useState(false);
  const saving = useRef<PromiseLike<unknown> | null>(null); // onChange вернул промис: новое значение придёт позже
  const negative = min === undefined || min < 0;

  // Число поменяли снаружи (форму очистили, приложение поправило значение): набранный текст больше не нужен
  if (draft !== null && parseNumber(draft) !== value && !saving.current) setDraft(null);
  const problem = problemOf(value, min, max, step);
  const shown = { ...field, error: field.error || (touched && draft === null ? problem : undefined) };
  const ids = useField(shown, id);

  useLayoutEffect(() => own.current?.setCustomValidity(problem ?? ""), [own, problem]);

  const set = (next: number | null) => {
    if (next === value) return;
    runReported(() => {
      const result = onChange(next);
      if (isPromise(result)) {
        saving.current = result;
        const done = () => {
          if (saving.current === result) saving.current = null;
        };
        result.then(done, done);
      }
      return result;
    });
  };
  const nudge = (event: KeyboardEvent, steps: number) => {
    event.preventDefault();
    if (readOnly) return;
    const digits = Math.max(decimals(step), decimals(value ?? 0));
    const next = Number(((value ?? min ?? 0) + (value === null && min !== undefined ? 0 : steps * step)).toFixed(digits));
    setDraft(null);
    set(Math.min(max ?? Infinity, Math.max(min ?? -Infinity, next)));
  };

  return (
    <FieldFrame {...shown} ids={ids} className={className} style={style}>
      <ControlBox
        invalid={!!ids.error}
        disabled={field.disabled}
        readOnly={readOnly}
        end={unit && <span className="pui-control-unit">{unit}</span>}
      >
        <input
          {...ids.control}
          ref={attach}
          className="pui-control-input"
          name={name}
          type="text"
          inputMode={min !== undefined && min < 0 ? "text" : decimals(step) ? "decimal" : "numeric"}
          autoComplete="off"
          value={draft ?? formatNumber(value)}
          placeholder={placeholder}
          required={field.required}
          disabled={field.disabled}
          readOnly={readOnly}
          autoFocus={autoFocus}
          onChange={(event) => {
            // Лишнее убрано прямо в поле, курсор остаётся на месте: иначе React перепишет значение и курсор уедет в конец
            const input = event.target;
            const { text, caret } = cleanNumber(input.value, negative, input.selectionStart ?? input.value.length);
            if (text !== input.value) {
              input.value = text;
              input.setSelectionRange(caret, caret);
            }
            setDraft(text);
            set(parseNumber(text));
          }}
          onBlur={() => {
            setDraft(null);
            setTouched(true);
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowUp") nudge(event, event.shiftKey ? 10 : 1);
            if (event.key === "ArrowDown") nudge(event, event.shiftKey ? -10 : -1);
            if (event.key === "PageUp") nudge(event, 10);
            if (event.key === "PageDown") nudge(event, -10);
          }}
        />
      </ControlBox>
    </FieldFrame>
  );
}

function problemOf(value: number | null, min: number | undefined, max: number | undefined, step: number): string | undefined {
  if (value === null) return undefined;
  if (min !== undefined && value < min) return `Не меньше ${formatNumber(min)}`;
  if (max !== undefined && value > max) return `Не больше ${formatNumber(max)}`;
  const steps = (value - (min ?? 0)) / step;
  if (Math.abs(steps - Math.round(steps)) < 1e-6) return undefined;
  if (step === 1) return "Только целое число";
  const digits = decimals(step);
  return digits && decimals(value) > digits ? `После запятой не больше ${digits === 1 ? "одной цифры" : `${digits} цифр`}` : `Шаг ${formatNumber(step)}`;
}
