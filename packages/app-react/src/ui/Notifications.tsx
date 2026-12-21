import { useId, type ReactNode } from "react";
import { Avatar } from "./Avatar.js";
import { Button } from "./Button.js";
import type { IconName } from "./icons.js";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";
import { Popover } from "./Popover.js";

export interface NotificationItem {
  /** Ключ уведомления */
  id: string | number;
  /** Что случилось, коротко: «Вызов ждёт ответа: Анна Смирнова» */
  title: string;
  /** Подробности в две-три строки: кто, что, причина */
  text?: string;
  /** Когда: «18:31», «вчера» */
  time?: string;
  /** Значок в цветной плашке слева. @default "bell" */
  icon?: IconName;
  /** Цвет плашки: жёлтый ждёт действия, красный срочный, зелёный решилось. @default "blue" */
  tone?: "gray" | "blue" | "green" | "yellow" | "red" | "purple";
  /** Нажатие открывает то, о чём уведомление: запись в панели, вызов, форму. Панель уведомлений закрывается сама */
  onOpen?: () => unknown;
}

export interface NotificationsProps extends Base<HTMLDivElement> {
  /** Уведомления, свежие сверху. Пока `undefined`, кнопки нет */
  items: readonly NotificationItem[] | undefined;
  /** Имя кнопки для диктора, на экране кнопка только значком. @default "Уведомления" */
  label?: string;
  /** Текст пустого списка. @default "Новых уведомлений нет" */
  empty?: ReactNode;
}

/**
 * Уведомления раздела в шапке: колокольчик последним в `actions` у `Page`, у самого правого края, с точкой, когда есть новое, по нажатию список того, что ждёт внимания (вызов без ответа,
 * просьба о замене). Так экран со строкой фильтров не обрастает плашками над ней и под ней.
 */
export function Notifications({ items, label = "Уведомления", empty = "Новых уведомлений нет", className, style, id, ref }: NotificationsProps) {
  const base = useId();
  if (items === undefined) return null;
  return (
    <Popover
      ref={ref}
      id={id}
      style={style}
      className={cx("pui-notifications", className)}
      width={360}
      align="end"
      trigger={
        // Значок в рамке кнопки: подпись читает диктор, на экране колокольчик, а когда есть новое, точка на нём
        <Button icon="bell" className="pui-notifications-trigger">
          <span className="pui-hidden">{label}</span>
          {items.length > 0 && <span className="pui-hidden pui-notifications-new">, новых: {items.length}</span>}
          {items.length > 0 && <span className="pui-notifications-dot" aria-hidden="true" />}
        </Button>
      }
    >
      {(close) =>
        items.length ? (
          <ul className="pui-notifications-list">
            {items.map((item, i) => {
              // Имя пункта это заголовок, текст и время его описание: диктор читает сначала главное
              const ids = { title: `${base}-${i}-title`, text: `${base}-${i}-text` };
              const body = (
                <>
                  <Avatar name={item.title} icon={item.icon ?? "bell"} tone={item.tone ?? "blue"} shape="square" size={36} decorative />
                  <span className="pui-notification-body">
                    <span id={ids.title} className="pui-notification-title">
                      {item.title}
                    </span>
                    <span id={ids.text} className="pui-notification-more">
                      {item.text && <span className="pui-notification-text">{item.text}</span>}
                      {item.time && <span className="pui-notification-time">{item.time}</span>}
                    </span>
                  </span>
                </>
              );
              return (
                <li key={item.id}>
                  {item.onOpen ? (
                    <button
                      type="button"
                      className="pui-notification"
                      aria-labelledby={ids.title}
                      aria-describedby={ids.text}
                      onClick={() => {
                        close();
                        void item.onOpen!();
                      }}
                    >
                      {body}
                    </button>
                  ) : (
                    <div className="pui-notification">{body}</div>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="pui-notifications-empty">{empty}</p>
        )
      }
    </Popover>
  );
}
