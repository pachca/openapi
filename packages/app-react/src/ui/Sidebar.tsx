import { useEffect, useId, useRef, useState, type ReactElement, type ReactNode } from "react";
import { Button } from "./Button.js";
import { Icon } from "./Icon.js";
import { IconButton } from "./IconButton.js";
import type { IconName } from "./icons.js";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";
import { withRender } from "./internal/slot.js";
import { useTip } from "./internal/tip.js";

export interface SidebarItem {
  /** Чем пункт отличается от других. С `value` и `onChange` это то, что выбирают */
  id: string;
  /** Название пункта */
  label: string;
  /** Значок слева. Нужен каждому пункту, если боковое меню сворачивают в значки */
  icon?: IconName;
  /** Число справа: сколько новых, сколько ждёт. Больше 99 показывается как «99+», как в вебе. Строка для своей записи. В свёрнутом меню число остаётся в углу значка */
  count?: number | string;
  /** Ссылка роутера: `<Link to="/settings" />`. Текущий пункт роутер отмечает сам через `aria-current="page"`. Без неё пункт кнопка и работает через `value` и `onChange` */
  render?: ReactElement;
  /** Виден, но не нажимается */
  disabled?: boolean;
}

export interface SidebarGroup {
  /** Подпись группы над пунктами */
  title?: string;
  /** Пункты группы по порядку */
  items: readonly SidebarItem[];
}

export interface SidebarProps extends Base<HTMLDivElement> {
  /** Имя навигации для экранного диктора. @default "Разделы" */
  label?: string;
  /** Пункты по порядку: сразу или группами с подписью */
  items: readonly (SidebarItem | SidebarGroup)[];
  /** Выбранный пункт, когда пункты кнопки, а не ссылки */
  value?: string;
  /** Выбрали пункт. Значение, а не событие. Промис не нужен: выбор мгновенный */
  onChange?: (id: string) => unknown;
  /** Над пунктами: название пространства, `Person`, поиск */
  header?: ReactNode;
  /** Под пунктами: учётная запись, подсказка, `Button` */
  footer?: ReactNode;
  /** Меню свёрнуто в значки. Работает вместе с `onCollapsedChange`, и тогда у каждого пункта должен быть значок */
  collapsed?: boolean;
  /** Нажали «Свернуть» или «Развернуть». Пока свойства нет, кнопки нет */
  onCollapsedChange?: (collapsed: boolean) => unknown;
  /** Содержимое справа от меню: экран выбранного раздела. В узком месте меню становится кнопкой с названием раздела над ним */
  children?: ReactNode;
}

const isGroup = (entry: SidebarItem | SidebarGroup): entry is SidebarGroup => "items" in entry;

/** Пункты без группы, идущие подряд, ложатся в одну группу без подписи: строки вплотную, как в навигации веба, а отступ только между группами */
function groupsOf(items: readonly (SidebarItem | SidebarGroup)[]): SidebarGroup[] {
  const groups: { title?: string; items: SidebarItem[]; plain?: true }[] = [];
  for (const entry of items) {
    const last = groups.at(-1);
    if (isGroup(entry)) groups.push({ title: entry.title, items: [...entry.items] });
    else if (last?.plain) last.items.push(entry);
    else groups.push({ items: [entry], plain: true });
  }
  return groups;
}

/** Число на пункте: больше 99 это «99+», как `Badge maxValue={99}` в навигации веба */
const countText = (count: number | string) => (typeof count === "number" && count > 99 ? "99+" : count);

