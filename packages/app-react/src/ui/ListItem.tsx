import { useId, type ReactElement, type ReactNode } from "react";
import { Spinner } from "./Spinner.js";
import type { Base } from "./internal/base.js";
import { useBusy } from "./internal/busy.js";
import { cx } from "./internal/cx.js";
import { Open } from "./internal/open.js";
import { PlaceContext } from "./internal/place.js";
import { useReorderRow } from "./internal/reorder.js";
import { Icon } from "./Icon.js";

export interface ListItemProps extends Base<HTMLLIElement> {
  /** Главное в строке: название записи или имя */
  title: ReactNode;
  /** Дело сделано: название зачёркнуто и приглушено. Ставьте вместе с отмеченным `Checkbox` в `start`: `done={task.done}`. Когда флажком строку только выбирают, не нужно */
  done?: boolean;
  /** Бейдж рядом с названием: `Badge` или `Counter` */
  badge?: ReactNode;
  /** Вторая строка, приглушённая: одна строка, длинное обрезается многоточием */
  description?: ReactNode;
  /** Дата, сумма или число справа. В узком окне переходит под описание */
  meta?: ReactNode;
  /** Слева: `Avatar`, `EmojiIcon`, `Icon` или `Checkbox` */
  start?: ReactNode;
  /** Справа: кнопки или меню, `Button` здесь сама маленькая. Нажимаются отдельно от строки. В узком окне остаются справа и переходят на строку ниже, только когда тексту остаётся меньше 120 пикселей */
  end?: ReactNode;
  /** Открыть по нажатию в любом месте строки. Может вернуть промис */
  onClick?: () => unknown;
  /** Ссылка роутера вместо `onClick`: `render={<Link to="/notes/1" />}` */
  render?: ReactElement;
}

/** Строка списка `List`. С `onClick` или `render` открывается по нажатию в любом месте, кнопки в `end` работают сами по себе. */
export function ListItem({ title, done, badge, description, meta, start, end, onClick, render, className, ...rest }: ListItemProps) {
  const [busy, run] = useBusy();
  const opens = !!(onClick || render);
  const nameId = useId();
  const name = <span id={nameId} className="pui-list-item-name" data-done={done || undefined}>{title}</span>;
  const reorder = useReorderRow();
  return (
    <li {...rest} className={cx("pui-list-item", opens && "pui-list-item-opens", reorder && "pui-list-item-sortable", className)} data-dragged={reorder?.dragged || undefined}>
      {reorder && (
        <button
          type="button"
          className="pui-list-grip"
          aria-labelledby={`${nameId}-grip ${nameId}`}
          disabled={reorder.disabled}
          {...reorder.grip}
        >
          <span id={`${nameId}-grip`} className="pui-hidden">
            Переставить стрелками вверх и вниз:
          </span>
          <Icon name="grip-vertical" size={16} />
        </button>
      )}
      {start && <div className="pui-list-item-start">{start}</div>}
      <div className="pui-list-item-main">
        <div className="pui-list-item-text">
          <div className="pui-list-item-title">
            {opens ? (
              <Open busy={busy} onOpen={onClick && (() => void run(onClick))} render={render} className="pui-list-item-open">
                {name}
              </Open>
            ) : (
              name
            )}
            {badge}
          </div>
          {description && <div className="pui-list-item-description">{description}</div>}
        </div>
        {meta && <div className="pui-list-item-meta">{meta}</div>}
      </div>
      {busy && <Spinner />}
      {end && <div className="pui-list-item-end"><PlaceContext value="row">{end}</PlaceContext></div>}
    </li>
  );
}
