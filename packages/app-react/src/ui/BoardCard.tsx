import type { ReactNode } from "react";
import { Icon } from "./Icon.js";
import type { IconName } from "./icons.js";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";

export interface BoardCardCounter {
  /** Значок: `message-circle` у комментариев, `circle-check` у чек-листа, `paperclip` у вложения */
  icon: IconName;
  /** Число рядом со значком: `3`, `1/2`. Без него только значок: приложен файл */
  value?: ReactNode;
  /** Что это для экранного диктора: «Комментарии» */
  label: string;
}

export interface BoardCardProps extends Base<HTMLDivElement> {
  /** О чём карточка */
  title: ReactNode;
  /** Строка под заголовком: контактное лицо, отдел */
  description?: ReactNode;
  /** `Badge` над заголовком */
  badge?: ReactNode;
  /** Мелкий текст внизу: срок, номер, сумма */
  meta?: ReactNode;
  /** Значки со счётом внизу справа, перед `end`: комментарии, чек-лист, вложения. `label` слышит экранный диктор: «Комментарии» */
  counters?: readonly BoardCardCounter[];
  /** Внизу справа: `Avatar` или `AvatarGroup` исполнителей */
  end?: ReactNode;
  /** Комментарий серым блоком под карточкой: замечание, причина отказа. Виден до четырёх строк, целиком покажите в панели записи */
  note?: ReactNode;
}

/** Содержимое карточки доски: верните его из `card` у `Board`. */
export function BoardCard({ title, description, badge, meta, counters, end, note, className, style, id, ref }: BoardCardProps) {
  return (
    <div ref={ref} id={id} style={style} className={cx("pui-board-item", className)}>
      {badge && <div className="pui-board-badge">{badge}</div>}
      <p className="pui-board-title">{title}</p>
      {description && <p className="pui-board-description">{description}</p>}
      {(meta || end || !!counters?.length) && (
        <div className="pui-board-foot">
          <div className="pui-board-meta">{meta}</div>
          {(end || !!counters?.length) && (
            <div className="pui-board-end">
              {counters?.map((counter, i) => (
                <span key={i} className="pui-board-counter">
                  <Icon name={counter.icon} size={14} />
                  <span className="pui-hidden">
                    {counter.label}
                    {counter.value !== undefined && ": "}
                  </span>
                  {counter.value}
                </span>
              ))}
              {end}
            </div>
          )}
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
