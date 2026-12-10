import type { ReactNode } from "react";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";

export interface BadgeProps extends Base<HTMLSpanElement> {
  /** Одно или два слова: «Черновик», «В работе» */
  children: ReactNode;
  /** Смысл: `gray` нейтрально, `blue` идёт, `green` готово, `yellow` ждёт, `red` отказ, `purple` особое. @default "gray" */
  tone?: "gray" | "blue" | "green" | "yellow" | "red" | "purple";
}

/** Бейдж: статус или роль. Категорию с цветом рисует `Tag`. Не нажимается, для выбора берите `Filter`. */
export function Badge({ children, tone = "gray", className, style, id, ref }: BadgeProps) {
  return (
    <span ref={ref} id={id} className={cx("pui-badge", `pui-badge-${tone}`, className)} style={style}>
      <span className="pui-badge-text">{children}</span>
    </span>
  );
}
