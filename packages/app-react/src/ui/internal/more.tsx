import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button } from "../Button.js";
import { ownText, retryHelps } from "../errorText.js";
import { isPromise, useBusy } from "./busy.js";

/** Как открыть продолжение: само при прокрутке или строкой «Показать ещё» */
export type MoreMode = "scroll" | "button";

interface MoreOptions {
  hasMore?: boolean;
  onLoadMore?: (() => unknown) | undefined;
  more?: MoreMode | undefined;
  /** Сколько строк показано (List, Table). Без него, как у отдельного LoadMore, новые строки узнаются по сдвигу конца */
  count?: number | undefined;
}

export interface More {
  /** Продолжение есть и его можно попросить */
  shown: boolean;
  /** Попросили, новых строк ещё нет */
  waiting: boolean;
  /** Отказ последней просьбы: строка с ошибкой вместо продолжения */
  failure: { error: unknown } | null;
  /** Элемент в конце, за которым следит прокрутка */
  target: (node: HTMLElement | null) => void;
  load: () => void;
  retry: () => void;
}

/**
 * Продолжение длинного списка, как в вебе Пачки (employees.tsx, threads.tsx: InViewTrigger за 250 px до конца, threshold 0.01).
 * `scroll` просит само, когда конец показался, `button` только по нажатию. Пока новые строки не пришли, просьба не повторяется:
 * обработчик без промиса (`setLimit`) ждёт, пока изменится число строк или пропадёт `hasMore`, промис ждёт сам себя.
 * Отказ остаётся строкой с «Повторить», без уведомления. Ответ без новых строк больше не просит, пока конец не уйдёт из вида и не вернётся.
 */
export function useMore({ hasMore, onLoadMore, more = "scroll", count }: MoreOptions): More {
  const shown = Boolean(hasMore) && onLoadMore !== undefined;
  const [node, setNode] = useState<HTMLElement | null>(null);
  const [failure, setFailure] = useState<{ error: unknown } | null>(null);
  const [askedAt, setAskedAt] = useState<number | null>(null);
  const [busy, run] = useBusy((error) => {
    console.error(error);
    setFailure({ error });
    setAskedAt(null);
  });
  // Отдельный LoadMore не знает числа строк: конец сдвинулся, значит строки добавились
  const [end, setEnd] = useState(0);
  useEffect(() => {
    if (count !== undefined || !node) return;
    const next = positionOf(node);
    if (next !== end) setEnd(next);
  });
  const key = count ?? end;
  const waiting = shown && (busy || askedAt === key);

  // Продолжения не стало (кончился список, сменился отбор): прежняя просьба и отказ к новому списку не относятся
  const [was, setWas] = useState(shown);
  if (was !== shown) {
    setWas(shown);
    if (!shown) {
      setAskedAt(null);
      setFailure(null);
    }
  }

  const start = () => {
    if (!onLoadMore) return;
    setAskedAt(key);
    void run(() => {
      const result = onLoadMore();
      // Промис завершился: строки уже пришли, ждать смены числа не нужно
      return isPromise(result) ? Promise.resolve(result).then(() => setAskedAt(null)) : result;
    });
  };
  const load = () => {
    if (!waiting && !failure) start();
  };
  const retry = () => {
    setFailure(null);
    start();
  };

  const latest = useRef(load);
  useEffect(() => {
    latest.current = load;
  });
  // Кто уже просил при этом числе строк: ответ без новых строк не зацикливает
  const tried = useRef<number | null>(null);
  useEffect(() => {
    if (!shown || more !== "scroll" || waiting || failure || !node || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) {
          tried.current = null;
          return;
        }
        if (tried.current === key) return;
        tried.current = key;
        latest.current();
      },
      // Прокрутка, в которой лежит конец: экран, таблица со своей высотой, окно. В чужом фрейме rootMargin без своего root не действует
      { root: scrollerOf(node), rootMargin: "250px 0px", threshold: 0.01 }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [shown, more, key, waiting, failure, node]);

  return { shown, waiting, failure, target: setNode, load, retry };
}

/**
 * Строка отказа: свой текст отказа или общая фраза, «Повторить», если повтор может помочь. Она выше заготовки и в узком месте
 * переносится: если начало видно, а конец ушёл за край прокрутки, строка доезжает в вид целиком, чтобы «Повторить» не прятался.
 */
export function MoreError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element || typeof element.scrollIntoView !== "function") return;
    const scroller = scrollerOf(element);
    const bottom = scroller ? scroller.getBoundingClientRect().bottom : window.innerHeight;
    const { top, bottom: end } = element.getBoundingClientRect();
    if (top < bottom && end > bottom) element.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, []);
  return (
    <div ref={ref} className="pui-more-error" role="alert">
      <span>{ownText(error) ?? "Не удалось загрузить список"}</span>
      {retryHelps(error) && <Button onClick={onRetry}>Повторить</Button>}
    </div>
  );
}

/** Ближайший предок, который прокручивается по высоте. Нет такого: `null`, следит окно */
export function scrollerOf(element: Element): Element | null {
  for (let parent = element.parentElement; parent; parent = parent.parentElement) {
    const { overflowY } = getComputedStyle(parent);
    if ((overflowY === "auto" || overflowY === "scroll" || overflowY === "overlay") && parent.scrollHeight > parent.clientHeight + 1) return parent;
  }
  return null;
}

function positionOf(element: Element): number {
  const scroller = scrollerOf(element) ?? document.scrollingElement;
  return Math.round(element.getBoundingClientRect().top + (scroller?.scrollTop ?? 0));
}
