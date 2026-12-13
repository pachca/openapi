import { createContext, type RefObject } from "react";

/** Ряд кнопок под заголовком: меню из него встаёт по левому краю ряда, а не уезжает за панель. @internal */
export const HeadingRow = createContext<RefObject<HTMLDivElement | null> | null>(null);
