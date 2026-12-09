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
  /** Значок. По умолчанию по расширению в названии: картинка, видео, архив, остальное документ */
  icon?: IconName;
  /** Цвет плитки со значком. По умолчанию по расширению, как у файлов в Пачке: PDF красный, Word синий, Excel зелёный, архив коричневый */
  color?: string;
  /** Нажали на вложение: открыть, скачать. Вернули промис: оно занято */
  onOpen?: () => unknown;
  /** Ссылка роутера или `<a href="https://…">` вместо кнопки */
  render?: ReactElement;
  /** Крестик «Убрать»: вложение ещё не отправлено */
  onRemove?: () => unknown;
}

const KINDS: readonly { ext: string; color: string; icon: IconName }[] = [
  { ext: "pdf", color: "#D64A3B", icon: "file-text" },
  { ext: "doc docx rtf odt", color: "#459AEE", icon: "file-text" },
  { ext: "xls xlsx ods", color: "#4CAF50", icon: "file-text" },
  { ext: "ppt pptx key", color: "#FB8C00", icon: "file-text" },
  { ext: "txt log", color: "#78909C", icon: "file-text" },
  { ext: "md markdown", color: "#7E57C2", icon: "file-text" },
  { ext: "json csv xml yml yaml", color: "#9FD240", icon: "file-text" },
  { ext: "html htm", color: "#E44D26", icon: "file-text" },
  { ext: "js ts tsx jsx py go rs java kt swift rb php sh", color: "#00C3B0", icon: "file-text" },
  { ext: "zip rar 7z tar gz", color: "#BC805A", icon: "archive" },
  { ext: "png jpg jpeg gif webp svg heic bmp", color: "#A330DD", icon: "image" },
  { ext: "mp4 mov avi mkv webm", color: "#346EDB", icon: "video" },
];

function kindOf(name: string): { color: string; icon: IconName } {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  return KINDS.find((kind) => kind.ext.split(" ").includes(ext)) ?? { color: "#BDBDBD", icon: "file" };
}

/** Файл в сообщении или в поле ответа, как в Пачке: плитка со значком цвета типа файла, название, размер. Карточка шириной 328 пикселей, в узком месте по ширине места. */
export function Attachment({ name, size, icon, color, onOpen, render, onRemove, className, style, id, ref }: AttachmentProps) {
  const kind = kindOf(name);
  const body = (
    <>
      <span className="pui-attachment-icon" style={{ "--pui-own": color ?? kind.color } as never}>
        <Icon name={icon ?? kind.icon} size={20} />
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
