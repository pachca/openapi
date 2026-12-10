import type { ReactElement, ReactNode } from "react";
import { PreviewCard } from "@base-ui/react/preview-card";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";
import { popupPadding } from "./internal/hostControls.js";

export interface HoverCardProps extends Base<HTMLDivElement> {
  /** Что наводят: ссылка, значок, слово. Это должен быть элемент, который можно сфокусировать с клавиатуры: `<a href>` или `Button` */
  trigger: ReactElement;
  /** Содержимое карточки: описание, превью, несколько фактов */
  children: ReactNode;
  /** Ширина карточки в пикселях. @default 282 */
  width?: number;
  /** По какому краю триггера. @default "center" */
  align?: "start" | "center" | "end";
}

/** Карточка с пояснением, которая появляется при наведении или фокусе: что скрывается за ссылкой или значком. Открывается без нажатия и ничего не просит, поэтому кнопок и полей в ней не ставьте. На телефоне наведения нет и карточка не открывается: важное из неё покажите и на самом экране. Для карточки сотрудника берите `PersonCard`. */
export function HoverCard({ trigger, children, width = 282, align = "center", className, style, id, ref }: HoverCardProps) {
  return (
    <PreviewCard.Root>
      <PreviewCard.Trigger render={trigger} />
      <PreviewCard.Portal className="pui-portal">
        <PreviewCard.Positioner className="pui-positioner" positionMethod="fixed" side="top" sideOffset={8} collisionPadding={popupPadding()} align={align}>
          <PreviewCard.Popup ref={ref} id={id} className={cx("pui-popup pui-popover pui-hovercard", className)} style={{ width, ...style }}>
            {children}
          </PreviewCard.Popup>
        </PreviewCard.Positioner>
      </PreviewCard.Portal>
    </PreviewCard.Root>
  );
}
