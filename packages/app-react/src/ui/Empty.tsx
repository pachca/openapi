import type { ReactNode } from "react";
import { Icon } from "./Icon.js";
import type { IconName } from "./icons.js";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";

export interface EmptyProps extends Base<HTMLDivElement> {
  /** Чего нет: «Заявок пока нет» */
  title: ReactNode;
  /** Что сделать, чтобы появилось, или почему пусто */
  description?: ReactNode;
  /** Значок над заголовком */
  icon?: IconName;
  /** `Button` с первым шагом, можно несколько */
  actions?: ReactNode;
}

/** Пустое состояние списка или экрана: что здесь будет и с чего начать. */
export function Empty({ title, description, icon, actions, className, style, id, ref }: EmptyProps) {
  return (
    <div ref={ref} id={id} style={style} className={cx("pui-empty", className)}>
      {icon && (
        <span className="pui-empty-icon">
          <Icon name={icon} size={18} />
        </span>
      )}
      <div className="pui-empty-text">
        <p className="pui-empty-title">{title}</p>
        {description && <div className="pui-empty-description">{description}</div>}
      </div>
      {actions && <div className="pui-empty-actions">{actions}</div>}
    </div>
  );
}
