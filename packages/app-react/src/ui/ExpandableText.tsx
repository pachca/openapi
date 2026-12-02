import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { Base } from "./internal/base.js";
import { runReported } from "./internal/busy.js";
import { cx } from "./internal/cx.js";

export interface ExpandableTextProps extends Base<HTMLDivElement> {
  /** Длинный текст или `Markdown` */
  children: ReactNode;
  /** Сколько строк видно до «Подробнее». @default 4 */
  lines?: number;
  /** Своё действие вместо раскрытия на месте: открыть `Sheet` с полным текстом. Может вернуть промис, отказ покажет уведомление */
  onMore?: () => unknown;
}

const ACTIVE = "a[href], button, input, select, textarea, summary, [tabindex]";

/** Длинный текст, обрезанный до нескольких строк, с кнопкой «Подробнее». Без лишней строки, когда текст короткий. */
export function ExpandableText({ children, lines = 4, onMore, className, style, id, ref }: ExpandableTextProps) {
  const body = useRef<HTMLDivElement>(null);
  const bodyId = useId();
  const [long, setLong] = useState(false);
  const [open, setOpen] = useState(false);
  const clipped = long && !(open && !onMore);
  const count = Math.max(1, Math.round(lines));

  // Длиннее ли текст `lines` строк: высота содержимого против высоты строки самого блока
  const measure = () => {
    const el = body.current;
    if (!el) return;
    const css = getComputedStyle(el);
    const line = parseFloat(css.lineHeight) || (parseFloat(css.fontSize) || 16) * 1.25;
    setLong(el.scrollHeight > count * line + 1);
  };
  useLayoutEffect(measure);
  useEffect(() => {
    const el = body.current;
    if (!el) return;
    const size = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(() => measure());
    size?.observe(el);
    const content = typeof MutationObserver === "undefined" ? undefined : new MutationObserver(() => measure());
    content?.observe(el, { childList: true, subtree: true, characterData: true });
    return () => {
      size?.disconnect();
      content?.disconnect();
    };
  }, [count]); // eslint-disable-line react-hooks/exhaustive-deps

  // Ссылки и кнопки под обрезом не достаются клавиатурой
  useLayoutEffect(() => {
    const el = body.current;
    if (!el) return;
    const hidden: Element[] = [];
    if (clipped) {
      const edge = el.getBoundingClientRect().top + el.clientHeight;
      for (const item of el.querySelectorAll(ACTIVE)) {
        if (item.closest("[inert]") || item.getBoundingClientRect().top < edge - 1) continue;
        item.setAttribute("inert", "");
        hidden.push(item);
      }
    }
    return () => hidden.forEach((item) => item.removeAttribute("inert"));
  });

  return (
    <div ref={ref} id={id} style={style} className={cx("pui-expand", className)}>
      <div ref={body} id={bodyId} className="pui-expand-body" style={{ "--pui-lines": count } as CSSProperties} data-clipped={clipped || undefined}>
        {children}
      </div>
      {long && (
        <button
          type="button"
          className="pui-expand-toggle"
          {...(onMore ? {} : { "aria-expanded": open, "aria-controls": bodyId })}
          onClick={() => (onMore ? runReported(onMore) : setOpen(!open))}
        >
          {open && !onMore ? "Свернуть" : "Подробнее"}
        </button>
      )}
    </div>
  );
}
