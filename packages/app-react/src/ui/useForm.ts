import { useCallback, useState } from "react";

export interface FormField<V> {
  /** Значение поля */
  value: V;
  /** Записать новое значение */
  onChange: (value: V) => void;
  /** Имя поля в форме */
  name: string;
}

export interface FormCheck<V> {
  /** Отмечено ли */
  checked: V;
  /** Записать новое значение */
  onChange: (checked: V) => void;
  /** Имя поля в форме */
  name: string;
}

export interface FormState<T extends object> {
  /** Что сейчас введено */
  values: T;
  /** Отличается ли введённое от начального */
  changed: boolean;
  /** Записать одно значение: `form.set("title", "Отпуск")`, или несколько: `form.set({ from, to })` */
  set: {
    <K extends keyof T>(name: K, value: T[K]): void;
    (values: Partial<T>): void;
  };
  /** Вернуть начальные значения или начать с новых */
  reset: (values?: T) => void;
  /** Связать поле: `<Input label="Название" {...form.field("title")} />` */
  field: <K extends keyof T & string>(name: K) => FormField<T[K]>;
  /** Связать флажок или переключатель: `<Checkbox label="Срочно" {...form.check("urgent")} />` */
  check: <K extends keyof T & string>(name: K) => FormCheck<T[K]>;
}

/** Значения полей формы в одном месте, типы выводятся из начальных: `useForm({ title: "", days: null as number | null })`. */
export function useForm<T extends object>(initial: T): FormState<T> {
  const [start, setStart] = useState(initial);
  const [values, setValues] = useState(initial);

  const set = useCallback((name: keyof T | Partial<T>, value?: unknown) => {
    const patch = typeof name === "object" ? name : { [name]: value };
    setValues((now) => ({ ...now, ...patch }));
  }, []) as FormState<T>["set"];
  const reset = useCallback(
    (next?: T) => {
      setStart((now) => next ?? now);
      setValues(next ?? start);
    },
    [start]
  );

  return {
    values,
    changed: (Object.keys(values) as (keyof T)[]).some((name) => !same(values[name], start[name])),
    set,
    reset,
    field: (name) => ({ value: values[name], onChange: (value) => set(name, value), name }),
    check: (name) => ({ checked: values[name], onChange: (checked) => set(name, checked), name }),
  };
}

const same = (a: unknown, b: unknown): boolean =>
  Array.isArray(a) && Array.isArray(b) ? a.length === b.length && a.every((item, i) => Object.is(item, b[i])) : Object.is(a, b);
