import type { ReactNode } from "react";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";
import { GroupContext } from "./internal/group.js";

export interface ButtonGroupProps extends Base<HTMLDivElement> {
  /** Кнопки по порядку. С `Button` блок со скруглением: между частями короткая черта, `IconButton` рядом становится узкой частью со стрелкой. `danger` в группе красит только `primary`, остальные части с ним обычные, как в Пачке. Из одних `IconButton` карточка с обводкой, как кнопки действий над строкой и картинкой в Пачке. Не помещаются: подписи кончаются многоточием */
  children: ReactNode;
  /** Имя группы для экранного диктора: «Действия над заявкой». Без него группа нема */
  ariaLabel?: string;
  /** Кнопки в строку или столбиком. @default "horizontal" */
  orientation?: "horizontal" | "vertical";
}

/** Несколько связанных действий одним блоком: «Назад» и «Вперёд», «Принять» и «Отклонить», действие и меню к нему. Каждая кнопка работает сама, группа только объединяет их видом. */
export function ButtonGroup({ children, ariaLabel: label, orientation = "horizontal", className, style, id, ref }: ButtonGroupProps) {
  return (
    <div ref={ref} id={id} role="group" aria-label={label} className={cx("pui-button-group", orientation === "vertical" && "pui-button-group-vertical", className)} style={style}>
      <GroupContext.Provider value={true}>{children}</GroupContext.Provider>
    </div>
  );
}
