import { useRef, useState, type CSSProperties, type MouseEvent, type ReactElement, type ReactNode } from "react";
import type { Base } from "./internal/base.js";
import { useBusy } from "./internal/busy.js";
import { cx } from "./internal/cx.js";
import { useEdges } from "./internal/edges.js";
import { pressedItself } from "./internal/press.js";
import { withRender } from "./internal/slot.js";

export interface TableColumn<T> {
  /** Заголовок столбца */
  title: string;
  /** Что в ячейке. Пустое значение рисуется прочерком */
  cell: (row: T) => ReactNode;
  /** `right` для чисел и денег. @default "left" */
  align?: "left" | "right";
  /** Ширина: число пикселей или значение CSS. Первый столбец без неё занимает всё свободное место */
  width?: number | string;
  /** Не показывать в узкой таблице, например когда приложение открыто в сайдбаре или в мобильном приложении Пачки. @default false */
  hideInPanel?: boolean;
  /** Спрятать заголовок с экрана, например у столбца с кнопками. @default false */
  hideTitle?: boolean;
}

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
}

const SKELETON_ROWS = 3;
const OWN = ".pui-table-open";

/** Таблица: строки и столбцы данными. Широкая прокручивается внутри себя, в узком месте прячет столбцы с `hideInPanel`. */
export function Table<T>({ label, rows, columns, rowKey, onRowClick, rowLink, empty = "Пока ничего нет", className, style, id, ref }: TableProps<T>) {
  const scroll = useRef<HTMLDivElement>(null);
  const overflow = useEdges(scroll);
  const [busy, run] = useBusy();
  const [active, setActive] = useState<string | number>();
  const clickable = Boolean(onRowClick || rowLink);
  // Первый столбец, который виден всегда: в нём кнопка или ссылка строки
  const main = Math.max(0, columns.findIndex((column) => !column.hideInPanel));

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
      column.align === "right" && "pui-table-right",
      column.hideInPanel && "pui-hide-in-panel"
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
    <div ref={ref} id={id} style={style} className={cx("pui-table", className)}>
      <div
        ref={scroll}
        className="pui-table-scroll"
        {...(overflow ? { role: "region", "aria-label": `${label}: таблица шире экрана`, tabIndex: 0 } : undefined)}
      >
        <table aria-label={label} aria-busy={rows === undefined || undefined}>
          <thead>
            <tr>
              {columns.map((column, index) => (
                <th key={index} scope="col" {...cellProps(column, index)}>
                  {column.hideTitle ? <span className="pui-hidden">{column.title}</span> : column.title}
                </th>
              ))}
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
                  aria-busy={(busy && active === key) || undefined}
                  onClick={clickable ? (event) => open(event, row) : undefined}
                >
                  {columns.map((column, index) => {
                    const { className: names, style: width } = cellProps(column, index);
                    return (
                      <td key={index} className={cx(names, clickable && index === main && "pui-table-main") || undefined} style={width}>
                        {content(column, index, row)}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
