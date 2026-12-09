import type { ReactNode } from "react";
import { ContextMenu as BaseContextMenu } from "@base-ui/react/context-menu";
import { MenuList, tidy, type MenuItem } from "./Menu.js";
import type { Base } from "./internal/base.js";
import { useBusy } from "./internal/busy.js";
import { cx } from "./internal/cx.js";

export interface ContextMenuProps extends Base<HTMLDivElement> {
  /** Область, по которой нажимают правой кнопкой: строка списка, карточка, плитка */
  children: ReactNode;
  /** Пункты: те же, что у `Menu`: действия, черта, удаление */
  items: readonly MenuItem[];
}

/** Меню действий по правой кнопке мыши над областью (на телефоне по долгому нажатию). Только дополнение: те же действия повторите кнопкой или `Menu` в самой области, потому что про правую кнопку мало кто знает, а на части телефонов долгого нажатия нет. */
export function ContextMenu({ children, items, className, style, id, ref }: ContextMenuProps) {
  const [busy, run] = useBusy();
  const shown = tidy(items);
  return (
    <BaseContextMenu.Root>
      <BaseContextMenu.Trigger className="pui-context-area" aria-busy={busy || undefined}>
        {children}
      </BaseContextMenu.Trigger>
      <BaseContextMenu.Portal className="pui-portal">
        <BaseContextMenu.Positioner className="pui-positioner" positionMethod="fixed" collisionPadding={8}>
          <BaseContextMenu.Popup ref={ref} id={id} className={cx("pui-popup pui-menu", className)} style={style}>
            <MenuList items={shown} onSelect={(item) => item.onSelect && void run(() => item.onSelect!())} />
          </BaseContextMenu.Popup>
        </BaseContextMenu.Positioner>
      </BaseContextMenu.Portal>
    </BaseContextMenu.Root>
  );
}
