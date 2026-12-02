import { useMemo } from "react";
import type { Base } from "./internal/base.js";
import { toItems } from "./internal/choice.js";
import type { FieldBase } from "./internal/field.js";
import type { Options } from "./internal/options.js";
import { MultiPicker } from "./internal/picker.js";

export interface MultiSelectProps<V extends string = string> extends FieldBase, Base<HTMLInputElement> {
  /** Выбранные значения */
  value: readonly V[];
  /** Выбрали или убрали значение. Вернули промис: поле само покажет, что сохраняет, и сообщит об отказе */
  onChange: (value: V[]) => unknown;
  /** Варианты словарём `{ open: "Открыта" }` или массивом `{ value, label }`. `undefined` пока они загружаются. Ключи-числа (id записей) словарь ставит первыми по возрастанию, поэтому варианты из записей передавайте массивом */
  options: Options<V> | undefined;
  /** Текст, пока ничего не выбрано. @default "Выберите значения" */
  placeholder?: string;
  /** Имя поля, его передаёт `form.field` */
  name?: string;
}

/** Выбор нескольких вариантов: выбранные стоят в поле, список с поиском и флажками. */
export function MultiSelect<V extends string>({ value, onChange, options, placeholder = "Выберите значения", id, ref, ...rest }: MultiSelectProps<V>) {
  const items = useMemo(() => toItems(options), [options]);
  return (
    <MultiPicker
      {...rest}
      look="tags"
      items={items}
      value={value}
      onChange={(next) => onChange(next as V[])}
      placeholder={placeholder}
      id={id}
      inputRef={ref}
      unknown={(one) => one}
    />
  );
}
