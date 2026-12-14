import type { ReactNode } from "react";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";

export interface BoardCardProps extends Base<HTMLDivElement> {
  /** О чём карточка */
  title: ReactNode;
  /** `Badge` над заголовком */
  badge?: ReactNode;
  /** Мелкий текст внизу: срок, номер, сумма */
  meta?: ReactNode;
  /** Внизу справа: `Avatar` или `AvatarGroup` исполнителей */
  end?: ReactNode;
  /** Комментарий серым блоком под карточкой: замечание, причина отказа. Виден до четырёх строк, целиком покажите в панели записи */
  note?: ReactNode;
}

/** Содержимое карточки доски: верните его из `card` у `Board`. */
export function BoardCard({ title, badge, meta, end, note, className, style, id, ref }: BoardCardProps) {
  return (
    <div ref={ref} id={id} style={style} className={cx("pui-board-item", className)}>
      {badge && <div className="pui-board-badge">{badge}</div>}
      <p className="pui-board-title">{title}</p>
      {(meta || end) && (
        <div className="pui-board-foot">
          <div className="pui-board-meta">{meta}</div>
          {end && <div className="pui-board-end">{end}</div>}
        </div>
      )}
      {note && (
        <div className="pui-board-note">
          <div>{note}</div>
        </div>
      )}
    </div>
  );
}
