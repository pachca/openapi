import { Calendar as Month } from "./internal/Calendar.js";
import type { Base } from "./internal/base.js";
import { runReported } from "./internal/busy.js";
import { checkValue, limitOf } from "./internal/dates.js";
import { cx } from "./internal/cx.js";
import { FieldFrame, useField, type FieldBase } from "./internal/field.js";

export interface CalendarProps extends FieldBase, Base<HTMLDivElement> {
  /** Выбранный день `YYYY-MM-DD` или пустая строка, пока день не выбран */
  value: string;
  /** Выбрали день: `YYYY-MM-DD` */
  onChange: (value: string) => unknown;
  /** Самый ранний день, `YYYY-MM-DD`: `today()` не даст выбрать прошедший */
  min?: string;
  /** Самый поздний день, `YYYY-MM-DD` */
  max?: string;
  /**
   * Стрелки на год назад и вперёд по краям месяца, как в вебе у даты рождения и срока задачи. Для близких дат (бронь, отложенная
   * отправка, срок статуса) передайте `false`: останутся стрелки месяца, Shift+PageUp и Shift+PageDown листают год. @default true
   */
  yearArrows?: boolean;
}

/** Месяц на экране, в котором выбирают день: запись на приём, дата в отчёте, фильтр. Всегда раскрыт, в отличие от `DateInput`, где календарь открывается из поля. Стрелки меняют месяц и год (стрелки года можно убрать), клавиатура ходит по дням. Для событий по дням берите `CalendarMonth`. */
export function Calendar({ value, onChange, min, max, yearArrows, className, style, id, ref, ...field }: CalendarProps) {
  const ids = useField(field, id);
  checkValue("Calendar", "value", value);
  return (
    <FieldFrame {...field} ids={ids} group className={className} style={style}>
      <div {...ids.control} ref={ref} role="group" aria-labelledby={ids.labelId} className={cx("pui-calendar-inline", field.disabled && "pui-calendar-disabled")} data-disabled={field.disabled || undefined} inert={field.disabled || undefined}>
        <Month value={value} min={limitOf("Calendar", "min", min)} max={limitOf("Calendar", "max", max)} years={yearArrows} focused={false} onSelect={(date) => runReported(() => onChange(date))} />
      </div>
    </FieldFrame>
  );
}
