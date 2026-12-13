import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";

export interface ProgressProps extends Base<HTMLDivElement> {
  /** Сколько уже есть */
  value: number;
  /** Сколько всего. @default 100 */
  max?: number;
  /** Что измеряет полоса: для экранного диктора, на экране не видно */
  label: string;
  /** Деления вместо сплошной полосы, по одному на единицу: явка «6 из 9», шаги «2 из 5». Больше 24 делений не рисует, полоса остаётся сплошной */
  segments?: boolean;
}

/** Полоса выполнения. С `segments` она из делений: видно, скольких не хватает. */
export function Progress({ value, max = 100, label, segments, className, ...rest }: ProgressProps) {
  const limit = max > 0 ? max : 0;
  const now = Math.min(Math.max(value || 0, 0), limit);
  if (segments && Number.isInteger(limit) && limit > 0 && limit <= 24) {
    return (
      <div {...rest} className={cx("pui-progress pui-progress-segments", className)} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={limit} aria-valuenow={now}>
        {Array.from({ length: limit }, (_, i) => (
          <span key={i} className="pui-progress-tick" data-on={i < Math.round(now) || undefined} />
        ))}
      </div>
    );
  }
  return (
    <div {...rest} className={cx("pui-progress", className)} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={limit} aria-valuenow={now}>
      <div className="pui-progress-fill" style={{ width: `${limit ? (now / limit) * 100 : 0}%` }} />
    </div>
  );
}
