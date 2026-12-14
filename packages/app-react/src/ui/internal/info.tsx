import { useCallback, useId, type ReactNode } from "react";
import { Popover as BasePopover } from "@base-ui/react/popover";
import { Icon } from "../Icon.js";
import { cx } from "./cx.js";
import { popupPadding } from "./hostControls.js";
import { setOpener } from "./layers.js";

/**
 * Значок «i» с пояснением, открывается наведением, нажатием и с клавиатуры. Строка текста выглядит подсказкой, разметка
 * (абзацы с заголовками) светлой панелью: столько на тёмной подсказке не прочесть. Место значку даёт `className`.
 */
export function Info({ label, className, children }: { label: string; className: string; children: ReactNode }) {
  const id = useId();
  const short = typeof children === "string";
  const setPopup = useCallback((node: HTMLDivElement | null) => void (node && setOpener(node, document.getElementById(id))), [id]);
  return (
    <BasePopover.Root>
      <BasePopover.Trigger id={id} openOnHover delay={150} className={cx("pui-info", !short && "pui-info-more", className)} aria-label={label ? `Пояснение «${label}»` : "Пояснение"}>
        <Icon name="info" size={14} />
      </BasePopover.Trigger>
      <BasePopover.Portal className="pui-portal">
        <BasePopover.Positioner className="pui-positioner" positionMethod="fixed" side={short ? "top" : "bottom"} sideOffset={short ? 4 : 6} collisionPadding={popupPadding()}>
          <BasePopover.Popup ref={setPopup} className={short ? "pui-info-tip" : "pui-popup pui-info-panel"} data-pui-layer="" initialFocus={false} aria-labelledby={id}>
            {children}
            {short && (
              <BasePopover.Arrow className="pui-hovercard-arrow">
                <svg width="10" height="5" viewBox="0 0 10 5" aria-hidden="true">
                  <path d="M0 0L5 5L10 0Z" />
                </svg>
              </BasePopover.Arrow>
            )}
          </BasePopover.Popup>
        </BasePopover.Positioner>
      </BasePopover.Portal>
    </BasePopover.Root>
  );
}
