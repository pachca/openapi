import { useId } from "react";
import { Spinner } from "./Spinner.js";
import type { Base } from "./internal/base.js";
import { usePending } from "./internal/choice.js";
import { FieldFrame, useField, type FieldBase } from "./internal/field.js";
import { toOptions, type Options } from "./internal/options.js";

export interface RadioGroupProps<V extends string = string> extends FieldBase, Base<HTMLDivElement> {
  /** Выбранное значение, `""` пока ничего не выбрано */
  value: V | "";
  /** Выбрали другое значение. Вернули промис: вариант сам покажет, что сохраняет, и сообщит об отказе */
  onChange: (value: V) => unknown;
  /** Варианты словарём `{ day: "День" }` или массивом `{ value, label, description }`. Ключи-числа (id записей) словарь ставит первыми по возрастанию, поэтому варианты из записей передавайте массивом */
  options: Options<V>;
  /** Имя поля, его передаёт `form.field` */
  name?: string;
}

/** Выбор одного из нескольких вариантов, когда все они видны сразу и у каждого может быть пояснение. */
export function RadioGroup<V extends string>({ value, onChange, options, name, className, style, id, ref, ...field }: RadioGroupProps<V>) {
  const ids = useField(field, id);
  const group = useId();
  const [pending, choose] = usePending(onChange);
  return (
    <FieldFrame {...field} ids={ids} group className={className} style={style}>
      <div {...ids.control} ref={ref} role="radiogroup" aria-labelledby={ids.labelId} aria-busy={pending !== undefined || undefined} className="pui-radios">
        {toOptions(options).map((option) => (
          <label key={option.value} className="pui-radio-row" data-disabled={field.disabled || option.disabled || undefined}>
            <span className="pui-check-place" data-busy={pending === option.value || undefined}>
              <input
                type="radio"
                className="pui-radio"
                name={name ?? group}
                value={option.value}
                checked={option.value === value}
                required={field.required}
                disabled={field.disabled || option.disabled}
                onChange={() => choose(option.value)}
              />
              {pending === option.value && <Spinner size={16} className="pui-check-spinner" />}
            </span>
            {option.start !== undefined && <span className="pui-choice-start">{option.start}</span>}
            <span className="pui-choice-text">
              <span>{option.label}</span>
              {option.description && <span className="pui-choice-more">{option.description}</span>}
            </span>
          </label>
        ))}
      </div>
    </FieldFrame>
  );
}
