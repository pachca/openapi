import { useLayoutEffect, useReducer, type MouseEvent, type RefObject, type SyntheticEvent } from "react";

/**
 * Раздел `details`, которым управляет компонент, а не браузер: нажатие на заголовок меняет состояние,
 * а открытие самим браузером (поиск по странице раскрывает найденное) сообщается как обычное.
 * Если приложение не приняло новое состояние, раздел возвращается к прежнему.
 */
export function useDetails(root: RefObject<Element | null>, opened: (index: number) => boolean): {
  /** Нажатие на `summary` (`onClickCapture`, чтобы отказ браузеру успел раньше него): не дать браузеру переключить раздел самому */
  press: (event: MouseEvent, toggle: () => void) => void;
  /** Событие `toggle`: открыл или закрыл браузер, а не мы */
  sync: (event: SyntheticEvent<HTMLDetailsElement>, expected: boolean, report: (open: boolean) => void) => void;
} {
  const [, refresh] = useReducer((n: number) => n + 1, 0);

  // React меняет атрибут `open` только когда меняется свойство: отказ приложения вернуть руками
  useLayoutEffect(() => {
    const all = root.current?.matches("details") ? [root.current] : [...(root.current?.querySelectorAll(":scope > details") ?? [])];
    all.forEach((details, index) => {
      const want = opened(index);
      if ((details as HTMLDetailsElement).open !== want) (details as HTMLDetailsElement).open = want;
    });
  });

  return {
    press: (event, toggle) => {
      // Кнопка или ссылка в заголовке нажимается сама, раздел не трогает
      const inner = (event.target as Element).closest("a, button, input, select, textarea, label");
      if (inner && inner !== event.currentTarget && event.currentTarget.contains(inner)) return;
      event.preventDefault();
      toggle();
    },
    sync: (event, expected, report) => {
      const now = event.currentTarget.open;
      if (now === expected) return;
      report(now);
      refresh();
    },
  };
}
