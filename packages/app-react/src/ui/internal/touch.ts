/** Основной указатель палец: телефон или планшет. На компьютере с мышью и при отрисовке на сервере `false`. */
export const isTouch = (): boolean => typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;

/** Фокус пришёл с клавиатуры. Где браузер не знает `:focus-visible`, считается, что с клавиатуры. */
export function focusVisible(element: Element): boolean {
  try {
    return element.matches(":focus-visible");
  } catch {
    return true;
  }
}
