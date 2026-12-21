import type { ReactNode } from "react";
import { Icon } from "./Icon.js";
import type { IconName } from "./icons.js";
import { IconButton } from "./IconButton.js";
import type { Base, Tone } from "./internal/base.js";
import { cx } from "./internal/cx.js";
import { PlaceContext } from "./internal/place.js";

export interface BannerProps extends Base<HTMLDivElement> {
  /** Текст, с `title` он вторая строка */
  children?: ReactNode;
  /** `blue` пояснение, `yellow` предупреждение, `red` ошибка, `green` получилось, `purple` новое или особое, `gray` просто заметка. @default "blue" */
  tone?: Tone;
  /** Первая строка, главное */
  title?: ReactNode;
  /** Значок слева вместо значка тона, цветом текста, как у события календаря. `false` убирает его: итог или подпись, которая ни о чём не предупреждает */
  icon?: IconName | false;
  /** Кнопки справа, в узком окне под текстом. `Button` здесь сама маленькая */
  actions?: ReactNode;
  /** Показать крестик. Может вернуть промис */
  onClose?: () => unknown;
}

const ICONS = { blue: "info", gray: "info", yellow: "triangle-alert", red: "circle-alert", green: "circle-check", purple: "sparkles" } as const;

/** Сообщение внутри страницы, карточки или окна. О результате действия сообщает `toast`. */
export function Banner({ children, tone = "blue", title, icon, actions, onClose, className, style, id, ref }: BannerProps) {
  return (
    <div ref={ref} id={id} style={style} className={cx("pui-banner", `pui-banner-${tone}`, `pui-sched-${tone}`, onClose && "pui-banner-closable", className)} role={tone === "red" ? "alert" : "status"}>
      <div className="pui-banner-body">
        {icon !== false && <Icon name={icon ?? ICONS[tone]} size={16} className="pui-banner-icon" />}
        <div className="pui-banner-text">
          {title && <p className="pui-banner-title">{title}</p>}
          {children && <div className={title ? undefined : "pui-banner-title"}>{children}</div>}
        </div>
      </div>
      {actions && <div className="pui-banner-actions"><PlaceContext value="banner">{actions}</PlaceContext></div>}
      {onClose && <IconButton icon="x" label="Закрыть" size={24} className="pui-banner-close" onClick={() => onClose()} />}
    </div>
  );
}
