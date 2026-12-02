import type { ReactNode } from "react";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";

export interface KbdProps extends Base {
  /** Одна клавиша: «⌘», «Esc», «↵». Сочетание это несколько `Kbd` подряд */
  children: ReactNode;
}

/** Клавиша в подсказке о сочетании клавиш. Сочетание только дополняет кнопку: на телефоне сочетаний клавиш нет. */
export function Kbd({ children, className, style, id, ref }: KbdProps) {
  return (
    <kbd ref={ref} id={id} className={cx("pui-kbd", className)} style={style}>
      {children}
    </kbd>
  );
}
