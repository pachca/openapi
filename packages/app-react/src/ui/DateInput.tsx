import { useState, type Ref } from "react";
import type { Base } from "./internal/base.js";
import { runReported } from "./internal/busy.js";
import { cx } from "./internal/cx.js";
import { DateControl } from "./internal/DateControl.js";
import { DateGrid } from "./internal/DateGrid.js";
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
   * Стрелки на год назад и вперёд по краям месяца, для дальних дат вроде даты рождения. Для близких дат (бронь, отложенная
   * отправка, срок статуса) передайте `false`: останутся стрелки месяца, Shift+PageUp и Shift+PageDown листают год. @default true
   */
  yearArrows?: boolean;
  /** Месяц сразу на экране вместо поля с календарём: запись на приём, дата в отчёте, фильтр. День выбирают нажатием, набрать дату нельзя, `placeholder` и `autoFocus` не действуют, `ref` ведёт на блок месяца */
  inline?: boolean;
  /** Текст в пустом поле. @default "Укажите дату" */
  placeholder?: string;
  /** Поставить курсор сюда, когда экран открылся */
  autoFocus?: boolean;
  /** Имя поля, его передаёт `form.field` */
  name?: string;
}

/** Поле для даты: её выбирают в календаре или набирают «02.12.2026». С `inline` месяц всегда раскрыт на экране. Значение без часового пояса, день не съезжает. */
export function DateInput({ value, onChange, min, max, yearArrows, inline, placeholder = "Укажите дату", autoFocus, name, className, style, id, ref, ...field }: DateInputProps) {
  const [problem, setProblem] = useState<string>();
  const shown = { ...field, error: field.error || problem };
  const ids = useField(shown, id);
  checkValue("DateInput", "value", value);
  if (inline) {
    return (
      <FieldFrame {...field} ids={ids} group className={className} style={style}>
        <div {...ids.control} ref={ref as Ref<HTMLDivElement> | undefined} role="group" aria-labelledby={ids.labelId} className={cx("pui-calendar-inline", field.disabled && "pui-calendar-disabled")} data-disabled={field.disabled || undefined} inert={field.disabled || undefined}>
          <DateGrid value={value} min={limitOf("DateInput", "min", min)} max={limitOf("DateInput", "max", max)} years={yearArrows} focused={false} onSelect={(date) => runReported(() => onChange(date))} />
        </div>
      </FieldFrame>
    );
  }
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
