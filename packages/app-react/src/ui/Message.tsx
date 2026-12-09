import type { ReactNode } from "react";
import { Avatar } from "./Avatar.js";
import { Bubble } from "./Bubble.js";
import { Icon } from "./Icon.js";
import { IconButton } from "./IconButton.js";
import type { IconName } from "./icons.js";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";

export interface MessageProps extends Base<HTMLDivElement> {
  /** Содержимое пузыря: текст, `Markdown`, вложения */
  children: ReactNode;
  /** Имя автора. У своего сообщения не показывается */
  name?: string;
  /** Картинка автора. Без неё буквы имени. У своего сообщения аватара нет */
  avatar?: string | null;
  /** Значок вместо букв: `bot` для ассистента */
  icon?: IconName;
  /** Время или дата под сообщением: «10:42» */
  time?: string;
  /** Своё сообщение: справа, в цвете приложения. @default false */
  own?: boolean;
  /** Отправка: `sending` идёт, `failed` не ушло (рядом кнопка «Повторить», если есть `onRetry`) */
  status?: "sending" | "failed";
  /** Нажали «Повторить» у неотправленного сообщения. Вернули промис: кнопка занята */
  onRetry?: () => unknown;
}

/** Сообщение в ленте: автор, пузырь, время, состояние отправки. Свои справа, чужие слева с аватаром. Подряд идущие сообщения одного автора ставьте одно под другим, имя и аватар повторять не нужно (`name` не передавайте). */
export function Message({ children, name, avatar, icon, time, own = false, status, onRetry, className, style, id, ref }: MessageProps) {
  const note = status === "sending" ? "Отправляется…" : status === "failed" ? "Не отправлено" : time;
  return (
    <div ref={ref} id={id} className={cx("pui-message", own && "pui-message-own", className)} style={style} data-status={status}>
      {!own && (name || icon ? <Avatar name={name ?? "Бот"} src={avatar} icon={icon} size={36} decorative={!!name} /> : <span className="pui-message-gap" aria-hidden="true" />)}
      <div className="pui-message-main">
        {!own && name && <div className="pui-message-name">{name}</div>}
        <Bubble tone={own ? "own" : "other"}>{children}</Bubble>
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
