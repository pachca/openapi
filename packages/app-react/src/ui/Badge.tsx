import type { CSSProperties, ReactNode } from "react";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";

export interface BadgeProps extends Base<HTMLSpanElement> {
  /** Одно или два слова: «Черновик», «В работе» */
  children: ReactNode;
  /** Смысл: `gray` нейтрально, `blue` идёт, `green` готово, `yellow` ждёт, `red` отказ, `purple` особое. @default "gray" */
  tone?: "gray" | "blue" | "green" | "yellow" | "red" | "purple";
  /** Свой цвет фона вместо `tone`, для категорий из данных. Цвет текста подберётся сам, в обеих темах */
  color?: string;
}

/** Бейдж: статус, категория, роль. Не нажимается, для выбора берите `Filter`. */
export function Badge({ children, tone = "gray", color, className, style, id, ref }: BadgeProps) {
  return (
    <span
      ref={ref}
      id={id}
      className={cx("pui-badge", color ? "pui-badge-own" : `pui-badge-${tone}`, className)}
      style={color ? ({ "--pui-own": color, ...style } as CSSProperties) : style}
    >
      <span className="pui-badge-text">{children}</span>
    </span>
  );
}
