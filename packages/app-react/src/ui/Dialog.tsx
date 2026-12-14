import { useRef, type ReactNode } from "react";
import { Dialog as BaseDialog } from "@base-ui/react/dialog";
import { IconButton } from "./IconButton.js";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";
import { DialogScope } from "./internal/dialogContext.js";
import { returnTarget } from "./internal/layers.js";
import { useOverlay } from "./internal/overlay.js";
import { isTouch } from "./internal/touch.js";

export interface DialogProps extends Base<HTMLDivElement> {
  /** Заголовок: существительное или действие, «Новая заявка», «Изменить роль» */
  title: ReactNode;
  /** Закрыть: Esc, крестик или нажатие мимо окна (на телефоне окно с формой касанием мимо не закрывается). В узком окне на компьютере вместо крестика стрелка «Назад» слева от заголовка. Уберите окно из разметки */
  onClose: () => unknown;
  /** Содержимое. Длинное прокручивается внутри окна */
  children?: ReactNode;
  /** Кнопки внизу справа: сначала «Отменить», последней главная */
  actions?: ReactNode;
  /** Ширина: `md` 420, `lg` 520, `xl` 760. В окне уже 720 пикселей (сайдбар или мобильное приложение Пачки) окно занимает весь экран и выезжает справа. @default "md" */
  size?: "md" | "lg" | "xl";
}

const FIELD = ["input", "textarea", "select", '[role="combobox"]', '[role="checkbox"]', '[role="switch"]', '[role="radio"]', '[contenteditable="true"]', ".pui-field button[aria-haspopup]"]
  .map((one) => `${one}:not([type="hidden"], [tabindex="-1"], [aria-hidden="true"], :disabled, [data-disabled])`)
  .join(", ");
const BUTTON = "button:not(:disabled), a[href]";

/** Окно поверх экрана. Открыто, пока отрисовано: `{editing && <Dialog … />}`. Фокус в первом поле, на телефоне на самом окне, по закрытии возвращается. Окно для формы и вопроса, а карточку записи открывает `Sheet`. */
export function Dialog({ title, onClose, children, actions, size = "md", className, style, id, ref }: DialogProps) {
  const { opener, layer, footer, setFooter, handle, setPopup, setBackdrop, onOpenChange } = useOverlay(onClose, ref, "fade");
  const body = useRef<HTMLDivElement>(null);

  const firstFocus = (): HTMLElement | null => {
    const all = (selector: string, root: HTMLElement | null) => [...(root?.querySelectorAll<HTMLElement>(selector) ?? [])];
    const field = all(FIELD, body.current)[0];
    // На телефоне фокус в поле сразу поднимает клавиатуру поверх окна: фокус на самом окне, как у Sheet
    if (field) return isTouch() ? layer.popup : field;
    const buttons = [...all(BUTTON, footer), ...all(BUTTON, body.current)];
    // Главная синяя, без неё залитая красная. Кнопка с красной подписью главной не бывает
    const main = buttons.find((b) => b.matches(".pui-button-primary:not(.pui-button-danger)")) ?? buttons.find((b) => b.matches(".pui-button-primary"));
    return main ?? all(BUTTON, footer)[0] ?? layer.popup;
  };

  return (
    <BaseDialog.Root open onOpenChange={onOpenChange}>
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
          <DialogScope handle={handle}>
            <div className="pui-dialog-header">
              {/* Во весь экран рядом с кнопками Пачки «⋯ ✕» окно закрывает стрелка слева: второго крестика под крестиком Пачки нет.
                  Какая из двух кнопок видна, решают стили: окно меняет вид, когда сайдбар тянут шире */}
              <IconButton icon="chevron-left" label="Назад" className="pui-dialog-back" onClick={handle.close} />
              <BaseDialog.Title className="pui-dialog-title">{title}</BaseDialog.Title>
              <IconButton icon="x" label="Закрыть" className="pui-dialog-close" onClick={handle.close} />
            </div>
            <div ref={body} className="pui-dialog-body">
              {children}
            </div>
            <div ref={setFooter} className="pui-dialog-footer">
              {actions}
            </div>
          </DialogScope>
        </BaseDialog.Popup>
      </BaseDialog.Portal>
    </BaseDialog.Root>
  );
}
