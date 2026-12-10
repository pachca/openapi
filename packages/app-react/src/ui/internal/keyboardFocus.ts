import { useEffect, useState, type FocusEvent } from "react";
import { focusByKeyboard, listen } from "./tip.js";

interface KeyboardFocus {
  /** Фокус на поле пришёл с клавиатуры */
  keyboard: boolean;
  onFocus: ((event: FocusEvent<HTMLElement>) => void) | undefined;
  onBlur: ((event: FocusEvent<HTMLElement>) => void) | undefined;
}

const typed = (target: EventTarget) => target instanceof HTMLTextAreaElement || (target instanceof HTMLInputElement && target.classList.contains("pui-control-input"));

/**
 * Поле только для чтения: обводка фокуса видна, только когда на него перешли с клавиатуры. После нажатия мышью или пальцем её нет,
 * как у поля только для чтения в вебе. `:focus-visible` тут не помогает: браузер считает его у любого поля ввода.
 */
export function useKeyboardFocus(enabled: boolean | undefined): KeyboardFocus {
  const [keyboard, setKeyboard] = useState(false);
  useEffect(() => {
    if (enabled) listen();
  }, [enabled]);
  if (!enabled) return { keyboard: false, onFocus: undefined, onBlur: undefined };
  return {
    keyboard,
    onFocus: (event) => {
      if (typed(event.target)) setKeyboard(focusByKeyboard());
    },
    onBlur: (event) => {
      if (typed(event.target)) setKeyboard(false);
    },
  };
}
