import type { ReactNode } from "react";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";

export interface ButtonGroupProps extends Base<HTMLDivElement> {
  /** Кнопки: `Button` и `IconButton` по порядку. Крайние скругляются, между ними тонкая черта */
  children: ReactNode;
  /** Имя группы для экранного диктора: «Действия над заявкой». Без него группа нема */
  label?: string;
  /** Кнопки в строку или столбиком. @default "horizontal" */
  orientation?: "horizontal" | "vertical";
}

/** Несколько связанных действий одним блоком: «Назад» и «Вперёд», «Принять» и «Отклонить». Каждая кнопка работает сама, группа только склеивает их видом. */
export function ButtonGroup({ children, label, orientation = "horizontal", className, style, id, ref }: ButtonGroupProps) {
  return (
    <div ref={ref} id={id} role="group" aria-label={label} className={cx("pui-button-group", orientation === "vertical" && "pui-button-group-vertical", className)} style={style}>
      {children}
    </div>
  );
}
