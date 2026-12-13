import { createContext, useContext } from "react";

/** Шапка ближайшего экрана `Page` с заголовком: место для кнопки отправки формы. */
export interface PageHead {
  /** Место в шапке справа, после кнопок `actions`. `null`, пока шапка его не нарисовала */
  slot: HTMLElement | null;
  /** Попросить место: шапка держит его, пока оно кому-то нужно. Возвращает отказ от места */
  want: () => () => void;
}

export const PageHeadContext = createContext<PageHead | null>(null);

/** Шапка экрана вокруг. `null` вне `Page` с заголовком. */
export const usePageHead = (): PageHead | null => useContext(PageHeadContext);
