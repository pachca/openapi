import { Children, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";
import { usePlace } from "./internal/place.js";
import { MoreButton, MoreError, useMore, type MoreMode } from "./internal/more.js";
import { useBusy } from "./internal/busy.js";
import { checkResult } from "./internal/result.js";
import { Icon } from "./Icon.js";
import { ReorderContext } from "./internal/reorder.js";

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
  /** Без карточки и черт: строки скруглёнными плашками, как пункты меню. В панели `Sheet` так участники и найденное под вкладками или записи под заголовком части. В окне `Dialog` строки плашками и без него, а `plain={false}` рисует там список в рамке с чертами между строками: этапы, типы, правила в окне настроек. @default true прямо в `Sheet`, иначе false */
  plain?: boolean;
  /**
   * Переставить строки: слева у каждой ручка, её тянут мышью или пальцем, на клавиатуре стрелками вверх и вниз. Строка
   * едет за указателем, при отпускании приходит `onReorder(from, to)`: места с нуля. Верните промис мутации: пока он идёт,
   * строки стоят на новых местах, при отказе вернутся
   */
  onReorder?: (from: number, to: number) => unknown;
  /** Добавить строку: последней строкой списка «+ Добавить», как «Добавить вариант» в `ListInput`. Откройте форму новой записи */
  onAdd?: () => unknown;
  /** Подпись строки добавления: «Добавить этап». @default "Добавить" */
  addLabel?: string;
}

const SKELETONS = [0, 1, 2];

const skeleton = (key: number, ref?: (node: HTMLElement | null) => void, more?: boolean) => (
  <li key={key} ref={ref} className={cx("pui-list-item pui-list-skeleton", more && "pui-list-more")} aria-hidden="true">
    <span className="pui-skeleton-line" />
    <span className="pui-skeleton-line" />
  </li>
);

/** Список записей одной карточкой. Внутри `Card` строки ложатся без своей карточки. Длинный показывает частями: `hasMore` и `onLoadMore`. */
export function List({ children, empty, ariaLabel: label, hasMore, onLoadMore, more = "scroll", plain: askedPlain, onReorder, onAdd, addLabel = "Добавить", className, ...rest }: ListProps) {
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
  const shownRows = useReorder(rows, onReorder);
  const [adding, run] = useBusy();
  if (isEmpty && !empty) return null;
  const tail = !loading && count > 0 && next.shown;
  return (
    <ul {...rest} role="list" className={cx("pui-list", plain && "pui-list-plain", askedPlain === false && "pui-list-framed", className)} aria-label={label} aria-busy={loading || (tail && next.waiting) || undefined}>
      {loading && SKELETONS.map((row) => skeleton(row))}
      {isEmpty ? <li className="pui-list-empty">{empty}</li> : shownRows}
      {onAdd && !loading && (
        <li className="pui-list-add">
          <button type="button" className="pui-options-add" onClick={() => void run(onAdd)} disabled={adding}>
            <Icon name="plus" size={16} />
            {addLabel}
          </button>
        </li>
      )}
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

/** Строки в порядке перетаскивания: пока тянут и пока идёт `onReorder`, порядок свой, новые данные его сбрасывают. */
function useReorder(rows: ReactNode, onReorder: ListProps["onReorder"]): ReactNode {
  const [order, setOrder] = useState<number[]>();
  const [dragged, setDragged] = useState<number>();
  const [busy, run] = useBusy();
  const list = useRef<HTMLElement | null>(null);
  const items = Children.toArray(rows);
  const now = order && order.length === items.length ? order : items.map((_, i) => i);
  // Свежий порядок для слушателей окна: они живут, пока тянут, и не видят новых отрисовок
  const latest = useRef(now);
  latest.current = now;
  // Пришли новые строки: их порядок и есть правда
  useEffect(() => setOrder(undefined), [rows]);

  // Строки отказ возвращает на места данных
  const commit = (from: number, to: number) =>
    void run(async () => {
      try {
        checkResult(await onReorder!(from, to));
      } catch (error) {
        setOrder(undefined);
        throw error;
      }
    });
  const commitRef = useRef(commit);
  commitRef.current = commit;

  // Пока тянут, движение и отпускание слушает окно: ручка переезжает вместе со строкой и теряет захват указателя
  useEffect(() => {
    if (dragged === undefined) return;
    const move = (event: PointerEvent) => {
      if (!list.current) return;
      const bottoms = [...list.current.querySelectorAll(":scope > .pui-list-item")].map((row) => row.getBoundingClientRect().bottom);
      const found = bottoms.findIndex((bottom) => event.clientY < bottom);
      const target = found === -1 ? latest.current.length - 1 : found;
      if (latest.current[target] === dragged) return;
      const next = latest.current.filter((i) => i !== dragged);
      next.splice(target, 0, dragged);
      setOrder(next);
    };
    const up = () => {
      setDragged(undefined);
      const at = latest.current.indexOf(dragged);
      if (at === dragged) return setOrder(undefined);
      commitRef.current(dragged, at);
    };
    const cancel = () => {
      setDragged(undefined);
      setOrder(undefined);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
    };
  }, [dragged]);

  if (!onReorder || rows === undefined) return rows;
  return now.map((original, index) => (
    <ReorderContext
      key={(items[original] as { key?: string | null })?.key ?? original}
      value={{
        index,
        count: now.length,
        dragged: dragged === original,
        disabled: busy,
        grip: {
          onPointerDown: (event) => {
            if (busy || event.button !== 0) return;
            event.preventDefault();
            list.current = event.currentTarget.closest(".pui-list");
            setOrder(now);
            setDragged(original);
          },
          onKeyDown: (event) => {
            if ((event.key !== "ArrowUp" && event.key !== "ArrowDown") || busy) return;
            event.preventDefault();
            const target = index + (event.key === "ArrowUp" ? -1 : 1);
            if (target < 0 || target >= now.length) return;
            const next = now.filter((i) => i !== original);
            next.splice(target, 0, original);
            setOrder(next);
            const grip = event.currentTarget;
            commit(index, target);
            requestAnimationFrame(() => grip.isConnected && grip.focus());
          },
        },
      }}
    >
      {items[original]}
    </ReorderContext>
  ));
}
