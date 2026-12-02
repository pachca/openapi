import { useCallback, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Dialog as BaseDialog } from "@base-ui/react/dialog";
import { IconButton } from "./IconButton.js";
import type { Base } from "./internal/base.js";
import { runReported } from "./internal/busy.js";
import { cx } from "./internal/cx.js";
import { DialogContext } from "./internal/dialogContext.js";
import { openLayer, ownsEvent, returnTarget, setOpener, syncLayers, type Layer } from "./internal/layers.js";
import { leaveGhost } from "./internal/ghost.js";

export interface SheetProps extends Base<HTMLDivElement> {
  /** Заголовок: название записи */
  title: ReactNode;
  /** Строка под заголовком: номер, автор, дата */
  description?: ReactNode;
  /** Закрыть: Esc, крестик или нажатие мимо панели. Уберите панель из разметки */
  onClose: () => unknown;
  /** Содержимое. Длинное прокручивается внутри панели */
  children?: ReactNode;
  /** Слева от заголовка: `Avatar` или `EmojiIcon` размера 36 */
  start?: ReactNode;
  /** Кнопки-значки в шапке перед крестиком: изменить, ещё */
  headerActions?: ReactNode;
  /** Кнопки внизу справа, последней главная */
  actions?: ReactNode;
  /** Стрелка «Назад» слева в шапке */
  onBack?: () => unknown;
  /** Ширина: `md` 400, `lg` 560, `xl` 720. В узком окне панель во всю ширину. @default "md" */
  size?: "md" | "lg" | "xl";
}

/** Панель справа поверх экрана с подробностями записи. Открыта, пока отрисована. В боковой панели Пачки занимает всю ширину. */
export function Sheet({ title, description, onClose, children, start, headerActions, actions, onBack, size = "md", className, style, id, ref }: SheetProps) {
  const [opener] = useState(() => (typeof document === "undefined" ? null : document.activeElement));
  const [footer, setFooter] = useState<HTMLElement | null>(null);
  const [layer] = useState<Layer>(() => ({ popup: null, backdrop: null }));
  const mounted = useRef(false);
  const overPopup = useRef(false);
  const latest = useRef(onClose);
  useLayoutEffect(() => {
    latest.current = onClose;
  });

  useLayoutEffect(() => openLayer(layer), [layer]);
  useLayoutEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (layer.popup) leaveGhost(layer.popup, layer.backdrop, "slide");
    };
  }, [layer]);

  // Нажатие мимо открытого в панели меню или списка закрывает их, а не панель
  useLayoutEffect(() => {
    const onPress = () => {
      const portal = layer.popup?.closest("[data-base-ui-portal]");
      overPopup.current = Boolean(portal?.querySelector(":scope [data-base-ui-portal] :is([data-open], [data-ending-style])"));
    };
    document.addEventListener("pointerdown", onPress, true);
    return () => document.removeEventListener("pointerdown", onPress, true);
  }, [layer]);

  const handle = useMemo(
    () => ({
      close: () => {
        if (mounted.current) runReported(() => latest.current());
      },
      footer,
    }),
    [footer]
  );

  // Одни и те же функции между отрисовками: иначе base-ui считает, что панель пересоздана
  const setPopup = useCallback(
    (node: HTMLDivElement | null) => {
      layer.popup = node;
      if (node) setOpener(node, opener);
      syncLayers();
      if (typeof ref === "function") ref(node);
      else if (ref) ref.current = node;
    },
    [layer, opener, ref]
  );
  const setBackdrop = useCallback(
    (node: HTMLDivElement | null) => {
      layer.backdrop = node;
      syncLayers();
    },
    [layer]
  );

  return (
    <BaseDialog.Root
      open
      onOpenChange={(open, details) => {
        if (open) return;
        if (details.reason === "escape-key" && !ownsEvent(layer, details.event)) return details.cancel();
        if (details.reason === "outside-press" && overPopup.current) return details.cancel();
        handle.close();
      }}
    >
      <BaseDialog.Portal className="pui-portal">
        <BaseDialog.Backdrop ref={setBackdrop} className="pui-dialog-backdrop" />
        <BaseDialog.Popup
          ref={setPopup}
          id={id}
          className={cx("pui-sheet", `pui-sheet-${size}`, className)}
          style={style}
          data-pui-layer=""
          // Фокус на самой панели: диктор читает заголовок, а клавиатура телефона не выезжает
          initialFocus={() => layer.popup}
          finalFocus={() => returnTarget(opener) ?? true}
        >
          <DialogContext value={handle}>
            <div className="pui-sheet-header">
              {onBack && <IconButton icon="chevron-left" label="Назад" className="pui-sheet-back" onClick={() => onBack()} />}
              {start && <span className="pui-sheet-start">{start}</span>}
              <div className="pui-sheet-heading">
                <BaseDialog.Title className="pui-sheet-title">{title}</BaseDialog.Title>
                {description && <BaseDialog.Description className="pui-sheet-description">{description}</BaseDialog.Description>}
              </div>
              <div className="pui-sheet-actions">
                {headerActions}
                <IconButton icon="x" label="Закрыть" onClick={handle.close} />
              </div>
            </div>
            <div className="pui-sheet-body">{children}</div>
            <div ref={setFooter} className="pui-sheet-footer">
              {actions}
            </div>
          </DialogContext>
        </BaseDialog.Popup>
      </BaseDialog.Portal>
    </BaseDialog.Root>
  );
}
