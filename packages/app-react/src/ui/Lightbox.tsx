import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { Dialog as BaseDialog } from "@base-ui/react/dialog";
import type { GalleryImage } from "./Gallery.js";
import { Icon } from "./Icon.js";
import { IconButton } from "./IconButton.js";
import { Spinner } from "./Spinner.js";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";
import { returnTarget } from "./internal/layers.js";
import { useOverlay } from "./internal/overlay.js";

export interface LightboxProps extends Base<HTMLDivElement> {
  /** Картинки по порядку, те же, что у `Gallery` */
  images: readonly GalleryImage[];
  /** С какой открыть: номер по порядку с нуля. @default 0 */
  defaultIndex?: number;
  /** Закрыть: Esc, крестик или нажатие мимо картинки. Уберите просмотр из разметки */
  onClose: () => unknown;
  /** Скачать картинку, номер по порядку с нуля: без обработчика кнопки нет. Фрейм сам файлы не сохраняет, берите `pachca.download` с адресом `ctx.files.url(id, { download: true })`. Может вернуть промис */
  onDownload?: (index: number) => unknown;
}

// Увеличение как в Lightbox.tsx веба: от половины до четырёх раз, шаг вдвое
const MIN_SCALE = 0.5;
const MAX_SCALE = 4;
const FIT = { scale: 1, x: 0, y: 0 };
// Дальше этого палец или мышь тянут, а не нажимают; смахивание вбок листает от SWIPE
const SLOP = 5;
const SWIPE = 50;

