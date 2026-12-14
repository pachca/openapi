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

/** Шапка внешнего экрана `Page` для того, что стоит в его содержимом: экран раздела с заголовком рисует в ней свою шапку вместо общей, а `SearchInput` с `head` встаёт в её строку. */
export interface PageAround {
  /** Колонка содержимого внешнего экрана: `Page`, что стоит прямо в ней, это экран раздела целиком */
  column: HTMLElement | null;
  /** Шапка, отданная экрану раздела. `null`, пока её никто не занял */
  head: HTMLElement | null;
  /** Место поиска в шапке. `null`, пока шапка его не нарисовала */
  search: HTMLElement | null;
  /** Занять шапку целиком (`search` говорит, что в ней будет поиск) или место поиска. Шапка держит место, пока оно кому-то нужно. Возвращает отказ */
  take: (part: "head" | "search", search?: boolean) => () => void;
}

export const PageAroundContext = createContext<PageAround | null>(null);

/** Внешний экран вокруг. `null` вне `Page`. */
export const usePageAround = (): PageAround | null => useContext(PageAroundContext);
