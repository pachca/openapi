import { useMemo } from "react";
import type { Base } from "./internal/base.js";
import type { FieldBase } from "./internal/field.js";
import { toPeople, unknownPerson, type PersonOption } from "./internal/people.js";
import { MultiPicker } from "./internal/picker.js";

export interface PeopleMultiSelectProps extends FieldBase, Base<HTMLInputElement> {
  /** Id выбранных сотрудников */
  value: readonly string[];
  /** Добавили или убрали сотрудника. Вернули промис: поле само покажет, что сохраняет, и сообщит об отказе */
  onChange: (ids: string[]) => unknown;
  /** Сотрудники: `{ id, name, avatar, description }`. `undefined` пока они загружаются */
  options: readonly PersonOption[] | undefined;
  /** Текст, пока никто не выбран. @default "Выберите сотрудников" */
  placeholder?: string;
  /** Имя поля, его передаёт `form.field` */
  name?: string;
}

/** Выбор нескольких сотрудников: выбранные стоят в поле с аватарами, список с поиском и флажками. */
export function PeopleMultiSelect({ value, onChange, options, placeholder = "Выберите сотрудников", id, ref, ...rest }: PeopleMultiSelectProps) {
  const items = useMemo(() => toPeople(options), [options]);
  return <MultiPicker {...rest} look="people" items={items} value={value} onChange={onChange} placeholder={placeholder} id={id} inputRef={ref} unknown={unknownPerson} />;
}
