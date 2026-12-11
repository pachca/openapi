import { useState, type ReactNode } from "react";
import { Icon } from "./Icon.js";
import type { Base } from "./internal/base.js";
import { runReported } from "./internal/busy.js";
import { cx } from "./internal/cx.js";
import { useDetails } from "./internal/details.js";
import { useOwnRef } from "./internal/refs.js";

export interface CollapsibleProps extends Base<HTMLDetailsElement> {
  /** Заголовок: «Дополнительные настройки» */
  title: ReactNode;
  /** Что открывается */
  children: ReactNode;
  /** Число или пояснение после заголовка */
  meta?: ReactNode;
  /** Открыто ли, если этим управляет приложение */
  open?: boolean;
  /** Сотрудник открыл или закрыл */
  onOpenChange?: (open: boolean) => unknown;
  /** Открыто сначала, если приложение не управляет. @default false */
  defaultOpen?: boolean;
}

/** Скрытая часть экрана или формы под заголовком со стрелкой: редкие настройки, подробности. */
export function Collapsible({ title, children, meta, open, onOpenChange, defaultOpen = false, className, style, id, ref }: CollapsibleProps) {
  const [own, setOwn] = useState(defaultOpen);
  const isOpen = open ?? own;
  const [root, attach] = useOwnRef(ref);
  const details = useDetails(root, () => isOpen);

  const set = (next: boolean) => {
    if (open === undefined) setOwn(next);
    runReported(() => onOpenChange?.(next));
  };

  return (
    <details ref={attach} id={id} className={cx("pui-collapsible", className)} style={style} open={isOpen} onToggle={(event) => details.sync(event, isOpen, set)}>
      <summary className="pui-collapsible-summary" onClickCapture={(event) => details.press(event, () => set(!isOpen))}>
        <Icon name="chevron-right" size={16} className="pui-collapsible-chevron pui-chevron-closed" />
        <Icon name="chevron-down" className="pui-collapsible-chevron pui-chevron-open" />
        <span className="pui-collapsible-title">{title}</span>
        {meta !== undefined && meta !== null && meta !== false && <span className="pui-collapsible-meta">{meta}</span>}
      </summary>
      <div className="pui-collapsible-panel">{children}</div>
    </details>
  );
}
