import { Children, useEffect, useRef, useState, type ReactNode } from "react";
import { IconButton } from "./IconButton.js";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";

export interface CarouselProps extends Base<HTMLDivElement> {
  /** Имя ленты для экранного диктора: «Скриншоты», «Новости» */
  label: string;
  /** Слайды: `Card`, картинки, `Stat`. Каждый элемент это один слайд */
  children: ReactNode;
  /** Ширина слайда в пикселях: сколько их поместится, решает ширина экрана. Слайд не шире 85 % ленты, на узком экране из-за края выглядывает следующий. @default 360 */
  slideWidth?: number;
}

/** Лента слайдов с прокруткой: стрелки, точки, на телефоне листают пальцем, с клавиатуры стрелками. Для таблицы и длинного списка берите их самих, лента годится для нескольких карточек одного размера: новости, скриншоты, тарифы. */
export function Carousel({ label, children, slideWidth = 360, className, style, id, ref }: CarouselProps) {
  const track = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const [reach, setReach] = useState({ start: true, end: false });
  const slides = Children.toArray(children);

  const measure = () => {
    const element = track.current;
    if (!element) return;
    const step = element.scrollWidth / Math.max(1, slides.length) || 1;
    setAt(Math.min(slides.length - 1, Math.round(element.scrollLeft / step)));
    setReach({ start: element.scrollLeft <= 1, end: element.scrollLeft + element.clientWidth >= element.scrollWidth - 1 });
  };
  useEffect(measure, [slides.length]);

  const go = (index: number) => {
    const element = track.current;
    const slide = element?.children[Math.max(0, Math.min(slides.length - 1, index))] as HTMLElement | undefined;
    if (element && slide) element.scrollTo({ left: slide.offsetLeft - element.offsetLeft, behavior: "smooth" });
  };

  return (
    <div ref={ref} id={id} className={cx("pui-carousel", className)} style={style} role="region" aria-roledescription="карусель" aria-label={label}>
      <div
        ref={track}
        className="pui-carousel-track"
        style={{ "--pui-slide": `${slideWidth}px` } as never}
        tabIndex={0}
        onScroll={measure}
        onKeyDown={(event) => {
          if (event.key === "ArrowRight") go(at + 1);
          else if (event.key === "ArrowLeft") go(at - 1);
          else return;
          event.preventDefault();
        }}
      >
        {slides.map((slide, index) => (
          <div key={index} className="pui-carousel-slide" role="group" aria-roledescription="слайд" aria-label={`${index + 1} из ${slides.length}`}>
            {slide}
          </div>
        ))}
      </div>
      {slides.length > 1 && (
        <div className="pui-carousel-bar">
          <IconButton icon="chevron-left" label="Назад" size="sm" disabled={reach.start} onClick={() => go(at - 1)} />
          <div className="pui-carousel-dots" aria-hidden="true">
            {slides.map((_, index) => (
              <span key={index} className="pui-carousel-dot" data-current={index === at || undefined} />
            ))}
          </div>
          <IconButton icon="chevron-right" label="Вперёд" size="sm" disabled={reach.end} onClick={() => go(at + 1)} />
        </div>
      )}
    </div>
  );
}
