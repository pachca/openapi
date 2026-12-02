import { createContext, useContext, type ReactNode } from "react";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";

export interface PageProps extends Base<HTMLDivElement> {
  /** Содержимое экрана: блоки идут друг под другом с отступами, свои отступы не нужны */
  children?: ReactNode;
  /** Вкладки слева в верхней строке: `Tabs` или `NavTabs` */
  tabs?: ReactNode;
  /** Кнопки справа в верхней строке, главная последней. Когда приложение открыто в сайдбаре или в мобильном приложении Пачки, а значок есть у каждой, остаются только значки */
  actions?: ReactNode;
  /** Ширина содержимого: `wide` 1120, `narrow` 800 для форм и настроек, `full` во всё окно. Экран со своей шириной оборачивает себя во вложенный `<Page width="narrow">`, он только сужает колонку общего. @default "wide" */
  width?: "wide" | "narrow" | "full";
}

const Inside = createContext(false);

/** Экран приложения: верхняя строка с вкладками и кнопками и прокручиваемое содержимое. Шапку с названием рисует Пачка. */
export function Page({ children, tabs, actions, width = "wide", className, ...rest }: PageProps) {
  const inside = useContext(Inside);
  const Body = inside ? "div" : "main";
  return (
    <Inside value={true}>
      <div {...rest} className={cx("pui-page", inside && "pui-page-inside", className)}>
        {(tabs || actions) && (
          <div className="pui-page-head">
            {tabs && <div className="pui-page-tabs">{tabs}</div>}
            {actions && <div className="pui-page-actions">{actions}</div>}
          </div>
        )}
        <Body className="pui-page-body" data-scroll-restoration-id={inside ? undefined : "pui-page"}>
          <div className={cx("pui-page-column", `pui-page-${width}`)}>{children}</div>
        </Body>
      </div>
    </Inside>
  );
}
