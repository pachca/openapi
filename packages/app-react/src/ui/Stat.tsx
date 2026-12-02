import type { ReactNode } from "react";
import { Progress } from "./Progress.js";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";
import { isEmpty } from "./internal/empty.js";

export interface StatProgress {
  /** Сколько уже есть */
  value: number;
  /** Сколько всего */
  max: number;
}

export interface StatProps extends Base<HTMLDivElement> {
  /** Что измеряется */
  label: string;
  /** Значение. Число получает разряды: 12 500. Пустое (`null`, `""`, `false`) показано как «—» */
  value: ReactNode;
  /** Пояснение под значением: «на 12% больше, чем в ноябре» */
  hint?: ReactNode;
  /** Полоса выполнения под значением */
  progress?: StatProgress;
}

/** Показатель: название, крупное значение, пояснение и полоса. Несколько ставьте в `Grid`. */
export function Stat({ label, value, hint, progress, className, ...rest }: StatProps) {
  return (
    <div {...rest} className={cx("pui-stat", className)}>
      <div className="pui-stat-label">{label}</div>
      <div className="pui-stat-value">{isEmpty(value) ? "—" : typeof value === "number" ? value.toLocaleString("ru-RU") : value}</div>
      {hint && <div className="pui-stat-hint">{hint}</div>}
      {progress && <Progress value={progress.value} max={progress.max} label={label} />}
    </div>
  );
}
