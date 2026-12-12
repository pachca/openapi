import { Popover } from "@base-ui/react/popover";
import type { KeyboardEvent, ReactNode, RefObject } from "react";
import { cx } from "./cx.js";
import { popupPadding } from "./hostControls.js";

interface FieldPopupProps {
  open: boolean;
  onClose: () => void;
  /** Рамка поля: список встаёт под ней, нажатие на неё список не закрывает */
  anchor: RefObject<HTMLElement | null>;
  popup: RefObject<HTMLDivElement | null>;
  label: string;
  id: string;
  className?: string;
  /** Что это для экранного диктора. @default "dialog" */
  role?: "dialog" | "presentation";
  onKeyDown?: (event: KeyboardEvent) => void;
  children: ReactNode;
}

/** Выпадающая часть поля ввода: курсор остаётся в поле. Esc и нажатие мимо закрывают только её, не окно вокруг. */
export function FieldPopup({ open, onClose, anchor, popup, label, id, className, role = "dialog", onKeyDown, children }: FieldPopupProps) {
  return (
    <Popover.Root
      open={open}
      onOpenChange={(next, details) => {
        if (next || (details.event.target instanceof Node && anchor.current?.contains(details.event.target))) return;
        onClose();
      }}
    >
      <Popover.Portal className="pui-portal">
        <Popover.Positioner className="pui-positioner" anchor={anchor} positionMethod="fixed" align="start" sideOffset={8} collisionPadding={popupPadding()}>
          <Popover.Popup
            ref={popup}
            id={id}
            role={role}
            aria-label={role === "dialog" ? label : undefined}
            className={cx("pui-popup", className)}
            initialFocus={false}
            finalFocus={false}
            onMouseDown={(event) => event.preventDefault()} // курсор остаётся в поле
            onKeyDown={onKeyDown}
          >
            {children}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
