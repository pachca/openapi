import { createContext, useContext, type ReactNode } from "react";
import { GroupContext, InlineContext } from "./group.js";

interface DialogHandle {
  /** Закрыть это окно. После того как оно закрылось, ничего не делает: чужое окно поздний ответ не тронет */
  close: () => void;
  /** Место для кнопок под прокруткой окна: `Form` рисует их туда порталом и связывает с собой атрибутом `form`. Без места рисует под полями */
  footer: HTMLElement | null;
  /** Панель `Sheet`: кнопка формы стоит под полями слева, как на экране. Внизу справа кнопки бывают только у окна */
  flow?: boolean;
}

const DialogContext = createContext<DialogHandle | null>(null);

/** Содержимое окна или панели. Вид группы кнопок, из которой их открыли (`ButtonGroup`), на кнопки внутри не действует. */
export function DialogScope({ handle, children }: { handle: DialogHandle; children: ReactNode }) {
  return (
    <GroupContext value={false}>
      <InlineContext value={false}>
        <DialogContext value={handle}>{children}</DialogContext>
      </InlineContext>
    </GroupContext>
  );
}

/** Ближайшее окно (`Dialog` или `Popover`) вокруг. Вне окна `null`. */
export const useDialog = (): DialogHandle | null => useContext(DialogContext);
