import { useId } from "react";
import { Spinner } from "./Spinner.js";
import type { Base } from "./internal/base.js";
import { useRowScroll } from "./internal/chips.js";
import { usePending } from "./internal/choice.js";
import { FieldFrame, useField, type FieldBase } from "./internal/field.js";
import { toOptions, type Options } from "./internal/options.js";
import { useOwnRef } from "./internal/refs.js";

export interface SegmentedControlProps<V extends string = string> extends FieldBase, Base<HTMLDivElement> {
  /** Выбранное значение, `""` пока ничего не выбрано */
  value: V | "";
  /** Выбрали другое значение. Вернули промис: вариант сам покажет, что сохраняет, и сообщит об отказе */
  onChange: (value: V) => unknown;
  /** Варианты словарём `{ week: "Неделя" }` или массивом `{ value, label }`, от двух до пяти коротких. Ключи-числа (id записей) словарь ставит первыми по возрастанию, поэтому варианты из записей передавайте массивом */
  options: Options<V>;
  /** Имя поля, его передаёт `form.field` */
  name?: string;
}

/** Переключатель из двух-пяти коротких вариантов в одну строку: вид, период, важность. */
export function SegmentedControl<V extends string>({ value, onChange, options, name, className, style, id, ref, ...field }: SegmentedControlProps<V>) {
  const ids = useField(field, id);
  const group = useId();
  const [pending, choose] = usePending(onChange);
  const [row, attach] = useOwnRef(ref);
  useRowScroll(row, value);
  return (
    <FieldFrame {...field} ids={ids} group className={className} style={style}>
      <div {...ids.control} ref={attach} role="radiogroup" aria-labelledby={ids.labelId} aria-busy={pending !== undefined || undefined} className="pui-segments" data-disabled={field.disabled || undefined}>
        {toOptions(options).map((option) => (
          <label key={option.value} className="pui-segment-place">
            <input
              type="radio"
              className="pui-segment-input"
              name={name ?? group}
              value={option.value}
              checked={option.value === value}
              required={field.required}
              disabled={field.disabled || option.disabled}
              onChange={() => choose(option.value)}
            />
            <span className="pui-segment" data-busy={pending === option.value || undefined}>
              <span className="pui-segment-label">
                {option.start}
                {option.label}
              </span>
              {pending === option.value && <Spinner size={16} className="pui-check-spinner" />}
            </span>
          </label>
        ))}
      </div>
    </FieldFrame>
  );
}
