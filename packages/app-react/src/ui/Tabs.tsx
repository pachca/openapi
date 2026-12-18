import { useEffect, useRef, type KeyboardEvent, type ReactNode } from "react";
import type { Base } from "./internal/base.js";
import { runReported } from "./internal/busy.js";
import { cx } from "./internal/cx.js";
import { useDialog } from "./internal/dialogContext.js";
import { useIndicator } from "./internal/indicator.js";
import { warnOnce } from "./internal/warn.js";

export interface TabItem<V extends string = string> {
  /** Значение вкладки, его получает `onChange` */
  value: V;
  /** Название */
  label: string;
  /** Число рядом с названием. Строка для «50+» */
  count?: number | string;
}

export interface TabsProps<V extends string = string> extends Base<HTMLDivElement> {
  /** Что выбрано */
  value: V;
  /** Получает значение выбранной вкладки */
  onChange: (value: V) => unknown;
  /** Вкладки по порядку */
  items: readonly TabItem<V>[];
  /** Что переключают вкладки, для экранного диктора: «Заявки» */
  ariaLabel: string;
  /** Поиск под вкладками панели `Sheet`, `<SearchInput />`, отбор в нём задаёт `filter`. Вкладки остаются вверху, а поиск уезжает вместе со списком. Вне `Sheet` не рисуется: на экране поиск раздела стоит в шапке, `search` у `Page` или `head` у `SearchInput`, а в окне и карточке `<SearchInput />` своей строкой после `Tabs` */
  search?: ReactNode;
}

/** Вкладки: что показать из нескольких списков. Стоят в шапке экрана (`tabs` у `Page`), в окне или в панели `Sheet`. Для разделов приложения с адресами есть `NavTabs`. Ряд вкладок у экрана один: под вкладками шапки второй ряд не ставят, списки внутри раздела («Ждут решения», «Решённые») переключает `Segments` в `Toolbar` первой строкой экрана. Поиск под вкладками (`search`) бывает только в панели `Sheet`, на экране поиск стоит в шапке. */
export function Tabs<V extends string>({ value, onChange, items, ariaLabel: label, search, className, style, id, ref }: TabsProps<V>) {
  const list = useRef<HTMLDivElement>(null);
  const bar = useIndicator(list);
  const reachable = items.some((item) => item.value === value) ? value : items[0]?.value;
  // Поиск под вкладками только в панели: на экране у поиска своё место в шапке, в строке фильтров и под вкладками его нет
  const dialog = useDialog();
  const asked = Boolean(search);
  const searched = asked && dialog?.flow === true;
  useEffect(() => {
    if (!asked || searched) return;
    // В окне и карточке поле встаёт под вкладками своей строкой: шапки у них нет, а шапка экрана за окном не видна
    if (dialog || list.current?.closest(".pui-card")) warnOnce("Tabs: search рисуется только в панели `Sheet`. В окне и карточке поиск стоит прямо под вкладками своей строкой, `<SearchInput />` после `Tabs`");
    else warnOnce("Tabs: search рисуется только в панели `Sheet`. На экране поиск раздела стоит в шапке: `search` у `Page` или `head` у `SearchInput`");
  }, [asked, searched, dialog]);
  // Второй ряд вкладок: эти стоят в содержимом экрана, у которого вкладки уже есть в шапке
  useEffect(() => {
    const row = list.current;
    // Вкладки внутри карточки это её дело: второй шапкой они не выглядят
    if (!row || row.closest(".pui-page-head, .pui-card, .pui-accordion, .pui-sidebar-panel")) return;
    for (let page = row.closest(".pui-page-body")?.closest(".pui-page"); page; page = page.parentElement?.closest(".pui-page")) {
      if (![...page.children].some((part) => part.classList.contains("pui-page-head") && part.querySelector(".pui-tabs-list"))) continue;
      warnOnce("Tabs: второй ряд вкладок под вкладками шапки. Ряд вкладок у экрана один: списки внутри раздела переключает `Segments` в `Toolbar` первой строкой экрана, `<Toolbar actions={<Segments hideLabel … />} />`");
      return;
    }
  }, []);

  // Как в base-ui: стрелки водят фокус, выбирает Enter или пробел
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const tabs = [...(list.current?.querySelectorAll<HTMLElement>('[role="tab"]') ?? [])];
    const at = tabs.indexOf(event.target as HTMLElement);
    if (at < 0 || event.metaKey || event.ctrlKey || event.altKey) return;
    const last = tabs.length - 1;
    const to = { ArrowRight: at === last ? 0 : at + 1, ArrowLeft: at === 0 ? last : at - 1, Home: 0, End: last }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    tabs[to]?.focus();
  };

  const tabs = (
    <div ref={ref} id={id} className={cx("pui-tabs", className)} style={style}>
      <div ref={list} className="pui-tabs-list" role="tablist" aria-label={label} onKeyDown={onKeyDown}>
        {items.map((item) => {
          const selected = item.value === value;
          return (
            <button
              key={item.value}
              type="button"
              role="tab"
              className="pui-tab"
              aria-selected={selected}
              tabIndex={item.value === reachable ? 0 : -1}
              onClick={() => {
                if (!selected) runReported(() => onChange(item.value));
              }}
            >
              {item.label}
              {item.count !== undefined && <span className="pui-tab-count">{item.count}</span>}
            </button>
          );
        })}
        <span ref={bar} className="pui-tabs-bar" aria-hidden="true" hidden />
      </div>
    </div>
  );
  if (!searched) return tabs;
  return (
    <>
      {tabs}
      <div className="pui-tabs-search">{search}</div>
    </>
  );
}
