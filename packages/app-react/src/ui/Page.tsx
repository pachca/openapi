import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useState, type ReactElement, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { IconButton } from "./IconButton.js";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";
import { PageAroundContext, PageHeadContext, usePageAround, usePageHead, type PageAround, type PageHead } from "./internal/pageHead.js";
import { useOwnRef } from "./internal/refs.js";
import { warnOnce } from "./internal/warn.js";

export interface PageProps extends Base<HTMLDivElement> {
  /** Содержимое экрана: блоки идут друг под другом с отступами, свои отступы не нужны */
  children?: ReactNode;
  /** Заголовок экрана слева в верхней строке, например «Участники». Занимает всё свободное место, длинный обрезается многоточием. С `title` шапка из двух строк: сверху заголовок, поиск и кнопки, ниже вкладки, а в узком окне (не шире 700 пикселей) поиск уходит третьей строкой. Без `title` вкладки стоят на месте заголовка, в одной строке с поиском и кнопками. Экран раздела с `title` под общим `Page` с вкладками рисует свою шапку на месте общей: заголовок, стрелка `back` и кнопки встают вместо вкладок приложения, отдельного маршрута вне вкладок для этого не нужно */
  title?: ReactNode;
  /** Ссылка роутера назад к списку: `back={<Link to="/polls" />}`. Слева от заголовка серая стрелка «Назад», как в шапке «Редактирование бота» в Пачке. Для экрана, в котором работают: настройки одного типа, длинная форма, опрос, доска. Под общими вкладками он занимает шапку приложения сам. Подробности записи так не открывают: для них панель `Sheet` поверх списка. Нужен `title` */
  back?: ReactElement;
  /** Поиск в верхней строке: `SearchInput`, ширина до 360 пикселей, справа от заголовка или вкладок и слева от кнопок. В узком окне уходит строкой под вкладки на всю ширину. Без `title` и вкладок шапка из поиска и кнопок: поиск слева по краю содержимого и в узком окне остаётся в одной строке с кнопками, те, у кого есть значок, становятся значками. Поиск одного раздела под общими вкладками ставит в эту же шапку сам `SearchInput` с `head` */
  search?: ReactNode;
  /** Вкладки: `Tabs` или `NavTabs`. Без `title` слева в верхней строке, с `title` второй строкой */
  tabs?: ReactNode;
  /** Кнопки справа в верхней строке, главная последней. Кнопку отправки формы сюда ставит сама `Form` с `head`. Без `title` вкладки и кнопки в одной строке, при тесноте вкладки сжимаются и прокручиваются, а поиск в узком окне уходит строкой ниже. В узкой шапке (не шире 700 пикселей) с `title` значками становятся кнопки с `narrowIcon` без `icon` (кнопка с `icon` остаётся с подписью), и рядом с заголовком в сайдбаре помещаются две такие кнопки, остальное в `Menu` с `trigger={<Button>Ещё</Button>}`. Значок в шапке лежит в кнопке с рамкой и тенью: без подписи он может быть, без кнопки нет, поэтому `IconButton` и «…» сюда не ставят. Без `title` значками становятся любые кнопки, если значок (`icon` или `narrowIcon`) есть у каждой, а иначе кнопки остаются с подписью и при тесноте уходят строкой под вкладки. Что не помещается, `Page` называет предупреждением в консоли */
  actions?: ReactNode;
  /** Ширина содержимого. `full` во всё окно с отступами 20 пикселей: списки, таблицы, доски, витрины, где много записей. `narrow` колонка до 800 пикселей по центру: одна запись, настройки, форма. Экран со своей шириной оборачивает себя во вложенный `<Page width="narrow">`, он только сужает колонку общего. @default "full" */
  width?: "full" | "narrow";
}

const Inside = createContext(false);

// Кнопки шапки, которые в узком окне становятся значками. Стражи фокуса и aria-owns base-ui рядом с кнопкой открытого меню кнопками не считаются
const ICONIC = ".pui-icon-button, .pui-button-with-icon, .pui-button-compact, [data-base-ui-focus-guard], [aria-owns]";