/** Боковое меню разделов рядом с содержимым: настройки, администрирование, справочники с разделами. Вкладки `NavTabs` годятся для двух-пяти разделов, меню для длинного списка с группами. В узком месте, например в сайдбаре Пачки или на телефоне, меню прячется под кнопку с названием текущего раздела. */
export function Sidebar({ label = "Разделы", items, value, onChange, header, footer, collapsed = false, onCollapsedChange, children, className, style, id, ref }: SidebarProps) {
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState<string>();
  const nav = useRef<HTMLElement>(null);
  const listId = useId();
  const collapsible = onCollapsedChange !== undefined;
  const shut = collapsible && collapsed;

  // Название текущего раздела на кнопке узкого меню: пункт выбранный через `value` или тот, что роутер отметил сам.
  // Наблюдатель один на всё время: он видит и смену отметки, и новые пункты, и новое название пункта
  useEffect(() => {
    const element = nav.current;
    if (!element) return;
    const read = () => setCurrent(element.querySelector('[aria-current="page"]')?.getAttribute("data-label") ?? undefined);
    read();
    const watch = new MutationObserver(read);
    watch.observe(element, { attributes: true, attributeFilter: ["aria-current", "data-label"], childList: true, subtree: true });
    return () => watch.disconnect();
  }, []);

  return (
    <div ref={ref} id={id} className={cx("pui-sidebar-frame", className)} style={style}>
      <div className="pui-sidebar-layout" data-collapsed={shut || undefined}>
        <nav ref={nav} className="pui-sidebar" aria-label={label} data-open={open || undefined}>
          <Button
            variant="secondary"
            className="pui-sidebar-toggle"
            aria-expanded={open}
            aria-controls={listId}
            onClick={() => setOpen(!open)}
          >
            <span className="pui-sidebar-toggle-text">{current ?? label}</span>
            <Icon name={open ? "chevron-up" : "chevron-down"} size={16} />
          </Button>
          <div id={listId} className="pui-sidebar-panel" onClickCapture={(event) => (event.target as Element).closest(".pui-sidebar-item") && setOpen(false)}>
            {header && <div className="pui-sidebar-header">{header}</div>}
            <div className="pui-sidebar-groups">
              {groupsOf(items).map((group, index) => (
                <div key={index} className="pui-sidebar-group" role={group.title ? "group" : undefined} aria-label={group.title}>
                  {group.title && <div className="pui-sidebar-title">{group.title}</div>}
                  {group.items.map((item) => (
                    <Entry key={item.id} item={item} active={value === item.id} shut={shut} onPick={() => onChange?.(item.id)} />
                  ))}
                </div>
              ))}
            </div>
            {footer && <div className="pui-sidebar-footer">{footer}</div>}
            {collapsible && (
              <IconButton
                icon={shut ? "panel-left-open" : "panel-left-close"}
                label={shut ? "Развернуть меню" : "Свернуть меню"}
                className="pui-sidebar-collapse"
                onClick={() => onCollapsedChange(!shut)}
              />
            )}
          </div>
        </nav>
        <div className="pui-sidebar-content">{children}</div>
      </div>
    </div>
  );
}

function Entry({ item, active, shut, onPick }: { item: SidebarItem; active: boolean; shut: boolean; onPick: () => unknown }) {
  const [tip, hint] = useTip(shut ? item.label : null, false);
  const body = (
    <>
      {item.icon && <Icon name={item.icon} size={20} />}
      <span className="pui-sidebar-label">{item.label}</span>
      {item.count !== undefined && <span className="pui-sidebar-count">{countText(item.count)}</span>}
    </>
  );
  const props = {
    className: "pui-sidebar-item",
    children: body,
    "data-label": item.label,
    // В свёрнутом меню подпись спрятана: имя пункта для диктора вместе с числом, как его видно в углу значка
    "aria-label": shut ? (item.count === undefined ? item.label : `${item.label}, ${countText(item.count)}`) : undefined,
    onPointerOver: tip.onPointerOver,
    onPointerOut: tip.onPointerOut,
    onPointerDown: tip.onPointerDown,
    onFocus: tip.onFocus,
    onBlur: tip.onBlur,
  };
  return (
    <>
      {item.render && !item.disabled ? (
        withRender(item.render, props as never)
      ) : (
        <button type="button" {...props} aria-current={active ? "page" : undefined} disabled={item.disabled} onClick={() => void onPick()} />
      )}
      {hint}
    </>
  );
}
