import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent, type ReactElement, type ReactNode } from "react";
import { ButtonGroup } from "./ButtonGroup.js";
import { Checkbox } from "./Checkbox.js";
import { Icon } from "./Icon.js";
import { IconButton } from "./IconButton.js";
import { Menu, tidy, type MenuAction, type MenuItem } from "./Menu.js";
import type { Base } from "./internal/base.js";
import { useBusy } from "./internal/busy.js";
import { cx } from "./internal/cx.js";
import { useEdges } from "./internal/edges.js";
import { MoreButton, MoreError, useMore, type MoreMode } from "./internal/more.js";
import { plural } from "./internal/plural.js";
import { pressedItself } from "./internal/press.js";
import { withRender } from "./internal/slot.js";
import { warnOnce } from "./internal/warn.js";
import { PlaceContext } from "./internal/place.js";

export interface TableColumn<T> {
  /** Заголовок столбца */
  title: string;
  /** Что нарисовать в заголовке вместо названия, например числа дней над шкалой. `title` остаётся названием столбца для экранного диктора, а ширину такого столбца мышью не меняют */
  header?: ReactNode;
  /** Что в ячейке. Пустое значение рисуется прочерком */
  cell: (row: T) => ReactNode;
  /** `right` для чисел и денег. @default "left" */
  align?: "left" | "right";
  /** Ширина: число пикселей или значение CSS. Первый столбец без неё занимает всё свободное место */
  width?: number | string;
  /** Не показывать в узкой таблице, например когда приложение открыто в сайдбаре или в мобильном приложении Пачки. У первого столбца таблицы с выбором строк не действует: в нём флажки. @default false */
  hideWhenNarrow?: boolean;
  /** Спрятать заголовок с экрана, например у столбца с кнопками. @default false */
  hideTitle?: boolean;
  /** Имя, по которому столбец сортируют: `"sum"`. Заголовок становится кнопкой, когда у таблицы есть `onSortChange`. Сами строки по нему упорядочивает экран или функция сервера */
  sortBy?: string;
}

/** Порядок строк: имя из `sortBy` столбца и направление */
export interface TableSort {
  /** Имя столбца: `sortBy` столбца, по которому идёт порядок */
  by: string;
  /** `asc` по возрастанию, `desc` по убыванию */
  direction: "asc" | "desc";
}

type Key = string | number;

export interface TableProps<T> extends Base<HTMLDivElement> {
  /** Название таблицы для экранного диктора: «Заявки» */
  ariaLabel: string;
  /** Строки. Пока `undefined`, таблица рисует заготовки строк */
  rows: readonly T[] | undefined;
  /** Столбцы. Первый главный: он жирнее и остаётся на месте при прокрутке вбок */
  columns: readonly TableColumn<T>[];
  /** Чем строки отличаются: `(row) => row._id` */
  rowKey: (row: T) => string | number;
  /** Нажатие на строку. Первая ячейка становится кнопкой, поэтому своих кнопок и полей в ней не бывает */
  onOpen?: (row: T) => unknown;
  /** Ссылка роутера, которую открывает строка: `(row) => <Link to="/items/$id" params={{ id: row._id }} />` */
  rowLink?: (row: T) => ReactElement;
  /** Действия над строкой, функция от строки: пункты те же, что у `Menu`. Мышью над строкой в первом столбце всплывают значки первых двух действий (со значком, не `danger` и без `checked`) и «…» со всеми пунктами, как в разделе «Участники» Пачки. На телефоне всегда видна только «…» */
  rowActions?: (row: T) => readonly MenuItem[];
  /** Что показать, когда строк нет. @default "Пока ничего нет" */
  empty?: ReactNode;
  /** Текущий порядок. Показывает стрелку в заголовке и `aria-sort` для экранного диктора */
  sort?: TableSort;
  /** Нажали заголовок столбца с `sortBy`: первый раз по возрастанию, повторное нажатие меняет направление. Короткий список упорядочивает экран, а для строк из `usePaginatedQuery` порядок передают аргументом в функцию: на экране он верен только среди загруженных. Промис занимает заголовок */
  onSortChange?: (sort: TableSort) => unknown;
  /** Ключи отмеченных строк. Вместе с `onSelectedChange` в первом столбце перед содержимым появляются флажки, а в шапке флажок «Выбрать все строки». Пока отмечена хоть одна строка, заголовок первого столбца показывает, сколько отмечено */
  selected?: readonly Key[];
  /** Отметку изменили: новый список ключей. Флажок в шапке отмечен, когда отмечена хоть одна строка на экране: нажатие снимает отметку со всех строк на экране, а когда не отмечено ничего, отмечает их все */
  onSelectedChange?: (keys: Key[]) => unknown;
  /** Подпись флажка строки для экранного диктора, функция от строки: `(row) => "Выбрать " + row.title`. @default "Выбрать строку" */
  selectLabel?: (row: T) => string;
  /** Заголовок первого столбца, пока на экране отмечены строки, функция от числа всех отмеченных: `(count) => plural(count, "заявка", "заявки", "заявок")`. По умолчанию «1 строка», «3 строки», «5 строк» */
  selectedTitle?: (count: number) => string;
  /** Кнопки для отмеченных строк: справа в шапке первого столбца рядом с их числом, пока отмечена хоть одна, как в разделе «Участники» Пачки. `IconButton` с подписью только для действия, понятного по значку (удалить, добавить тег): его подсказку на телефоне не открыть. Остальные действия пунктами `Menu` со значком `ellipsis`: их подписи видно и на телефоне, а в узкой таблице рядом с числом отмеченных помещаются только значки. Обработчик возвращает промис: пока он идёт, кнопка занята */
  selectedActions?: ReactNode;
  /** Высота, после которой строки прокручиваются внутри таблицы, а шапка остаётся вверху: число пикселей или значение CSS. Таблица экраном (на экране только `Toolbar`, `Heading`, `Tabs`, `Banner`, таблица и `Pagination` под ней) занимает оставшуюся высоту сама, ей `maxHeight` не нужен */
  maxHeight?: number | string;
  /** Есть ли строки после показанных. Вместе с `onLoadMore` в конце встаёт продолжение */
  hasMore?: boolean;
  /** Попросить следующую часть, обычно `loadMore` из `usePaginatedQuery`. Пока новые строки не пришли, последней стоит строка-заготовка, а прежние остаются на месте, даже если на это время вместо них пришёл `undefined`: прокрутка не уезжает. Отказ промиса показывает строку с ошибкой и кнопкой «Повторить» */
  onLoadMore?: () => unknown;
  /** Как открыть продолжение: `scroll` грузит само, когда конец показался при прокрутке, для таблицы последним блоком экрана; `button` ставит в конец строку «Показать ещё», когда ниже на экране есть блоки или кнопки. Номера страниц даёт `Pagination`. @default "scroll" */
  more?: MoreMode;
}

