import type { ReactNode } from "react";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";

export interface ToolbarProps extends Base<HTMLDivElement> {
  /** Слева: `SearchInput`, `Filter`, `Select` с `hideLabel` */
  children?: ReactNode;
  /** Справа: кнопки, главная последней. В узком окне переходят на новую строку */
  actions?: ReactNode;
}

/** Строка над списком или таблицей: поиск и фильтры слева, кнопки справа. */
export function Toolbar({ children, actions, className, ...rest }: ToolbarProps) {
  if (!children && !actions) return null; // ни фильтров, ни кнопок по роли: пустая строка оставила бы отступ
  return (
    <div {...rest} className={cx("pui-toolbar", className)}>
      {children && <div className="pui-toolbar-start">{children}</div>}
      {actions && <div className="pui-toolbar-actions">{actions}</div>}
    </div>
  );
}
