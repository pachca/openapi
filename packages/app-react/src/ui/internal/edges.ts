import { useEffect, useState, type RefObject } from "react";

/**
 * Помещается ли содержимое по ширине. Пока нет, элемент получает `data-before` и `data-after`: с какой стороны
 * есть ещё. Ответ «не помещается» нужен, чтобы до прокрутки добраться клавиатурой.
 * `shown` меняется, когда элемент появляется или пропадает: тогда наблюдение начинается заново.
 */
export function useEdges(box: RefObject<HTMLElement | null>, shown = true): boolean {
  const [overflow, setOverflow] = useState(false);
  useEffect(() => {
    const el = box.current;
    if (!el) return setOverflow(false);
    const update = () => {
      const rest = el.scrollWidth - el.clientWidth;
      setOverflow(rest > 1);
      el.toggleAttribute("data-before", rest > 1 && el.scrollLeft > 1);
      el.toggleAttribute("data-after", rest > 1 && rest - el.scrollLeft > 1);
    };
    update();
    el.addEventListener("scroll", update, { passive: true });
    const observer = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(update);
    observer?.observe(el);
    if (el.firstElementChild) observer?.observe(el.firstElementChild);
    // Вкладка или число появились после загрузки: сам ряд и его первый элемент размера не меняют
    const content = typeof MutationObserver === "undefined" ? undefined : new MutationObserver(update);
    content?.observe(el, { subtree: true, childList: true, characterData: true });
    return () => {
      el.removeEventListener("scroll", update);
      observer?.disconnect();
      content?.disconnect();
    };
  }, [box, shown]);
  return overflow;
}
