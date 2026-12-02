import { createContext, useContext } from "react";

interface DialogHandle {
  /** Закрыть это окно. После того как оно закрылось, ничего не делает: чужое окно поздний ответ не тронет */
  close: () => void;
  /** Место для кнопок под прокруткой окна: `Form` рисует их туда порталом и связывает с собой атрибутом `form`. Без места рисует под полями */
  footer: HTMLElement | null;
}

/** Ближайшее окно (`Dialog` или `Popover`) вокруг. Вне окна `null`. */
export const DialogContext = createContext<DialogHandle | null>(null);

export const useDialog = (): DialogHandle | null => useContext(DialogContext);
