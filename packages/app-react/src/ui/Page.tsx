import { createContext, useCallback, useContext, useMemo, useState, type ReactElement, type ReactNode } from "react";
import { IconButton } from "./IconButton.js";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";
import { PageHeadContext, usePageHead, type PageHead } from "./internal/pageHead.js";
import { warnOnce } from "./internal/warn.js";

export interface PageProps extends Base<HTMLDivElement> {
  /** Содержимое экрана: блоки идут друг под другом с отступами, свои отступы не нужны */
  children?: ReactNode;
  /** Заголовок экрана слева в верхней строке, например «Участники». Занимает всё свободное место, длинный обрезается многоточием. С `title` шапка из двух строк: сверху заголовок, поиск и кнопки, ниже вкладки, а в узком окне (не шире 700 пикселей) поиск уходит третьей строкой. Без `title` вкладки стоят на месте заголовка, в одной строке с поиском и кнопками */
  title?: ReactNode;
  /** Ссылка роутера назад к списку: `back={<Link to="/polls" />}`. Слева от заголовка серая стрелка «Назад»: для экрана записи со своей шапкой, когда вкладок разделов над ним нет. Нужен `title` */
  back?: ReactElement;
  /** Поиск в верхней строке: `SearchInput`, ширина до 360 пикселей, справа от заголовка или вкладок и слева от кнопок. В узком окне уходит строкой под вкладки на всю ширину. Без `title` и вкладок шапка из поиска и кнопок: поиск слева по краю содержимого и в узком окне остаётся в одной строке с кнопками, те, у кого есть значок, становятся значками. Здесь напишите в `placeholder` поиска, что ищут: «Поиск заявок…» */
  search?: ReactNode;
  /** Вкладки: `Tabs` или `NavTabs`. Без `title` слева в верхней строке, с `title` второй строкой */
  tabs?: ReactNode;
  /** Кнопки справа в верхней строке, главная последней. Кнопку отправки формы сюда ставит сама `Form` с `head`. Вкладки и кнопки всегда в одной строке: тесно, вкладки сжимаются и прокручиваются, а поиск в узком окне уходит строкой ниже. В узкой шапке значками становятся кнопки с `compactIcon`, а в шапке без `title` не шире 700 пикселей любые кнопки, если значок есть у каждой */
  actions?: ReactNode;
  /** Ширина содержимого. `full` во всё окно с отступами 20 пикселей (в узком месте 12): списки, таблицы, доски, витрины, где много записей. `narrow` колонка до 800 пикселей по центру: одна запись, настройки, форма. Экран со своей шириной оборачивает себя во вложенный `<Page width="narrow">`, он только сужает колонку общего. @default "full" */
  width?: "full" | "narrow";
}

const Inside = createContext(false);

/** Экран приложения: шапка и прокручиваемое содержимое. Шапка из одной строки (вкладки слева, поиск, кнопки справа) или, с `title`, из двух: сверху заголовок, поиск и кнопки, ниже вкладки. Над приложением Пачка на компьютере шапку не рисует, только кнопки «⋯ ✕» в правом верхнем углу: `Page` обходит их сам. */
export function Page({ children, title, back, search, tabs, actions, width = "full", className, ...rest }: PageProps) {
  const inside = useContext(Inside);
  if (back && !title) warnOnce("Page: back работает только вместе с title. Без заголовка стрелку «Назад» не к чему поставить");
  const Body = inside ? "div" : "main";
  const rows = Boolean(title);
  // Место в шапке для кнопки отправки формы (`Form` с `head`): рисуется, пока форма его просит. Экран без заголовка отдаёт шапку экрана вокруг
  const outer = usePageHead();
  const [wanted, setWanted] = useState(0);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const want = useCallback(() => {
    setWanted((n) => n + 1);
    return () => setWanted((n) => n - 1);
  }, []);
  const own = useMemo<PageHead>(() => ({ slot, want }), [slot, want]);
  const head = rows ? own : outer;
  return (
    <Inside value={true}>
      <div {...rest} className={cx("pui-page", inside && "pui-page-inside", className)}>
        {rows ? (
          <div className={cx("pui-page-head pui-page-head-rows", Boolean(search) && "pui-page-head-search")}>
            <div className="pui-page-bar">
              {back ? (
                // Стрелка: серый IconButton 28 с chevron-left перед заголовком, через 12 от него, как в шапке страницы Пачки
                <div className="pui-page-title pui-page-title-back">
                  <IconButton icon="chevron-left" label="Назад" render={back} />
                  <span className="pui-page-title-text">{title}</span>
                </div>
              ) : (
                title && <div className="pui-page-title">{title}</div>
              )}
              {search && <div className="pui-page-search">{search}</div>}
              {(actions || wanted > 0) && (
                <div className="pui-page-actions">
                  {actions}
                  {wanted > 0 && <div className="pui-page-submit" ref={setSlot} />}
                </div>
              )}
            </div>
            {tabs && <div className="pui-page-tabs">{tabs}</div>}
          </div>
        ) : (
          (tabs || search || actions) && (
            <div className={cx("pui-page-head", Boolean(search) && "pui-page-head-search", Boolean(search) && !tabs && "pui-page-head-solo")}>
              {tabs && <div className="pui-page-tabs">{tabs}</div>}
              {search && <div className="pui-page-search">{search}</div>}
              {actions && <div className="pui-page-actions">{actions}</div>}
            </div>
          )
        )}
        <Body className="pui-page-body" data-scroll-restoration-id={inside ? undefined : "pui-page"}>
          <PageHeadContext value={head}>
            <div className={cx("pui-page-column", `pui-page-${width}`)}>{children}</div>
          </PageHeadContext>
        </Body>
      </div>
    </Inside>
  );
}
