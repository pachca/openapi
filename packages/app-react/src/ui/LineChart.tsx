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

/** Ряд линии: как у столбцов, и ещё пунктир для того, с чем сравнивают. */
export interface LineSeries<T> extends ChartSeries<T> {
  /** Пунктиром и без заливки: прошлый период, план, прогноз. Цвет обычно тот же, что у основного ряда */
  dashed?: boolean;
}

export interface LineChartProps<T> extends Base<HTMLElement> {
  /** Что на графике: подпись для экранного диктора и таблицы */
  ariaLabel: string;
  /** Строки данных по порядку оси X. Пока `undefined`, рисуется заготовка */
  data: readonly T[] | undefined;
  /** Подпись точки по оси X: дата `YYYY-MM-DD`, месяц `YYYY-MM`, неделя */
  category: (row: T) => string;
  /** Линии */
  series: readonly LineSeries<T>[];
  /** Залить под линией. @default false */
  area?: boolean;
  /** Ряды друг на друге: видна и сумма, и вклад каждого. Включает заливку; у одного ряда то же, что `area`. @default false */
  stacked?: boolean;
  /** Форма линии: `linear` ломаная, `smooth` плавная без выбросов за значения, `step` ступенями для величин, что меняются скачком. @default "linear" */
  curve?: "linear" | "smooth" | "step";
  /** Точка на каждом значении, а не только под курсором и в конце. @default false */
  dots?: boolean;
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
const tenth = (value: number) => Math.round(value * 10) / 10;

type Point = readonly [x: number, y: number];

/**
 * Путь через точки слева направо или справа налево. `move` начинает новый путь (`M`), иначе продолжает прежний (`L`).
 * `smooth` это монотонная кубическая кривая: между точками не выходит за их значения.
 */
function curveOf(points: readonly Point[], curve: "linear" | "smooth" | "step", move: boolean): string {
  const [first, ...rest] = points;
  if (!first) return "";
  let path = `${move ? "M" : "L"}${first[0]},${first[1]}`;
  if (!rest.length) return path;
  if (curve === "linear") return path + rest.map(([x, y]) => `L${x},${y}`).join("");
  if (curve === "step") {
    points.forEach(([x, y], at) => {
      if (at) path += `H${tenth((points[at - 1]![0] + x) / 2)}V${y}`;
    });
    return `${path}H${points[points.length - 1]![0]}`;
  }
  const slope = rest.map(([x, y], at) => (y - points[at]![1]) / (x - points[at]![0]));
  const tangent = points.map((_, at) => (at === 0 ? slope[0]! : at === slope.length ? slope[at - 1]! : slope[at - 1]! * slope[at]! <= 0 ? 0 : (slope[at - 1]! + slope[at]!) / 2));
  slope.forEach((line, at) => {
    if (line === 0) {
      tangent[at] = 0;
      tangent[at + 1] = 0;
      return;
    }
    const a = tangent[at]! / line;
    const b = tangent[at + 1]! / line;
    const size = a * a + b * b;
    if (size > 9) {
      tangent[at] = (3 / Math.sqrt(size)) * a * line;
      tangent[at + 1] = (3 / Math.sqrt(size)) * b * line;
    }
  });
  rest.forEach(([x, y], at) => {
    const [x0, y0] = points[at]!;
    const third = (x - x0) / 3;
    path += `C${tenth(x0 + third)},${tenth(y0 + tangent[at]! * third)} ${tenth(x - third)},${tenth(y - tangent[at + 1]! * third)} ${x},${y}`;
  });
  return path;
}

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
export function LineChart<T>({
  ariaLabel: label,
  data,
  category,
  series,
  area = false,
  stacked = false,
  curve = "linear",
  dots = false,
  format = "number",
  height = 240,
  empty = "Нет данных",
  className,
  style,
  id,
  ref,
}: LineChartProps<T>) {
  const plot = useRef<HTMLDivElement>(null);
  const width = useWidth(plot, 600);
  const rows = data ?? [];
  const count = rows.length;
  const tones = tonesOf("LineChart", series.map((one) => one.tone));
  const matrix = rows.map((row) => series.map((one) => numberOf(one.value(row))));
  const state = data === undefined ? "wait" : matrix.some((line) => line.some((value) => value !== null)) ? "ready" : "empty";
  const active = useActive(state === "ready" ? count : 0, ["ArrowLeft"], ["ArrowRight"]);
  const together = stacked && series.length > 1;
  const filled = area || stacked;
  // Ряды стопкой: верх каждого это сумма его и всех прежних, пропуск считается нулём
  const sums = matrix.map((line) => {
    let sum = 0;
    return line.map((value) => (sum += value ?? 0));
  });
  const levelOf = (index: number, at: number): number | null => (together ? sums[index]![at]! : matrix[index]![at]!);
  const scale = scaleOf(
    together ? [0, ...sums.flat()] : matrix.flatMap((line) => line.filter((value): value is number => value !== null))
  );
  const titles = rows.map((row) => category(row));
  const xOf = (index: number) => (count > 1 ? index / (count - 1) : 0.5);
  const yOf = (value: number) => 1 - placeOf(scale, value);
  const zero = yOf(0);

  const tipRows = (index: number): TipRow[] => {
    const list: TipRow[] = series.map((one, at) => ({ tone: tones[at], value: formatValue(matrix[index]![at], format), label: one.label }));
    if (together) list.push({ value: formatValue(sums[index]![series.length - 1], format), label: "Всего" });
    return list;
  };
  const table = rows.map((_, index) => ({ head: fullText(titles[index]!), cells: tipRows(index).map((row) => row.value) }));

  const columns = series.map((_, at) => rows.map((_, index) => levelOf(index, at)));
  const paths = columns.map((column, at) => {
    const runs = together ? (count ? [rows.map((_, index) => index)] : []) : runsOf(column);
    const points = (run: readonly number[], level: (index: number) => number): Point[] => run.map((index) => [unit(xOf(index)), unit(yOf(level(index)))]);
    const line = runs.map((run) => curveOf(points(run, (index) => column[index]!), curve, true)).join("");
    const fill = runs
      .filter((run) => run.length > 1)
      .map((run) => {
        const top = curveOf(points(run, (index) => column[index]!), curve, true);
        if (!together) return `M${unit(xOf(run[0]!))},${unit(zero)}${top.replace(/^M/, "L")}L${unit(xOf(run[run.length - 1]!))},${unit(zero)}Z`;
        // Между верхом ряда и верхом нижнего: вниз по нижнему справа налево
        const below = points([...run].reverse(), (index) => (at ? columns[at - 1]![index]! : 0));
        return `${top}${curveOf(below, curve, false)}Z`;
      })
      .join("");
    // Конец ряда и одиночные точки между пропусками: линии у них нет, видна только точка
    const ends = dots ? column.flatMap((value, index) => (value === null ? [] : [index])) : runs.filter((run, place) => run.length === 1 || place === runs.length - 1).map((run) => run[run.length - 1]!);
    return { line, fill, dots: ends };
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
    const ys = series.flatMap((_, at) => (matrix[active.index!]![at] === null ? [] : [yOf(levelOf(active.index!, at)!)]));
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
      style={{ left: pct(xOf(index)), top: pct(yOf(levelOf(index, at)!)) }}
    />
  );

  return (
    <figure
      ref={ref}
      id={id}
      className={cx("pui-chart", "pui-line", together && "pui-line-stacked", className)}
      style={{ "--pui-chart-height": `${height}px`, ...style } as CSSProperties}
      aria-label={label}
      aria-busy={state === "wait" || undefined}
    >
      {state === "ready" && <ChartLegend items={series.map((one, at) => ({ label: one.label, tone: tones[at]!, dashed: one.dashed }))} kind="line" />}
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
                {filled && paths.map((path, at) => path.fill && !series[at]!.dashed && <path key={`f${at}`} className={cx("pui-line-fill", `pui-chart-${tones[at]}`)} d={path.fill} />)}
                {paths.map((path, at) => path.line && <path key={at} className={cx("pui-line-path", series[at]!.dashed && "pui-line-dashed", `pui-chart-${tones[at]}`)} d={path.line} />)}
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
