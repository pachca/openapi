import { useCallback, useId, useMemo, useState, type ReactElement, type ReactNode } from "react";
import { Popover as BasePopover } from "@base-ui/react/popover";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";
import { DialogContext } from "./internal/dialogContext.js";
import { popupPadding } from "./internal/hostControls.js";
import { setOpener } from "./internal/layers.js";

export interface PopoverProps extends Base<HTMLDivElement> {
  /** Кнопка, открывающая панель */
  trigger: ReactElement;
  /** Заголовок панели */
  title?: string;
  /** Содержимое. Функция получает `close`, чтобы закрыть панель самой */
  children: ReactNode | ((close: () => void) => ReactNode);
  /** Ширина в пикселях. Когда приложение открыто в сайдбаре, панель не шире его. @default 282 */
  width?: number;
  /** По какому краю кнопки встаёт панель. @default "start" */
  align?: "start" | "center" | "end";
}

/** Небольшая панель у кнопки: фильтры, настройки вида, подробности. Для списка действий есть `Menu`. */
export function Popover({ trigger, title, children, width = 282, align = "start", className, style, id, ref }: PopoverProps) {
  const [open, setOpen] = useState(false);
  const own = useId();
  const triggerId = (trigger.props as { id?: string }).id ?? own;
  const handle = useMemo(() => ({ close: () => setOpen(false), footer: null }), []);
  const setPopup = useCallback(
    (node: HTMLDivElement | null) => {
      if (node) setOpener(node, document.getElementById(triggerId));
      if (typeof ref === "function") ref(node);
      else if (ref) ref.current = node;
    },
    [ref, triggerId]
  );
  return (
    <BasePopover.Root open={open} onOpenChange={(next) => setOpen(next)}>
      <BasePopover.Trigger id={triggerId} render={trigger} />
      <BasePopover.Portal className="pui-portal">
        <BasePopover.Positioner className="pui-positioner" positionMethod="fixed" sideOffset={8} collisionPadding={popupPadding()} align={align}>
          <BasePopover.Popup
            ref={setPopup}
            id={id}
            className={cx("pui-popup pui-popover", className)}
            style={{ width, ...style }}
            data-pui-layer=""
            {...(title ? {} : { "aria-labelledby": triggerId })}
          >
            {title && <BasePopover.Title className="pui-popover-title">{title}</BasePopover.Title>}
            <DialogContext value={handle}>{typeof children === "function" ? children(handle.close) : children}</DialogContext>
          </BasePopover.Popup>
        </BasePopover.Positioner>
      </BasePopover.Portal>
    </BasePopover.Root>
  );
}
