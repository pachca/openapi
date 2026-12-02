import type { ReactNode } from "react";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";

export interface StackProps extends Base<HTMLDivElement> {
  /** Части сверху вниз */
  children?: ReactNode;
  /** Расстояние между частями в пикселях. @default 16 */
  gap?: 4 | 8 | 12 | 16 | 20 | 24;
}

/** Части друг под другом с одинаковым расстоянием. */
export function Stack({ children, gap = 16, className, style, ...rest }: StackProps) {
  return (
    <div {...rest} className={cx("pui-stack", className)} style={{ gap, ...style }}>
      {children}
    </div>
  );
}
