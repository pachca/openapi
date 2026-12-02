import { useId, type ReactNode } from "react";
import type { Base } from "./internal/base.js";
import { usePending } from "./internal/choice.js";
import { ChipLabel, ChipRow, useRowScroll } from "./internal/chips.js";
import { useOwnRef } from "./internal/refs.js";
import { toOptions } from "./internal/options.js";

/** Вариант фильтра. */
export interface FilterOption<V extends string = string> {
  /** Значение, его получает `onChange` */
  value: V;
  /** Текст кнопки */
  label: string;
  /** Сколько записей попадает под вариант */
  count?: number;
  /** Видно, но не выбрать */
  disabled?: boolean;
  /** Значок, эмодзи или кружок перед текстом */
  start?: ReactNode;
}

export interface FilterProps<V extends string = string> extends Base<HTMLDivElement> {
  /** Что выбирают: «Состояние», «Период». Над списком её читает только экранный диктор */
  label: string;
  /** Подпись только для экранного диктора, как над списком. В форме передайте `false`: подпись встанет над рядом, как у поля. @default true */
  hideLabel?: boolean;
  /** Выбранное значение, `""` пока ничего не выбрано */
  value: V | "";
  /** Выбрали другое значение */
  onChange: (value: V) => unknown;
  /** Варианты словарём `{ all: "Все", open: "Открытые" }` или массивом `{ value, label, count }`. Ключи-числа (id записей) словарь ставит первыми по возрастанию, поэтому варианты из записей передавайте массивом */
  options: readonly FilterOption<V>[] | Readonly<Record<V, string>>;
  /** Видно, но не изменить */
  disabled?: boolean;
}

/** Ряд кнопок над списком, выбрана одна: какие записи показать. Когда приложение открыто в сайдбаре, прокручивается вбок. */
export function Filter<V extends string>({ label, hideLabel = true, value, onChange, options, disabled, className, style, id, ref }: FilterProps<V>) {
  const group = useId();
  const [pending, choose] = usePending(onChange);
  const [row, attach] = useOwnRef(ref);
  useRowScroll(row, value);
  return (
    <ChipRow label={label} hideLabel={hideLabel} role="radiogroup" busy={pending !== undefined} rowRef={attach} className={className} style={style} id={id}>
      {(toOptions(options) as readonly FilterOption<V>[]).map((option) => (
        <label key={option.value} className="pui-chip-place">
          <input
            type="radio"
            className="pui-segment-input"
            name={group}
            value={option.value}
            checked={option.value === value}
            disabled={disabled || option.disabled}
            onChange={() => choose(option.value)}
          />
          <span className="pui-chip" data-busy={pending === option.value || undefined}>
            <ChipLabel option={option} busy={pending === option.value} />
          </span>
        </label>
      ))}
    </ChipRow>
  );
}
