import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button } from "../Button.js";
import { ownText, retryHelps } from "../errorText.js";
import { Spinner } from "../Spinner.js";
import { isPromise, useBusy } from "./busy.js";
import { logError } from "./logError.js";

/** Как открыть продолжение: само при прокрутке или строкой «Показать ещё» */
export type MoreMode = "scroll" | "button";

interface MoreOptions {
  hasMore?: boolean;
  onLoadMore?: (() => unknown) | undefined;
  more?: MoreMode | undefined;
  /** Сколько строк показано (List, Table). Без него, как у отдельного LoadMore, новые строки узнаются по блокам перед ним */
  count?: number | undefined;
  /** Строк сейчас нет, потому что они грузятся: List и Table получили `undefined` */
  loading?: boolean | undefined;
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
  /**
   * Попросили продолжение, и строки на время стали `undefined`, как у `useQuery`, пока грузится ответ с новым `limit`.
   * Список и таблица на это время показывают прежние строки и заготовку последней, прокрутка остаётся на месте
   */
  held: boolean;
}

/** Просьба о продолжении: только что попросили, на время просьбы строк не стало (держим прежние) или ничего не просили */
type Ask = "asked" | "held" | null;

/**
 * Продолжение длинного списка: `scroll` просит его само чуть раньше, чем покажется конец, `button` только по нажатию.
 * Пока новые строки не пришли, просьба не повторяется: обработчик без промиса (`setLimit`) ждёт ответа `useQuery`, смены числа
 * строк или пропажи `hasMore`, обработчик с промисом ждёт промис. Отказ остаётся строкой с «Повторить», без уведомления. Ответ
 * без новых строк больше не просит, пока конец не уйдёт из вида и не вернётся.
 * @internal
 */
export function useMore({ hasMore, onLoadMore, more = "scroll", count, loading = false }: MoreOptions): More {
  const [node, setNode] = useState<HTMLElement | null>(null);
  const [failure, setFailure] = useState<{ error: unknown } | null>(null);
  const [askedAt, setAskedAt] = useState<number | null>(null);
  const [busy, run] = useBusy((error) => {
    logError(error);
    setFailure({ error });
    setAskedAt(null);
  });
  // Попросили, и в следующей отрисовке строк нет: это `useQuery` с новым `limit`, держим прежние до ответа. Строки есть: обработчик
  // добавил их сам или ещё добавит, ждём смены их числа. Ответ после `undefined` пришёл: ждать больше нечего, даже если новых нет
  const [ask, setAsk] = useState<Ask>(null);
  if (ask === "asked") setAsk(loading ? "held" : null);
  if (ask === "held" && !loading) {
    setAsk(null);
    setAskedAt(null);
  }
  const held = ask !== null && loading;
  const shown = (Boolean(hasMore) || held) && onLoadMore !== undefined;
  // Отдельный LoadMore не знает числа строк: строки добавились, если изменились блоки перед ним (карточки в той же строке сетки
  // конец не сдвигают) или сдвинулся он сам
  const [version, setVersion] = useState(0);
  const position = useRef<number | null>(null);
  useEffect(() => {
    if (count !== undefined || !node) return;
    const next = positionOf(node);
    if (position.current !== null && next !== position.current) setVersion((n) => n + 1);
    position.current = next;
  });
  useEffect(() => {
    const parent = node?.parentElement;
    if (count !== undefined || !node || !parent || typeof MutationObserver === "undefined") return;
    const observer = new MutationObserver((records) => {
      if (records.some((record) => !node.contains(record.target))) setVersion((n) => n + 1);
    });
    observer.observe(parent, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [count, node]);
  const key = held && askedAt !== null ? askedAt : (count ?? version);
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
    setAsk("asked");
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
  // Строк стало другое число или продолжения не стало (сменился отбор): прежняя просьба не считается. Иначе отбор на 20 строк
  // и обратно оставил бы список на тех же 15, при которых уже просили
  useEffect(() => {
    if (!shown || tried.current !== key) tried.current = null;
  }, [shown, key]);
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

  return { shown, waiting, failure, target: setNode, load, retry, held };
}

/**
 * Строка «Показать ещё» у List и Table. Пока грузится, подпись остаётся, а справа кружок: высота строки не меняется, и блоки
 * ниже не прыгают
 * @internal
 */
export function MoreButton({ next }: { next: More }) {
  return (
    <button type="button" className="pui-more-button" onClick={next.load} disabled={next.waiting} aria-busy={next.waiting || undefined}>
      <span className="pui-more-label">Показать ещё</span>
      {next.waiting && <Spinner size={16} className="pui-more-spinner" />}
    </button>
  );
}

/**
 * Строка отказа: свой текст отказа или общая фраза и «Повторить», если повтор может помочь. Если начало строки видно, а конец
 * ушёл за край прокрутки, строка доезжает в вид целиком, чтобы «Повторить» не прятался.
 * @internal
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

/** Ближайший предок, который прокручивается по высоте. Нет такого: `null`, следит окно @internal */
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
