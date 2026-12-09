import type { ReactElement } from "react";
import { Icon } from "./Icon.js";
import { IconButton } from "./IconButton.js";
import type { IconName } from "./icons.js";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";
import { withRender } from "./internal/slot.js";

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
