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
  /** Первый день `YYYY-MM-DD` или пустая строка */
  from: string;
  /** Последний день `YYYY-MM-DD` или пустая строка */
  to: string;
  /** Обе даты сразу. Последний день никогда не раньше первого */
  onChange: (value: DateRange) => unknown;
  /** Самая ранняя дата, `YYYY-MM-DD` */
  min?: string;
  /** Самая поздняя дата, `YYYY-MM-DD` */
  max?: string;
  /**
   * Стрелки на год назад и вперёд по краям месяца, как в вебе у даты рождения и срока задачи. Для близких дат (бронь, отложенная
   * отправка, срок статуса) передайте `false`: останутся стрелки месяца, Shift+PageUp и Shift+PageDown листают год. @default true
   */
  yearArrows?: boolean;
}

/** Две даты рядом, первый и последний день: отпуск, период отчёта. */
export function DateRangeInput({ from, to, onChange, min: rawMin, max: rawMax, yearArrows, className, style, id, ref, ...field }: DateRangeInputProps) {
  checkValue("DateRangeInput", "from", from);
  checkValue("DateRangeInput", "to", to);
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
