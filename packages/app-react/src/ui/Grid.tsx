import type { CSSProperties, ReactNode } from "react";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";

export interface GridProps extends Base<HTMLDivElement> {
  /** Ячейки: `Card`, `Stat`, `Note` или своё */
  children?: ReactNode;
  /** Наименьшая ширина колонки в пикселях: колонок столько, сколько помещается. @default 200 */
  min?: number;
  /** Расстояние между ячейками в пикселях. Если не задать, 20, а в узком окне 12 */
  gap?: 4 | 8 | 12 | 16 | 20 | 24;
}

/** Сетка одинаковых карточек или показателей: число колонок считается по ширине. */
export function Grid({ children, min = 200, gap, className, style, ...rest }: GridProps) {
  return (
    <div {...rest} className={cx("pui-grid", className)} style={{ "--pui-grid-min": `${min}px`, gap, ...style } as CSSProperties}>
      {children}
    </div>
  );
}
