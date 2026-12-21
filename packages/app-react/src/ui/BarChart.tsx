import { useRef, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import type { Base } from "./internal/base.js";
import { runReported } from "./internal/busy.js";
import {
  axisText,
  formatValue,
  fullText,
  numberOf,
  placeOf,
  scaleOf,
  textWidth,
  tonesOf,
  type ChartFormat,
  type ChartSeries,
  type ChartTone,
} from "./internal/chart.js";
import {
  ChartEmpty,
  ChartGridlines,
  ChartLegend,
  ChartLive,
  ChartTable,
  ChartTip,
  ChartWaitColumns,
  ChartXAxis,
  ChartYAxis,
  readout,
  useActive,
  useWidth,
  type TipAnchor,
  type TipRow,
} from "./internal/chartParts.js";
import { cx } from "./internal/cx.js";
import { warnOnce } from "./internal/warn.js";

export interface BarChartProps<T> extends Base<HTMLElement> {
  /** Что на графике: подпись для экранного диктора и таблицы */
  ariaLabel: string;
  /** Строки данных. Пока `undefined`, рисуется заготовка */
  data: readonly T[] | undefined;
  /** Подпись столбца: месяц, отдел. Дата `YYYY-MM-DD` печатается как «2 дек», месяц `YYYY-MM` как «дек» */
  category: (row: T) => string;
  /** Перед подписью строки у `horizontal`: `Avatar` размера 20 у сотрудника, значок у отдела. У вертикального графика не показывается */
  start?: (row: T) => ReactNode;
  /** Ряды: один для простого графика, несколько для сравнения */
  series: readonly ChartSeries<T>[];
  /** `horizontal` для длинных подписей и рейтингов. @default "vertical" */
  orientation?: "vertical" | "horizontal";
  /** Ряды друг на друге, а не рядом. @default false */
  stacked?: boolean;
  /** Числа: `currency` для рублей, `percent` для процентов. @default "number" */
  format?: ChartFormat;
  /** Высота вертикального графика в пикселях. @default 240 */
  height?: number;
  /** Цвет столбца по его строке: рейтинг, статусы, плюс и минус разными цветами. Только для одного ряда, легенды при этом нет */
  tone?: (row: T) => ChartTone;
  /** Подписать значения над столбцами одного ряда. @default false */
  showValues?: boolean;
  /** Нажатие на столбец. На телефоне первое касание показывает значение, второе нажимает */
  onClick?: (row: T) => unknown;
  /** Что показать без данных. @default "Нет данных" */
  empty?: ReactNode;
}

const pct = (part: number) => `${Math.round(part * 100000) / 1000}%`;

interface Piece {
  series: number;
  value: number;
  from: number;
  to: number;
}

/** Часть стопки не первая от нуля получает зазор 2 px, последняя скругляется. */
function edge(list: readonly Piece[], at: number): string {
  const side = list.filter((one) => Math.sign(one.value) === Math.sign(list[at]!.value));
  return cx(side[0] !== list[at] && "pui-bar-gap", side[side.length - 1] === list[at] && "pui-bar-end");
}

/** Столбики: сравнить величины по месяцам, отделам, статусам. Подписи, сетка, подсказка и таблица для диктора уже внутри. */
export function BarChart<T>({
  ariaLabel: label,
  data,
  category,
  series,
  orientation = "vertical",
  stacked = false,
  format = "number",
  height = 240,
  showValues = false,
  tone,
  start,
  onClick,
  empty = "Нет данных",
  className,
  style,
  id,
  ref,
}: BarChartProps<T>) {
  const plot = useRef<HTMLDivElement>(null);
  const width = useWidth(plot, 600);
  const horizontal = orientation === "horizontal";
  const rows = data ?? [];
  const tones = tonesOf("BarChart", series.map((one) => one.tone));
  if (tone && series.length > 1) warnOnce("BarChart: tone работает только с одним рядом, у нескольких цвет ряда");
  // Цвет столбца: свой по строке у единственного ряда, иначе цвет ряда
  const toneAt = (index: number, at: number): ChartTone => (tone && series.length === 1 ? tone(rows[index]!) : undefined) ?? tones[at]!;
  const matrix = rows.map((row) => series.map((one) => numberOf(one.value(row))));
  const state = data === undefined ? "wait" : matrix.some((line) => line.some((value) => value !== null)) ? "ready" : "empty";
  const together = stacked && series.length > 1;
  const click = onClick && ((index: number) => runReported(() => onClick(rows[index]!)));
  const active = useActive(state === "ready" ? rows.length : 0, horizontal ? ["ArrowUp"] : ["ArrowLeft"], horizontal ? ["ArrowDown"] : ["ArrowRight"], click);

  const titles = rows.map((row) => category(row));
  const totals = matrix.map((line) => line.reduce<number>((sum, value) => sum + (value ?? 0), 0));
  // Части стопки: положительные растут вверх от нуля, отрицательные вниз
  const pieces = matrix.map((line) => {
    let up = 0;
    let down = 0;
    const list: Piece[] = [];
    line.forEach((value, at) => {
      if (!value) return;
      const from = value > 0 ? up : down;
      if (value > 0) up += value;
      else down += value;
      list.push({ series: at, value, from, to: from + value });
    });
    return { list, up, down };
  });
  const domain = stacked
    ? pieces.flatMap(({ up, down }) => [up, down])
    : matrix.flatMap((line) => line.filter((value): value is number => value !== null));

  const tipRows = (index: number): TipRow[] => {
    const list: TipRow[] = series.map((one, at) => ({ tone: toneAt(index, at), value: formatValue(matrix[index]![at], format), label: one.label }));
    if (together) list.push({ value: formatValue(totals[index], format), label: "Всего" });
    return list;
  };
  const head = [...series.map((one) => one.label), ...(together ? ["Всего"] : [])];
  const table = rows.map((_, index) => ({ head: fullText(titles[index]!), cells: tipRows(index).map((row) => row.value) }));

  const pick = (event: { target: EventTarget }) => {
    const found = (event.target as Element).closest<HTMLElement>("[data-index]");
    return found ? Number(found.dataset.index) : null;
  };
  // Палец сначала показывает значение: нажимает второе касание того же столбца
  const armed = useRef(true);
  const locate = (): TipAnchor | null => {
    const place = plot.current?.querySelector<HTMLElement>(`[data-index="${active.index}"]`);
    if (!place) return null;
    const box = place.getBoundingClientRect();
    const marks = [...place.querySelectorAll<HTMLElement>(".pui-bar-bar")].map((mark) => mark.getBoundingClientRect());
    if (horizontal) {
      const left = marks.length ? Math.min(...marks.map((mark) => mark.left)) : box.left;
      const right = marks.length ? Math.max(...marks.map((mark) => mark.right)) : box.right;
      return { x: (left + right) / 2, top: box.top, bottom: box.bottom };
    }
    const top = marks.length ? Math.min(...marks.map((mark) => mark.top)) : box.bottom;
    const bottom = marks.length ? Math.max(...marks.map((mark) => mark.bottom)) : box.bottom;
    return { x: box.left + box.width / 2, top, bottom };
  };

  const focus =
    state === "ready"
      ? {
          tabIndex: 0,
          role: "group",
          "aria-roledescription": "график",
          "aria-label": label,
          onKeyDown: active.onKeyDown,
          onBlur: () => active.set(null),
          onPointerMove: (event: PointerEvent<HTMLElement>) => active.set(pick(event)),
          onPointerDown: (event: PointerEvent<HTMLElement>) => {
            // Палец, который ведут по графику, переходит от столбца к столбцу
            if (event.pointerType === "touch") (event.target as Element).releasePointerCapture?.(event.pointerId);
            const index = pick(event);
            armed.current = event.pointerType !== "touch" || (index !== null && index === active.index);
            active.set(index);
          },
          onPointerLeave: (event: PointerEvent<HTMLElement>) => {
            if (event.pointerType !== "touch") active.set(null);
          },
          onClick: click
            ? (event: { target: EventTarget }) => {
                const index = pick(event);
                if (index !== null && armed.current) click(index);
              }
            : undefined,
        }
      : undefined;

  const shown = active.index;
  const tip = shown !== null && <ChartTip title={fullText(titles[shown]!)} rows={tipRows(shown)} kind="bar" locate={locate} />;
  const live = <ChartLive text={shown !== null && active.byKey ? readout(fullText(titles[shown]!), tipRows(shown)) : ""} />;
  const legend = state === "ready" && <ChartLegend items={series.map((one, at) => ({ label: one.label, tone: tones[at]! }))} kind="bar" />;
  const names = cx("pui-chart", "pui-bar", horizontal && "pui-bar-horizontal", click && "pui-chart-clickable", className);

  if (horizontal) {
    const low = Math.min(0, ...domain);
    const span = Math.max(0, ...domain) - low || 1;
    const zero = -low / span;
    const solo = series.length === 1 || together;
    // Где стоит число строки: после конца столбца справа или перед ним слева
    const marks = rows.map((_, index) => {
      const line = matrix[index]!;
      if (!solo) return line.map((value) => ({ value, end: value ?? 0 }));
      if (!together) return [{ value: line[0] ?? null, end: line[0] ?? 0 }];
      const { up, down } = pieces[index]!;
      return [{ value: totals[index]!, end: up > 0 || !down ? up : down }];
    });
    const room = (side: (end: number) => boolean) =>
      Math.max(0, ...marks.flat().filter((mark) => mark.value !== null && side(mark.end)).map((mark) => textWidth(formatValue(mark.value, format), 13) + 10));
    const widest = Math.max(0, ...titles.map((title) => textWidth(title, 13)));
    const vars = {
      "--pui-bar-label": `min(30%, ${Math.ceil(widest) + 2 + (start ? 26 : 0)}px)`,
      "--pui-bar-right": `${Math.ceil(room((end) => end >= 0))}px`,
      "--pui-bar-left": `${Math.ceil(room((end) => end < 0))}px`,
      "--pui-bar-zero": pct(zero),
    } as CSSProperties;
    const valueAt = (end: number, text: string, key?: number) => (
      <span key={key} className="pui-bar-value" style={end < 0 ? { right: `calc(${pct(1 - zero + Math.abs(end) / span)} + 8px)` } : { left: `calc(${pct(zero + end / span)} + 8px)` }}>
        {text}
      </span>
    );
    const bar = (value: number, tone: ChartTone | undefined, from = 0, extra?: string, key?: number) => {
      const start = value < 0 ? from + value : from;
      return (
        <span
          key={key}
          className={cx("pui-bar-bar", "pui-bar-hbar", `pui-chart-${tone}`, value < 0 && "pui-bar-negative", extra)}
          style={{ left: pct(zero + start / span), width: pct(Math.abs(value) / span) }}
        />
      );
    };
    return (
      <figure ref={ref} id={id} className={cx(names, solo && "pui-bar-solo")} style={{ ...vars, ...style }} aria-label={label} aria-busy={state === "wait" || undefined}>
        {legend}
        <div ref={plot} className="pui-chart-plot pui-bar-rows" {...focus}>
          {state === "wait" && (
            <div className="pui-bar-list" aria-hidden="true">
              <span className="pui-hidden">Загрузка</span>
              {[45, 70, 55, 85, 60].map((size) => (
                <div key={size} className="pui-bar-row pui-bar-wait">
                  <span className="pui-chart-wait-line" style={{ width: "70%" }} />
                  <span className="pui-chart-wait-line" style={{ width: `${size}%` }} />
                </div>
              ))}
            </div>
          )}
          {state === "empty" && <ChartEmpty>{empty}</ChartEmpty>}
          {state === "ready" && (
            <div className="pui-bar-list" aria-hidden="true">
              {rows.map((_, index) => {
                const text = solo && marks[index]![0]!.value !== null ? formatValue(marks[index]![0]!.value, format) : "";
                return (
                  <div key={index} className="pui-bar-row" data-index={index} data-active={shown === index || undefined}>
                    <div className="pui-bar-name">
                      {start && <span className="pui-bar-start">{start(rows[index]!)}</span>}
                      <span className="pui-bar-text" title={titles[index]}>
                        {titles[index]}
                      </span>
                      {text && <span className="pui-bar-head">{text}</span>}
                    </div>
                    <div className="pui-bar-area">
                      {low < 0 && <span className="pui-bar-zero" style={{ left: pct(zero) }} />}
                      {together ? (
                        <div className="pui-bar-line pui-bar-stack">
                          {pieces[index]!.list.map((piece, at, list) =>
                            bar(
                              piece.value,
                              tones[piece.series],
                              piece.from,
                              cx(
                                "pui-bar-seg",
                                edge(list, at)
                              ),
                              at
                            )
                          )}
                          {text && valueAt(marks[index]![0]!.end, text)}
                        </div>
                      ) : (
                        matrix[index]!.map((value, at) => (
                          <div key={at} className="pui-bar-line">
                            {value !== null && bar(value, toneAt(index, at))}
                            {value !== null && valueAt(value, formatValue(value, format))}
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
        {state === "ready" && <ChartTable label={label} head={head} rows={table} />}
        {live}
        {tip}
      </figure>
    );
  }

  const scale = scaleOf(domain);
  const zero = placeOf(scale, 0);
  const band = width / Math.max(1, rows.length);
  const caps = showValues && series.length === 1 && !stacked;
  const slot = (value: number | null, at: number, index: number) => {
    if (value === null) return <span key={at} className="pui-bar-slot" />;
    const end = placeOf(scale, value);
    const text = formatValue(value, format);
    return (
      <span key={at} className="pui-bar-slot">
        <span
          className={cx("pui-bar-bar", `pui-chart-${toneAt(index, at)}`, value < 0 && "pui-bar-negative")}
          style={{ bottom: pct(Math.min(zero, end)), height: pct(Math.abs(end - zero)) }}
        />
        {caps && band >= textWidth(text) && (
          <span className="pui-bar-cap" style={value < 0 ? { top: `calc(${pct(1 - end)} + 4px)` } : { bottom: `calc(${pct(end)} + 4px)` }}>
            {text}
          </span>
        )}
      </span>
    );
  };
  const stack = (index: number) => (
    <span className="pui-bar-slot pui-bar-stack">
      {pieces[index]!.list.map((piece, at, list) => {
        const from = placeOf(scale, piece.from);
        const to = placeOf(scale, piece.to);
        return (
          <span
            key={at}
            className={cx(
              "pui-bar-bar",
              "pui-bar-seg",
              `pui-chart-${tones[piece.series]}`,
              piece.value < 0 && "pui-bar-negative",
              edge(list, at)
            )}
            style={{ bottom: pct(Math.min(from, to)), height: pct(Math.abs(to - from)) }}
          />
        );
      })}
    </span>
  );

  return (
    <figure
      ref={ref}
      id={id}
      className={names}
      style={{ "--pui-chart-height": `${height}px`, ...style } as CSSProperties}
      aria-label={label}
      aria-busy={state === "wait" || undefined}
    >
      {legend}
      <div className="pui-chart-grid">
        <ChartYAxis scale={scale} format={format} />
        <div ref={plot} className="pui-chart-plot" {...focus}>
          {shown !== null && <span className="pui-bar-hover" style={{ left: pct(shown / rows.length), width: pct(1 / rows.length) }} />}
          <ChartGridlines scale={scale} />
          {state === "wait" && <ChartWaitColumns />}
          {state === "wait" && <span className="pui-hidden">Загрузка</span>}
          {state === "empty" && <ChartEmpty>{empty}</ChartEmpty>}
          {state === "ready" && (
            <div className={cx("pui-bar-bands", band < 8 && "pui-bar-dense")} style={{ "--pui-bar-zero": pct(zero) } as CSSProperties} aria-hidden="true">
              {rows.map((_, index) => (
                <div key={index} className="pui-bar-band" data-index={index} data-active={shown === index || undefined}>
                  <div className="pui-bar-group">{stacked ? stack(index) : matrix[index]!.map((value, at) => slot(value, at, index))}</div>
                </div>
              ))}
            </div>
          )}
        </div>
        {state === "ready" && <ChartXAxis texts={titles.map(axisText)} centers={rows.map((_, index) => (index + 0.5) / rows.length)} width={width} />}
      </div>
      {state === "ready" && <ChartTable label={label} head={head} rows={table} />}
      {live}
      {tip}
    </figure>
  );
}
