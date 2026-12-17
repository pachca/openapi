import { createContext, useContext, type ReactNode } from "react";
import { GroupContext, InlineContext } from "./group.js";
import { PlaceContext } from "./place.js";

interface DialogHandle {
  /** Закрыть это окно. После того как оно закрылось, ничего не делает: чужое окно поздний ответ не тронет */
  close: () => void;
  /** Место для кнопок под прокруткой окна: `Form` рисует их туда порталом и связывает с собой атрибутом `form`. Без места рисует под полями */
  footer: HTMLElement | null;
  /** Панель `Sheet`: кнопка формы стоит под полями слева, как на экране (внизу справа кнопки бывают только у окна), а у `Tabs` есть поиск под вкладками */
  flow?: boolean;
}

const DialogContext = createContext<DialogHandle | null>(null);

/** Содержимое окна или панели. Вид группы кнопок и место, откуда их открыли (`ButtonGroup`, строка фильтров), на содержимое не действуют. */
export function DialogScope({ handle, children }: { handle: DialogHandle; children: ReactNode }) {
  return (
    <GroupContext value={false}>
      <InlineContext value={false}>
        <PlaceContext value={null}>
          <DialogContext value={handle}>{children}</DialogContext>
        </PlaceContext>
      </InlineContext>
    </GroupContext>
  );
}

/** Ближайшее окно (`Dialog` или `Popover`) вокруг. Вне окна `null`. */
export const useDialog = (): DialogHandle | null => useContext(DialogContext);
