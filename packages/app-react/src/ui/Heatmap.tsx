import { useRef, type CSSProperties, type ReactNode } from "react";
import type { Base } from "./internal/base.js";
import { axisText, formatValue, fullText, numberOf, textWidth, type ChartFormat, type ChartTone } from "./internal/chart.js";
import { ChartTable, useWidth } from "./internal/chartParts.js";
import { cx } from "./internal/cx.js";

export interface HeatmapProps<T> extends Base<HTMLElement> {
  /** Что на графике: подпись для экранного диктора и таблицы */
  ariaLabel: string;
  /** Клетки по одной на пару «строка и столбец». Пока `undefined`, рисуется заготовка */
  data: readonly T[] | undefined;
  /** Строка сетки: день недели, сотрудник, отдел. Строки идут в порядке первого появления */
  row: (item: T) => string;
  /** Перед подписью строки: `Avatar` размера 20 у сотрудника, значок у отдела. Берётся по первой клетке строки */
  start?: (item: T) => ReactNode;
  /** Столбец сетки: час, неделя, дата. Дата `YYYY-MM-DD` печатается как «2 дек». Столбцы идут в порядке первого появления */
  column: (item: T) => string;
  /** Величина клетки: чем больше, тем клетка насыщеннее. `null` оставляет клетку пустой */
  value: (item: T) => number | null | undefined;
  /** Цвет клеток. @default "blue" */
  tone?: ChartTone;
  /** Числа в подсказке клетки и в таблице: `currency` для рублей, `percent` для процентов. @default "number" */
  format?: ChartFormat;
  /** Что показать без данных. @default "Нет данных" */
  empty?: ReactNode;
}

/** Столько места нужно подписи столбца: «15 дек», «10:00». Когда клетка уже, подписи идут через одну, две и так далее. */
const LABEL = 48;

/**
 * Матрица активности: строки и столбцы, клетка тем насыщеннее, чем больше её значение. Когда закрывают задачи по дням недели
 * и часам, кто сколько сделал по неделям, загрузка переговорок. Значение клетки показывает подсказка, диктору график отдаёт таблицу.
 */
export function Heatmap<T>({ ariaLabel: label, data, row, start, column, value, tone = "blue", format = "number", empty = "Нет данных", className, style, id, ref }: HeatmapProps<T>) {
  const box = useRef<HTMLDivElement>(null);
  const width = useWidth(box, 600);
  const rows: string[] = [];
  const columns: string[] = [];
  const cells = new Map<string, number>();
  const first = new Map<string, T>();
  for (const item of data ?? []) {
    const r = row(item);
    const c = column(item);
    if (!rows.includes(r)) {
      rows.push(r);
      first.set(r, item);
    }
    if (!columns.includes(c)) columns.push(c);
    const amount = numberOf(value(item));
    if (amount !== null) cells.set(`${r}\n${c}`, amount);
  }
  const top = Math.max(0, ...cells.values());
  const state = data === undefined ? "wait" : cells.size ? "ready" : "empty";
  // Четыре ступени насыщенности: ноль и пустая клетка серые
  const level = (amount: number | undefined) => (amount === undefined || amount <= 0 || top <= 0 ? 0 : Math.min(4, Math.ceil((amount / top) * 4)));
  // Подписи строк по самой длинной, но не шире трети графика: дальше многоточие, целиком в подсказке
  const widest = Math.max(0, ...rows.map((name) => textWidth(name, 13)));
  const names = Math.min(width * 0.34, Math.ceil(widest) + 10 + (start ? 26 : 0));
  const every = Math.max(1, Math.ceil(LABEL / Math.max(1, (width - names) / Math.max(1, columns.length))));
  const grid = { "--pui-heat-columns": state === "ready" ? columns.length : 12, "--pui-heat-name": state === "ready" ? `min(34%, ${Math.ceil(widest) + 10 + (start ? 26 : 0)}px)` : undefined } as CSSProperties;

  return (
    <figure ref={ref} id={id} style={style} className={cx("pui-chart", "pui-heat", `pui-chart-${tone}`, className)} aria-label={label} aria-busy={state === "wait" || undefined}>
      {/* Ширину меряем по блоку, который есть всегда: от неё зависит, через сколько столбцов стоят подписи */}
      <div ref={box} className="pui-heat-measure" />
      {state === "empty" && <div className="pui-heat-empty">{empty}</div>}
      {state === "wait" && (
        <div className="pui-heat-grid pui-heat-wait" style={grid} aria-hidden="true">
          {Array.from({ length: 4 }, (_, r) => (
            <div key={r} className="pui-heat-row">
              <span className="pui-heat-name" />
              {Array.from({ length: 12 }, (_, c) => (
                <span key={c} className="pui-heat-cell" />
              ))}
            </div>
          ))}
          <span className="pui-hidden">Загрузка</span>
        </div>
      )}
      {state === "ready" && (
        <>
          <div className="pui-heat-grid" style={grid} aria-hidden="true">
            {rows.map((r) => (
              <div key={r} className="pui-heat-row">
                <span className="pui-heat-name" title={r}>
                  {start && <span className="pui-heat-start">{start(first.get(r)!)}</span>}
                  <span className="pui-heat-text">{r}</span>
                </span>
                {columns.map((c) => {
                  const amount = cells.get(`${r}\n${c}`);
                  return <span key={c} className="pui-heat-cell" data-level={level(amount) || undefined} title={`${r}, ${fullText(c)}: ${formatValue(amount, format)}`} />;
                })}
              </div>
            ))}
            <div className="pui-heat-row pui-heat-axis">
              <span className="pui-heat-name" />
              {columns.map((c, index) => (
                <span key={c} className="pui-heat-tick">
                  {index % every === 0 && <span>{axisText(c)}</span>}
                </span>
              ))}
            </div>
          </div>
          <div className="pui-heat-legend" aria-hidden="true">
            <span>Меньше</span>
            {[0, 1, 2, 3, 4].map((step) => (
              <span key={step} className="pui-heat-cell" data-level={step || undefined} />
            ))}
            <span>Больше</span>
          </div>
          <ChartTable label={label} head={columns.map(fullText)} rows={rows.map((r) => ({ head: r, cells: columns.map((c) => formatValue(cells.get(`${r}\n${c}`), format)) }))} />
        </>
      )}
    </figure>
  );
}
