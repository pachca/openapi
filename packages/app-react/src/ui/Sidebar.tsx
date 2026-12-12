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
  /**
   * Группу сворачивают нажатием на подпись, как папки чатов в вебе: у подписи стрелка, у свёрнутой группы справа сумма чисел её
   * пунктов. Группа, где пункт выбран через `value` или отмечен роутером, раскрывается сама. Нужна `title`
   */
  collapsible?: boolean;
  /** Раскрыта ли сворачиваемая группа, когда экран открылся. @default true */
  defaultOpen?: boolean;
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
  /** Строка над пунктами: название или логотип пространства слева, справа кнопка сворачивания. В свёрнутом меню остаётся первый элемент `header` (логотип или `Avatar`, у `Avatar` здесь мягкая тень), под ним кнопка, остальное скрыто */
  header?: ReactNode;
  /** Под пунктами: учётная запись, подсказка, `Button` */
  footer?: ReactNode;
  /** Меню свёрнуто в значки. Работает вместе с `onCollapsedChange`, и тогда у каждого пункта должен быть значок */
  collapsed?: boolean;
  /** Нажали «Свернуть» или «Развернуть». Кнопка стоит в строке над пунктами, справа от `header`. Пока свойства нет, кнопки нет */
  onCollapsedChange?: (collapsed: boolean) => unknown;
  /** Содержимое справа от меню: экран выбранного раздела. В узком месте меню становится кнопкой с названием раздела над ним */
  children?: ReactNode;
}

const isGroup = (entry: SidebarItem | SidebarGroup): entry is SidebarGroup => "items" in entry;

/** Пункты без группы, идущие подряд, ложатся в одну группу без подписи: строки вплотную, как в навигации веба, а отступ только между группами */
function groupsOf(items: readonly (SidebarItem | SidebarGroup)[]): SidebarGroup[] {
  const groups: (SidebarGroup & { items: SidebarItem[]; plain?: true })[] = [];
  for (const entry of items) {
    const last = groups.at(-1);
    if (isGroup(entry)) groups.push({ ...entry, items: [...entry.items] });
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
            {(header || collapsible) && (
              <div className="pui-sidebar-top">
                {header && <div className="pui-sidebar-header">{header}</div>}
                {collapsible && (
                  <IconButton
                    icon={shut ? "panel-left-open" : "panel-left-close"}
                    label={shut ? "Развернуть меню" : "Свернуть меню"}
                    className="pui-sidebar-collapse"
                    onClick={() => onCollapsedChange(!shut)}
                  />
                )}
              </div>
            )}
            <div className="pui-sidebar-groups">
              {groupsOf(items).map((group, index) => {
                const entries = group.items.map((item) => (
                  <Entry key={item.id} item={item} active={value === item.id} shut={shut} onPick={() => onChange?.(item.id)} />
                ));
                return group.collapsible && group.title ? (
                  <FoldingGroup key={index} title={group.title} items={group.items} defaultOpen={group.defaultOpen}>
                    {entries}
                  </FoldingGroup>
                ) : (
                  <div key={index} className="pui-sidebar-group" role={group.title ? "group" : undefined} aria-label={group.title}>
                    {group.title && <div className="pui-sidebar-title">{group.title}</div>}
                    {entries}
                  </div>
                );
              })}
            </div>
            {footer && <div className="pui-sidebar-footer">{footer}</div>}
          </div>
        </nav>
        <div className="pui-sidebar-content">{children}</div>
      </div>
    </div>
  );
}

/** Стрелка папки чатов веба (ArrowDownSmall, arrow-down.svg): залитый треугольник, у свёрнутой повёрнут влево */
function Caret() {
  return (
    <svg className="pui-sidebar-caret" width="20" height="20" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
      <path d="M10.707 12.2929C10.3165 12.6834 9.68332 12.6834 9.29279 12.2929L5.70701 8.70711C5.07704 8.07714 5.52321 7 6.41411 7H13.5857C14.4766 7 14.9228 8.07714 14.2928 8.70711L10.707 12.2929Z" />
    </svg>
  );
}

/** Группа, которую сворачивают нажатием на подпись, как папка чатов в навигации веба (ChatFolders.tsx) */
function FoldingGroup({ title, items, defaultOpen = true, children }: { title: string; items: readonly SidebarItem[]; defaultOpen?: boolean | undefined; children: ReactNode }) {
  const [open, setOpen] = useState(defaultOpen);
  const itemsId = useId();
  const list = useRef<HTMLDivElement>(null);
  // Пункт группы стал текущим (выбран через value или отмечен роутером): группа раскрывается, чтобы его было видно.
  // Свернуть группу с текущим пунктом можно: наблюдатель ждёт следующей смены отметки
  useEffect(() => {
    const element = list.current;
    if (!element) return;
    const check = () => {
      if (element.querySelector('[aria-current="page"]')) setOpen(true);
    };
    check();
    const watch = new MutationObserver(check);
    watch.observe(element, { attributes: true, attributeFilter: ["aria-current"], subtree: true });
    return () => watch.disconnect();
  }, []);
  // У свёрнутой папки веба справа сумма непрочитанного её чатов: здесь сумма чисел пунктов, строки пропускаются
  const sum = items.reduce((total, item) => total + (typeof item.count === "number" ? item.count : 0), 0);
  return (
    <div className="pui-sidebar-group" role="group" aria-label={title} data-closed={!open || undefined}>
      <button type="button" className="pui-sidebar-group-toggle" aria-expanded={open} aria-controls={itemsId} onClick={() => setOpen(!open)}>
        <Caret />
        <span className="pui-sidebar-label">{title}</span>
        {!open && sum > 0 && <span className="pui-sidebar-count">{countText(sum)}</span>}
      </button>
      <div ref={list} id={itemsId} className="pui-sidebar-group-items">
        {children}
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
