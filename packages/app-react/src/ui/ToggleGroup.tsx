import { Spinner } from "./Spinner.js";
import type { Base } from "./internal/base.js";
import { ChipLabel, useRowScroll } from "./internal/chips.js";
import { usePending } from "./internal/choice.js";
import { cx } from "./internal/cx.js";
import { FieldFrame, useField, type FieldBase } from "./internal/field.js";
import { toOptions, type Option, type Options } from "./internal/options.js";
import { useOwnRef } from "./internal/refs.js";
import { useTip } from "./internal/tip.js";

export interface ToggleGroupProps<V extends string = string> extends FieldBase, Base<HTMLDivElement> {
  /** Отмеченные значения в порядке вариантов. Пусто, когда не отмечен ни один */
  value: readonly V[];
  /** Отметили или сняли вариант: новый список. Вернули промис: вариант сам покажет, что сохраняет, и сообщит об отказе */
  onChange: (value: V[]) => unknown;
  /** Варианты словарём `{ mon: "Пн" }` или массивом `{ value, label }`, от двух до семи коротких */
  options: Options<V>;
  /** Строка значков, как оформление текста в Пачке: показывать только `start` (значок) каждого варианта. `label` остаётся именем для диктора и подсказкой под указателем, от касания подсказка не открывается */
  iconOnly?: boolean;
}

/** Несколько включаемых вариантов в одну строку, как дни повтора в Пачке: кнопки равной ширины во всю строку, отмеченные подсвечены бледным основным цветом. С `iconOnly` строка значков: жирный, курсив, ссылка. Один вариант из нескольких выбирают в `SegmentedControl`, а длинный список в `MultiSelect`. */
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
      <div {...ids.control} ref={attach} role="group" aria-labelledby={ids.labelId} aria-busy={pending !== undefined || undefined} className={cx("pui-toggles", iconOnly && "pui-toggles-icons")} data-disabled={field.disabled || undefined}>
        {all.map((option) => (
          <ToggleOption
            key={option.value}
            option={option}
            checked={value.includes(option.value)}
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

interface ToggleOptionProps {
  option: Option;
  checked: boolean;
  disabled: boolean | undefined;
  busy: boolean;
  iconOnly: boolean;
  onPick: () => void;
}

/** Один вариант: кнопка с текстом или значок. У значка подпись показывает подсказка. */
function ToggleOption({ option, checked, disabled, busy, iconOnly, onPick }: ToggleOptionProps) {
  const [tip, hint] = useTip(iconOnly ? option.label : null, false);
  const input = <input type="checkbox" className="pui-segment-input" value={option.value} checked={checked} disabled={disabled} aria-label={iconOnly ? option.label : undefined} onChange={onPick} />;
  if (!iconOnly) {
    return (
      <label className="pui-chip-place">
        {input}
        <span className="pui-chip" data-busy={busy || undefined}>
          <ChipLabel option={option} busy={busy} />
        </span>
      </label>
    );
  }
  return (
    <>
      <label className="pui-toggle-place" onPointerOver={tip.onPointerOver} onPointerOut={tip.onPointerOut} onPointerDown={tip.onPointerDown} onFocus={tip.onFocus} onBlur={tip.onBlur}>
        {input}
        <span className="pui-toggle-icon" data-busy={busy || undefined}>
          <span className="pui-segment-label">{option.start}</span>
          {busy && <Spinner size={16} className="pui-check-spinner" />}
        </span>
      </label>
      {hint}
    </>
  );
}
