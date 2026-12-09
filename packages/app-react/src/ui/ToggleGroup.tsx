import { Segment } from "./SegmentedControl.js";
import type { Base } from "./internal/base.js";
import { useRowScroll } from "./internal/chips.js";
import { usePending } from "./internal/choice.js";
import { cx } from "./internal/cx.js";
import { FieldFrame, useField, type FieldBase } from "./internal/field.js";
import { toOptions, type Options } from "./internal/options.js";
import { useOwnRef } from "./internal/refs.js";

export interface ToggleGroupProps<V extends string = string> extends FieldBase, Base<HTMLDivElement> {
  /** Отмеченные значения в порядке вариантов. Пусто, когда не отмечен ни один */
  value: readonly V[];
  /** Отметили или сняли вариант: новый список. Вернули промис: вариант сам покажет, что сохраняет, и сообщит об отказе */
  onChange: (value: V[]) => unknown;
  /** Варианты словарём `{ bold: "Жирный" }` или массивом `{ value, label }`, от двух до пяти коротких */
  options: Options<V>;
  /** Показывать только `start` (значок) каждого варианта. `label` остаётся именем для диктора и подсказкой под указателем */
  iconOnly?: boolean;
}

/** Несколько включаемых вариантов в одну строку: оформление текста, дни недели, что показывать на графике. Один вариант из нескольких выбирают в `SegmentedControl`, а длинный список в `MultiSelect`. */
export function ToggleGroup<V extends string>({ value, onChange, options, iconOnly = false, className, style, id, ref, ...field }: ToggleGroupProps<V>) {
  const ids = useField(field, id);
  const [pending, choose] = usePending(onChange);
  const [row, attach] = useOwnRef(ref);
  const all = toOptions(options);
  useRowScroll(row, value.join(","));
  const flip = (picked: V) => {
    const next = new Set(value);
    if (!next.delete(picked)) next.add(picked);
    choose(all.filter((option) => next.has(option.value)).map((option) => option.value));
  };
  return (
    <FieldFrame {...field} ids={ids} group className={className} style={style}>
      <div {...ids.control} ref={attach} role="group" aria-labelledby={ids.labelId} aria-busy={pending !== undefined || undefined} className={cx("pui-segments", iconOnly && "pui-segments-icons")} data-disabled={field.disabled || undefined}>
        {all.map((option) => (
          <Segment
            key={option.value}
            option={option}
            kind="checkbox"
            checked={value.includes(option.value)}
            required={undefined}
            disabled={field.disabled || option.disabled}
            busy={pending !== undefined && pending.includes(option.value) !== value.includes(option.value)}
            iconOnly={iconOnly}
            onPick={() => flip(option.value)}
          />
        ))}
      </div>
    </FieldFrame>
  );
}
