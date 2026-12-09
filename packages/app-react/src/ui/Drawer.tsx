import type { ReactNode } from "react";
import { Dialog as BaseDialog } from "@base-ui/react/dialog";
import { IconButton } from "./IconButton.js";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";
import { DialogContext } from "./internal/dialogContext.js";
import { returnTarget } from "./internal/layers.js";
import { useOverlay } from "./internal/overlay.js";

export interface DrawerProps extends Base<HTMLDivElement> {
  /** Заголовок: что делаем или выбираем */
  title: ReactNode;
  /** Строка под заголовком */
  description?: ReactNode;
  /** Закрыть: Esc, значок «Скрыть» в шапке или нажатие мимо панели. Уберите панель из разметки */
  onClose: () => unknown;
  /** Содержимое. Длинное прокручивается внутри панели */
  children?: ReactNode;
  /** Кнопки внизу, последней главная. На широком экране справа, на телефоне во всю ширину столбиком */
  actions?: ReactNode;
}

/** Панель, которая выезжает снизу: выбор из короткого списка, быстрое действие, фильтры на телефоне. Для подробностей записи берите `Sheet`, для вопроса, который требует ответа, `Dialog`. Открыта, пока отрисована. */
export function Drawer({ title, description, onClose, children, actions, className, style, id, ref }: DrawerProps) {
  const { opener, layer, setFooter, handle, setPopup, setBackdrop, onOpenChange } = useOverlay(onClose, ref, "rise");
  return (
    <BaseDialog.Root open onOpenChange={onOpenChange}>
      <BaseDialog.Portal className="pui-portal">
        <BaseDialog.Backdrop ref={setBackdrop} className="pui-dialog-backdrop" />
        <BaseDialog.Popup
          ref={setPopup}
          id={id}
          className={cx("pui-drawer", className)}
          style={style}
          data-pui-layer=""
          initialFocus={() => layer.popup}
          finalFocus={() => returnTarget(opener) ?? true}
        >
          <DialogContext value={handle}>
            <span className="pui-drawer-grip" aria-hidden="true" />
            <div className="pui-drawer-header">
              <div className="pui-drawer-heading">
                <BaseDialog.Title className="pui-drawer-title">{title}</BaseDialog.Title>
                {description && <BaseDialog.Description className="pui-drawer-description">{description}</BaseDialog.Description>}
              </div>
              <IconButton icon="chevron-down" label="Скрыть" onClick={handle.close} />
            </div>
            <div className="pui-drawer-body">{children}</div>
            <div ref={setFooter} className="pui-drawer-footer">
              {actions}
            </div>
          </DialogContext>
        </BaseDialog.Popup>
      </BaseDialog.Portal>
    </BaseDialog.Root>
  );
}
