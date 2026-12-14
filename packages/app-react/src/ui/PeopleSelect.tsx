import { useMemo } from "react";
import { Avatar } from "./Avatar.js";
import { SearchSelect } from "./internal/SearchSelect.js";
import type { Base } from "./internal/base.js";
import type { FieldBase } from "./internal/field.js";
import { spokenPresence, toPeople, unknownPerson, type PersonOption } from "./internal/people.js";
import { SinglePicker } from "./internal/picker.js";
import { usePlace } from "./internal/place.js";

export interface PeopleSelectProps extends FieldBase, Base<HTMLInputElement> {
  /** Id выбранного сотрудника, `""` пока никто не выбран */
  value: string;
  /** Выбрали сотрудника или очистили поле, тогда `""`. Вернули промис: поле само покажет, что сохраняет, и сообщит об отказе */
  onChange: (id: string) => unknown;
  /** Сотрудники: `{ id, name, src, description }`. `undefined` пока они загружаются */
  options: readonly PersonOption[] | undefined;
  /** Текст, пока никто не выбран. @default "Выберите сотрудника" */
  placeholder?: string;
  /** Имя поля, его передаёт `form.field` */
  name?: string;
  /** `filter` для строки фильтров над списком: текст со стрелкой без обводки и подписи (её читает диктор), в списке поиск и первой строкой «Все» сбрасывает выбор. Пока никто не выбран, стоит `placeholder`. @default "filter" в `Toolbar`, иначе "field" */
  variant?: "field" | "filter";
  /** Подпись строки, которая сбрасывает выбор, только для `variant="filter"`. Выбор сбросили: `onChange("")`. `false` убирает строку. @default "Все" */
  allLabel?: string | false;
}

/** Выбор одного сотрудника: поиск по имени и должности, в строке аватар. */
export function PeopleSelect({ value, onChange, options, placeholder = "Выберите сотрудника", variant: asked, allLabel, id, ref, ...rest }: PeopleSelectProps) {
  const place = usePlace();
  const variant = asked ?? (place === "filters" ? "filter" : "field");
  const items = useMemo(() => toPeople(options), [options]);
  // Строки фильтра идут в список с поиском вариантами; «в сети» для диктора доходит до строки вместе с ними (toItems переносит поля варианта)
  const filtered = useMemo(
    () =>
      options?.map(({ id: own, name, src: avatar, description, disabled, presence }) => {
        const spoken = spokenPresence(presence);
        return { value: own, label: name, ...(description ? { description } : {}), ...(disabled ? { disabled } : {}), ...(spoken ? { spoken } : {}), start: <Avatar name={name} src={avatar} size={20} presence={presence} decorative /> };
      }),
    [options]
  );
  if (variant === "filter") {
    const { label, hideLabel, disabled, name, className, style } = rest;
    return <SearchSelect variant="filter" {...(allLabel === undefined ? {} : { allLabel })} label={label} {...(hideLabel === undefined ? {} : { hideLabel })} {...(disabled === undefined ? {} : { disabled })} {...(name === undefined ? {} : { name })} {...(className === undefined ? {} : { className })} {...(style === undefined ? {} : { style })} options={filtered} value={value} onChange={onChange} placeholder={placeholder} {...(id === undefined ? {} : { id })} />;
  }
  return <SinglePicker {...rest} items={items} value={value} onChange={onChange} placeholder={placeholder} id={id} inputRef={ref} unknown={unknownPerson} />;
}