type View = typeof FIT;
type Point = { x: number; y: number };

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Картинки крупно поверх экрана, как в Пачке: листать стрелками, увеличивать, скачивать. Открыт, пока отрисован: `{opened !== null && <Lightbox … />}`. У `Gallery` без `onOpen` он уже есть, свой нужен для картинки в другом месте: в строке списка, в таблице. */
export function Lightbox({ images, defaultIndex = 0, onClose, onDownload, className, style, id, ref }: LightboxProps) {
  const { opener, layer, handle, setPopup, onOpenChange } = useOverlay(onClose, ref, "image");
  const [wanted, setWanted] = useState(defaultIndex);
  const [view, setView] = useState<View>(FIT);
  const [state, setState] = useState<{ src: string; status: "loaded" | "failed" }>();
  const [stage, setStage] = useState<HTMLDivElement | null>(null);
  const picture = useRef<HTMLImageElement>(null);
  // Пальцы и мышь на картинке: где начали и где сейчас, и каким был вид в начале жеста
  const gesture = useRef<{ points: Map<number, Point>; start: Point; spread: number; view: View; moved: boolean }>({ points: new Map(), start: { x: 0, y: 0 }, spread: 0, view: FIT, moved: false });

  const index = clamp(wanted, 0, images.length - 1);
  const image = images[index];
  const status = image && state?.src === image.src ? state.status : "loading";

  /** Увеличенная картинка не помещается в окно: тогда её тянут */
  const overflows = (scale: number) => {
    const img = picture.current;
    return !!img && (img.offsetWidth * scale > window.innerWidth || img.offsetHeight * scale > window.innerHeight);
  };
  // Увод ограничен краями картинки: совсем за экран её не утащить
  const placed = (next: View): View => {
    const scale = clamp(next.scale, MIN_SCALE, MAX_SCALE);
    if (scale <= 1) return { scale, x: 0, y: 0 };
    const x = ((picture.current?.offsetWidth ?? 0) * scale) / 2;
    const y = ((picture.current?.offsetHeight ?? 0) * scale) / 2;
    return { scale, x: clamp(next.x, -x, x), y: clamp(next.y, -y, y) };
  };
  const zoom = (factor: number) => setView((now) => placed({ ...now, scale: now.scale * factor }));
  const go = (step: number) => {
    const next = index + step;
    if (next < 0 || next >= images.length) return;
    setWanted(next);
    setView(FIT);
  };

  // Колесо слушается без passive, иначе щипок на тачпаде увеличил бы всю страницу
  const wheel = useRef<(event: WheelEvent) => void>(undefined);
  wheel.current = (event) => {
    event.preventDefault();
    if (event.ctrlKey || event.metaKey) zoom(Math.exp(-event.deltaY / 100));
    else setView((now) => (overflows(now.scale) ? placed({ ...now, x: now.x - event.deltaX, y: now.y - event.deltaY }) : now));
  };
  useEffect(() => {
    if (!stage) return;
    const onWheel = (event: WheelEvent) => wheel.current?.(event);
    stage.addEventListener("wheel", onWheel, { passive: false });
    return () => stage.removeEventListener("wheel", onWheel);
  }, [stage]);

  if (!image) return null;

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.key === "ArrowLeft") go(-1);
    else if (event.key === "ArrowRight") go(1);
    else if (event.key === "+" || event.key === "=") zoom(2);
    else if (event.key === "-") zoom(0.5);
    else if (event.key === "0") setView(FIT);
    else return;
    event.preventDefault();
  };

  const spread = () => {
    const [a, b] = [...gesture.current.points.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };
  const onPointerDown = (event: ReactPointerEvent) => {
    if (event.button !== 0) return;
    const g = gesture.current;
    if (g.points.size === 0) g.moved = false;
    g.points.set(event.pointerId, { x: event.clientX, y: event.clientY });
    g.start = { x: event.clientX, y: event.clientY };
    g.spread = spread();
    g.view = view;
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };
  const onPointerMove = (event: ReactPointerEvent) => {
    const g = gesture.current;
    if (!g.points.has(event.pointerId)) return;
    g.points.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (g.spread > 0 && g.points.size > 1) {
      g.moved = true;
      return setView(placed({ ...g.view, scale: (g.view.scale * spread()) / g.spread }));
    }
    const dx = event.clientX - g.start.x;
    const dy = event.clientY - g.start.y;
    if (!g.moved && Math.hypot(dx, dy) < SLOP) return;
    g.moved = true;
    if (overflows(g.view.scale)) setView(placed({ ...g.view, x: g.view.x + dx, y: g.view.y + dy }));
  };
  const onPointerUp = (event: ReactPointerEvent) => {
    const g = gesture.current;
    if (!g.points.delete(event.pointerId)) return;
    const dx = event.clientX - g.start.x;
    const dy = event.clientY - g.start.y;
    // Второй палец убрали: оставшийся продолжает с этого места, а не листает
    const left = [...g.points.values()][0];
    if (left) {
      g.start = left;
      g.spread = 0;
      g.view = view;
      return;
    }
    if (event.pointerType !== "mouse" && g.view.scale <= 1 && g.spread === 0 && Math.abs(dx) > SWIPE && Math.abs(dx) > Math.abs(dy)) go(dx < 0 ? 1 : -1);
  };

  // Нажатие по картинке увеличивает, пока она помещается в окно, дальше возвращает; мимо картинки закрывает
  const onClick = (target: EventTarget) => {
    if (gesture.current.moved) return;
    if (target !== picture.current) return handle.close();
    if (status !== "loaded") return;
    setView((now) => (now.scale >= MAX_SCALE || overflows(now.scale) ? FIT : placed({ ...now, scale: now.scale * 2 })));
  };

  return (
    <BaseDialog.Root open onOpenChange={onOpenChange} disablePointerDismissal>
      <BaseDialog.Portal className="pui-portal">
        <BaseDialog.Popup
          ref={setPopup}
          id={id}
          className={cx("pui-lightbox", className)}
          style={style}
          data-pui-layer=""
          initialFocus={() => layer.popup}
          finalFocus={() => returnTarget(opener) ?? true}
          onKeyDown={onKeyDown}
          // Просмотр в портале, а события React всё равно всплывают к месту, где он отрисован: меню сообщения под ним не открывается
          onContextMenu={(event) => event.stopPropagation()}
        >
          <div
            ref={setStage}
            className="pui-lightbox-stage"
            data-zoom={view.scale > 1 ? "out" : "in"}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={(event) => gesture.current.points.delete(event.pointerId)}
            onClick={(event) => {
              event.stopPropagation();
              // Захват указателя отдаёт нажатие сцене: что под пальцем, смотрим по точке
              onClick(document.elementFromPoint?.(event.clientX, event.clientY) ?? event.target);
            }}
          >
            <img
              key={image.src}
              ref={picture}
              className="pui-lightbox-image"
              src={image.src}
              alt={image.alt}
              draggable={false}
              data-loaded={status === "loaded" || undefined}
              style={{ translate: `${view.x}px ${view.y}px`, scale: String(view.scale) }}
              onLoad={() => setState({ src: image.src, status: "loaded" })}
              onError={() => setState({ src: image.src, status: "failed" })}
            />
            {status === "loading" && <Spinner />}
            {status === "failed" && (
              <p className="pui-lightbox-failed">
                <Icon name="image" size={24} />
                Не удалось открыть картинку
              </p>
            )}
          </div>
          <BaseDialog.Title className="pui-lightbox-name" aria-live="polite">
            {image.alt}
          </BaseDialog.Title>
          <IconButton icon="x" label="Закрыть" className="pui-lightbox-button pui-lightbox-close" onClick={handle.close} />
          {index > 0 && <IconButton icon="chevron-left" label="Предыдущая картинка" size="lg" className="pui-lightbox-button pui-lightbox-prev" onClick={() => go(-1)} />}
          {index < images.length - 1 && <IconButton icon="chevron-right" label="Следующая картинка" size="lg" className="pui-lightbox-button pui-lightbox-next" onClick={() => go(1)} />}
          <div className="pui-lightbox-tools">
            <IconButton icon="zoom-in" label="Увеличить" className="pui-lightbox-button" disabled={view.scale >= MAX_SCALE} onClick={() => zoom(2)} />
            <IconButton icon="zoom-out" label="Уменьшить" className="pui-lightbox-button" disabled={view.scale <= MIN_SCALE} onClick={() => zoom(0.5)} />
            {onDownload && <IconButton icon="download" label="Скачать" className="pui-lightbox-button" onClick={() => onDownload(index)} />}
          </div>
        </BaseDialog.Popup>
      </BaseDialog.Portal>
    </BaseDialog.Root>
  );
}
