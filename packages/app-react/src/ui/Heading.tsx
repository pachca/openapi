import type { ReactNode } from "react";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";

export interface HeadingProps extends Base<HTMLDivElement> {
  /** Текст заголовка без точки в конце */
  children: ReactNode;
  /** 1 для экрана одной записи, 2 для части экрана, 3 для группы внутри части. @default 2 */
  level?: 1 | 2 | 3;
  /** Кнопки справа от заголовка */
  actions?: ReactNode;
}

/** Заголовок части экрана. Название приложения не нужно: его рисует Пачка. */
export function Heading({ children, level = 2, actions, className, id, ...rest }: HeadingProps) {
  const Tag = `h${level}` as const;
  return (
    <div {...rest} className={cx("pui-heading", `pui-heading-${level}`, className)}>
      <Tag id={id} className="pui-heading-text">
        {children}
      </Tag>
      {actions && <div className="pui-heading-actions">{actions}</div>}
    </div>
  );
}
