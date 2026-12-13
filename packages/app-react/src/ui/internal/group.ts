import { createContext } from "react";

/** Кнопка стоит в `ButtonGroup`: там красной бывает только главная часть, `danger` у остальных не заливает. */
export const GroupContext = createContext(false);

/** Кнопка стоит в поле или среди номеров страниц, по своей подписи: там, как и в `ButtonGroup`, бывает маленькая `ghost`. */
export const InlineContext = createContext(false);
