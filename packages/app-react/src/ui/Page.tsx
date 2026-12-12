import { createContext, useContext, useLayoutEffect, useRef, type ReactNode } from "react";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";

export interface PageProps extends Base<HTMLDivElement> {
  /** Содержимое экрана: блоки идут друг под другом с отступами, свои отступы не нужны */
  children?: ReactNode;
  /** Заголовок экрана слева в верхней строке, например «Участники». Занимает всё свободное место, длинный обрезается многоточием. С `title` шапка из двух строк: сверху заголовок, поиск и кнопки, ниже вкладки, а в узком окне (не шире 700 пикселей, как в вебе) поиск уходит третьей строкой. Без `title` вкладки стоят на месте заголовка, в одной строке с поиском и кнопками */
  title?: ReactNode;
  /** Поиск в верхней строке: `SearchInput`, ширина до 360 пикселей, справа от заголовка или вкладок и слева от кнопок. В узком окне уходит строкой под вкладки на всю ширину */
  search?: ReactNode;
  /** Вкладки: `Tabs` или `NavTabs`. Без `title` слева в верхней строке, с `title` второй строкой */
  tabs?: ReactNode;
  /** Кнопки справа в верхней строке, главная последней. В узкой шапке значками становятся кнопки с `compactIcon`, а в шапке без `title` не шире 512 пикселей любые кнопки, если значок есть у каждой */
  actions?: ReactNode;
  /** Ширина содержимого, как в вебе Пачки. `full` во всё окно с отступами 20 пикселей (в узком месте 12): списки, таблицы, доски, витрины, где много записей. `narrow` колонка до 800 пикселей по центру: одна запись, настройки, форма. Экран со своей шириной оборачивает себя во вложенный `<Page width="narrow">`, он только сужает колонку общего. @default "full" */
  width?: "full" | "narrow";
}

const Inside = createContext(false);

/** Экран приложения: шапка и прокручиваемое содержимое. Шапка из одной строки (вкладки слева, поиск, кнопки справа) или, с `title`, из двух: сверху заголовок, поиск и кнопки, ниже вкладки. Шапку с названием приложения рисует Пачка. */
export function Page({ children, title, search, tabs, actions, width = "full", className, ...rest }: PageProps) {
  const inside = useContext(Inside);
  const Body = inside ? "div" : "main";
  const rows = Boolean(title);
  const head = useRef<HTMLDivElement>(null);
  const hasHead = !rows && Boolean(tabs || search || actions);
  // Шапка без заголовка: когда кнопки (и поиск) не поместились рядом со вкладками и перенеслись строкой ниже, место кнопок Пачки «⋯ ✕»
  // нужно только первой строке. Перенос решает сам flex-wrap по ширине содержимого, из CSS его не узнать: шапка ставит себе data-wrapped.
  // Мерится шапка без признака, поэтому ответ зависит только от ширины, и признак сам перенос не меняет и не мигает на границе
  useLayoutEffect(() => {
    const element = head.current;
    if (!element || typeof ResizeObserver === "undefined") return;
    const tabsElement = element.querySelector<HTMLElement>(":scope > .pui-page-tabs");
    const measure = () => {
      element.removeAttribute("data-wrapped");
      const rest = [...element.querySelectorAll<HTMLElement>(":scope > .pui-page-search, :scope > .pui-page-actions")];
      const wrapped = !!tabsElement && rest.length > 0 && rest.every((item) => item.offsetTop >= tabsElement.offsetTop + tabsElement.offsetHeight);
      element.toggleAttribute("data-wrapped", wrapped);
    };
    measure();
    const resize = new ResizeObserver(measure);
    resize.observe(element);
    for (const child of element.children) resize.observe(child);
    return () => resize.disconnect();
  }, [hasHead, search !== undefined, actions !== undefined, tabs !== undefined]);
  return (
    <Inside value={true}>
      <div {...rest} className={cx("pui-page", inside && "pui-page-inside", className)}>
        {rows ? (
          <div className={cx("pui-page-head pui-page-head-rows", Boolean(search) && "pui-page-head-search")}>
            <div className="pui-page-bar">
              {title && <div className="pui-page-title">{title}</div>}
              {search && <div className="pui-page-search">{search}</div>}
              {actions && <div className="pui-page-actions">{actions}</div>}
            </div>
            {tabs && <div className="pui-page-tabs">{tabs}</div>}
          </div>
        ) : (
          (tabs || search || actions) && (
            <div ref={head} className={cx("pui-page-head", Boolean(search) && "pui-page-head-search")}>
              {tabs && <div className="pui-page-tabs">{tabs}</div>}
              {search && <div className="pui-page-search">{search}</div>}
              {actions && <div className="pui-page-actions">{actions}</div>}
            </div>
          )
        )}
        <Body className="pui-page-body" data-scroll-restoration-id={inside ? undefined : "pui-page"}>
          <div className={cx("pui-page-column", `pui-page-${width}`)}>{children}</div>
        </Body>
      </div>
    </Inside>
  );
}
