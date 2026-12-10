import { createContext, type AriaAttributes, type AriaRole } from "react";

/** Роль и связи строки поиска, когда она поле списка (`Command`): их получает сам `input`, у которого фокус, а не обёртка вокруг. */
export type SearchAriaProps = AriaAttributes & { role?: AriaRole };

export const SearchAria = createContext<SearchAriaProps | null>(null);
