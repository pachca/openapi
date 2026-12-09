import type { ReactElement, ReactNode } from "react";
import { Avatar } from "./Avatar.js";
import { Icon } from "./Icon.js";
import { IconButton } from "./IconButton.js";
import type { IconName } from "./icons.js";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";
import { withRender } from "./internal/slot.js";

export interface BubbleProps extends Base<HTMLDivElement> {
  /** Текст, `Markdown`, `Attachment`, кнопки */
  children: ReactNode;
  /** Чьё: `own` своё (цвет приложения), `other` чужое, `plain` без фона, для ответа ассистента на всю ширину. @default "other" */
  tone?: "own" | "other" | "plain";
}

/** Пузырь сообщения: фон и скругление, без автора и времени. Нужен, когда `Message` не подходит: ответ, который печатается по буквам. */
export function Bubble({ children, tone = "other", className, style, id, ref }: BubbleProps) {
  return (
    <div ref={ref} id={id} className={cx("pui-bubble", `pui-bubble-${tone}`, className)} style={style}>
      {children}
    </div>
  );
}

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

export interface MarkerProps extends Base<HTMLDivElement> {
  /** Подпись по центру линии: «Сегодня», «Новые сообщения» */
  children: ReactNode;
  /** `primary` выделяет границу прочитанного. @default "neutral" */
  tone?: "neutral" | "primary";
}

/** Линия с подписью между сообщениями: начало дня, граница непрочитанных. */
export function Marker({ children, tone = "neutral", className, style, id, ref }: MarkerProps) {
  return (
    <div ref={ref} id={id} role="separator" className={cx("pui-marker", tone === "primary" && "pui-marker-primary", className)} style={style}>
      <span>{children}</span>
    </div>
  );
}

export interface AttachmentProps extends Base<HTMLElement> {
  /** Название файла */
  name: string;
  /** Размер или тип: «2,4 МБ», «PDF» */
  size?: string;
  /** Значок. @default "file-text" */
  icon?: IconName;
  /** Нажали на вложение: открыть, скачать. Вернули промис: оно занято */
  onOpen?: () => unknown;
  /** Ссылка роутера или `<a href="https://…">` вместо кнопки */
  render?: ReactElement;
  /** Крестик «Убрать»: вложение ещё не отправлено */
  onRemove?: () => unknown;
}

/** Файл в сообщении или в поле ответа: значок, название, размер. */
export function Attachment({ name, size, icon = "file-text", onOpen, render, onRemove, className, style, id, ref }: AttachmentProps) {
  const body = (
    <>
      <span className="pui-attachment-icon">
        <Icon name={icon} size={20} />
      </span>
      <span className="pui-attachment-text">
        <span className="pui-attachment-name">{name}</span>
        {size && <span className="pui-attachment-size">{size}</span>}
      </span>
    </>
  );
  const open = render ? withRender(render, { className: "pui-attachment-open", children: body } as never) : onOpen ? (
    <button type="button" className="pui-attachment-open" onClick={() => void onOpen()}>
      {body}
    </button>
  ) : (
    <span className="pui-attachment-open">{body}</span>
  );
  return (
    <span ref={ref as never} id={id} className={cx("pui-attachment", className)} style={style}>
      {open}
      {onRemove && <IconButton icon="x" label={`Убрать ${name}`} size="sm" onClick={onRemove} />}
    </span>
  );
}
