import { useMemo } from "react";
import type { Base } from "./internal/base.js";
import { toItems } from "./internal/choice.js";
import type { FieldBase } from "./internal/field.js";
import type { Options } from "./internal/options.js";
import { MultiFilter } from "./internal/multiFilter.js";
import { MultiPicker } from "./internal/picker.js";
import { usePlace } from "./internal/place.js";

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
  /** `filter` для строки фильтров над списком: текст со стрелкой без обводки и подписи (её читает диктор), в списке флажки, поиск включает `searchable`. Пока ничего не выбрано, стоит `placeholder`, приглушённый, затем «Первое +2». @default "filter" в `Toolbar`, иначе "field" */
  variant?: "field" | "filter";
  /** Строка поиска в списке у `variant="filter"`, когда вариантов много: теги, проекты. У поля она есть всегда. @default false */
  searchable?: boolean;
}

/** Выбор нескольких вариантов: выбранные стоят в поле, список с поиском и флажками. */
export function MultiSelect<V extends string>({ value, onChange, options, placeholder = "Выберите значения", variant: asked, searchable, id, ref, ...rest }: MultiSelectProps<V>) {
  const place = usePlace();
  const variant = asked ?? (place === "filters" ? "filter" : "field");
  const items = useMemo(() => toItems(options), [options]);
  if (variant === "filter") {
    const { label, name, disabled, className, style } = rest;
    return <MultiFilter label={label} items={items} value={value} onChange={(next) => onChange(next as V[])} placeholder={placeholder} name={name} disabled={disabled} className={className} style={style} id={id} searchable={searchable} />;
  }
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
