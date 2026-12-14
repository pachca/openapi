import { useLayoutEffect, type RefObject } from "react";
import { useEdges } from "./edges.js";

// Ширина растворённого края в 50-choices.css: выбранная кнопка встаёт целиком перед ним
const EDGE = 24;

/** Ряд прокручивается вбок: края растворяются, выбранная кнопка не остаётся за краем. */
export function useRowScroll(row: RefObject<HTMLElement | null>, value: string): void {
  useEdges(row);
  useLayoutEffect(() => {
    const box = row.current;
    const chip = box?.querySelector(":checked")?.parentElement;
    if (!box || !chip || box.scrollWidth <= box.clientWidth) return;
    const left = chip.offsetLeft;
    if (left - EDGE < box.scrollLeft) box.scrollLeft = left - EDGE;
    else if (left + chip.offsetWidth + EDGE > box.scrollLeft + box.clientWidth) box.scrollLeft = left + chip.offsetWidth + EDGE - box.clientWidth;
  }, [row, value]);
}
