import { useRef, type ReactElement, type ReactNode } from "react";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";
import { useIndicator } from "./internal/indicator.js";
import { withRender } from "./internal/slot.js";

export interface NavTabsItem {
  /** Название раздела */
  label: ReactNode;
  /** Ссылка роутера: `render: <Link to="/requests" />`. Текущий раздел роутер отмечает сам через `aria-current="page"` */
  render: ReactElement;
  /** Число рядом с названием. Строка для «50+» */
  count?: number | string;
}

export interface NavTabsProps extends Base {
  /** Разделы по порядку: `{ label, render, count }`. `false`, `null` и `undefined` пропускаются, так раздел показывают по условию: `me.isAdmin && { … }` */
  items: readonly (NavTabsItem | false | null | undefined)[];
  /** Имя навигации для экранного диктора. @default "Разделы" */
  ariaLabel?: string;
}

/** Разделы приложения вкладками: у каждого свой адрес. Место им в `tabs` у `Page`. */
export function NavTabs({ items, ariaLabel: label = "Разделы", className, style, id, ref }: NavTabsProps) {
  const list = useRef<HTMLDivElement>(null);
  const bar = useIndicator(list);
  return (
    <nav ref={ref} id={id} className={cx("pui-tabs", className)} style={style} aria-label={label}>
      <div ref={list} className="pui-tabs-list">
        {items.map((item, index) => item && <NavTab key={index} {...item} />)}
        <span ref={bar} className="pui-tabs-bar" aria-hidden="true" hidden />
      </div>
    </nav>
  );
}

function NavTab({ render, label, count }: NavTabsItem) {
  const own = {
    className: "pui-tab",
    children: (
      <>
        {label}
        {count !== undefined && <span className="pui-tab-count">{count}</span>}
      </>
    ),
  };
  return withRender(render, own as never);
}
