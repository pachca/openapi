import { useEffect, useImperativeHandle, useRef, useState } from "react";
import { Button } from "./Button.js";
import type { Base } from "./internal/base.js";
import { useBusy } from "./internal/busy.js";
import { cx } from "./internal/cx.js";

export interface LoadMoreProps extends Base<HTMLDivElement> {
  /** Загрузить следующую часть. Вызывается сам, когда список долистали до конца, и по кнопке */
  onLoad: () => unknown;
  /** Есть ли ещё. Без этого ничего не рисуется */
  hasMore: boolean;
}

/** Конец списка, в котором показана не вся выборка: подгружает следующую часть при прокрутке, рядом кнопка «Показать ещё». */
export function LoadMore({ onLoad, hasMore, className, style, id, ref }: LoadMoreProps) {
  const [busy, run] = useBusy();
  const place = useRef<HTMLDivElement>(null);
  useImperativeHandle(ref, () => place.current as HTMLDivElement, [hasMore]);
  const load = useRef(() => {});
  const tried = useRef(false);
  // Где конец списка: сдвинулся, значит строки добавились и можно грузить дальше. Не сдвинулся, значит ждём нажатия
  const [end, setEnd] = useState(0);
  useEffect(() => {
    load.current = () => void run(onLoad);
    const next = positionOf(place.current);
    if (next === end) return;
    tried.current = false;
    setEnd(next);
  });
  useEffect(() => {
    const target = place.current;
    if (!hasMore || busy || !target || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (tried.current || !entries.some((entry) => entry.isIntersecting)) return;
        tried.current = true;
        load.current();
      },
      { root: scrollerOf(target), rootMargin: "250px 0px" }
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [hasMore, busy, end]);
  if (!hasMore) return null;
  return (
    <div ref={place} id={id} className={cx("pui-load-more", className)} style={style}>
      <Button size="sm" busy={busy} onClick={() => run(onLoad)}>
        Показать ещё
      </Button>
    </div>
  );
}

const scrollerOf = (element: Element) => element.closest(".pui-page:not(.pui-page-inside) > .pui-page-body");

function positionOf(element: Element | null): number {
  if (!element) return 0;
  const scroller = scrollerOf(element) ?? document.scrollingElement;
  return Math.round(element.getBoundingClientRect().top + (scroller?.scrollTop ?? 0));
}
