import type { ReactElement, ReactNode } from "react";
import type { Base } from "./internal/base.js";
import { withRender } from "./internal/slot.js";
import { cx } from "./internal/cx.js";

export interface NavTabProps extends Base<HTMLAnchorElement> {
  /** Ссылка роутера: `render={<Link to="/requests" />}`. Текущий раздел роутер отмечает сам через `aria-current="page"` */
  render: ReactElement;
  /** Название раздела */
  children: ReactNode;
  /** Число рядом с названием. Строка для «50+» */
  count?: number | string;
}

/** Раздел приложения внутри `NavTabs`. */
export function NavTab({ render, children, count, className, style, id, ref }: NavTabProps) {
  const own: Record<string, unknown> = {
    className: cx("pui-tab", className),
    style,
    children: (
      <>
        {children}
        {count !== undefined && <span className="pui-tab-count">{count}</span>}
      </>
    ),
  };
  if (id !== undefined) own.id = id;
  if (ref !== undefined) own.ref = ref;
  return withRender(render, own as never);
}
