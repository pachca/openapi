import { Children, useLayoutEffect, useRef, type ReactNode } from "react";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";
import { usePlace } from "./internal/place.js";
import { MoreButton, MoreError, useMore, type MoreMode } from "./internal/more.js";

export interface ListProps extends Base<HTMLUListElement> {
  /** Строки `ListItem`: `{notes?.map((note) => <ListItem … />)}`. Пока `undefined`, показаны строки-заготовки */
  children?: ReactNode;
  /** Что сказать, когда строк нет. Без него пустой список не рисуется */
  empty?: ReactNode;
  /** Название списка для экранного диктора */
  ariaLabel?: string;
  /** Есть ли записи после показанных. Вместе с `onLoadMore` в конце встаёт продолжение */
  hasMore?: boolean;
  /** Попросить следующую часть, обычно `setLimit(limit + 50)`. Пока новые строки не пришли, последней стоит строка-заготовка, а прежние остаются на месте, даже если `useQuery` с новым `limit` на это время отдал `undefined`: прокрутка не уезжает. Отказ промиса показывает строку с ошибкой и кнопкой «Повторить» */
  onLoadMore?: () => unknown;
  /** Как открыть продолжение: `scroll` грузит само, когда конец показался при прокрутке, для списка последним блоком экрана; `button` ставит в конец строку «Показать ещё», когда ниже на экране есть блоки или кнопки. Номера страниц даёт `Pagination`. @default "scroll" */
  more?: MoreMode;
  /** Без карточки и черт: строки скруглёнными плашками, как пункты меню. В панели `Sheet` так участники и найденное под вкладками или записи под заголовком части. @default true прямо в `Sheet`, иначе false */
  plain?: boolean;
}

const SKELETONS = [0, 1, 2];

const skeleton = (key: number, ref?: (node: HTMLElement | null) => void, more?: boolean) => (
  <li key={key} ref={ref} className={cx("pui-list-item pui-list-skeleton", more && "pui-list-more")} aria-hidden="true">
    <span className="pui-skeleton-line" />
    <span className="pui-skeleton-line" />
  </li>
);

/** Список записей одной карточкой. Внутри `Card` строки ложатся без своей карточки. Длинный показывает частями: `hasMore` и `onLoadMore`. */
export function List({ children, empty, ariaLabel: label, hasMore, onLoadMore, more = "scroll", plain: askedPlain, className, ...rest }: ListProps) {
  const place = usePlace();
  const plain = askedPlain ?? place === "sheet";
  const given = Children.toArray(children).length;
  const next = useMore({ hasMore, onLoadMore, more, count: given, loading: children === undefined });
  // Последние показанные строки: пока грузится продолжение, а строк на время нет (`useQuery` с новым `limit`), стоят они
  const kept = useRef<ReactNode>(undefined);
  useLayoutEffect(() => {
    if (children !== undefined && given > 0) kept.current = children;
  });
  const rows = next.held && kept.current !== undefined ? kept.current : children;
  const loading = rows === undefined;
  const count = rows === children ? given : Children.toArray(rows).length;
  const isEmpty = !loading && count === 0;
  if (isEmpty && !empty) return null;
  const tail = !loading && count > 0 && next.shown;
  return (
    <ul {...rest} role="list" className={cx("pui-list", plain && "pui-list-plain", className)} aria-label={label} aria-busy={loading || (tail && next.waiting) || undefined}>
      {loading && SKELETONS.map((row) => skeleton(row))}
      {isEmpty ? <li className="pui-list-empty">{empty}</li> : rows}
      {tail &&
        (next.failure ? (
          <li className="pui-list-item pui-list-more pui-list-more-error">
            <MoreError error={next.failure.error} onRetry={next.retry} />
          </li>
        ) : more === "scroll" ? (
          skeleton(-1, next.target, true)
        ) : (
          <li className="pui-list-item pui-list-more">
            <MoreButton next={next} />
          </li>
        ))}
    </ul>
  );
}
