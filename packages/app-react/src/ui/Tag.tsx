import type { ReactNode } from "react";
import { Dot } from "./Dot.js";
import type { Base, Tone } from "./internal/base.js";
import { cx } from "./internal/cx.js";

export interface TagProps extends Base<HTMLSpanElement> {
  /** Название тега: «Вся_компания», «Продажники» */
  children: ReactNode;
  /** Цвет кружка по смыслу. @default "gray" */
  tone?: Tone;
  /** Свой цвет кружка вместо `tone`, цвет тега из данных */
  color?: string;
}

/** Тег сотрудника или записи, как в Пачке: цветной кружок и название. Длинное название обрезается многоточием. Не нажимается; плашку со статусом рисует `Badge`. */
export function Tag({ children, tone = "gray", color, className, style, id, ref }: TagProps) {
  return (
    <span ref={ref} id={id} style={style} className={cx("pui-tag", className)}>
      <Dot size="lg" tone={tone} {...(color ? { color } : {})} />
      <span className="pui-tag-text">{children}</span>
    </span>
  );
}
