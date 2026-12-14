import { useMemo, type ReactNode } from "react";
import { Dialog as BaseDialog } from "@base-ui/react/dialog";
import { IconButton } from "./IconButton.js";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";
import { DialogScope } from "./internal/dialogContext.js";
import { returnTarget } from "./internal/layers.js";
import { useOverlay } from "./internal/overlay.js";

export interface SheetProps extends Base<HTMLDivElement> {
  /** Заголовок: что это за запись, одно-два слова: «Заявка», «Отпуск», «Бронь». В `children` первым идёт название записи без подписи `<Heading>`, описание, если есть, под ним, потом `Facts`: в шапке одна строка, длинное в неё не помещается */
  title: ReactNode;
  /** Короткая строка под заголовком: номер или дата. Во весь экран длинная переносится на вторую строку */
  description?: ReactNode;
  /** Закрыть: Esc, значок «Скрыть панель» слева от заголовка (во весь экран на его месте стрелка «Назад»; его нет, когда есть `onBack`) или нажатие мимо панели (на телефоне панель с формой касанием мимо не закрывается). Уберите панель из разметки */
  onClose: () => unknown;
  /** Содержимое. Длинное прокручивается внутри панели */
  children?: ReactNode;
  /** Слева от заголовка: `Avatar` или `EmojiIcon` размера 36 */
  start?: ReactNode;
  /** Кнопки-значки справа в шапке: одно редкое действие `IconButton`, несколько в `Menu` со значком `ellipsis`. Главные кнопки записи стоят под её названием: `<Heading below actions>` */
  headerActions?: ReactNode;
  /** Строка внизу панели, как `footer` у `Card`: ссылка или удаление, `<Button variant="ghost" icon="trash" danger>` во всю ширину. Кнопок записи и формы здесь нет: внизу справа они стоят только у окна `Dialog` */
  footer?: ReactNode;
  /** Стрелка «Назад» слева в шапке на месте значка «Скрыть панель» */
  onBack?: () => unknown;
  /** Ширина: `md` 400, `lg` 560, `xl` 720. В окне уже 720 пикселей панель во всю ширину. @default "md" */
  size?: "md" | "lg" | "xl";
}

/** Панель справа поверх экрана с подробностями записи: по нажатию на карточку доски, строку таблицы или событие календаря. Открыта, пока отрисована. Когда приложение открыто в сайдбаре или в мобильном приложении Пачки, панель занимает всю ширину. */
export function Sheet({ title, description, onClose, children, start, headerActions, footer, onBack, size = "md", className, style, id, ref }: SheetProps) {
  const { opener, layer, handle, setPopup, setBackdrop, onOpenChange } = useOverlay(onClose, ref, "slide");
  // Форма в панели держит кнопку под полями слева: места для кнопок внизу, как у окна, панель ей не даёт
  const scope = useMemo(() => ({ close: handle.close, footer: null, flow: true }), [handle]);

  return (
    <BaseDialog.Root open onOpenChange={onOpenChange}>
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
          <DialogScope handle={scope}>
            <div className="pui-sheet-header">
              {/* Не крестик: крестик в углу у Пачки, он закрывает всё приложение. Со стрелкой «Назад» только она */}
              {onBack ? (
                <IconButton icon="chevron-left" label="Назад" className="pui-sheet-back" onClick={() => onBack()} />
              ) : (
                <>
                  <IconButton icon="panel-right-close" label="Скрыть панель" className="pui-sheet-hide" onClick={handle.close} />
                  {/* Во весь экран панели справа уже нет: её закрывает стрелка «Назад». Какая из двух кнопок видна, решают стили */}
                  <IconButton icon="chevron-left" label="Назад" className="pui-sheet-return" onClick={handle.close} />
                </>
              )}
              {start && <span className="pui-sheet-start">{start}</span>}
              <div className="pui-sheet-heading">
                <BaseDialog.Title className="pui-sheet-title">{title}</BaseDialog.Title>
                {description && <BaseDialog.Description className="pui-sheet-description">{description}</BaseDialog.Description>}
              </div>
              <div className="pui-sheet-actions">
                {headerActions}
              </div>
            </div>
            <div className="pui-sheet-body">{children}</div>
            <div className="pui-sheet-footer">{footer}</div>
          </DialogScope>
        </BaseDialog.Popup>
      </BaseDialog.Portal>
    </BaseDialog.Root>
  );
}
