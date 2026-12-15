'use client';

import { Children, isValidElement, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface ImageCarouselProps {
  /** `<ImageCard>` slides; each one's `caption` names it in the row above */
  children: ReactNode;
}

/**
 * Several pictures in one place, one at a time: a row of names to jump to a picture, arrows
 * at the sides, swiping on a phone. Each slide stays an ImageCard, so it opens full size on click.
 *
 * <ImageCarousel>
 *   <ImageCard src="/images/a.webp" alt="…" caption="Page" />
 *   <ImageCard src="/images/b.webp" alt="…" caption="Toolbar" />
 * </ImageCarousel>
 */
export function ImageCarousel({ children }: ImageCarouselProps) {
  const slides = Children.toArray(children).filter((child) =>
    isValidElement<{ caption?: string }>(child)
  ) as React.ReactElement<{ caption?: string }>[];
  const track = useRef<HTMLDivElement>(null);
  const names = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  if (slides.length === 0) return null;

  const go = (i: number) => {
    const el = track.current;
    if (!el) return;
    const next = Math.max(0, Math.min(slides.length - 1, i));
    el.scrollTo({ left: next * el.clientWidth, behavior: 'smooth' });
  };

  const onScroll = () => {
    const el = track.current;
    if (!el) return;
    const i = Math.round(el.scrollLeft / el.clientWidth);
    if (i === index) return;
    setIndex(i);
    names.current
      ?.querySelector<HTMLElement>(`[data-slide="${i}"]`)
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
  };

  const arrow =
    'absolute top-1/2 z-10 flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-glass-border bg-background/90 text-text-primary shadow-sm backdrop-blur-md transition-opacity hover:opacity-90 disabled:pointer-events-none disabled:opacity-0';

  return (
    <div className="not-prose my-8" role="region" aria-roledescription="карусель">
      <div
        ref={names}
        className="mb-3 flex gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {slides.map((slide, i) => (
          <button
            key={i}
            type="button"
            data-slide={i}
            aria-current={i === index}
            onClick={() => go(i)}
            className={`shrink-0 cursor-pointer rounded-full px-3 py-1 text-[13px] font-medium whitespace-nowrap transition-colors select-none ${
              i === index
                ? 'bg-primary/10 text-primary'
                : 'text-text-secondary hover:text-text-primary'
            }`}
          >
            {slide.props.caption ?? i + 1}
          </button>
        ))}
      </div>

      <div className="relative">
        <div
          ref={track}
          onScroll={onScroll}
          className="flex snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {slides.map((slide, i) => (
            <div
              key={i}
              role="group"
              aria-roledescription="слайд"
              aria-label={`${i + 1} из ${slides.length}`}
              className="w-full shrink-0 snap-center px-px [&>div:first-child]:my-0!"
            >
              {slide}
            </div>
          ))}
        </div>
        <button
          type="button"
          aria-label="Назад"
          disabled={index === 0}
          onClick={() => go(index - 1)}
          className={`${arrow} left-3`}
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <button
          type="button"
          aria-label="Вперёд"
          disabled={index === slides.length - 1}
          onClick={() => go(index + 1)}
          className={`${arrow} right-3`}
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
