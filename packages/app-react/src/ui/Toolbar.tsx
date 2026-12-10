import { useLayoutEffect, type ReactNode } from "react";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";
import { useOwnRef } from "./internal/refs.js";

export interface ToolbarProps extends Base<HTMLDivElement> {
  /** Слева: `SearchInput`, `Filter`, `Select` с `hideLabel` */
  children?: ReactNode;
  /** Справа: кнопки, главная последней. В узком окне переходят на новую строку */
  actions?: ReactNode;
}

/**
 * Строка над списком или таблицей: поиск и фильтры слева, кнопки справа. Первая на экране остаётся наверху, пока список
 * прокручивается, как фильтры тредов в вебе.
 */
export function Toolbar({ children, actions, className, ref, ...rest }: ToolbarProps) {
  const [own, attach] = useOwnRef(ref);
  const shown = !!children || !!actions;
  // Липкая строка сообщает экрану свою высоту: липкие заголовки ниже (шкала Timeline, меню Sidebar) прилипают под ней, а не за ней
  useLayoutEffect(() => {
    const toolbar = own.current;
    const body = toolbar?.closest<HTMLElement>(".pui-page-body");
    if (!toolbar || !body || typeof ResizeObserver === "undefined" || getComputedStyle(toolbar).position !== "sticky") return;
    const measure = () => body.style.setProperty("--pui-sticky-top", `${toolbar.offsetHeight}px`);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(toolbar);
    return () => {
      observer.disconnect();
      body.style.removeProperty("--pui-sticky-top");
    };
  }, [own, shown]);
  if (!shown) return null; // ни фильтров, ни кнопок по роли: пустая строка оставила бы отступ
  return (
    <div {...rest} ref={attach} className={cx("pui-toolbar", className)}>
      {children && <div className="pui-toolbar-start">{children}</div>}
      {actions && <div className="pui-toolbar-actions">{actions}</div>}
    </div>
  );
}
