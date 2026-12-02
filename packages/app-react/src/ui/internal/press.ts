import type { MouseEvent } from "react";

const CONTROLS =
  'a, button, input, select, textarea, label, summary, [contenteditable="true"], [role="button"], [role="checkbox"], [role="switch"], [role="radio"], [role="combobox"]';

/**
 * Нажата ли сама строка или карточка: не кнопка, ссылка или поле внутри неё, не окно, открытое из неё поверх страницы,
 * и не конец выделения текста. `own` это кнопка самой строки.
 */
export function pressedItself(event: MouseEvent<Element>, own: Element | null): boolean {
  const item = event.currentTarget;
  const target = event.target as Element;
  if (event.defaultPrevented || !item.contains(target)) return false;
  const control = target.closest(CONTROLS);
  if (control && control === own) return true;
  if (control && control !== item && item.contains(control)) return false;
  const selection = getSelection();
  return !selection || selection.isCollapsed || !item.contains(selection.anchorNode);
}
