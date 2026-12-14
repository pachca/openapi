import { Children, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";

export interface CarouselProps extends Base<HTMLDivElement> {
  /** Имя ленты для экранного диктора: «Скриншоты», «Новости» */
  ariaLabel: string;
  /** Слайды: `Card`, картинки, `Stat`. Каждый элемент это один слайд */
  children: ReactNode;
  /** Ширина слайда в пикселях: сколько их поместится, решает ширина экрана. Слайд не шире 85 % ленты, на узком экране из-за края выглядывает следующий. @default 360 */
  slideWidth?: number;
}

/** Где лента может остановиться: начало каждого слайда, а те, что уже не доехать до левого края, сходятся в одну остановку в конце. */
function stopsOf(track: HTMLElement): number[] {
  const slides = [...track.children] as HTMLElement[];
  const end = track.scrollWidth - track.clientWidth;
  const stops: number[] = [];
  for (const slide of slides) {
    const left = Math.min(slide.offsetLeft - slides[0]!.offsetLeft, end);
    if (!stops.length || left - stops[stops.length - 1]! > 2) stops.push(left);
  }
  return stops;
}

/** Ближайшая к прокрутке остановка. */
const nearest = (stops: readonly number[], left: number) =>
  stops.reduce((best, stop, index) => (Math.abs(stop - left) < Math.abs(stops[best]! - left) ? index : best), 0);

/** Лента слайдов: мышью листают полосой прокрутки, колесом с Shift и точками под лентой, на телефоне пальцем, с клавиатуры стрелками. Точки показывают, какая часть ленты на экране, и пропадают, когда все слайды поместились. Для таблицы и длинного списка берите их самих, лента годится для нескольких карточек одного размера: новости, скриншоты, тарифы. */
export function Carousel({ ariaLabel: label, children, slideWidth = 360, className, style, id, ref }: CarouselProps) {
  const track = useRef<HTMLDivElement>(null);
  const [dots, setDots] = useState({ count: 1, at: 0 });
  const slides = Children.toArray(children);

  const measure = () => {
    const element = track.current;
    if (!element) return;
    const stops = stopsOf(element);
    const next = { count: stops.length, at: nearest(stops, element.scrollLeft) };
    setDots((was) => (was.count === next.count && was.at === next.at ? was : next));
  };
  useLayoutEffect(() => {
    measure();
    const element = track.current;
    if (!element || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [slides.length, slideWidth]);

  const go = (to: (at: number) => number) => {
    const element = track.current;
    if (!element) return;
    const stops = stopsOf(element);
    const index = Math.max(0, Math.min(stops.length - 1, to(nearest(stops, element.scrollLeft))));
    element.scrollTo({ left: stops[index] ?? 0, behavior: "smooth" });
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
          if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
          event.preventDefault();
          go((at) => (event.key === "ArrowRight" ? at + 1 : at - 1));
        }}
      >
        {slides.map((slide, index) => (
          <div key={index} className="pui-carousel-slide" role="group" aria-roledescription="слайд" aria-label={`${index + 1} из ${slides.length}`}>
            {slide}
          </div>
        ))}
      </div>
      {/* Точки для мыши и глаз: диктор называет номер слайда, с клавиатуры листают стрелками */}
      {dots.count > 1 && (
        <div className="pui-carousel-dots" aria-hidden="true">
          {Array.from({ length: dots.count }, (_, index) => (
            <span key={index} className="pui-carousel-dot" data-current={index === dots.at || undefined} onClick={() => go(() => index)} />
          ))}
        </div>
      )}
    </div>
  );
}
