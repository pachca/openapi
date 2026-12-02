import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";

export interface ProgressProps extends Base<HTMLDivElement> {
  /** Сколько уже есть */
  value: number;
  /** Сколько всего. @default 100 */
  max?: number;
  /** Что измеряет полоса: для экранного диктора, на экране не видно */
  label: string;
}

/** Полоса выполнения. */
export function Progress({ value, max = 100, label, className, ...rest }: ProgressProps) {
  const limit = max > 0 ? max : 0;
  const now = Math.min(Math.max(value || 0, 0), limit);
  return (
    <div {...rest} className={cx("pui-progress", className)} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={limit} aria-valuenow={now}>
      <div className="pui-progress-fill" style={{ width: `${limit ? (now / limit) * 100 : 0}%` }} />
    </div>
  );
}
