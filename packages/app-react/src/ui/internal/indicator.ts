import { useLayoutEffect, useRef, type RefObject } from "react";
import { useEdges } from "./edges.js";

const INSET = 10; // черта уже вкладки на её отступы
const EDGE = 24; // растворённый край ряда: выбранная вкладка встаёт целиком перед ним

/** Черта под выбранной вкладкой: едет от прежней к новой. Выбранную находит по `aria-selected` или `aria-current`. Ряд, который не поместился, растворяется у края. */
export function useIndicator(list: RefObject<HTMLElement | null>): RefObject<HTMLSpanElement | null> {
  const bar = useRef<HTMLSpanElement>(null);
  useEdges(list);
  useLayoutEffect(() => {
    const row = list.current;
    const line = bar.current;
    if (!row || !line) return;
    let current: HTMLElement | null = null;
    let place = "";
    const update = () => {
      const tab = row.querySelector<HTMLElement>('[aria-selected="true"], [aria-current="page"]');
      line.style.transition = current && tab ? "" : "none";
      if (tab !== current) {
        if (current) size.unobserve(current);
        if (tab) size.observe(tab); // свой шрифт догрузился: ряд тот же, а вкладка стала шире
      }
      current = tab;
      line.hidden = !tab;
      if (!tab) return void (place = "");
      const left = tab.offsetLeft;
      const width = tab.offsetWidth;
      line.style.left = `${left + INSET}px`;
      line.style.width = `${Math.max(0, width - INSET * 2)}px`;
      // Прокручивает к выбранной, когда сменилась она, её место или ширина ряда, а прокрутку сотрудника не трогает
      const now = [left, width, row.clientWidth].join();
      if (now === place) return;
      place = now;
      const end = left + width + EDGE - row.clientWidth;
      if (left - EDGE < row.scrollLeft) row.scrollLeft = Math.max(0, left - EDGE);
      else if (end > row.scrollLeft) row.scrollLeft = Math.min(row.scrollWidth - row.clientWidth, end);
    };
    const size = new ResizeObserver(update);
    size.observe(row);
    update();
    // Ссылка роутера меняет aria-current сама, без перерисовки вкладок
    const changes = new MutationObserver(update);
    changes.observe(row, { subtree: true, childList: true, characterData: true, attributeFilter: ["aria-current", "aria-selected"] });
    return () => {
      changes.disconnect();
      size.disconnect();
    };
  }, [list]);
  return bar;
}