const SKELETON_ROWS = 3;
// Пустая таблица показывает Empty: высота на пять строк
const EMPTY_ROWS = 5;
const OWN = ".pui-table-open";
// Уже этого столбец не тянется
const MIN_WIDTH = 55;
// Значками рядом с «…» всплывают первые два
const QUICK = 2;
// Ширина спрятанного в панели столбца, пока своей у него нет
const UNSEEN = 160;

/** Ширины после перетаскивания, по порядку столбцов. `lastSet`: последний видимый тянули сами, он больше не забирает остаток. */
interface Sizes {
  widths: number[];
  lastSet: boolean;
}

const headsOf = (table: HTMLTableElement) => [...table.querySelectorAll<HTMLElement>("thead th")];
/** Последний столбец, который сейчас на экране: в узкой таблице часть спрятана. */
const lastOf = (heads: HTMLElement[]) => heads.reduce((last, head, index) => (head.offsetWidth > 0 ? index : last), -1);

/** Пишет ширины прямо в `<col>`: перерисовка всех строк на каждое движение отставала бы от мыши. */
function applyWidths(table: HTMLTableElement, { widths, lastSet }: Sizes, room: number) {
  const heads = headsOf(table);
  const last = lastOf(heads);
  const others = widths.reduce((sum, width, index) => (index < last && heads[index]!.offsetWidth > 0 ? sum + width : sum), 0);
  table.querySelectorAll("col").forEach((col, index) => {
    // Пока сам не тянут, последний забирает остаток, чтобы после сужения соседей справа не оставалась пустота
    col.style.width = `${index === last && !lastSet ? Math.max(widths[index]!, room - others) : widths[index]}px`;
  });
  // При фиксированной раскладке таблица шириной ровно в свои столбцы и лишнего между ними не раздаёт: край идёт за мышью
  table.style.tableLayout = "fixed";
  table.style.width = "1px";
}

