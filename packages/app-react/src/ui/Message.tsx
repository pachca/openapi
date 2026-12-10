import type { ReactNode } from "react";
import { Avatar } from "./Avatar.js";
import { Icon } from "./Icon.js";
import { IconButton } from "./IconButton.js";
import type { IconName } from "./icons.js";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";

export interface MessageProps extends Base<HTMLDivElement> {
  /** Содержимое: текст, `Markdown`, вложения */
  children: ReactNode;
  /** Имя автора. Не передавайте у подряд идущих сообщений одного автора: останется место под аватар */
  name?: string;
  /** Картинка автора. Без неё буквы имени */
  avatar?: string | null;
  /** Значок вместо букв: `bot` для ассистента */
  icon?: IconName;
  /** Время рядом с именем, а без имени под текстом: «10:42» */
  time?: string;
  /** Отправка: `sending` идёт, `failed` не ушло (рядом кнопка «Повторить», если есть `onRetry`) */
  status?: "sending" | "failed";
  /** Нажали «Повторить» у неотправленного сообщения. Вернули промис: кнопка занята */
  onRetry?: () => unknown;
}

/** Сообщение в ленте, как в Пачке: строка во всю ширину, слева аватар, справа имя со временем и текст. Свои и чужие выглядят одинаково. Подряд идущие сообщения одного автора ставьте одно под другим без `name`. Несколько сообщений кладите в `MessageScroller` или `Card` вплотную, без промежутков: строку выделяет наведение. Пузырь вокруг текста для ответов ассистента даёт `Bubble`. */
export function Message({ children, name, avatar, icon, time, status, onRetry, className, style, id, ref }: MessageProps) {
  const note = status === "sending" ? "Отправляется…" : status === "failed" ? "Не отправлено" : name ? undefined : time;
  return (
    <div ref={ref} id={id} className={cx("pui-message", className)} style={style} data-status={status}>
      {name || icon ? <Avatar name={name ?? "Бот"} src={avatar} icon={icon} size={36} decorative={!!name} /> : <span className="pui-message-gap" aria-hidden="true" />}
      <div className="pui-message-main">
        {name && (
          <div className="pui-message-head">
            <span className="pui-message-name">{name}</span>
            {time && <span className="pui-message-time">{time}</span>}
          </div>
        )}
        <div className="pui-message-body">{children}</div>
        {(note || status === "failed") && (
          <div className="pui-message-note">
            {status === "failed" && <Icon name="circle-alert" size={14} />}
            <span>{note}</span>
            {status === "failed" && onRetry && <IconButton icon="refresh-cw" label="Повторить" size="sm" onClick={onRetry} />}
          </div>
        )}
      </div>
    </div>
  );
}
