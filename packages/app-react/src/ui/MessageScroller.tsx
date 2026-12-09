import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "./Button.js";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";

export interface MessageScrollerProps extends Base<HTMLDivElement> {
  /** Имя ленты для экранного диктора: «Переписка с ассистентом» */
  label: string;
  /** `Message`, `Marker`, `Trace` по порядку, новые внизу */
  children: ReactNode;
  /** Высота ленты в пикселях: дальше она прокручивается. @default 420 */
  height?: number;
  /** Сотрудник долистал до самого верха: подгрузите более ранние. Вернули промис: пока он идёт, повторно не вызывается */
  onReachTop?: () => unknown;
}

const NEAR = 48;

/** Лента сообщений с прокруткой: новое внизу, пока сотрудник читает внизу, лента едет за ним, а если он ушёл вверх, остаётся на месте и появляется кнопка «К последним». Диктор читает новые сообщения сам. */
export function MessageScroller({ label, children, height = 420, onReachTop, className, style, id, ref }: MessageScrollerProps) {
  const box = useRef<HTMLDivElement>(null);
  const stuck = useRef(true);
  const loading = useRef(false);
  const [away, setAway] = useState(false);

  useEffect(() => {
    const element = box.current;
    if (element && stuck.current) element.scrollTop = element.scrollHeight;
  });

  const onScroll = () => {
    const element = box.current;
    if (!element) return;
    const near = element.scrollHeight - element.scrollTop - element.clientHeight <= NEAR;
    stuck.current = near;
    setAway(!near);
    if (element.scrollTop <= 0 && onReachTop && !loading.current) {
      loading.current = true;
      const before = element.scrollHeight;
      Promise.resolve(onReachTop())
        .then(() => requestAnimationFrame(() => void (element.scrollTop = element.scrollHeight - before)))
        .catch(() => undefined)
        .finally(() => void (loading.current = false));
    }
  };

  return (
    <div ref={ref} id={id} className={cx("pui-scroller", className)} style={style}>
      <div ref={box} className="pui-scroller-box" role="log" aria-label={label} aria-live="polite" tabIndex={0} style={{ height }} onScroll={onScroll}>
        {children}
      </div>
      {away && (
        <Button
          size="sm"
          variant="secondary"
          icon="arrow-down"
          className="pui-scroller-down"
          onClick={() => {
            stuck.current = true;
            box.current?.scrollTo({ top: box.current.scrollHeight, behavior: "smooth" });
          }}
        >
          К последним
        </Button>
      )}
    </div>
  );
}
