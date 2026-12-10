import { useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent, type ReactElement, type ReactNode } from "react";
import { ButtonGroup } from "./ButtonGroup.js";
import { Checkbox } from "./Checkbox.js";
import { Icon } from "./Icon.js";
import type { Base } from "./internal/base.js";
import { useBusy } from "./internal/busy.js";
import { cx } from "./internal/cx.js";
import { useEdges } from "./internal/edges.js";
import { MoreError, useMore, type MoreMode } from "./internal/more.js";
import { plural } from "./internal/plural.js";
import { pressedItself } from "./internal/press.js";
import { withRender } from "./internal/slot.js";
import { warnOnce } from "./internal/warn.js";

export interface TableColumn<T> {
  /** Заголовок столбца */
  title: string;
  /** Что в ячейке. Пустое значение рисуется прочерком */
  cell: (row: T) => ReactNode;
  /** `right` для чисел и денег. @default "left" */
  align?: "left" | "right";
  /** Ширина: число пикселей или значение CSS. Первый столбец без неё занимает всё свободное место */
  width?: number | string;
  /** Не показывать в узкой таблице, например когда приложение открыто в сайдбаре или в мобильном приложении Пачки. У первого столбца таблицы с выбором строк не действует: в нём флажки. @default false */
  hideInPanel?: boolean;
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
  label: string;
  /** Строки. Пока `undefined`, таблица рисует заготовки строк */
  rows: readonly T[] | undefined;
  /** Столбцы. Первый главный: он жирнее и остаётся на месте при прокрутке вбок */
  columns: readonly TableColumn<T>[];
  /** Чем строки отличаются: `(row) => row._id` */
  rowKey: (row: T) => string | number;
  /** Нажатие на строку. Первая ячейка становится кнопкой, поэтому своих кнопок и полей в ней не бывает */
  onRowClick?: (row: T) => unknown;
  /** Ссылка роутера, которую открывает строка: `(row) => <Link to="/items/$id" params={{ id: row._id }} />` */
  rowLink?: (row: T) => ReactElement;
  /** Что показать, когда строк нет. @default "Пока ничего нет" */
  empty?: ReactNode;
  /** Текущий порядок. Показывает стрелку в заголовке и `aria-sort` для экранного диктора */
  sort?: TableSort;
  /** Нажали заголовок столбца с `sortBy`: первый раз по возрастанию, повторное нажатие меняет направление. Строки упорядочивает экран, а промис занимает заголовок */
  onSortChange?: (sort: TableSort) => unknown;
  /** Ключи отмеченных строк. Вместе с `onSelectedChange` в первом столбце перед содержимым появляются флажки, а в шапке флажок «Выбрать все строки». Пока отмечена хоть одна строка, заголовок первого столбца показывает, сколько отмечено */
  selected?: readonly Key[];
  /** Отметку изменили: новый список ключей. Флажок в шапке отмечен, когда отмечена хоть одна строка на экране: нажатие снимает отметку со всех строк на экране, а когда не отмечено ничего, отмечает их все */
  onSelectedChange?: (keys: Key[]) => unknown;
  /** Подпись флажка строки для экранного диктора, функция от строки: `(row) => "Выбрать " + row.title`. @default "Выбрать строку" */
  selectLabel?: (row: T) => string;
  /** Заголовок первого столбца, пока на экране отмечены строки, функция от числа всех отмеченных: `(count) => count + " заявки"`, как «3 участника» в таблице сотрудников веба. По умолчанию «1 строка», «3 строки», «5 строк» */
  selectedTitle?: (count: number) => string;
  /** Кнопки для отмеченных строк: справа в шапке первого столбца рядом с их числом, пока отмечена хоть одна, как в разделе «Участники» Пачки. `IconButton` с подписью только для действия, понятного по значку (удалить, добавить тег): его подсказку на телефоне не открыть. Остальные действия пунктами `Menu` со значком `ellipsis`: их подписи видно и на телефоне, а в узкой таблице рядом с числом отмеченных помещаются только значки. Обработчик возвращает промис: пока он идёт, кнопка занята */
  selectedActions?: ReactNode;
  /** Высота, после которой строки прокручиваются внутри таблицы, а шапка остаётся вверху: число пикселей или значение CSS. Таблица экраном (на экране только `Toolbar`, `Heading`, `Tabs`, `Banner`, таблица и `Pagination` под ней) занимает оставшуюся высоту сама, ей `maxHeight` не нужен */
  maxHeight?: number | string;
  /** Есть ли строки после показанных. Вместе с `onLoadMore` в конце встаёт продолжение */
  hasMore?: boolean;
  /** Попросить следующую часть, обычно `setLimit(limit + 50)`. Пока новые строки не пришли, последней стоит строка-заготовка, а прежние остаются на месте, даже если `useQuery` с новым `limit` на это время отдал `undefined`: прокрутка не уезжает. Отказ промиса показывает строку с ошибкой и кнопкой «Повторить» */
  onLoadMore?: () => unknown;
  /** Как открыть продолжение: `scroll` грузит само, когда конец показался при прокрутке, для таблицы последним блоком экрана; `button` ставит в конец строку «Показать ещё», когда ниже на экране есть блоки или кнопки. Номера страниц даёт `Pagination`. @default "scroll" */
  more?: MoreMode;
}

