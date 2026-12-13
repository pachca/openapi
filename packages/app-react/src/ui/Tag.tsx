import type { ReactNode } from "react";
import { Dot } from "./Dot.js";
import type { Base, Tone } from "./internal/base.js";
import { cx } from "./internal/cx.js";

export interface TagProps extends Base<HTMLSpanElement> {
  /** Название тега: «Вся_компания», «Продажники». Обрезанное строкой видно целиком в подсказке под указателем */
  children: ReactNode;
  /** Эмодзи вместо кружка: команда, проект, раздел. `tone` и `color` тогда не нужны */
  emoji?: string;
  /** Цвет кружка по смыслу. Без `tone` и `color` кружок бледный, как у тега без цвета в профиле Пачки, а в ячейке таблицы его нет, только название, как в таблице сотрудников */
  tone?: Tone;
  /** Свой цвет кружка вместо `tone`, цвет тега из данных. Цвета тегов Пачки: `#F5317F`, `#FFA84F`, `#54D169`, `#39D7B9`, `#029CF5`, `#1270E3`, `#8739E5`, `#B122E5`, `#E83A30`, `#E86830`, `#C67D53`, `#E88C30`, `#E6D739`, `#A0DF31`, `#30C9E8`, `#848484`, `#333333` */
  color?: string;
}

/** Тег сотрудника или записи, как в Пачке: цветной кружок и название. Длинное название обрезается многоточием. Не нажимается; плашку со статусом рисует `Badge`. В ячейке таблицы теги стоят в строку через 12 пикселей, а что не поместилось, обрезается многоточием. Кладите теги в ячейку подряд, без `Row`. */
export function Tag({ children, tone, color, emoji, className, style, id, ref }: TagProps) {
  return (
    <span ref={ref} id={id} style={style} className={cx("pui-tag", className)}>
      {emoji ? (
        <span className="pui-tag-emoji" aria-hidden="true">
          {emoji}
        </span>
      ) : (
        <Dot size="lg" {...(color ? { color } : tone ? { tone } : { color: "var(--pui-accent-elevated)" })} />
      )}
      <span className="pui-tag-text" title={typeof children === "string" ? children : undefined}>
        {children}
      </span>
    </span>
  );
}
