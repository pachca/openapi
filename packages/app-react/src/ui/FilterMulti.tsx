import type { Base } from "./internal/base.js";
import { usePending } from "./internal/choice.js";
import { ChipLabel, ChipRow, useRowScroll } from "./internal/chips.js";
import { toOptions } from "./internal/options.js";
import { useOwnRef } from "./internal/refs.js";
import type { FilterOption } from "./Filter.js";

export interface FilterMultiProps<V extends string = string> extends Base<HTMLDivElement> {
  /** Что выбирают: «Метки», «Дни недели». Над списком её читает только экранный диктор */
  label: string;
  /** Подпись только для экранного диктора, как над списком. В форме передайте `false`: подпись встанет над рядом, как у поля. @default true */
  hideLabel?: boolean;
  /** Выбранные значения, порядок как в `options` */
  value: readonly V[];
  /** Выбрали или сняли значение */
  onChange: (value: V[]) => unknown;
  /** Варианты словарём `{ bug: "Ошибка" }` или массивом `{ value, label, count }`. Ключи-числа (id записей) словарь ставит первыми по возрастанию, поэтому варианты из записей передавайте массивом */
  options: readonly FilterOption<V>[] | Readonly<Record<V, string>>;
  /** Видно, но не изменить */
  disabled?: boolean;
}

/** Ряд кнопок, выбрать можно несколько. Когда приложение открыто в сайдбаре, прокручивается вбок. */
export function FilterMulti<V extends string>({ label, hideLabel = true, value, onChange, options, disabled, className, style, id, ref }: FilterMultiProps<V>) {
  const list = toOptions(options) as readonly FilterOption<V>[];
  const [pending, toggle] = usePending((one: V) => {
    const next = new Set(value);
    if (!next.delete(one)) next.add(one);
    const known = list.map((option) => option.value).filter((option) => next.delete(option));
    return onChange([...known, ...next]);
  });
  const [row, attach] = useOwnRef(ref);
  useRowScroll(row, "");
  return (
    <ChipRow label={label} hideLabel={hideLabel} role="group" busy={pending !== undefined} rowRef={attach} className={className} style={style} id={id}>
      {list.map((option) => (
        <button
          key={option.value}
          type="button"
          className="pui-chip"
          aria-pressed={value.includes(option.value)}
          data-busy={pending === option.value || undefined}
          disabled={disabled || option.disabled}
          onClick={() => toggle(option.value)}
        >
          <ChipLabel option={option} busy={pending === option.value} />
        </button>
      ))}
    </ChipRow>
  );
}
