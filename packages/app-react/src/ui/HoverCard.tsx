import type { ReactElement, ReactNode } from "react";
import { PreviewCard } from "@base-ui/react/preview-card";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";
import { popupPadding } from "./internal/hostControls.js";

export interface HoverCardProps extends Base<HTMLDivElement> {
  /** Что наводят: ссылка, значок, слово. Это должен быть элемент, который можно сфокусировать с клавиатуры: `<a href>` или `Button` */
  trigger: ReactElement;
  /** Содержимое: несколько слов или строк, светлый текст на тёмном по центру. Приглушённый хвост пишите в `Text tone="muted"` */
  children: ReactNode;
  /** Ширина в пикселях. Без неё карточка по содержимому, не шире 240, как подсказка с прочитавшими в Пачке */
  width?: number;
  /** По какому краю триггера. @default "center" */
  align?: "start" | "center" | "end";
}

/** Тёмная карточка с пояснением при наведении или фокусе, как превью реакции в Пачке. Держится, пока указатель над ней, и вмещает несколько строк. Открывается без нажатия и ничего не просит: кнопок и полей в ней не ставьте. На телефоне наведения нет, важное покажите и на экране. Карточку сотрудника рисует `PersonCard`. */
export function HoverCard({ trigger, children, width, align = "center", className, style, id, ref }: HoverCardProps) {
  return (
    <PreviewCard.Root>
      {/* Задержки как у превью реакции веба (ThreadButtonAndReactions.tsx: delay 300, closeDelay 100) */}
      <PreviewCard.Trigger render={trigger} delay={300} closeDelay={100} />
      <PreviewCard.Portal className="pui-portal">
        <PreviewCard.Positioner className="pui-positioner" positionMethod="fixed" side="top" sideOffset={4} collisionPadding={popupPadding()} align={align}>
          <PreviewCard.Popup ref={ref} id={id} className={cx("pui-hovercard", className)} style={width === undefined ? style : { width, maxWidth: "var(--available-width)", ...style }}>
            {children}
            <PreviewCard.Arrow className="pui-hovercard-arrow">
              <svg width="10" height="5" viewBox="0 0 10 5" aria-hidden="true">
                <path d="M0 0L5 5L10 0Z" />
              </svg>
            </PreviewCard.Arrow>
          </PreviewCard.Popup>
        </PreviewCard.Positioner>
      </PreviewCard.Portal>
    </PreviewCard.Root>
  );
}
