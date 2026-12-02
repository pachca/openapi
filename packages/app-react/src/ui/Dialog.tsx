import { useCallback, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Dialog as BaseDialog } from "@base-ui/react/dialog";
import { IconButton } from "./IconButton.js";
import type { Base } from "./internal/base.js";
import { runReported } from "./internal/busy.js";
import { cx } from "./internal/cx.js";
import { DialogContext } from "./internal/dialogContext.js";
import { leaveGhost } from "./internal/ghost.js";
import { openLayer, ownsEvent, returnTarget, setOpener, syncLayers, type Layer } from "./internal/layers.js";

export interface DialogProps extends Base<HTMLDivElement> {
  /** Заголовок: существительное или действие, «Новая заявка», «Изменить роль» */
  title: ReactNode;
  /** Закрыть: Esc, крестик или нажатие мимо окна. Уберите окно из разметки */
  onClose: () => unknown;
  /** Содержимое. Длинное прокручивается внутри окна */
  children?: ReactNode;
  /** Кнопки внизу справа: сначала «Отменить», последней главная */
  actions?: ReactNode;
  /** Ширина: `md` 420, `lg` 520, `xl` 760. В узкой панели и на телефоне окно занимает всю ширину с отступами. @default "md" */
  size?: "md" | "lg" | "xl";
}

const FIELD = ["input", "textarea", "select", '[role="combobox"]', '[role="checkbox"]', '[role="switch"]', '[role="radio"]', '[contenteditable="true"]', ".pui-field button[aria-haspopup]"]
  .map((one) => `${one}:not([type="hidden"], [tabindex="-1"], [aria-hidden="true"], :disabled, [data-disabled])`)
  .join(", ");
const BUTTON = "button:not(:disabled), a[href]";

/** Окно поверх экрана. Открыто, пока отрисовано: `{editing && <Dialog … />}`. Фокус в первом поле, по закрытии возвращается. */
export function Dialog({ title, onClose, children, actions, size = "md", className, style, id, ref }: DialogProps) {
  const [opener] = useState(() => (typeof document === "undefined" ? null : document.activeElement));
  const [footer, setFooter] = useState<HTMLElement | null>(null);
  const [layer] = useState<Layer>(() => ({ popup: null, backdrop: null }));
  const body = useRef<HTMLDivElement>(null);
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
      if (layer.popup) leaveGhost(layer.popup, layer.backdrop);
    };
  }, [layer]);

  // Нажатие мимо открытого в окне меню или списка закрывает их, а не окно с набранным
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

  const firstFocus = (): HTMLElement | null => {
    const all = (selector: string, root: HTMLElement | null) => [...(root?.querySelectorAll<HTMLElement>(selector) ?? [])];
    const field = all(FIELD, body.current)[0];
    if (field) return field;
    const buttons = [...all(BUTTON, footer), ...all(BUTTON, body.current)];
    const main = buttons.find((b) => b.matches(".pui-button-primary")) ?? buttons.find((b) => b.matches(".pui-button-danger"));
    return main ?? all(BUTTON, footer)[0] ?? layer.popup;
  };

  // Одни и те же функции между отрисовками: иначе base-ui считает, что окно пересоздано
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
          className={cx("pui-dialog", `pui-dialog-${size}`, className)}
          style={style}
          data-pui-layer=""
          onKeyDown={(event) => {
            // Enter, которым открыли окно, ещё держат: его повтор не должен нажать кнопку, получившую фокус
            if (event.key === "Enter" && event.repeat && !(event.target instanceof HTMLTextAreaElement)) event.preventDefault();
          }}
          initialFocus={firstFocus}
          finalFocus={() => returnTarget(opener) ?? true}
        >
          <DialogContext value={handle}>
            <div className="pui-dialog-header">
              <BaseDialog.Title className="pui-dialog-title">{title}</BaseDialog.Title>
              <IconButton icon="x" label="Закрыть" onClick={handle.close} />
            </div>
            <div ref={body} className="pui-dialog-body">
              {children}
            </div>
            <div ref={setFooter} className="pui-dialog-footer">
              {actions}
            </div>
          </DialogContext>
        </BaseDialog.Popup>
      </BaseDialog.Portal>
    </BaseDialog.Root>
  );
}
