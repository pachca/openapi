import { Children, type ReactNode } from "react";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";

export interface ListProps extends Base<HTMLUListElement> {
  /** Строки `ListItem`: `{notes?.map((note) => <ListItem … />)}`. Пока `undefined`, показаны строки-заготовки */
  children?: ReactNode;
  /** Что сказать, когда строк нет. Без него пустой список не рисуется */
  empty?: ReactNode;
  /** Название списка для экранного диктора */
  label?: string;
}

const SKELETONS = [0, 1, 2];

/** Список записей одной карточкой. Внутри `Card` строки ложатся без своей карточки. */
export function List({ children, empty, label, className, ...rest }: ListProps) {
  const loading = children === undefined;
  const isEmpty = !loading && Children.toArray(children).length === 0;
  if (isEmpty && !empty) return null;
  return (
    <ul {...rest} role="list" className={cx("pui-list", className)} aria-label={label} aria-busy={loading || undefined}>
      {loading &&
        SKELETONS.map((row) => (
          <li key={row} className="pui-list-item pui-list-skeleton" aria-hidden="true">
            <span className="pui-skeleton-line" />
            <span className="pui-skeleton-line" />
          </li>
        ))}
      {isEmpty ? <li className="pui-list-empty">{empty}</li> : children}
    </ul>
  );
}
