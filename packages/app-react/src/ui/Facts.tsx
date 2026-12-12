import type { ReactNode } from "react";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";
import { isEmpty } from "./internal/empty.js";

export interface Fact {
  /** Что это: «Срок», «Сумма» */
  label: string;
  /** Значение: текст, `Person`, `Badge`. Пустое показано как «—» */
  value: ReactNode;
}

export interface FactsProps extends Base<HTMLDListElement> {
  /** Строки «что: значение» */
  items: readonly Fact[];
}

/** Сведения о записи: название слева, значение справа. Длинное значение переходит под название. */
export function Facts({ items, className, ...rest }: FactsProps) {
  return (
    <dl {...rest} className={cx("pui-facts", className)}>
      {items.map((item, index) => (
        <div key={index} className="pui-fact">
          <dt>{item.label}</dt>
          <dd>{isEmpty(item.value) ? "—" : item.value}</dd>
        </div>
      ))}
    </dl>
  );
}
