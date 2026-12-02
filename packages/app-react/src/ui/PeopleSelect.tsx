import { useMemo } from "react";
import type { Base } from "./internal/base.js";
import type { FieldBase } from "./internal/field.js";
import { toPeople, unknownPerson, type PersonOption } from "./internal/people.js";
import { SinglePicker } from "./internal/picker.js";

export interface PeopleSelectProps extends FieldBase, Base<HTMLInputElement> {
  /** Id выбранного сотрудника, `""` пока никто не выбран */
  value: string;
  /** Выбрали сотрудника или очистили поле, тогда `""`. Вернули промис: поле само покажет, что сохраняет, и сообщит об отказе */
  onChange: (id: string) => unknown;
  /** Сотрудники: `{ id, name, avatar, description }`. `undefined` пока они загружаются */
  options: readonly PersonOption[] | undefined;
  /** Текст, пока никто не выбран. @default "Выберите сотрудника" */
  placeholder?: string;
  /** Имя поля, его передаёт `form.field` */
  name?: string;
}

/** Выбор одного сотрудника: поиск по имени и должности, в строке аватар. */
export function PeopleSelect({ value, onChange, options, placeholder = "Выберите сотрудника", id, ref, ...rest }: PeopleSelectProps) {
  const items = useMemo(() => toPeople(options), [options]);
  return <SinglePicker {...rest} items={items} value={value} onChange={onChange} placeholder={placeholder} id={id} inputRef={ref} unknown={unknownPerson} />;
}
