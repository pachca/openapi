import { useState, type ReactNode } from "react";
import { Icon } from "./Icon.js";
import type { IconName } from "./icons.js";
import type { Base } from "./internal/base.js";
import { runReported } from "./internal/busy.js";
import { cx } from "./internal/cx.js";
import { useDetails } from "./internal/details.js";
import { useOwnRef } from "./internal/refs.js";

export interface AccordionItem {
  /** Чем разделы отличаются */
  id: string;
  /** Заголовок раздела */
  title: ReactNode;
  /** Справа в заголовке: число, состояние */
  meta?: ReactNode;
  /** Значок перед заголовком */
  icon?: IconName;
  /** Содержимое раздела */
  children: ReactNode;
  /** Виден, но не открывается */
  disabled?: boolean;
}

export interface AccordionProps extends Base<HTMLDivElement> {
  /** Разделы */
  items: readonly AccordionItem[];
  /** Открытые разделы, если ими управляет приложение */
  open?: readonly string[];
  /** Сотрудник открыл или закрыл раздел */
  onOpenChange?: (open: string[]) => unknown;
  /** Какие открыты сначала, если приложение не управляет. @default [] */
  defaultOpen?: readonly string[];
  /** Открыт только один: открытие другого закрывает прежний. @default false */
  single?: boolean;
}

const NONE: readonly string[] = [];

/** Разделы, которые открываются по нажатию на заголовок: группы настроек, разрешений, вопросы. */
export function Accordion({ items, open, onOpenChange, defaultOpen = NONE, single = false, className, style, id, ref }: AccordionProps) {
  const [own, setOwn] = useState<readonly string[]>(() => (single ? defaultOpen.slice(0, 1) : defaultOpen));
  const current = open ?? own;
  const [root, attach] = useOwnRef(ref);
  const details = useDetails(root, (index) => current.includes(items[index]?.id ?? ""));

  const set = (itemId: string, next: boolean) => {
    const rest = current.filter((one) => one !== itemId);
    const changed = next ? (single ? [itemId] : [...rest, itemId]) : rest;
    if (open === undefined) setOwn(changed);
    runReported(() => onOpenChange?.(changed));
  };

  if (items.length === 0) return null;
  return (
    <div ref={attach} id={id} className={cx("pui-accordion", className)} style={style}>
      {items.map((item) => {
        const isOpen = current.includes(item.id);
        return (
          <details
            key={item.id}
            className="pui-accordion-item"
            open={isOpen}
            data-disabled={item.disabled || undefined}
            onToggle={(event) => details.sync(event, isOpen, (next) => !item.disabled && set(item.id, next))}
          >
            <summary
              className="pui-accordion-summary"
              aria-disabled={item.disabled || undefined}
              onClickCapture={(event) => details.press(event, () => !item.disabled && set(item.id, !isOpen))}
            >
              <Icon name="chevron-right" size={16} className="pui-accordion-chevron pui-chevron-closed" />
              <Icon name="chevron-down" className="pui-accordion-chevron pui-chevron-open" />
              {item.icon && <Icon name={item.icon} className="pui-accordion-icon" />}
              <span className="pui-accordion-text">
                <span className="pui-accordion-title">{item.title}</span>
                {item.meta !== undefined && item.meta !== null && item.meta !== false && <span className="pui-accordion-meta">{item.meta}</span>}
              </span>
            </summary>
            <div className="pui-accordion-panel">{item.children}</div>
          </details>
        );
      })}
    </div>
  );
}
