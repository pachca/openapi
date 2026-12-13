import type { ReactNode } from "react";
import { Icon } from "./Icon.js";
import type { IconName } from "./icons.js";
import type { Base, Tone } from "./internal/base.js";
import { cx } from "./internal/cx.js";

export interface BarListItem {
  /** Что измеряется: вариант опроса, отдел, причина отказа */
  label: string;
  /** Значение. Без него строка стоит кружком без полосы и числа: итоги ещё скрыты */
  value?: number;
  /** Значок перед названием: `check` у своего варианта, `trophy` у победителя */
  icon?: IconName;
  /** Цвет полосы, значка и числа: `blue` своё, `green` верное или первое место. @default "gray" */
  tone?: Tone;
}

export interface BarListProps extends Base<HTMLUListElement> {
  /** Что в списке: для экранного диктора, на экране не видно */
  label: string;
  /** Строки сверху вниз в том порядке, в каком их дали */
  items: readonly BarListItem[];
  /** От какого числа считать доли: с ним справа проценты и полоса от него. Без него справа сами значения, а полосы от наибольшего */
  total?: number;
  /** Сколько строк показать. Остальные одной строкой, её текст даёт `more` */
  max?: number;
  /** Подпись спрятанных строк по их числу: `(count) => "ещё " + count`. Без неё «ещё 2» */
  more?: (count: number) => ReactNode;
  /** У строк без значения квадрат вместо кружка: в опросе можно выбрать несколько */
  multiple?: boolean;
}

/**
 * Рейтинг полосками: в строке название, число или доля и тонкая полоса под ними. Для итогов опроса на карточке, отделов
 * в сводке, причин в отчёте. Не нажимается: голосуют в `Poll`, а сравнивают ряды в `BarChart`.
 */
export function BarList({ label, items, total, max, more, multiple, className, style, id, ref }: BarListProps) {
  const shown = max === undefined ? items : items.slice(0, max);
  const rest = items.length - shown.length;
  const top = total ?? Math.max(0, ...items.map((item) => item.value ?? 0));
  return (
    <ul ref={ref} id={id} style={style} className={cx("pui-bar-list", className)} aria-label={label}>
      {shown.map((item, i) => {
        const share = item.value !== undefined && top > 0 ? Math.min(item.value / top, 1) : 0;
        return (
          <li key={i} className={cx("pui-bar-list-row", `pui-bar-list-${item.tone ?? "gray"}`)}>
            <span className="pui-bar-list-head">
              <span className="pui-bar-list-label">
                {item.value === undefined && !item.icon && <span className={cx("pui-bar-list-dot", multiple && "pui-bar-list-dot-many")} />}
                {item.icon && <Icon name={item.icon} size={14} />}
                <span className="pui-bar-list-name">{item.label}</span>
              </span>
              {item.value !== undefined && (
                <span className="pui-bar-list-value">{total === undefined ? item.value.toLocaleString("ru-RU") : `${Math.round(share * 100)}%`}</span>
              )}
            </span>
            {item.value !== undefined && (
              <span className="pui-bar-list-track">
                <span className="pui-bar-list-fill" style={{ width: `${share * 100}%` }} />
              </span>
            )}
          </li>
        );
      })}
      {rest > 0 && <li className="pui-bar-list-more">{more ? more(rest) : `ещё ${rest}`}</li>}
    </ul>
  );
}
