import { createContext } from "react";

/** Кнопка стоит в `ButtonGroup`: там красной бывает только главная часть, `danger` у остальных не заливает. */
export const GroupContext = createContext(false);
