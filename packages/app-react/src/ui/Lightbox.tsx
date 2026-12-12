import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { Dialog as BaseDialog } from "@base-ui/react/dialog";
import { useFileSrc } from "../files.js";
import { IconButton } from "./IconButton.js";
import { Spinner } from "./Spinner.js";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";
import { returnTarget } from "./internal/layers.js";
import { useOverlay } from "./internal/overlay.js";
import { FileView, NoPreview, kindOf, mimeOf, fileExtension, useRemote } from "./internal/preview.js";

export type LightboxKind = "image" | "video" | "audio" | "html" | "markdown" | "text" | "other";

export interface LightboxFile {
  /** Адрес файла: `ctx.files.url(id)` или файл из `public/`. Новый адрес того же файла из `useQuery` не перезагружает его: видео не начинается сначала */
  src: string;
  /** Имя файла «Отчёт.html» или что на картинке: видно сверху. Расширение говорит, чем показать файл */
  name: string;
  /** Чем показать, когда по расширению не понять: `text` у `Dockerfile`, `video` у адреса без имени */
  kind?: LightboxKind;
}

export interface LightboxProps extends Base<HTMLDivElement> {
  /** Файлы по порядку. Картинка, видео, звук, HTML, Markdown и текст с кодом показываются, остальные предлагают скачать */
  files: readonly LightboxFile[];
  /** С какой открыть: номер по порядку с нуля. @default 0 */
  defaultIndex?: number;
  /** Закрыть: Esc, крестик или нажатие мимо картинки. Уберите просмотр из разметки */
  onClose: () => unknown;
  /** Скачать файл, номер по порядку с нуля: без обработчика кнопки нет. Фрейм сам файлы не сохраняет, берите `pachca.download` с адресом `ctx.files.url(id, { download: true })`. Может вернуть промис */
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
const stop = (event: { stopPropagation: () => void }) => event.stopPropagation();

/** Файлы крупно поверх экрана, как в Пачке: листать стрелками, увеличивать картинки, скачивать. Видео и звук играют, HTML открывается без скриптов, Markdown и код как в Пачке. Открыт, пока отрисован: `{opened !== null && <Lightbox … />}`. У `Gallery` без `onOpen` он уже есть, свой нужен для файла в другом месте: в строке списка, в таблице, у `Attachment`. */
export function Lightbox({ files, defaultIndex = 0, onClose, onDownload, className, style, id, ref }: LightboxProps) {
  const { opener, layer, handle, setPopup, onOpenChange } = useOverlay(onClose, ref, "image");
  const [wanted, setWanted] = useState(defaultIndex);
  const [view, setView] = useState<View>(FIT);
  const [state, setState] = useState<{ src: string; status: "loaded" | "failed" }>();
  const [stage, setStage] = useState<HTMLDivElement | null>(null);
  const picture = useRef<HTMLImageElement>(null);
  // Пальцы и мышь на картинке: где начали и где сейчас, и каким был вид в начале жеста
  const gesture = useRef<{ points: Map<number, Point>; start: Point; spread: number; view: View; moved: boolean }>({ points: new Map(), start: { x: 0, y: 0 }, spread: 0, view: FIT, moved: false });

  const index = clamp(wanted, 0, files.length - 1);
  const file = files[index];
  const kind = file ? kindOf(file) : "other";
  // Адрес файла приложения держит useFileSrc: новый адрес того же файла не перезагружает картинку, видео и документ,
  // истёкший он меняет на свежий
  const held = useFileSrc(file?.src);
  const src = held.src ?? file?.src;
  // SVG платформа отдаёт без типа: img покажет его только из Blob
  const vector = !!file && kind === "image" && fileExtension(file) === "svg";
  const remote = useRemote(vector ? (src ?? null) : null, "url", vector ? mimeOf(file) : undefined);
  const source = !vector ? src : remote.status === "ready" ? remote.value : undefined;
  const status = vector && remote.status === "failed" ? "failed" : source && state?.src === source ? state.status : "loading";
  // SVG читается fetch: не прочитался по истёкшему адресу, пробуем свежий
  useEffect(() => {
    if (vector && remote.status === "failed") held.onError();
  }, [vector, remote.status]);

  /** Увеличенная картинка не помещается в окно: тогда её тянут */
  const overflows = (scale: number) => {
    const img = picture.current;
    return !!img && (img.offsetWidth * scale > window.innerWidth || img.offsetHeight * scale > window.innerHeight);
  };
  // Увод ограничен краями картинки: край увеличенной доходит до края окна, но не дальше. Что помещается, стоит по центру
  const placed = (next: View): View => {
    const scale = clamp(next.scale, MIN_SCALE, MAX_SCALE);
    if (scale <= 1) return { scale, x: 0, y: 0 };
    const x = Math.max(0, ((picture.current?.offsetWidth ?? 0) * scale - (stage?.clientWidth || window.innerWidth)) / 2);
    const y = Math.max(0, ((picture.current?.offsetHeight ?? 0) * scale - (stage?.clientHeight || window.innerHeight)) / 2);
    return { scale, x: clamp(next.x, -x, x), y: clamp(next.y, -y, y) };
  };
  const zoom = (factor: number) => setView((now) => placed({ ...now, scale: now.scale * factor }));
  const go = (step: number) => {
    const next = index + step;
    if (next < 0 || next >= files.length) return;
    setWanted(next);
    setView(FIT);
  };

  // Колесо слушается без passive, иначе щипок на тачпаде увеличил бы всю страницу
  const wheel = useRef<(event: WheelEvent) => void>(undefined);
  wheel.current = (event) => {
    // Документ прокручивается сам
    if (kind !== "image") return;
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

  // Нажатие в документ HTML уводит фокус в его фрейм, и клавиши туда не доходят: фокус возвращается просмотру,
  // чтобы Esc закрывал и стрелки листали. Прокрутка колесом и пальцем во фрейме работает и без фокуса
  useEffect(() => {
    if (kind !== "html") return;
    const onBlur = () =>
      setTimeout(() => {
        const now = document.activeElement;
        if (now instanceof HTMLIFrameElement && layer.popup?.contains(now)) layer.popup.focus({ preventScroll: true });
      });
    window.addEventListener("blur", onBlur);
    return () => window.removeEventListener("blur", onBlur);
  }, [kind, layer]);

  if (!file) return null;
  const download = onDownload && (() => onDownload(index));

  const onKeyDown = (event: KeyboardEvent) => {
    const target = event.target as HTMLElement;
    // У плеера стрелки перематывают, а широкий код в фокусе прокручивают вбок
    const scrolls = target !== event.currentTarget && target.scrollWidth > target.clientWidth;
    if (event.metaKey || event.ctrlKey || event.altKey || target.closest("video, audio")) return;
    if (event.key === "ArrowLeft" && !scrolls) go(-1);
    else if (event.key === "ArrowRight" && !scrolls) go(1);
    else if (kind === "image" && (event.key === "+" || event.key === "=")) zoom(2);
    else if (kind === "image" && event.key === "-") zoom(0.5);
    else if (kind === "image" && event.key === "0") setView(FIT);
    else return;
    event.preventDefault();
  };

  const spread = () => {
    const [a, b] = [...gesture.current.points.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };
  const onPointerDown = (event: ReactPointerEvent) => {
    // Пока картинки нет, на её месте плашка с кнопкой: нажатие достаётся ей
    if (event.button !== 0 || kind !== "image" || status !== "loaded") return;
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
    if (kind === "image" && gesture.current.moved) return;
    // Документ и плашка «не удалось открыть» закрываются нажатием мимо них, их кнопки работают сами
    if (kind !== "image" || status === "failed") return target === stage ? handle.close() : undefined;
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
          // Просмотр в портале, а события React всё равно всплывают к месту, где он отрисован: Gallery в карточке или строке
          // с onClick открыла бы запись, а меню сообщения под ним открылось бы. Esc уходит дальше: им закрывается окно
          onKeyDown={(event) => {
            onKeyDown(event);
            if (event.key !== "Escape") event.stopPropagation();
          }}
          onClick={stop}
          onDoubleClick={stop}
          onPointerDown={stop}
          onMouseDown={stop}
          onContextMenu={stop}
        >
          <div
            ref={setStage}
            className="pui-lightbox-stage"
            data-kind={kind}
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
            {kind !== "image" ? (
              <FileView key={src} file={src ? { ...file, src } : file} kind={kind} onExpired={held.onError} onDownload={download} />
            ) : status === "failed" ? (
              <NoPreview title="Не удалось открыть картинку" onDownload={download} />
            ) : (
              <>
                {source && (
                  <img
                    key={source}
                    ref={picture}
                    className="pui-lightbox-image"
                    src={source}
                    alt={file.name}
                    draggable={false}
                    data-loaded={status === "loaded" || undefined}
                    style={{ translate: `${view.x}px ${view.y}px`, scale: String(view.scale) }}
                    onLoad={() => setState({ src: source, status: "loaded" })}
                    onError={() => held.onError() || setState({ src: source, status: "failed" })}
                  />
                )}
                {status === "loading" && <Spinner />}
              </>
            )}
          </div>
          <BaseDialog.Title className="pui-lightbox-name" aria-live="polite">
            {file.name}
          </BaseDialog.Title>
          <IconButton icon="x" label="Закрыть" className="pui-lightbox-button pui-lightbox-close" onClick={handle.close} />
          {index > 0 && <IconButton icon="chevron-left" label="Назад по файлам" size="lg" className="pui-lightbox-button pui-lightbox-prev" onClick={() => go(-1)} />}
          {index < files.length - 1 && <IconButton icon="chevron-right" label="Дальше по файлам" size="lg" className="pui-lightbox-button pui-lightbox-next" onClick={() => go(1)} />}
          {/* У плашки «без превью» кнопка скачивания своя */}
          {kind !== "other" && (kind === "image" || download) && (
            <div className="pui-lightbox-tools">
              {kind === "image" && (
                <>
                  <IconButton icon="zoom-in" label="Увеличить" className="pui-lightbox-button" disabled={view.scale >= MAX_SCALE} onClick={() => zoom(2)} />
                  <IconButton icon="zoom-out" label="Уменьшить" className="pui-lightbox-button" disabled={view.scale <= MIN_SCALE} onClick={() => zoom(0.5)} />
                </>
              )}
              {download && <IconButton icon="download" label="Скачать" className="pui-lightbox-button" onClick={download} />}
            </div>
          )}
        </BaseDialog.Popup>
      </BaseDialog.Portal>
    </BaseDialog.Root>
  );
}
