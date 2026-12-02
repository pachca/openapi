import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";

export interface BadgeProps extends Base<HTMLSpanElement> {
  /** Сколько нового. Ноль не рисуется */
  value: number;
  /** Больше этого показывается «max+», например «99+». @default 99 */
  max?: number;
  /** `muted`, когда это просто количество, а не то, что ждёт сотрудника. @default "default" */
  tone?: "default" | "muted";
}

/** Счётчик в кружке: новые сообщения, заявки на согласовании. */
export function Badge({ value, max = 99, tone = "default", className, style, id, ref }: BadgeProps) {
  if (!value) return null;
  return (
    <span ref={ref} id={id} style={style} className={cx("pui-badge", tone === "muted" && "pui-badge-muted", className)}>
      {value > max ? `${max}+` : value}
    </span>
  );
}
