import { useCallback } from "react";
import { Button } from "./Button.js";
import { Spinner } from "./Spinner.js";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";
import { MoreError, useMore, type MoreMode } from "./internal/more.js";
import { useOwnRef } from "./internal/refs.js";

export interface LoadMoreProps extends Base<HTMLDivElement> {
  /** Попросить следующую часть, обычно `setLimit(limit + 20)`. Пока новые записи не пришли, второй раз не просит. Сетку перед ним рисует экран: пока `useQuery` с новым `limit` отдаёт `undefined`, держите в ней прежнюю часть (`const [shown, setShown] = useState(page); if (page && page !== shown) setShown(page)`), иначе экран станет короче и прокрутка уедет вверх. Отказ промиса показывает строку с ошибкой и кнопкой «Повторить» */
  onLoadMore: () => unknown;
  /** Есть ли записи после показанных. Без этого ничего не рисуется */
  hasMore: boolean;
  /** Как открыть продолжение: `scroll` грузит само, когда конец показался при прокрутке, и показывает кружок, пока грузит; `button` ставит кнопку «Показать ещё», когда ниже на экране есть блоки или кнопки. @default "scroll" */
  more?: MoreMode;
}

/** Продолжение для того, что не `List` и не `Table`: сетка карточек, свой блок. Ставьте сразу после него. Свойства те же, что у `List` и `Table`: `hasMore`, `onLoadMore` и `more`. */
export function LoadMore({ onLoadMore, hasMore, more = "scroll", className, style, id, ref }: LoadMoreProps) {
  const next = useMore({ hasMore, onLoadMore, more });
  const [, attach] = useOwnRef(ref);
  const { target } = next;
  // Одна и та же функция между отрисовками: иначе React снимал бы и ставил ссылку каждый раз, и конец терялся
  const place = useCallback(
    (node: HTMLDivElement | null) => {
      attach(node);
      target(node);
    },
    [attach, target]
  );
  if (!next.shown) return null;
  if (next.failure)
    return (
      <div ref={place} id={id} style={style} className={cx("pui-load-more", className)}>
        <MoreError error={next.failure.error} onRetry={next.retry} />
      </div>
    );
  return (
    <div ref={place} id={id} style={style} className={cx("pui-load-more", className)} aria-busy={(more === "scroll" && next.waiting) || undefined}>
      {more === "scroll" ? (
        next.waiting && <Spinner />
      ) : (
        <Button busy={next.waiting} onClick={next.load}>
          Показать ещё
        </Button>
      )}
    </div>
  );
}
