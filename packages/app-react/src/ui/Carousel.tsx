import { Children, type ReactNode } from "react";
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

/** Лента слайдов, как витрина приложений бота в Пачке: под слайдами тонкая полоса прокрутки, мышью листают ею или колесом с Shift, на телефоне пальцем, с клавиатуры стрелками. Стрелок и точек нет, как в Пачке. Для таблицы и длинного списка берите их самих, лента годится для нескольких карточек одного размера: новости, скриншоты, тарифы. */
export function Carousel({ label, children, slideWidth = 360, className, style, id, ref }: CarouselProps) {
  const slides = Children.toArray(children);

  const go = (element: HTMLDivElement, index: number) => {
    const slide = element.children[Math.max(0, Math.min(slides.length - 1, index))] as HTMLElement | undefined;
    if (slide) element.scrollTo({ left: slide.offsetLeft - element.offsetLeft, behavior: "smooth" });
  };

  return (
    <div ref={ref} id={id} className={cx("pui-carousel", className)} style={style} role="region" aria-roledescription="карусель" aria-label={label}>
      <div
        className="pui-carousel-track"
        style={{ "--pui-slide": `${slideWidth}px` } as never}
        tabIndex={0}
        onKeyDown={(event) => {
          if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
          event.preventDefault();
          // Текущий слайд по прокрутке: лента листается и полосой, и пальцем, помнить его незачем
          const element = event.currentTarget;
          const step = element.scrollWidth / Math.max(1, slides.length) || 1;
          const at = Math.round(element.scrollLeft / step);
          go(element, event.key === "ArrowRight" ? at + 1 : at - 1);
        }}
      >
        {slides.map((slide, index) => (
          <div key={index} className="pui-carousel-slide" role="group" aria-roledescription="слайд" aria-label={`${index + 1} из ${slides.length}`}>
            {slide}
          </div>
        ))}
      </div>
    </div>
  );
}
