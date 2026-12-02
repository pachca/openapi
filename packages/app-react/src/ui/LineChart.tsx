import { useRef, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import type { Base } from "./internal/base.js";
import { axisText, formatValue, fullText, numberOf, placeOf, scaleOf, tonesOf, type ChartFormat, type ChartSeries } from "./internal/chart.js";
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

export interface LineChartProps<T> extends Base<HTMLElement> {
  /** Что на графике: подпись для экранного диктора и таблицы */
  label: string;
  /** Строки данных по порядку оси X. Пока `undefined`, рисуется заготовка */
  data: readonly T[] | undefined;
  /** Подпись точки по оси X: дата `YYYY-MM-DD`, месяц `YYYY-MM`, неделя */
  category: (row: T) => string;
  /** Линии */
  series: readonly ChartSeries<T>[];
  /** Залить под линией. @default false */
  area?: boolean;
  /** Числа: `currency` для рублей, `percent` для процентов. @default "number" */
  format?: ChartFormat;
  /** Высота в пикселях. @default 240 */
  height?: number;
  /** Что показать без данных. @default "Нет данных" */
  empty?: ReactNode;
}

const INSET = 4; // точки на краях не обрезаются
const pct = (part: number) => `${Math.round(part * 100000) / 1000}%`;
const unit = (part: number) => Math.round(part * 10000) / 10;

/** Отрезки без пропусков: `null` рвёт линию. */
function runsOf(line: readonly (number | null)[]): number[][] {
  const runs: number[][] = [];
  let run: number[] = [];
  line.forEach((value, index) => {
    if (value === null) {
      if (run.length) runs.push(run);
      run = [];
    } else run.push(index);
  });
  if (run.length) runs.push(run);
  return runs;
}

/** Линии: как величина менялась со временем, одна или несколько, с заливкой или без. */
export function LineChart<T>({ label, data, category, series, area = false, format = "number", height = 240, empty = "Нет данных", className, style, id, ref }: LineChartProps<T>) {
  const plot = useRef<HTMLDivElement>(null);
  const width = useWidth(plot, 600);
  const rows = data ?? [];
  const count = rows.length;
  const tones = tonesOf("LineChart", series.map((one) => one.tone));
  const matrix = rows.map((row) => series.map((one) => numberOf(one.value(row))));
  const state = data === undefined ? "wait" : matrix.some((line) => line.some((value) => value !== null)) ? "ready" : "empty";
  const active = useActive(state === "ready" ? count : 0, ["ArrowLeft"], ["ArrowRight"]);
  const scale = scaleOf(matrix.flatMap((line) => line.filter((value): value is number => value !== null)));
  const titles = rows.map((row) => category(row));
  const xOf = (index: number) => (count > 1 ? index / (count - 1) : 0.5);
  const yOf = (value: number) => 1 - placeOf(scale, value);
  const zero = yOf(0);

  const tipRows = (index: number): TipRow[] => series.map((one, at) => ({ tone: tones[at], value: formatValue(matrix[index]![at], format), label: one.label }));
  const table = rows.map((_, index) => ({ head: fullText(titles[index]!), cells: tipRows(index).map((row) => row.value) }));

  const columns = series.map((_, at) => matrix.map((line) => line[at]!));
  const paths = columns.map((column) => {
    const runs = runsOf(column);
    const point = (index: number) => `${unit(xOf(index))},${unit(yOf(column[index]!))}`;
    const line = runs.map((run) => `M${run.map(point).join("L")}`).join("");
    const fill = runs
      .filter((run) => run.length > 1)
      .map((run) => `M${unit(xOf(run[0]!))},${unit(zero)}L${run.map(point).join("L")}L${unit(xOf(run[run.length - 1]!))},${unit(zero)}Z`)
      .join("");
    // Конец ряда и одиночные точки между пропусками: линии у них нет, видна только точка
    const dots = runs.filter((run, at) => run.length === 1 || at === runs.length - 1).map((run) => run[run.length - 1]!);
    return { line, fill, dots };
  });

  const box = () => plot.current?.querySelector<HTMLElement>(".pui-line-area")?.getBoundingClientRect();
  const pick = (event: PointerEvent<HTMLElement>) => {
    const rect = box();
    if (!rect || !rect.width || count < 1) return null;
    const part = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    return count > 1 ? Math.round(part * (count - 1)) : 0;
  };
  const locate = (): TipAnchor | null => {
    const rect = box();
    if (!rect || active.index === null) return null;
    const ys = matrix[active.index]!.filter((value): value is number => value !== null).map(yOf);
    const x = rect.left + xOf(active.index) * rect.width;
    if (!ys.length) return { x, top: rect.top, bottom: rect.top };
    return { x, top: rect.top + Math.min(...ys) * rect.height, bottom: rect.top + Math.max(...ys) * rect.height };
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
  const dot = (index: number, at: number, hover: boolean) => (
    <span
      key={`${hover ? "h" : "e"}${at}-${index}`}
      className={cx("pui-line-dot", `pui-chart-${tones[at]}`, hover && "pui-line-hover")}
      style={{ left: pct(xOf(index)), top: pct(yOf(matrix[index]![at]!)) }}
    />
  );

  return (
    <figure
      ref={ref}
      id={id}
      className={cx("pui-chart", "pui-line", className)}
      style={{ "--pui-chart-height": `${height}px`, ...style } as CSSProperties}
      aria-label={label}
      aria-busy={state === "wait" || undefined}
    >
      {state === "ready" && <ChartLegend items={series.map((one, at) => ({ label: one.label, tone: tones[at]! }))} kind="line" />}
      <div className="pui-chart-grid">
        <ChartYAxis scale={scale} format={format} />
        <div ref={plot} className="pui-chart-plot" {...focus}>
          <ChartGridlines scale={scale} />
          {state === "wait" && <ChartWaitColumns />}
          {state === "wait" && <span className="pui-hidden">Загрузка</span>}
          {state === "empty" && <ChartEmpty>{empty}</ChartEmpty>}
          {state === "ready" && (
            <div className="pui-line-area" aria-hidden="true">
              <svg className="pui-line-svg" viewBox="0 0 1000 1000" preserveAspectRatio="none">
                {area && paths.map((path, at) => path.fill && <path key={`f${at}`} className={cx("pui-line-fill", `pui-chart-${tones[at]}`)} d={path.fill} />)}
                {paths.map((path, at) => path.line && <path key={at} className={cx("pui-line-path", `pui-chart-${tones[at]}`)} d={path.line} />)}
              </svg>
              {shown !== null && <span className="pui-line-cross" style={{ left: pct(xOf(shown)) }} />}
              {paths.map((path, at) => path.dots.map((index) => dot(index, at, false)))}
              {shown !== null && series.map((_, at) => matrix[shown]![at] !== null && dot(shown, at, true))}
            </div>
          )}
        </div>
        {state === "ready" && <ChartXAxis texts={titles.map(axisText)} centers={rows.map((_, index) => xOf(index))} width={Math.max(1, width - INSET * 2)} />}
      </div>
      {state === "ready" && <ChartTable label={label} head={series.map((one) => one.label)} rows={table} />}
      <ChartLive text={shown !== null && active.byKey ? readout(fullText(titles[shown]!), tipRows(shown)) : ""} />
      {shown !== null && <ChartTip title={fullText(titles[shown]!)} rows={tipRows(shown)} kind="line" locate={locate} />}
    </figure>
  );
}
