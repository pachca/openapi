import { useState } from "react";
import type { Base } from "./internal/base.js";
import { DateControl } from "./internal/DateControl.js";
import { checkValue, limitOf } from "./internal/dates.js";
import { FieldFrame, useField, type FieldBase } from "./internal/field.js";

export interface DateInputProps extends FieldBase, Base<HTMLInputElement> {
  /** Дата `YYYY-MM-DD` или пустая строка */
  value: string;
  /** Новая дата `YYYY-MM-DD`, пустая строка когда поле очистили */
  onChange: (value: string) => unknown;
  /** Самая ранняя дата, `YYYY-MM-DD`: `today()` не даст выбрать прошедший день */
  min?: string;
  /** Самая поздняя дата, `YYYY-MM-DD` */
  max?: string;
  /**
   * Стрелки на год назад и вперёд по краям месяца, как в вебе у даты рождения и срока задачи. Для близких дат (бронь, отложенная
   * отправка, срок статуса) передайте `false`: останутся стрелки месяца, Shift+PageUp и Shift+PageDown листают год. @default true
   */
  yearArrows?: boolean;
  /** Текст в пустом поле. @default "Укажите дату" */
  placeholder?: string;
  /** Поставить курсор сюда, когда экран открылся */
  autoFocus?: boolean;
  /** Имя поля, его передаёт `form.field` */
  name?: string;
}

/** Поле для даты: её выбирают в календаре или набирают «02.12.2026». Значение без часового пояса, день не съезжает. */
export function DateInput({ value, onChange, min, max, yearArrows, placeholder = "Укажите дату", autoFocus, name, className, style, id, ref, ...field }: DateInputProps) {
  const [problem, setProblem] = useState<string>();
  const shown = { ...field, error: field.error || problem };
  const ids = useField(shown, id);
  checkValue("DateInput", "value", value);
  return (
    <FieldFrame {...shown} ids={ids} className={className} style={style}>
      <DateControl
        control={ids.control}
        invalid={!!ids.error}
        value={value}
        onChange={onChange}
        min={limitOf("DateInput", "min", min)}
        max={limitOf("DateInput", "max", max)}
        years={yearArrows}
        onProblem={setProblem}
        placeholder={placeholder}
        required={field.required}
        disabled={field.disabled}
        autoFocus={autoFocus}
        name={name}
        inputRef={ref}
      />
    </FieldFrame>
  );
}
