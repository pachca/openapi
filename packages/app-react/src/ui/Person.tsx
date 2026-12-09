import type { ReactNode } from "react";
import { Avatar } from "./Avatar.js";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";

export interface PersonProps extends Base<HTMLSpanElement> {
  /** Имя сотрудника */
  name: string;
  /** Адрес картинки */
  src?: string | null;
  /** Вторая строка: должность, никнейм, отдел */
  description?: ReactNode;
  /** `Badge` после имени: «Гость», «Бот» */
  badge?: ReactNode;
  /** Сторона аватара в пикселях. @default 20, с `description` 36 */
  size?: 20 | 28 | 36 | 48;
}

/** Сотрудник одной строкой: аватар и имя. Годится в ячейку таблицы, в карточку и в текст. */
export function Person({ name, src, description, badge, size, className, style, id, ref }: PersonProps) {
  return (
    <span ref={ref} id={id} style={style} className={cx("pui-person", Boolean(description) && "pui-person-two", className)}>
      <Avatar name={name} src={src} size={size ?? (description ? 36 : 20)} decorative />
      <span className="pui-person-text">
        <span className="pui-person-line">
          <span className="pui-person-name" title={name}>
            {name}
          </span>
          {badge}
        </span>
        {description && <span className="pui-person-description">{description}</span>}
      </span>
    </span>
  );
}
