import { useLayoutEffect, type RefObject } from "react";
import { useEdges } from "./edges.js";

/** Ряд прокручивается вбок: края растворяются, выбранная кнопка не остаётся за краем. */
export function useRowScroll(row: RefObject<HTMLElement | null>, value: string): void {
  useEdges(row);
  useLayoutEffect(() => {
    const box = row.current;
    const chip = box?.querySelector(":checked")?.parentElement;
    if (!box || !chip || box.scrollWidth <= box.clientWidth) return;
    const left = chip.offsetLeft;
    if (left < box.scrollLeft) box.scrollLeft = left;
    else if (left + chip.offsetWidth > box.scrollLeft + box.clientWidth) box.scrollLeft = left + chip.offsetWidth - box.clientWidth;
  }, [row, value]);
}
