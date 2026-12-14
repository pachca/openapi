import { useRef, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import type { Base } from "./internal/base.js";
import { fullText, formatValue, numberOf, placeOf, scaleOf, textWidth, tonesOf, type ChartFormat, type ChartSeries } from "./internal/chart.js";
import { ChartEmpty, ChartLegend, ChartLive, ChartTable, ChartTip, readout, useActive, useWidth, type TipAnchor, type TipRow } from "./internal/chartParts.js";
import { cx } from "./internal/cx.js";
import { warnOnce } from "./internal/warn.js";

export interface RadarChartProps<T> extends Base<HTMLElement> {
  /** Что на графике: подпись для экранного диктора и таблицы */
  ariaLabel: string;
  /** Строки данных: каждая это одна ось. Пока `undefined`, рисуется заготовка */
  data: readonly T[] | undefined;
  /** Название оси: показатель, навык, отдел */
  category: (row: T) => string;
  /** Ряды: один или несколько для сравнения. У каждого значения на тех же осях */
  series: readonly ChartSeries<T>[];
  /** Залить многоугольник. @default true */
  area?: boolean;
  /** Числа: `currency` для рублей, `percent` для процентов. @default "number" */
  format?: ChartFormat;
  /** Высота в пикселях. @default 280 */
  height?: number;
  /** Что показать без данных. @default "Нет данных" */
  empty?: ReactNode;
}

const LEAST = 3;
const round = (value: number) => Math.round(value * 10) / 10;

/** Радар: сравнить несколько показателей одного объекта или нескольких объектов на общих осях. */
export function RadarChart<T>({ ariaLabel: label, data, category, series, area = true, format = "number", height = 280, empty = "Нет данных", className, style, id, ref }: RadarChartProps<T>) {
  const plot = useRef<HTMLDivElement>(null);
  const width = useWidth(plot, 360);
  const rows = data ?? [];
  const count = rows.length;
  if (data !== undefined && count > 0 && count < LEAST) warnOnce("RadarChart: осей меньше трёх, многоугольник не получится: возьмите BarChart");
  const tones = tonesOf("RadarChart", series.map((one) => one.tone));
  const matrix = rows.map((row) => series.map((one) => numberOf(one.value(row))));
  const state = data === undefined ? "wait" : matrix.some((line) => line.some((value) => value !== null)) ? "ready" : "empty";
  const active = useActive(state === "ready" ? count : 0, ["ArrowLeft", "ArrowUp"], ["ArrowRight", "ArrowDown"]);
  const scale = scaleOf(matrix.flatMap((line) => line.filter((value): value is number => value !== null)));
  const titles = rows.map((row) => category(row));

  // Подписи осей стоят снаружи: по бокам им нужно место, сверху и снизу одна строка
  const angle = (index: number) => -Math.PI / 2 + (index * 2 * Math.PI) / Math.max(1, count);
  // В узкой карточке (сайдбар 350, телефон) боковым подписям дают столько же, сколько в широкой (до 84), если до трети ширины,
  // а многоугольник становится меньше: «Поддержка» читается целиком, а не «Подде…»
  const widest = Math.max(0, ...titles.filter((_, index) => Math.abs(Math.cos(angle(index))) > 0.3).map((title) => Math.ceil(textWidth(title)) + 12));
  const room = Math.max(56, Math.min(84, width * 0.2), Math.min(84, widest, width * 0.3));
  const cx0 = width / 2;
  const cy0 = height / 2;
  const radius = Math.max(24, Math.min(width / 2 - room, height / 2 - 22));
  const at = (index: number, part: number): [number, number] => [round(cx0 + radius * part * Math.cos(angle(index))), round(cy0 + radius * part * Math.sin(angle(index)))];
  // Пока данных нет, оси неизвестны: серый шестиугольник
  const ghost = Array.from({ length: 6 }, (_, index) => `${round(cx0 + radius * Math.cos(-Math.PI / 2 + (index * Math.PI) / 3))},${round(cy0 + radius * Math.sin(-Math.PI / 2 + (index * Math.PI) / 3))}`).join(" ");
  const ring = (part: number) => rows.map((_, index) => at(index, part).join(",")).join(" ");
  const place = (index: number, value: number | null) => (value === null ? 0 : Math.max(0, placeOf(scale, value)));
  const shape = (column: number) => rows.map((_, index) => at(index, place(index, matrix[index]![column]!)).join(",")).join(" ");

  const tipRows = (index: number): TipRow[] => series.map((one, column) => ({ tone: tones[column], value: formatValue(matrix[index]![column], format), label: one.label }));
  const table = rows.map((_, index) => ({ head: fullText(titles[index]!), cells: tipRows(index).map((row) => row.value) }));

  const pick = (event: PointerEvent<HTMLElement>) => {
    const rect = plot.current?.getBoundingClientRect();
    if (!rect || count < 1) return null;
    const turn = Math.atan2(event.clientY - rect.top - cy0, event.clientX - rect.left - cx0) + Math.PI / 2;
    const part = (((turn / (2 * Math.PI)) % 1) + 1) % 1;
    return Math.round(part * count) % count;
  };
  const locate = (): TipAnchor | null => {
    const rect = plot.current?.getBoundingClientRect();
    const index = active.index;
    if (!rect || index === null) return null;
    const points = series.flatMap((_, column) => (matrix[index]![column] === null ? [] : [at(index, place(index, matrix[index]![column]!))]));
    const best = points.length ? points.reduce((one, other) => (other[1] < one[1] ? other : one)) : at(index, 0);
    const worst = points.length ? points.reduce((one, other) => (other[1] > one[1] ? other : one)) : best;
    return { x: rect.left + best[0], top: rect.top + best[1], bottom: rect.top + worst[1] };
  };

  const shown = active.index;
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
          onPointerDown: (event: PointerEvent<HTMLElement>) => active.set(pick(event)),
          onPointerLeave: (event: PointerEvent<HTMLElement>) => {
            if (event.pointerType !== "touch") active.set(null);
          },
        }
      : undefined;

  return (
    <figure
      ref={ref}
      id={id}
      className={cx("pui-chart", "pui-radar", className)}
      style={{ "--pui-chart-height": `${height}px`, ...style } as CSSProperties}
      aria-label={label}
      aria-busy={state === "wait" || undefined}
    >
      {state === "ready" && <ChartLegend items={series.map((one, column) => ({ label: one.label, tone: tones[column]! }))} kind="bar" />}
      <div ref={plot} className="pui-chart-plot pui-radar-plot" {...focus}>
        <svg className="pui-radar-svg" width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
          {(count >= LEAST || state === "wait") && (
            <g className="pui-radar-grid">
              {scale.ticks.filter((tick) => tick > scale.lo && !scale.hidden).map((tick) => (
                <polygon key={tick} points={ring(placeOf(scale, tick))} className="pui-radar-ring" />
              ))}
              {state === "wait" && <polygon points={ghost} className="pui-radar-ring pui-radar-wait" />}
              {state === "ready" &&
                rows.map((_, index) => <line key={index} className="pui-radar-axis" data-active={shown === index || undefined} x1={cx0} y1={cy0} x2={at(index, 1)[0]} y2={at(index, 1)[1]} />)}
            </g>
          )}
          {state === "ready" &&
            count >= LEAST &&
            series.map((_, column) => (
              <polygon key={column} points={shape(column)} className={cx("pui-radar-shape", `pui-chart-${tones[column]}`, area && "pui-radar-filled")} />
            ))}
          {state === "ready" &&
            series.map((_, column) =>
              rows.map((_, index) => {
                if (matrix[index]![column] === null) return null;
                const [x, y] = at(index, place(index, matrix[index]![column]!));
                return <circle key={`${column}-${index}`} className={cx("pui-radar-dot", `pui-chart-${tones[column]}`)} data-active={shown === index || undefined} cx={x} cy={y} r={shown === index ? 4.5 : 3.5} />;
              })
            )}
        </svg>
        {state === "ready" &&
          rows.map((_, index) => {
            const [x, y] = at(index, 1);
            const cos = Math.cos(angle(index));
            const sin = Math.sin(angle(index));
            const side = cos > 0.3 ? "start" : cos < -0.3 ? "end" : "middle";
            const near = sin < -0.7 ? "top" : sin > 0.7 ? "bottom" : "center";
            const gap = 8;
            return (
              <span
                key={index}
                className="pui-radar-label"
                data-side={side}
                data-near={near}
                data-active={shown === index || undefined}
                title={titles[index]}
                style={{ left: x + (side === "start" ? gap : side === "end" ? -gap : 0), top: y + (near === "top" ? -gap : near === "bottom" ? gap : 0), maxWidth: side === "middle" ? 140 : Math.max(40, room - gap) }}
              >
                {titles[index]}
              </span>
            );
          })}
        {state === "wait" && <span className="pui-hidden">Загрузка</span>}
        {state === "empty" && <ChartEmpty>{empty}</ChartEmpty>}
      </div>
      {state === "ready" && <ChartTable label={label} head={series.map((one) => one.label)} rows={table} />}
      <ChartLive text={shown !== null && active.byKey ? readout(fullText(titles[shown]!), tipRows(shown)) : ""} />
      {shown !== null && <ChartTip title={fullText(titles[shown]!)} rows={tipRows(shown)} kind="bar" locate={locate} />}
    </figure>
  );
}
