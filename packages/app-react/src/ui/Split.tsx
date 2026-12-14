import { useEffect, useRef, type ReactNode } from "react";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";
import { scrollerOf } from "./internal/more.js";

export interface SplitProps extends Base<HTMLDivElement> {
  /** Главная колонка: карточки формы или опроса друг под другом */
  children?: ReactNode;
  /** Боковая колонка справа: сводка, участники, предпросмотр. При прокрутке остаётся на виду, пока рядом идёт главная колонка */
  aside: ReactNode;
  /** Под обеими колонками во всю их ширину: широкая таблица или графики */
  footer?: ReactNode;
  /** Что делать с боковой колонкой в узком окне и на телефоне: `below` ставит её под главную, `above` над ней (сводка: срок, автор, сколько ответили), `hidden` прячет (предпросмотр, без которого экран работает). @default "below" */
  narrow?: "below" | "above" | "hidden";
}

/**
 * Две колонки экрана, в котором работают (длинная форма с предпросмотром, опрос с участниками): главная и боковая справа. Подробности записи показывает панель `Sheet`, а не две колонки. Ставьте в `<Page>` во всю ширину (без `width="narrow"`): вместе
 * колонки не шире 1140 пикселей и стоят по центру. В окне уже 860 пикселей колонка одна.
 */
export function Split({ children, aside, footer, narrow = "below", className, ...rest }: SplitProps) {
  const stick = useRef<HTMLDivElement>(null);
  // Боковая колонка выше окна прилипает нижним краем: иначе её низ не увидеть, пока не кончится главная.
  // Высоту окна прокрутки и свою колонка отдаёт в CSS, там из них считается top
  useEffect(() => {
    const pin = stick.current;
    if (!pin || typeof ResizeObserver === "undefined") return;
    const measure = () => {
      pin.style.setProperty("--pui-split-room", `${scrollerOf(pin)?.clientHeight ?? window.innerHeight}px`);
      pin.style.setProperty("--pui-split-height", `${pin.offsetHeight}px`);
    };
    const resize = new ResizeObserver(measure);
    resize.observe(pin);
    const split = pin.closest(".pui-split");
    if (split) resize.observe(split);
    window.addEventListener("resize", measure);
    measure();
    return () => {
      resize.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);
  return (
    <div {...rest} className={cx("pui-split", className)}>
      <div className="pui-split-main">{children}</div>
      <aside className={cx("pui-split-aside", narrow === "hidden" && "pui-split-aside-hidden", narrow === "above" && "pui-split-aside-above")}>
        <div ref={stick} className="pui-split-stick">
          {aside}
        </div>
      </aside>
      {footer && <div className="pui-split-below">{footer}</div>}
    </div>
  );
}