/** Экран приложения: шапка и прокручиваемое содержимое. Шапку по умолчанию дают каждому рабочему приложению, и из одного экрана тоже: в ней своё место у вкладок, заголовка, поиска и кнопок. Игре или холсту на весь экран она не нужна. Шапка из одной строки (вкладки слева, поиск, кнопки справа) или, с `title`, из двух: сверху заголовок, поиск и кнопки, ниже вкладки. Над приложением Пачка на компьютере шапку не рисует, только кнопку с иконкой приложения в правом верхнем углу. В её меню есть и «Закрыть приложение». `Page` обходит эту кнопку сам. Шапка у приложения одна: экран с `title` и `back` (настройки, длинная форма), стоящий прямо в общем `Page`, занимает её вместо вкладок, поиск раздела встаёт в неё через `SearchInput` с `head`. Второй ряд вкладок под шапкой не ставят: вид внутри раздела переключает `Segments` в `Toolbar`. */
export function Page({ children, title, back, search, tabs, actions, width = "full", className, ref, ...rest }: PageProps) {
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
  // Шапка внешнего экрана для того, что в нём: экран раздела с заголовком рисует в ней свою шапку вместо общих вкладок,
  // а `SearchInput` с `head` встаёт в её строку. Раздаёт её только внешний экран, вложенные передают дальше
  const around = usePageAround();
  const [column, setColumn] = useState<HTMLElement | null>(null);
  const [given, setGiven] = useState<HTMLElement | null>(null);
  const [place, setPlace] = useState<HTMLElement | null>(null);
  const [taken, setTaken] = useState({ head: 0, search: 0, withSearch: 0 });
  const take = useCallback((part: "head" | "search", withSearch = false) => {
    const step = (by: number) => setTaken((n) => ({ ...n, [part]: n[part] + by, withSearch: n.withSearch + (part === "head" && withSearch ? by : 0) }));
    step(1);
    return () => step(-1);
  }, []);
  const mine = useMemo<PageAround>(() => ({ column, head: given, search: place, take }), [column, given, place, take]);
  // Экран раздела целиком: стоит прямо в колонке внешнего экрана. `Page` глубже, например в карточке, остаётся блоком на своём месте
  const [root, attach] = useOwnRef(ref);
  const [whole, setWhole] = useState(false);
  const outerColumn = around?.column;
  useLayoutEffect(() => {
    setWhole(Boolean(inside && outerColumn && root.current?.parentElement === outerColumn));
  }, [inside, outerColumn, root]);
  const lifted = whole && rows;
  // Значок в шапке всегда в кнопке с рамкой и тенью: голый `IconButton` и «…» среди кнопок шапки теряются
  useEffect(() => {
    const top = [...(root.current?.children ?? [])].find((part) => part.classList.contains("pui-page-head"));
    // Кнопки экрана с title могут стоять в шапке внешнего Page (экран под разделом): их ряд известен по ref
    const rows = [top && [...top.children].find((part) => part.classList.contains("pui-page-actions")), buttons];
    if (rows.some((row) => row?.querySelector(":scope > .pui-icon-button, :scope > .pui-page-submit > .pui-icon-button")))
      warnOnce("Page: в шапке значок без кнопки (`IconButton` или `Menu` без trigger). Значок в шапке кладут в `Button`: `<Button icon=\"file-output\">Экспорт</Button>`, в узкой шапке от неё остаётся значок в рамке. Несколько редких действий уберите в `Menu` с `trigger={<Button>Ещё</Button>}`");
  });
  // Шапка без заголовка со вкладками: кнопка без значка в узком окне остаётся с подписью, и кнопки уходят строкой под вкладки
  useEffect(() => {
    const top = [...(root.current?.children ?? [])].find((part) => part.classList.contains("pui-page-head"));
    if (!top || top.classList.contains("pui-page-head-rows")) return;
    const parts = [...top.children];
    const row = parts.find((part) => part.classList.contains("pui-page-actions"));
    if (!row || !parts.some((part) => part.classList.contains("pui-page-tabs"))) return;
    if ([...row.children].some((part) => !part.matches(ICONIC)))
      warnOnce("Page: в шапке со вкладками и без title не у каждой кнопки есть значок. В узком окне (до 700 пикселей) кнопки тогда остаются с подписью и уходят строкой под вкладки. Дайте каждой `icon` или `narrowIcon`, редкие уберите в `Menu`");
  });
  // Шапка с заголовком: кнопки, которым не хватило места рядом с ним, переносятся строкой ниже в своей ячейке, и шапка растёт.
  // Перенос виден по кнопке, которая начинается ниже конца другой: в одной строке они выровнены по середине и разной высоты
  const [buttons, setButtons] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (!buttons || typeof ResizeObserver === "undefined") return;
    const measure = () => {
      const parts = [...buttons.children]
        .flatMap((part) => (part.classList.contains("pui-page-submit") ? [...part.children] : [part]))
        .filter((part): part is HTMLElement => part instanceof HTMLElement && !part.matches("[data-base-ui-focus-guard], [aria-owns]") && part.offsetHeight > 0);
      const end = Math.min(...parts.map((part) => part.offsetTop + part.offsetHeight));
      if (parts.some((part) => part.offsetTop >= end))
        warnOnce("Page: кнопки шапки не помещаются в строку рядом с title и переносятся. В узком окне рядом с заголовком помещаются две кнопки с `narrowIcon` (кнопка с `icon` остаётся с подписью): остальное уберите в `Menu` с `trigger={<Button>Ещё</Button>}`");
    };
    const observer = new ResizeObserver(measure);
    observer.observe(buttons);
    return () => observer.disconnect();
  }, [buttons]);
  const takeAround = around?.take;
  const wantsSearch = Boolean(search) || taken.search > 0;
  useLayoutEffect(() => (lifted ? takeAround?.("head", wantsSearch) : undefined), [lifted, takeAround, wantsSearch]);
  const bar = (
    <>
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
        {wantsSearch && (
          <div className="pui-page-search" ref={setPlace}>
            {search}
          </div>
        )}
        {(actions || wanted > 0) && (
          <div className="pui-page-actions" ref={setButtons}>
            {actions}
            {wanted > 0 && <div className="pui-page-submit" ref={setSlot} />}
          </div>
        )}
      </div>
      {tabs && <div className="pui-page-tabs">{tabs}</div>}
    </>
  );
  return (
    <Inside value={true}>
      <div {...rest} ref={attach} className={cx("pui-page", inside && "pui-page-inside", className)}>
        {taken.head > 0 ? (
          // Шапку занял экран раздела: заголовок, стрелку, кнопки и вкладки рисует он
          <div key="given" className={cx("pui-page-head pui-page-head-rows", taken.withSearch > 0 && "pui-page-head-search")} ref={setGiven} />
        ) : lifted ? (
          around?.head && createPortal(bar, around.head)
        ) : rows ? (
          <div className={cx("pui-page-head pui-page-head-rows", wantsSearch && "pui-page-head-search")}>{bar}</div>
        ) : (
          (tabs || wantsSearch || actions) && (
            <div className={cx("pui-page-head", wantsSearch && "pui-page-head-search", wantsSearch && !tabs && "pui-page-head-solo")}>
              {tabs && <div className="pui-page-tabs">{tabs}</div>}
              {wantsSearch && (
                <div className="pui-page-search" ref={setPlace}>
                  {search}
                </div>
              )}
              {actions && <div className="pui-page-actions">{actions}</div>}
            </div>
          )
        )}
        <Body className="pui-page-body" data-scroll-restoration-id={inside ? undefined : "pui-page"}>
          {/* Экран раздела, занявший шапку, сам даёт в ней место поиску своего содержимого */}
          <PageAroundContext value={inside && !lifted ? around : mine}>
            <PageHeadContext value={head}>
              <div ref={inside ? undefined : setColumn} className={cx("pui-page-column", `pui-page-${width}`)}>
                {children}
              </div>
            </PageHeadContext>
          </PageAroundContext>
        </Body>
      </div>
    </Inside>
  );
}
