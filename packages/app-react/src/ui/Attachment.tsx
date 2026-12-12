import { useRef, useState, type FocusEvent, type PointerEvent, type ReactElement } from "react";
import { useFileSrc } from "../files.js";
import { Icon } from "./Icon.js";
import { IconButton } from "./IconButton.js";
import { ICONS, type IconName } from "./icons.js";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";
import { withRender } from "./internal/slot.js";
import { useTip } from "./internal/tip.js";

export interface AttachmentProps extends Base<HTMLElement> {
  /** Название файла. Не поместилось в карточку: обрезается многоточием, целиком его показывает подсказка под указателем */
  name: string;
  /** Размер или тип: «2,4 МБ», «PDF» */
  size?: string;
  /** Значок вместо значка типа. По умолчанию по расширению в названии, как у файлов в Пачке: свои значки у PDF, TXT, RTF и MD, у Word, Excel, PowerPoint, картинок, видео, звука, архивов, программ, кода и данных, у остальных лист */
  icon?: IconName;
  /** Цвет плитки со значком. По умолчанию по расширению, как у файлов в Пачке: PDF красный, Word синий, Excel зелёный, PowerPoint оранжевый, картинка фиолетовая, видео синее, звук жёлтый, архив коричневый, неизвестный тип серый */
  color?: string;
  /** Адрес уменьшенной картинки (`ctx.files.url`): у картинки и видео она заполняет плитку вместо значка, у видео поверх неё значок воспроизведения, как у файлов в Пачке. Не загрузилась: значок типа */
  thumbnail?: string;
  /** Нажали на вложение: открыть, скачать. Вернули промис: оно занято */
  onOpen?: () => unknown;
  /** Ссылка роутера или `<a href="https://…">` вместо кнопки */
  render?: ReactElement;
  /** Крестик «Убрать»: вложение ещё не отправлено */
  onRemove?: () => unknown;
}

// Значки PDF, TXT, RTF и MD рисует сама Пачка (assets/icons/sources/file-type-*.svg веба): залитые фигуры на поле 20, не контуры lucide
const SHEET = "M3.333 19.167H15c1.378 0 2.5-1.122 2.5-2.5V6.25a.831.831 0 0 0-.244-.59l-4.584-4.582a.83.83 0 0 0-.589-.245H5a2.503 2.503 0 0 0-2.5 2.5v3.334a.834.834 0 0 0 1.667 0V3.333c0-.459.374-.833.833-.833h5.833v4.167c0 .46.373.833.834.833h4.166v9.167c0 .46-.373.833-.833.833H3.333a.833.833 0 1 0 0 1.667ZM15.072 5.833 12.5 3.262v2.571h2.572Z";
const P = "M.385 15V9.91h2.103c.381 0 .71.074.987.223.279.147.493.354.644.619.15.263.226.57.226.92 0 .35-.077.658-.231.922a1.55 1.55 0 0 1-.654.609c-.283.144-.62.216-1.009.216h-.835V15H.386Zm1.837-2.55h-.606V10.9h.606c.184 0 .34.032.465.095a.65.65 0 0 1 .286.269c.065.114.097.25.097.408a.839.839 0 0 1-.097.41.665.665 0 0 1-.286.27 1 1 0 0 1-.465.098";
const F = "M10.065 9.91V15h1.23v-2.046h2.024v-1.002h-2.024v-1.044h2.245V9.91h-3.475Z";
type Glyph = "pdf" | "txt" | "rtf" | "md";
const GLYPHS: Record<Glyph, readonly (readonly [d: string, even?: boolean])[]> = {
  pdf: [
    [SHEET, true],
    [`${P}ZM6.833 15H4.952V9.91H6.83c.519 0 .965.101 1.34.305.376.202.666.494.87.875.204.38.306.833.306 1.362 0 .53-.102.986-.306 1.367a2.09 2.09 0 0 1-.868.878c-.376.202-.823.303-1.34.303Zm-.65-1.049h.603c.285 0 .526-.048.724-.144a.953.953 0 0 0 .45-.475c.102-.22.154-.514.154-.88s-.052-.658-.155-.875a.95.95 0 0 0-.454-.472 1.658 1.658 0 0 0-.736-.147h-.587v2.993Z`, true],
    [F],
  ],
  txt: [
    [SHEET, true],
    ["M.4 9.91H4.2v1.1H2.9V15H1.7v-3.99H.4V9.91ZM9.2 9.91H13v1.1h-1.3V15h-1.2v-3.99H9.2V9.91Z"],
    ["M4.8 9.91h1.35L6.7 11.4l.55-1.49H8.6L7.4 12.46 8.6 15H7.25L6.7 13.51l-.55 1.49H4.8l1.2-2.54L4.8 9.91Z"],
  ],
  rtf: [[SHEET, true], [P, true], ["M1.62 12.45H2.82L4.02 15H2.82L1.62 12.45Z"], ["M4.952 9.91H8.752v1.1H7.452V15H6.252v-3.99H4.952V9.91Z"], [F]],
  md: [[SHEET, true], ["M1.88 15v-2.95l1.48 1.84 1.48-1.84V15h1.48V9.91H4.84l-1.48 1.85-1.48-1.85H.4V15Zm5.47-2.58H8.82V9.91h1.48v2.51h1.48l-2.21 2.58Z"]],
};

