import { isValidElement, type ReactElement, type ReactNode } from "react";
import { ContextMenu as BaseContextMenu } from "@base-ui/react/context-menu";
import { ListItem } from "./ListItem.js";
import { MenuList, tidy, type MenuItem } from "./Menu.js";
import type { Base } from "./internal/base.js";
import { useBusy } from "./internal/busy.js";
import { cx } from "./internal/cx.js";
import { popupPadding } from "./internal/hostControls.js";

export interface ContextMenuProps extends Base<HTMLDivElement> {
  /** Область, по которой нажимают правой кнопкой: строка списка, карточка, плитка */
  children: ReactNode;
  /** Пункты: те же, что у `Menu`: действия, подписи групп, черта, удаление */
  items: readonly MenuItem[];
}

/** Меню действий по правой кнопке мыши над областью (на телефоне по долгому нажатию). Только дополнение: те же действия повторите кнопкой или `Menu` в самой области, потому что про правую кнопку мало кто знает, а на части телефонов долгого нажатия нет. */
export function ContextMenu({ children, items, className, style, id, ref }: ContextMenuProps) {
  const [busy, run] = useBusy();
  const shown = tidy(items);
  // Строка списка сама принимает правую кнопку: `li` остаётся прямым потомком `ul`, и диктор считает строки списка.
  // Остальное лежит в обёртке без своего места в раскладке
  const row = isValidElement(children) && children.type === ListItem;
  return (
    <BaseContextMenu.Root>
      {row ? (
        <BaseContextMenu.Trigger render={children as ReactElement} className="pui-context-row" aria-busy={busy || undefined} />
      ) : (
        <BaseContextMenu.Trigger className="pui-context-area" aria-busy={busy || undefined}>
          {children}
        </BaseContextMenu.Trigger>
      )}
      <BaseContextMenu.Portal className="pui-portal">
        <BaseContextMenu.Positioner className="pui-positioner" positionMethod="fixed" collisionPadding={popupPadding()}>
          <BaseContextMenu.Popup ref={ref} id={id} className={cx("pui-popup pui-menu pui-context-menu", className)} style={style}>
            <MenuList items={shown} onSelect={(item) => item.onSelect && void run(() => item.onSelect!())} />
          </BaseContextMenu.Popup>
        </BaseContextMenu.Positioner>
      </BaseContextMenu.Portal>
    </BaseContextMenu.Root>
  );
}
