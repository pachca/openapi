import { createContext, useContext } from "react";

/**
 * Где стоит компонент: от места зависят его вид и размер по умолчанию, свойство автора важнее.
 * `filters` строка фильтров `Toolbar`, `sheet` содержимое панели, `record` кнопки под названием записи, `media` картинка над ним,
 * `footer` строки-действия внизу карточки и панели, `row` строка списка или таблицы, `banner` кнопки плашки. `null` обычное место.
 */
export type Place = "filters" | "sheet" | "record" | "media" | "footer" | "row" | "banner" | null;

export const PlaceContext = createContext<Place>(null);

export const usePlace = (): Place => useContext(PlaceContext);
