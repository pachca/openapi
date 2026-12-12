import { useState, type CSSProperties } from "react";
import { useFileSrc } from "../files.js";
import { Icon } from "./Icon.js";
import { Lightbox } from "./Lightbox.js";
import { Spinner } from "./Spinner.js";
import type { Base } from "./internal/base.js";
import { runReported } from "./internal/busy.js";
import { cx } from "./internal/cx.js";

export interface GalleryImage {
  /** Адрес картинки: `ctx.files.url(id)` или файл из `public/`. Новый адрес того же файла из `useQuery` картинку не перекачивает */
  src: string;
  /** Что на картинке: читает экранный диктор, а кнопка называется «Открыть фото …» */
  alt: string;
  /** Ширина в пикселях, если известна: место под картинку готово до загрузки. Без неё размер берётся у загруженной картинки */
  width?: number;
  /** Высота в пикселях, вместе с `width` */
  height?: number;
}

export interface GalleryProps extends Base<HTMLDivElement> {
  /** Картинки по порядку */
  images: readonly GalleryImage[];
  /** Своё действие по нажатию, номер картинки по порядку с нуля. Без него картинка открывается крупно в `Lightbox`. Может вернуть промис, отказ покажет уведомление */
  onOpen?: (index: number) => unknown;
  /** Кнопка «Скачать» в просмотре крупно, как `onDownload` у `Lightbox`. С `onOpen` не нужна */
  onDownload?: (index: number) => unknown;
  /** Имя группы для экранного диктора, когда картинок несколько. @default "Картинки" */
  label?: string;
}

// Размеры одной картинки как DEFAULT_SIZES в MessageUploads.tsx веба: без размеров 197 на 146, сторона не больше 378
const DEFAULT_WIDTH = 197;
const DEFAULT_HEIGHT = 146;
const MAX_SIDE = 378;

type Size = { width: number; height: number };

const sizeOf = (image: GalleryImage): Size | undefined => (image.width && image.height ? { width: image.width, height: image.height } : undefined);

// Сколько колонок по 40 занимает плитка сетки, как col-span в MessageUploads.tsx веба: от 384 пикселей ширины сетки и от 672
function spans(ratio: number | undefined): CSSProperties {
  const sm = ratio && ratio <= 2 / 3 ? 2 : !ratio || ratio <= 1 ? 3 : 4;
  const xl = ratio && ratio <= 3 / 5 ? 3 : ratio && ratio <= 4 / 5 ? 4 : !ratio || ratio <= 1 ? 5 : ratio <= 6 / 5 ? 6 : 7;
  return { "--pui-span-sm": sm, "--pui-span-xl": xl } as CSSProperties;
}

interface TileProps {
  image: GalleryImage;
  one: boolean;
  onOpen: () => void;
}

function Tile({ image, one, onOpen }: TileProps) {
  // Адрес файла приложения держит useFileSrc: новый адрес того же файла не показывает кружок и не качает картинку заново
  const file = useFileSrc(image.src);
  const src = file.src ?? image.src;
  const [state, setState] = useState<{ src: string; status: "loaded" | "failed"; natural?: Size }>();
  const status = state?.src === src ? state.status : "loading";
  const size = sizeOf(image) ?? (state?.src === src ? state.natural : undefined);
  const ratio = size ? size.width / size.height : undefined;
  let style: CSSProperties | undefined;
  let imgStyle: CSSProperties | undefined;
  if (one) {
    // Ширина одной картинки как в вебе: широкая не шире 378, высокая не выше 378, без размеров 197
    const width = !size ? DEFAULT_WIDTH : ratio! >= 1 ? Math.min(size.width, MAX_SIDE) : size.height > MAX_SIDE ? MAX_SIDE * ratio! : size.width;
    imgStyle = { width: `${width}px`, aspectRatio: ratio ?? DEFAULT_WIDTH / DEFAULT_HEIGHT };
  } else {
    style = spans(ratio);
  }
  const img = (
    <img
      src={src}
      alt=""
      loading="lazy"
      decoding="async"
      style={imgStyle}
      onLoad={(event) => {
        const { naturalWidth, naturalHeight } = event.currentTarget;
        setState({ src, status: "loaded", natural: naturalWidth && naturalHeight ? { width: naturalWidth, height: naturalHeight } : undefined });
      }}
      // Истёкший адрес useFileSrc сменит на свежий, сломанной картинка считается, только когда свежего нет
      onError={() => file.onError() || setState({ src, status: "failed" })}
    />
  );
  const props = {
    className: cx("pui-gallery-item", one && "pui-gallery-one"),
    style,
    "data-loaded": status === "loaded" || undefined,
    // Очень вытянутая картинка в сетке видна целиком, остальные заполняют плитку, как в вебе
    "data-fit": !one && ratio && (ratio < 1 / 5 || ratio > 5) ? "contain" : undefined,
  };
  const content = (
    <>
      {img}
      {status === "loading" && <Spinner />}
      {status === "failed" && <Icon name="image" size={24} />}
    </>
  );
  return (
    <button type="button" {...props} aria-label={`Открыть фото ${image.alt}`} onClick={onOpen}>
      {content}
    </button>
  );
}

/** Картинки в сообщении, как в Пачке. Одна стоит своим размером: не шире 378 и не выше 380. Несколько встают сеткой: в узком месте (уже 384 пикселей) по две квадратами, шире строками по 136, а от 672 по 232, и ширина каждой по её форме. Пока картинка грузится, на её месте подложка с кружком. По нажатию открывается крупно, листается и увеличивается. Кладите в `Message` после текста, файлы рядом в `Row` из `Attachment`. Видео сюда не кладите. */
export function Gallery({ images, onOpen, onDownload, label = "Картинки", className, style, id, ref }: GalleryProps) {
  const [opened, setOpened] = useState<number | null>(null);
  if (images.length === 0) return null;
  const many = images.length > 1;
  const tiles = images.map((image, index) => <Tile key={index} image={image} one={!many} onOpen={onOpen ? () => runReported(() => onOpen(index)) : () => setOpened(index)} />);
  return (
    <div ref={ref} id={id} className={cx("pui-gallery", className)} style={style} role={many ? "group" : undefined} aria-label={many ? label : undefined}>
      {many ? <div className="pui-gallery-grid">{tiles}</div> : tiles}
      {opened !== null && <Lightbox files={images.map((image) => ({ src: image.src, name: image.alt, kind: "image" }))} defaultIndex={opened} onClose={() => setOpened(null)} onDownload={onDownload} />}
    </div>
  );
}
