import type { IconName } from "./icons.js";
import type { ReactNode } from "react";
import { Avatar } from "./Avatar.js";
import type { Base } from "./internal/base.js";
import { runReported } from "./internal/busy.js";
import { cx } from "./internal/cx.js";
import { presenceOf, presenceText } from "./internal/presence.js";
import { StatusEmoji } from "./internal/status.js";

/** Статус сотрудника, как в Пачке: эмодзи, название и срок. */
export interface PersonStatus {
  /** Эмодзи: «🏖» */
  emoji: string;
  /** Название: «В отпуске». Без него в подсказке «Без названия» */
  title?: string;
  /** До какого момента, `YYYY-MM-DDTHH:MM` или строка ISO с поясом. В подсказке «до 18:00», «до 12.12 18:00» или «Сегодня», если до полуночи */
  until?: string;
}

export interface PersonProps extends Base<HTMLSpanElement> {
  /** Имя сотрудника */
  name: string;
  /** Адрес картинки */
  src?: string | null;
  /** Не сотрудник, а вещь: переговорка, машина, отдел. Значок в серой квадратной плашке вместо фото и инициалов */
  icon?: IconName;
  /** Вторая строка: должность, никнейм, отдел */
  description?: ReactNode;
  /** `Badge` после имени: «Гость», «Бот» */
  badge?: ReactNode;
  /** Сторона аватара в пикселях. @default 20, с `description` 36 */
  size?: 20 | 28 | 36 | 48;
  /** В сети: точка на аватаре, как в списке сотрудников Пачки. Экранный диктор прочитает её после имени */
  presence?: "online" | "away" | "offline";
  /** Статус: эмодзи после имени, название и срок в подсказке под указателем, как в Пачке. На телефоне подсказки нет, поэтому название и срок написаны рядом приглушённо («Обед до 18:00») и обрезаются раньше имени */
  status?: PersonStatus;
  /** Нажатие на сотрудника: отобрать его записи, открыть о нём панель. С ним строка это кнопка, имя жирное. Без него имя обычным: жирное значит, что можно нажать */
  onClick?: () => unknown;
}

/** Сотрудник одной строкой: аватар и имя. Годится в ячейку таблицы, в карточку и в текст. */
export function Person({ name, src, icon, description, badge, size, presence, status, onClick, className, style, id, ref }: PersonProps) {
  const dot = presenceOf(presence);
  const Root = (onClick ? "button" : "span") as "span";
  return (
    <Root ref={ref} id={id} style={style} className={cx("pui-person", Boolean(description) && "pui-person-two", onClick && "pui-person-action", className)} {...(onClick && { type: "button", onClick: () => runReported(onClick) })}>
      <Avatar name={name} src={src} size={size ?? (description ? 36 : 20)} presence={dot} {...(icon && { icon, tone: "gray" as const, shape: "square" as const })} decorative />
      <span className="pui-person-text">
        <span className="pui-person-line">
          <span className="pui-person-who">
            <span className="pui-person-name" title={name}>
              {name}
            </span>
            {dot && <span className="pui-hidden">, {presenceText(dot)}</span>}
            {status?.emoji && <StatusEmoji status={status} inline />}
          </span>
          {badge}
        </span>
        {description && <span className="pui-person-description">{description}</span>}
      </span>
    </Root>
  );
}
