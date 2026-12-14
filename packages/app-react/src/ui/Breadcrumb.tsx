import { Fragment, type ReactElement } from "react";
import { Icon } from "./Icon.js";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";
import { withRender } from "./internal/slot.js";

export interface BreadcrumbItem {
  /** Название уровня */
  label: string;
  /** Ссылка роутера на этот уровень: `<Link to="/projects" />`. У последнего уровня, где сотрудник сейчас, ссылки нет */
  render?: ReactElement;
}

export interface BreadcrumbProps extends Base<HTMLElement> {
  /** Путь от корня до текущей страницы, последним текущая */
  items: readonly BreadcrumbItem[];
  /** Имя навигации для экранного диктора. @default "Путь" */
  ariaLabel?: string;
}

/** Где сотрудник сейчас и как вернуться на уровень выше: «Проекты / Офис / Заявка». В узком месте остаются два последних уровня, остальные прячутся за многоточием. Для одного шага назад к списку берите `back` у `Card`. */
export function Breadcrumb({ items, ariaLabel: label = "Путь", className, style, id, ref }: BreadcrumbProps) {
  if (items.length === 0) return null;
  return (
    <nav ref={ref} id={id} className={cx("pui-breadcrumb", className)} style={style} aria-label={label}>
      <ol className="pui-breadcrumb-list">
        {items.map((item, index) => {
          const last = index === items.length - 1;
          return (
            <Fragment key={index}>
              {index === 1 && items.length > 2 && (
                <li className="pui-breadcrumb-more" aria-hidden="true">
                  …
                  <Icon name="chevron-right" size={16} />
                </li>
              )}
              <li className="pui-breadcrumb-item" data-far={index < items.length - 2 || undefined}>
                {last || !item.render ? (
                  <span className="pui-breadcrumb-text" aria-current={last ? "page" : undefined} title={item.label}>
                    {item.label}
                  </span>
                ) : (
                  withRender(item.render, { className: "pui-breadcrumb-link", children: item.label, title: item.label })
                )}
                {!last && <Icon name="chevron-right" size={16} />}
              </li>
            </Fragment>
          );
        })}
      </ol>
    </nav>
  );
}
