import { useId } from "react";
import { Spinner } from "./Spinner.js";
import type { Base } from "./internal/base.js";
import { useRowScroll } from "./internal/chips.js";
import { usePending } from "./internal/choice.js";
import { FieldFrame, useField, type FieldBase } from "./internal/field.js";
import { toOptions, type Option, type Options } from "./internal/options.js";
import { cx } from "./internal/cx.js";
import { useOwnRef } from "./internal/refs.js";
import { useTip } from "./internal/tip.js";

export interface SegmentedControlProps<V extends string = string> extends FieldBase, Base<HTMLDivElement> {
  /** Выбранное значение, `""` пока ничего не выбрано */
  value: V | "";
  /** Выбрали другое значение. Вернули промис: вариант сам покажет, что сохраняет, и сообщит об отказе */
  onChange: (value: V) => unknown;
  /** Варианты словарём `{ week: "Неделя" }` или массивом `{ value, label }`, от двух до пяти коротких. Ключи-числа (id записей) словарь ставит первыми по возрастанию, поэтому варианты из записей передавайте массивом */
  options: Options<V>;
  /** Имя поля, его передаёт `form.field` */
  name?: string;
  /** Показывать только `start` (значок) каждого варианта. `label` остаётся именем для диктора и подсказкой под указателем, от касания подсказка не открывается. Для `start` нужен значок: `start: <Icon name="list" />` */
  iconOnly?: boolean;
}

/** Переключатель из двух-пяти коротких вариантов в одну строку: вид («Карточки», «Таблица»), период, важность. Занимает ширину вариантов. На сером фоне страницы с обводкой, выбранный белый, в карточке, окне и панели без обводки, выбранный на светлой подложке. */
export function SegmentedControl<V extends string>({ value, onChange, options, name, iconOnly = false, className, style, id, ref, ...field }: SegmentedControlProps<V>) {
  const ids = useField(field, id);
  const group = useId();
  const [pending, choose] = usePending(onChange);
  const [row, attach] = useOwnRef(ref);
  useRowScroll(row, value);
  return (
    <FieldFrame {...field} ids={ids} group className={className} style={style}>
      <div {...ids.control} ref={attach} role="radiogroup" aria-labelledby={ids.labelId} aria-busy={pending !== undefined || undefined} className={cx("pui-segments", iconOnly && "pui-segments-icons")} data-disabled={field.disabled || undefined}>
        {toOptions(options).map((option) => (
          <Segment
            key={option.value}
            option={option}
            name={name ?? group}
            checked={option.value === value}
            required={field.required}
            disabled={field.disabled || option.disabled}
            busy={pending === option.value}
            iconOnly={iconOnly}
            onPick={() => choose(option.value)}
          />
        ))}
      </div>
    </FieldFrame>
  );
}

interface SegmentProps {
  option: Option;
  kind?: "radio" | "checkbox";
  name?: string;
  checked: boolean;
  required: boolean | undefined;
  disabled: boolean | undefined;
  busy: boolean;
  iconOnly: boolean;
  onPick: () => void;
}

/** Один вариант переключателя. Без подписи на экране её показывает подсказка. @internal */
export function Segment({ option, kind = "radio", name, checked, required, disabled, busy, iconOnly, onPick }: SegmentProps) {
  const [tip, hint] = useTip(iconOnly ? option.label : null, false);
  return (
    <>
      <label className="pui-segment-place" onPointerOver={tip.onPointerOver} onPointerOut={tip.onPointerOut} onPointerDown={tip.onPointerDown} onFocus={tip.onFocus} onBlur={tip.onBlur}>
        <input type={kind} className="pui-segment-input" name={name} value={option.value} checked={checked} required={required} disabled={disabled} aria-label={iconOnly ? option.label : undefined} onChange={onPick} />
        <span className="pui-segment" data-busy={busy || undefined}>
          <span className="pui-segment-label">
            {option.start}
            {!iconOnly && option.label}
          </span>
          {busy && <Spinner size={16} className="pui-check-spinner" />}
        </span>
      </label>
      {hint}
    </>
  );
}