/** Таблица: строки и столбцы данными. Ширину столбца меняют мышью за правый край заголовка. Широкая прокручивается внутри себя, в узком месте прячет столбцы с `hideWhenNarrow`. Длинную показывает частями: `hasMore` и `onLoadMore`. */
export function Table<T>({
  ariaLabel: label,
  rows: given,
  columns,
  rowKey,
  onOpen: onRowClick,
  rowLink,
  rowActions,
  empty = "Пока ничего нет",
  sort,
  onSortChange,
  selected,
  onSelectedChange,
  selectLabel,
  selectedTitle,
  selectedActions,
  maxHeight,
  hasMore,
  onLoadMore,
  more = "scroll",
  className,
  style,
  id,
  ref,
}: TableProps<T>) {
  const scroll = useRef<HTMLDivElement>(null);
  const overflow = useEdges(scroll);
  const [busy, run] = useBusy();
  const [sorting, runSort] = useBusy();
  const [active, setActive] = useState<string | number>();
  const table = useRef<HTMLTableElement>(null);
  const sizes = useRef<Sizes | null>(null);
  const drag = useRef<{ index: number; from: number; width: number } | null>(null);
  // Стали другие столбцы: прежние ширины не про них
  const titles = columns.map((column) => column.title).join("\n");
  useLayoutEffect(() => {
    const own = table.current;
    return () => {
      sizes.current = null;
      own?.removeAttribute("style");
      own?.querySelectorAll("col").forEach((col) => col.removeAttribute("style"));
    };
  }, [titles]);
  // Таблица стала шире или уже: последний столбец снова забирает остаток
  useEffect(() => {
    const box = scroll.current;
    if (!box || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      if (sizes.current && table.current) applyWidths(table.current, sizes.current, box.clientWidth);
    });
    observer.observe(box);
    return () => observer.disconnect();
  }, []);
  const next = useMore({ hasMore, onLoadMore, more, count: given?.length ?? 0, loading: given === undefined });
  // Последние показанные строки: пока грузится продолжение, а строк на время нет (`useQuery` с новым `limit`), стоят они
  const kept = useRef<readonly T[] | undefined>(undefined);
  useLayoutEffect(() => {
    if (given !== undefined && given.length > 0) kept.current = given;
  });
  const rows = next.held && kept.current !== undefined ? kept.current : given;
  const tail = rows !== undefined && rows.length > 0 && next.shown;
  const clickable = Boolean(onRowClick || rowLink);
  const selectable = selected !== undefined && onSelectedChange !== undefined;
  if (!selectable && (selected !== undefined || onSelectedChange !== undefined)) warnOnce("Table: selected и onSelectedChange нужны вместе, флажков не будет");
  if (!onSortChange && columns.some((column) => column.sortBy !== undefined)) warnOnce("Table: у столбца есть sortBy, а onSortChange нет, заголовок останется обычным");
  const sortable = (column: TableColumn<T>) => onSortChange !== undefined && column.sortBy !== undefined && !column.hideTitle;
  const chosen = new Set(selected);
  const keys = rows?.map(rowKey) ?? [];
  const picked = keys.filter((key) => chosen.has(key)).length;
  // Флажок в шапке отмечен, когда отмечено хоть что-то, и нажатие тогда снимает всё
  const toggleAll = (all: boolean) => onSelectedChange?.(all ? [...chosen, ...keys.filter((key) => !chosen.has(key))] : [...chosen].filter((key) => !keys.includes(key)));
  const toggle = (key: Key, on: boolean) => onSelectedChange?.(on ? [...chosen, key] : [...chosen].filter((one) => one !== key));
  // Флажки всегда в первом столбце, поэтому с выбором строк он не прячется и в узкой таблице
  const hidden = (column: TableColumn<T>, index: number) => Boolean(column.hideWhenNarrow) && !(selectable && index === 0);
  // Первый столбец, который виден всегда: в нём кнопка или ссылка строки и флажок выбора
  const main = Math.max(0, columns.findIndex((column, index) => !hidden(column, index)));
  // Пока отмечены строки, заголовок первого столбца говорит сколько, цветом текста
  const count = chosen.size;
  const pickedTitle = selectable && picked > 0 ? (selectedTitle?.(count) ?? plural(count, "строка", "строки", "строк")) : undefined;
  const lead = (check: ReactNode, inner: ReactNode, actions?: ReactNode) => (
    <div className="pui-table-lead">
      {check}
      {inner}
      {actions}
    </div>
  );
  // Кнопки для отмеченных справа в шапке первого столбца
  const pickedActions =
    pickedTitle !== undefined && selectedActions !== undefined && selectedActions !== null ? (
      <ButtonGroup ariaLabel="Действия с отмеченными строками" className="pui-table-picked-actions">
        {selectedActions}
      </ButtonGroup>
    ) : undefined;
  // Высота таблицы экраном: не меньше заготовки, строк и Empty, чтобы на низком экране не осталась одна шапка
  const heightRows = rows === undefined ? SKELETON_ROWS : rows.length === 0 ? EMPTY_ROWS : rows.length + (tail ? 1 : 0);
  const rootStyle = { "--pui-table-rows": heightRows, ...(maxHeight !== undefined && { maxHeight }), ...style } as CSSProperties;

  const startResize = (event: PointerEvent<HTMLElement>, index: number) => {
    if (event.button !== 0) return;
    event.preventDefault(); // не выделять текст, пока тянут
    const heads = headsOf(table.current!);
    // Первое нажатие запоминает все ширины, какие сейчас на экране, чтобы соседи не прыгали
    sizes.current ??= { widths: columns.map((column, at) => heads[at]!.offsetWidth || (typeof column.width === "number" ? column.width : UNSEEN)), lastSet: false };
    drag.current = { index, from: event.clientX, width: heads[index]!.offsetWidth };
    event.currentTarget.setPointerCapture?.(event.pointerId);
    event.currentTarget.dataset.resizing = "";
  };
  const resize = (event: PointerEvent<HTMLElement>) => {
    const at = drag.current;
    const own = sizes.current;
    if (!at || !own) return;
    own.widths[at.index] = Math.max(MIN_WIDTH, at.width + event.clientX - at.from);
    if (at.index === lastOf(headsOf(table.current!))) own.lastSet = true;
    applyWidths(table.current!, own, scroll.current!.clientWidth);
  };
  const stopResize = (event: PointerEvent<HTMLElement>) => {
    drag.current = null;
    delete event.currentTarget.dataset.resizing;
  };

  const open = (event: MouseEvent<HTMLTableRowElement>, row: T) => {
    const own = event.currentTarget.querySelector(OWN);
    if (!pressedItself(event, own)) return;
    if (rowLink) {
      if (own?.contains(event.target as Node)) return; // ссылка откроется сама
      const { ctrlKey, metaKey, shiftKey } = event;
      own?.dispatchEvent(new globalThis.MouseEvent("click", { bubbles: true, cancelable: true, ctrlKey, metaKey, shiftKey }));
    } else if (onRowClick) {
      setActive(rowKey(row));
      void run(() => onRowClick(row));
    }
  };

  const cellProps = (column: TableColumn<T>, index: number) => ({
    className: cx(
      index === 0 && "pui-table-first",
      index === 0 && column.width === undefined && "pui-table-grow",
      selectable && index === main && "pui-table-picks",
      column.align === "right" && "pui-table-right",
      hidden(column, index) && "pui-hide-in-panel"
    ),
    style:
      column.width === undefined
        ? undefined
        : ({ "--pui-width": typeof column.width === "number" ? `${column.width}px` : column.width } as CSSProperties),
  });

  const content = (column: TableColumn<T>, index: number, row: T) => {
    const value = column.cell(row);
    const blank = value === undefined || value === null || value === "";
    const shown =
      blank && !column.hideTitle ? (
        <span className="pui-table-blank">—</span>
      ) : typeof value === "string" && index === 0 ? (
        <span className="pui-table-text" title={value}>
          {value}
        </span>
      ) : (
        value
      );
    if (!clickable || index !== main) return shown;
    if (rowLink) return withRender(rowLink(row), { className: "pui-table-open", children: shown });
    return (
      <button type="button" className="pui-table-open">
        {shown}
      </button>
    );
  };

  return (
    <div ref={ref} id={id} style={rootStyle} className={cx("pui-table", selectable && "pui-table-selectable", className)}>
      <div
        ref={scroll}
        className="pui-table-scroll"
        {...(overflow ? { role: "region", "aria-label": `${label}: таблица шире экрана`, tabIndex: 0 } : undefined)}
      >
        <table ref={table} aria-label={label} aria-busy={rows === undefined || (tail && next.waiting) || undefined}>
          <colgroup>
            {columns.map((column, index) => (
              <col key={index} className={hidden(column, index) ? "pui-hide-in-panel" : undefined} />
            ))}
          </colgroup>
          <thead>
            <tr>
              {columns.map((column, index) => {
                const current = sort !== undefined && sort.by === column.sortBy ? sort.direction : undefined;
                const title = column.hideTitle ? (
                  <span className="pui-hidden">{column.title}</span>
                ) : sortable(column) ? (
                  <button
                    type="button"
                    className="pui-table-sort"
                    data-sorted={current}
                    aria-busy={sorting || undefined}
                    onClick={() => void runSort(() => onSortChange?.({ by: column.sortBy!, direction: current === "asc" ? "desc" : "asc" }))}
                  >
                    {column.title}
                    <Icon size={14} name={current === "asc" ? "arrow-up" : current === "desc" ? "arrow-down" : "arrow-up-down"} />
                  </button>
                ) : column.header !== undefined ? (
                  <>
                    <span className="pui-hidden">{column.title}</span>
                    {column.header}
                  </>
                ) : (
                  column.title
                );
                return (
                  <th
                    key={index}
                    scope="col"
                    aria-sort={sortable(column) ? (current === "asc" ? "ascending" : current === "desc" ? "descending" : "none") : undefined}
                    {...cellProps(column, index)}
                  >
                    {selectable && index === main
                      ? lead(
                          <Checkbox hideLabel label="Выбрать все строки" checked={picked > 0} disabled={keys.length === 0} onChange={toggleAll} />,
                          pickedTitle !== undefined ? (
                            <span className="pui-table-lead-text pui-table-picked">{pickedTitle}</span>
                          ) : typeof title === "string" ? (
                            <span className="pui-table-lead-text">{title}</span>
                          ) : (
                            title
                          ),
                          pickedActions
                        )
                      : title}
                    {!column.hideTitle && column.header === undefined && (
                      <span
                        className="pui-table-resize"
                        aria-hidden="true"
                        onPointerDown={(event) => startResize(event, index)}
                        onPointerMove={resize}
                        onPointerUp={stopResize}
                        onPointerCancel={stopResize}
                        onLostPointerCapture={stopResize}
                      />
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {rows === undefined &&
              Array.from({ length: SKELETON_ROWS }, (_, row) => (
                <tr key={row} className="pui-table-wait">
                  {columns.map((column, index) => (
                    <td key={index} {...cellProps(column, index)}>
                      {row === 0 && index === main && <span className="pui-hidden">Загрузка</span>}
                      <span className="pui-skeleton-line" />
                    </td>
                  ))}
                </tr>
              ))}
            {rows?.length === 0 && (
              <tr className="pui-table-none">
                <td colSpan={columns.length}>
                  <div className="pui-table-none-body">{empty}</div>
                </td>
              </tr>
            )}
            {rows?.map((row) => {
              const key = rowKey(row);
              return (
                <tr
                  key={key}
                  className={clickable ? "pui-table-clickable" : undefined}
                  data-selected={chosen.has(key) || undefined}
                  aria-busy={(busy && active === key) || undefined}
                  onClick={clickable ? (event) => open(event, row) : undefined}
                >
                  {columns.map((column, index) => {
                    const { className: names, style: width } = cellProps(column, index);
                    const inner = content(column, index, row);
                    const acts = index === main && rowActions !== undefined;
                    return (
                      <td key={index} className={cx(names, clickable && index === main && "pui-table-main") || undefined} style={width}>
                        <PlaceContext value="row">
                        {index === main && (selectable || acts)
                          ? lead(
                              selectable && <Checkbox hideLabel label={selectLabel?.(row) ?? "Выбрать строку"} checked={chosen.has(key)} onChange={(on) => toggle(key, on)} />,
                              clickable ? inner : <span className="pui-table-lead-text">{inner}</span>,
                              acts && <RowActions items={rowActions(row)} />
                            )
                          : inner}
                        </PlaceContext>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
            {tail &&
              (next.failure ? (
                <tr className="pui-table-more">
                  <td colSpan={columns.length}>
                    <MoreError error={next.failure.error} onRetry={next.retry} />
                  </td>
                </tr>
              ) : more === "scroll" ? (
                // Строка-заготовка: 44 пикселя с переливом, за 250 пикселей до неё просит продолжение
                <tr ref={next.target} className="pui-table-more" aria-hidden="true">
                  <td colSpan={columns.length} />
                </tr>
              ) : (
                <tr className="pui-table-more">
                  <td colSpan={columns.length}>
                    <MoreButton next={next} />
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const isQuick = (item: ReturnType<typeof tidy>[number]): item is MenuAction =>
  typeof item === "object" && "label" in item && item.icon !== undefined && !item.danger && item.checked === undefined;

/** Кнопки над строкой: первые действия значками и «…» со всеми. На телефоне остаётся «…». */
function RowActions({ items }: { items: readonly MenuItem[] }) {
  const shown = tidy(items);
  if (!shown.length) return null;
  return (
    <div className="pui-table-actions">
      {shown
        .filter(isQuick)
        .slice(0, QUICK)
        .map((item) => (
          <IconButton
            key={item.label}
            className="pui-table-quick"
            icon={item.icon!}
            label={item.label}
            {...(item.disabled && { disabled: true })}
            {...(item.onSelect && { onClick: () => item.onSelect!() })}
            {...(item.render && { render: item.render })}
          />
        ))}
      <Menu trigger={<IconButton icon="ellipsis" label="Действия" />} items={items} />
    </div>
  );
}
