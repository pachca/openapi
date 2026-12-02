import { useRef, type ReactNode } from "react";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";
import { useIndicator } from "./internal/indicator.js";

export interface NavTabsProps extends Base {
  /** Разделы: `NavTab` по порядку */
  children: ReactNode;
  /** Имя навигации для экранного диктора. @default "Разделы" */
  label?: string;
}

/** Разделы приложения вкладками: у каждого свой адрес. Место им в `tabs` у `Page`. */
export function NavTabs({ children, label = "Разделы", className, style, id, ref }: NavTabsProps) {
  const list = useRef<HTMLDivElement>(null);
  const bar = useIndicator(list);
  return (
    <nav ref={ref} id={id} className={cx("pui-tabs", className)} style={style} aria-label={label}>
      <div ref={list} className="pui-tabs-list">
        {children}
        <span ref={bar} className="pui-tabs-bar" aria-hidden="true" hidden />
      </div>
    </nav>
  );
}
