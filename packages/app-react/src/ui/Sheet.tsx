import { useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from "react";
import { Dialog as BaseDialog } from "@base-ui/react/dialog";
import { Heading } from "./Heading.js";
import { IconButton } from "./IconButton.js";
import { confirm } from "./confirm.js";
import type { Base } from "./internal/base.js";
import { runReported } from "./internal/busy.js";
import { cx } from "./internal/cx.js";
import { DialogScope } from "./internal/dialogContext.js";
import { returnTarget } from "./internal/layers.js";
import { useOverlay } from "./internal/overlay.js";
import { PlaceContext } from "./internal/place.js";
import { warnOnce } from "./internal/warn.js";

export interface SheetProps extends Base<HTMLDivElement> {
  /** Заголовок: что это за запись, одно-два слова: «Заявка», «Отпуск», «Бронь». Само название записи в `heading` */
  title: ReactNode;
  /** Короткая строка под заголовком: номер или дата. Во весь экран длинная переносится на вторую строку */
  description?: ReactNode;
  /** Закрыть: Esc, значок «Скрыть панель» слева от заголовка (во весь экран на его месте стрелка «Назад»; его нет, когда есть `onBack`) или нажатие мимо панели (на телефоне панель с формой касанием мимо не закрывается). Уберите панель из разметки */
  onClose: () => unknown;
  /** Крупный текст вверху панели, то, ради чего её открыли: название записи («Монитор 27 дюймов»), имя сотрудника, а у записи без названия (заметка, вопрос) сам её текст. Переводы строк сохраняются. Во время правки уберите: там форма */
  heading?: ReactNode;
  /** Подпись серым под `heading`: «5 дней», «Открытая беседа, 18 участников». Можно несколько `Tag` массивом: они встают в строку */
  headingDescription?: ReactNode;
  /** Картинка над `heading`: `<Avatar name src />` сотрудника или чата, он здесь сам 112 пикселей, квадратная с `shape="square"`. С ней верх панели встаёт по центру */
  media?: ReactNode;
  /** Кнопки записи под `heading`: одна главная (чат записи или «Редактировать»), у решения две («Согласовать», «Отклонить»), остальное рядом в `Menu`. Удаление записи последний пункт этого меню с `danger` */
  actions?: ReactNode;
  /** Содержимое под `heading` и `actions`: описание `Text`, поля `Facts`, списки. Длинное прокручивается внутри панели */
  children?: ReactNode;
  /** Слева от заголовка: `Avatar` или `EmojiIcon` размера 36 */
  start?: ReactNode;
  /** Кнопки-значки справа в шапке: одно редкое действие `IconButton`, несколько в `Menu`. Главные кнопки записи стоят под её названием, в `actions` */
  headerActions?: ReactNode;
  /** Строка внизу панели, как `footer` у `Card`: ссылка, здесь она сама во всю ширину. Удаление записи не здесь, а последним пунктом `Menu` с `danger`. Кнопок записи и формы здесь нет: внизу справа они стоят только у окна `Dialog` */
  footer?: ReactNode;
  /** Вернуться на шаг назад внутри панели: из правки к записи, из записи к карточке сотрудника. Стрелка «Назад» слева в шапке на месте значка «Скрыть панель». Форма `Form` в такой панели после отправки возвращает сюда же, а не закрывает панель */
  onBack?: () => unknown;
  /** В панели есть набранное, которое жалко потерять: `unsaved={editing && form.changed}`. Стрелка «Назад», Esc и нажатие мимо сначала спрашивают, не сохранять ли изменения. Отправка формы не спрашивает. @default false */
  unsaved?: boolean;
  /** Ширина: `md` 400, `lg` 560, `xl` 720. В окне уже 720 пикселей панель во всю ширину. @default "md" */
  size?: "md" | "lg" | "xl";
}

/** Панель справа поверх экрана с подробностями записи: по нажатию на карточку доски, строку таблицы или событие календаря. Открыта, пока отрисована. Когда приложение открыто в сайдбаре или в мобильном приложении Пачки, панель занимает всю ширину.
 *
 * Запись правят в той же панели: `onBack` возвращает к записи, `unsaved` не даёт потерять набранное.
 *
 * ```tsx
 * <Sheet title="Заявка" description="№ 142" heading="Монитор 27 дюймов" actions={<Button variant="primary" icon="check">Согласовать</Button>} onClose={close}>
 *   <Text>Нужен к понедельнику: на старом мигает половина экрана.</Text>
 *   <Facts items={[{ label: "Срок", icon: "calendar", value: "10 декабря" }]} />
 * </Sheet>
 * ```
 */
export function Sheet({ title, description, onClose, heading, headingDescription, media, actions, children, start, headerActions, footer, onBack, unsaved = false, size = "md", className, style, id, ref }: SheetProps) {
  const { opener, layer, handle, setPopup, setBackdrop, onOpenChange } = useOverlay(() => leave(onClose), ref, "slide");
  // Вкладки панели стоят сразу под блоком названия (аватар, название, кнопки) или первыми: сведения выше вкладок их отталкивают вниз
  useEffect(() => {
    // Панель появляется в портале после отрисовки: смотрим на следующем кадре
    const timer = setTimeout(() => {
      const tabs = layer.popup?.querySelector(".pui-sheet-body > .pui-tabs");
      const before = tabs?.previousElementSibling;
      if (before && !before.classList.contains("pui-heading"))
        warnOnce("Sheet: вкладки стоят ниже других блоков. В панели вкладки идут сразу под названием с аватаром и кнопками или первыми, а сведения записи (`Facts`) это первая вкладка «Инфо»");
    }, 0);
    return () => clearTimeout(timer);
  });
  // Форму отправили: набранное сохранено, спрашивать не о чем
  const sent = useRef(false);
  const leave = (go: () => unknown): unknown => {
    if (!unsaved || sent.current) return go();
    return confirm({ title: "Несохранённые изменения", text: "Изменения пропадут.", confirm: "Не сохранять", danger: true }).then((yes) => (yes ? go() : undefined));
  };
  const back = useRef(onBack);
  useLayoutEffect(() => {
    back.current = onBack;
  });
  // Форма в панели держит кнопку под полями слева: места для кнопок внизу, как у окна, панель ей не даёт.
  // После отправки она закрывает панель, а с `onBack` возвращает на шаг назад. Если приложение уже вернулось само, `onBack` нет и делать нечего
  const inner = onBack !== undefined;
  const scope = useMemo(
    () => ({
      close: () => {
        if (inner) return runReported(() => back.current?.());
        sent.current = true;
        handle.close();
        sent.current = false;
      },
      footer: null,
      flow: true,
    }),
    [handle, inner]
  );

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
              {/* Не крестик, а значок «Скрыть панель» слева от заголовка: правый угол у шапки занят кнопкой Пачки. Со стрелкой «Назад» только она */}
              {onBack ? (
                <IconButton icon="chevron-left" label="Назад" className="pui-sheet-back" onClick={() => leave(onBack)} />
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
            <div className="pui-sheet-body">
              <PlaceContext value="sheet">
                {(heading || media || actions) && (
                  <Heading below media={media} description={headingDescription} actions={actions}>
                    {heading}
                  </Heading>
                )}
                {children}
              </PlaceContext>
            </div>
            <div className="pui-sheet-footer">{footer && <PlaceContext value="footer">{footer}</PlaceContext>}</div>
          </DialogScope>
        </BaseDialog.Popup>
      </BaseDialog.Portal>
    </BaseDialog.Root>
  );
}
