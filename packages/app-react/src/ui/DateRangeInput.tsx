import { useState } from "react";
import type { Base } from "./internal/base.js";
import { DateControl } from "./internal/DateControl.js";
import { checkValue, isDate, limitOf } from "./internal/dates.js";
import { FieldFrame, useField, type FieldBase } from "./internal/field.js";

export interface DateRange {
  /** Первый день `YYYY-MM-DD` или пустая строка */
  from: string;
  /** Последний день `YYYY-MM-DD` или пустая строка */
  to: string;
}

export interface DateRangeInputProps extends FieldBase, Base<HTMLDivElement> {
  /** Обе даты: `{ from, to }`, каждая `YYYY-MM-DD` или пустая строка. Как у остальных полей, подключается к форме одной строкой: `{...form.field("period")}` */
  value: DateRange;
  /** Обе даты сразу. Последний день никогда не раньше первого */
  onChange: (value: DateRange) => unknown;
  /** Имя поля, его передаёт `form.field` */
  name?: string;
  /** Самая ранняя дата, `YYYY-MM-DD` */
  min?: string;
  /** Самая поздняя дата, `YYYY-MM-DD` */
  max?: string;
  /**
   * Стрелки на год назад и вперёд по краям месяца, для дальних дат вроде даты рождения. Для близких дат (бронь, отложенная
   * отправка, срок статуса) передайте `false`: останутся стрелки месяца, Shift+PageUp и Shift+PageDown листают год. @default true
   */
  yearArrows?: boolean;
}

/** Две даты рядом, первый и последний день: отпуск, период отчёта. */
export function DateRangeInput({ value, onChange, name, min: rawMin, max: rawMax, yearArrows, className, style, id, ref, ...field }: DateRangeInputProps) {
  const { from, to } = value;
  checkValue("DateRangeInput", "value.from", from);
  checkValue("DateRangeInput", "value.to", to);
  const min = limitOf("DateRangeInput", "min", rawMin);
  const max = limitOf("DateRangeInput", "max", rawMax);
  const [problems, setProblems] = useState<{ from?: string | undefined; to?: string | undefined }>({});
  const shown = { ...field, error: field.error || problems.from || problems.to };
  const ids = useField(shown, id);
  const range = isDate(from) && isDate(to) ? { from, to } : undefined;
  const { id: controlId, ...described } = ids.control;
  const common = { range, years: yearArrows, required: field.required, disabled: field.disabled };
  return (
    <FieldFrame {...shown} ids={ids} group className={className} style={style}>
      <div ref={ref} className="pui-date-range" role="group" aria-labelledby={ids.labelId}>
        <DateControl
          {...common}
          control={{ ...described, id: controlId }}
          ariaLabel={`${field.label}, начало`}
          invalid={!!field.error || !!problems.from || (!!ids.error && !problems.to && !from)}
          value={from}
          onChange={(next) => onChange({ from: next, to: next && to && to < next ? next : to })}
          min={min}
          max={max}
          onProblem={(problem) => setProblems((now) => (now.from === problem ? now : { ...now, from: problem }))}
          placeholder="Начало"
          name={name}
        />
        <DateControl
          {...common}
          control={{ ...described, id: `${controlId}-to` }}
          ariaLabel={`${field.label}, конец`}
          invalid={!!field.error || !!problems.to || (!!ids.error && !problems.from && !to)}
          value={to}
          onChange={(next) => onChange({ from, to: next })}
          min={isDate(from) && (!min || from > min) ? from : min}
          max={max}
          onProblem={(problem) => setProblems((now) => (now.to === problem ? now : { ...now, to: problem }))}
          placeholder="Конец"
        />
      </div>
    </FieldFrame>
  );
}
