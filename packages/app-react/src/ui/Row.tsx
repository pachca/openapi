import type { CSSProperties, ReactNode } from "react";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";

export interface RowProps extends Base<HTMLDivElement> {
  /** Части слева направо */
  children?: ReactNode;
  /** Расстояние между частями в пикселях. @default 8 */
  gap?: 4 | 8 | 12 | 16 | 20 | 24;
  /** Куда прижать: к началу, по краям, к концу. @default "start" */
  justify?: "start" | "between" | "end";
  /** Выравнивание по высоте. `end` для кнопки рядом с полем, у которого есть подпись. @default "center" */
  align?: "center" | "start" | "end";
  /** Переносить на новую строку, когда не помещается. @default true */
  wrap?: boolean;
}

/** Части в строку. В узком окне переносятся, `Stack` и поля внутри занимают свободное место. */
export function Row({ children, gap = 8, justify = "start", align = "center", wrap = true, className, style, ...rest }: RowProps) {
  return (
    <div
      {...rest}
      className={cx("pui-row", `pui-row-${justify}`, align !== "center" && `pui-row-align-${align}`, wrap && "pui-row-wrap", className)}
      style={{ "--pui-row-gap": `${gap}px`, ...style } as CSSProperties}
    >
      {children}
    </div>
  );
}