const SKELETON_ROWS = 3;
// Пустая таблица показывает Empty: высота на пять строк
const EMPTY_ROWS = 5;
const OWN = ".pui-table-open";

/** Таблица: строки и столбцы данными. Широкая прокручивается внутри себя, в узком месте прячет столбцы с `hideInPanel`. Длинную показывает частями: `hasMore` и `onLoadMore`. */
export function Table<T>({
  label,
  rows: given,
  columns,
  rowKey,
  onRowClick,
  rowLink,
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
  // Как в вебе Пачки: флажок в шапке отмечен, когда отмечено хоть что-то, и нажатие тогда снимает всё
  const toggleAll = (all: boolean) => onSelectedChange?.(all ? [...chosen, ...keys.filter((key) => !chosen.has(key))] : [...chosen].filter((key) => !keys.includes(key)));
  const toggle = (key: Key, on: boolean) => onSelectedChange?.(on ? [...chosen, key] : [...chosen].filter((one) => one !== key));
  // Как в таблице сотрудников веба: флажки всегда в первом столбце, поэтому с выбором строк он не прячется и в узкой таблице
  const hidden = (column: TableColumn<T>, index: number) => Boolean(column.hideInPanel) && !(selectable && index === 0);
  // Первый столбец, который виден всегда: в нём кнопка или ссылка строки и флажок выбора
  const main = Math.max(0, columns.findIndex((column, index) => !hidden(column, index)));
  // Пока отмечены строки, заголовок первого столбца говорит сколько, цветом текста, как «3 участника» в вебе
  const count = chosen.size;
  const pickedTitle = selectable && picked > 0 ? (selectedTitle?.(count) ?? plural(count, "строка", "строки", "строк")) : undefined;
  const lead = (check: ReactNode, inner: ReactNode, actions?: ReactNode) => (
    <div className="pui-table-lead">
      {check}
      {inner}
      {actions}
    </div>
  );
  // Кнопки для отмеченных справа в шапке первого столбца, как в таблице сотрудников веба (employees.tsx: HoverButtons absolute top-2 right-2)
  const pickedActions =
    pickedTitle !== undefined && selectedActions !== undefined && selectedActions !== null ? (
      <ButtonGroup label="Действия с отмеченными строками" className="pui-table-picked-actions">
        {selectedActions}
      </ButtonGroup>
    ) : undefined;
  // Высота таблицы экраном: не меньше заготовки, строк и Empty, чтобы на низком экране не осталась одна шапка
  const heightRows = rows === undefined ? SKELETON_ROWS : rows.length === 0 ? EMPTY_ROWS : rows.length + (tail ? 1 : 0);
  const rootStyle = { "--pui-table-rows": heightRows, ...(maxHeight !== undefined && { maxHeight }), ...style } as CSSProperties;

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
        <table aria-label={label} aria-busy={rows === undefined || (tail && next.waiting) || undefined}>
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
                <td colSpan={columns.length}>{empty}</td>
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
                    return (
                      <td key={index} className={cx(names, clickable && index === main && "pui-table-main") || undefined} style={width}>
                        {selectable && index === main
                          ? lead(
                              <Checkbox hideLabel label={selectLabel?.(row) ?? "Выбрать строку"} checked={chosen.has(key)} onChange={(on) => toggle(key, on)} />,
                              clickable ? inner : <span className="pui-table-lead-text">{inner}</span>
                            )
                          : inner}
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
              ) : more === "scroll" || next.waiting ? (
                // Строка-заготовка как в таблице сотрудников веба: 44 пикселя с переливом, за 250 пикселей до неё просит продолжение
                <tr ref={next.target} className="pui-table-more" aria-hidden="true">
                  <td colSpan={columns.length} />
                </tr>
              ) : (
                <tr className="pui-table-more">
                  <td colSpan={columns.length}>
                    <button type="button" className="pui-more-button" onClick={next.load}>
                      Показать ещё
                    </button>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