// Типы и цвета как fileTypeTile и getFileTypeByUrl в MessageUploads.tsx веба. Чего там нет (svg, heic, odt…), серое с листом
const KINDS: readonly { ext: string; color: string; icon: IconName | Glyph }[] = [
  { ext: "doc docx", color: "#459AEE", icon: "file-text" },
  { ext: "xls xlsx", color: "#4CAF50", icon: "file-spreadsheet" },
  { ext: "ppt pptx", color: "#FB8C00", icon: "file-chart-pie" },
  { ext: "pdf", color: "#D64A3B", icon: "pdf" },
  { ext: "apng png avif gif jpg jpeg jfif pjpeg pjp webp bmp", color: "#A330DD", icon: "image" },
  { ext: "webm mkv ogm ogv ogg mov mp4 m4v avi", color: "#346EDB", icon: "video" },
  { ext: "mp3 oga wav aac", color: "#F2CC01", icon: "file-audio-2" },
  { ext: "md", color: "#7E57C2", icon: "md" },
  { ext: "txt", color: "#78909C", icon: "txt" },
  { ext: "rtf", color: "#78909C", icon: "rtf" },
  { ext: "json csv xml", color: "#9FD240", icon: "database" },
  { ext: "zip rar", color: "#BC805A", icon: "file-archive" },
  { ext: "exe msi", color: "#424242", icon: "file-cog" },
  { ext: "html htm", color: "#E44D26", icon: "file-code" },
  { ext: "css js", color: "#00C3B0", icon: "file-code" },
];

function kindOf(name: string): { color: string; icon: IconName | Glyph } {
  const ext = name.includes(".") ? (name.split(".").pop()?.toLowerCase() ?? "") : "";
  return KINDS.find((kind) => kind.ext.split(" ").includes(ext)) ?? { color: "#BDBDBD", icon: "file" };
}

/** Файл в сообщении или в поле ответа, как в Пачке: плитка со значком цвета типа файла, название, размер. Карточка шириной 328 пикселей, в узком месте по ширине места. Несколько файлов ставьте в `Row`: с промежутком 8 в сообщении, 4 в поле ответа. */
export function Attachment({ name, size, icon, color, thumbnail, onOpen, render, onRemove, className, style, id, ref }: AttachmentProps) {
  const kind = kindOf(name);
  const glyph = icon ? undefined : GLYPHS[kind.icon as Glyph];
  // Картинка в плитке, как FileThumbnail веба: у картинки и видео, проявляется после загрузки, сломанная возвращает значок
  // Адрес файла приложения держит useFileSrc: новый адрес той же миниатюры её не перекачивает
  const file = useFileSrc(thumbnail);
  const [thumb, setThumb] = useState<{ src: string; state: "loading" | "loaded" | "failed" }>();
  const thumbState = thumb?.src === file.src ? thumb?.state : "loading";
  const pictured = thumbnail !== undefined && thumbState !== "failed" && (kind.icon === "image" || kind.icon === "video");
  const nameRef = useRef<HTMLSpanElement>(null);
  // Подсказка с полным названием, только когда оно обрезано: как BaseTooltip у файла в вебе (offsetWidth < scrollWidth)
  const [cut, setCut] = useState(false);
  const [tip, hint] = useTip(cut ? name : null, false);
  const measure = () => {
    const el = nameRef.current;
    setCut(!!el && el.scrollWidth > el.clientWidth);
  };
  const onCard = (event: PointerEvent<HTMLElement> | FocusEvent<HTMLElement>) => !(event.target as Element).closest(".pui-attachment > .pui-icon-button");
  const body = (
    <>
      <span className={cx("pui-attachment-icon", pictured && "pui-attachment-thumb")} style={pictured ? undefined : ({ "--pui-own": color ?? kind.color } as never)}>
        {pictured ? (
          <>
            <img
              src={file.src}
              alt=""
              loading="lazy"
              decoding="async"
              data-loaded={thumbState === "loaded" || undefined}
              onLoad={() => file.src && setThumb({ src: file.src, state: "loaded" })}
              onError={() => file.onError() || (file.src && setThumb({ src: file.src, state: "failed" }))}
            />
            {kind.icon === "video" && (
              <span className="pui-attachment-play">
                <svg width={14} height={14} viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
                  <path d={ICONS.play} />
                </svg>
              </span>
            )}
          </>
        ) : glyph ? (
          <svg className="pui-icon" width={20} height={20} viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
            {glyph.map(([d, even], index) => (
              <path key={index} d={d} fillRule={even ? "evenodd" : undefined} clipRule={even ? "evenodd" : undefined} />
            ))}
          </svg>
        ) : (
          <Icon name={icon ?? (kind.icon as IconName)} size={20} />
        )}
      </span>
      <span className="pui-attachment-text">
        <span ref={nameRef} className="pui-attachment-name">
          {name}
        </span>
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
    <span
      ref={ref as never}
      id={id}
      className={cx("pui-attachment", className)}
      style={style}
      onPointerOver={(event) => {
        if (!onCard(event)) return;
        measure();
        tip.onPointerOver(event);
      }}
      onPointerOut={tip.onPointerOut}
      onPointerDown={tip.onPointerDown}
      onFocus={(event) => {
        if (!onCard(event)) return;
        measure();
        tip.onFocus(event);
      }}
      onBlur={tip.onBlur}
    >
      {open}
      {onRemove && <IconButton icon="x" label={`Убрать ${name}`} onClick={onRemove} />}
      {hint}
    </span>
  );
}
