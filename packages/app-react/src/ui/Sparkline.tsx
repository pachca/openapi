import { useId, type CSSProperties } from "react";
import type { Base } from "./internal/base.js";
import { formatValue, numberOf, type ChartFormat, type ChartTone } from "./internal/chart.js";
import { cx } from "./internal/cx.js";

export interface SparklineProps extends Base<HTMLSpanElement> {
  /** Что за величина: для экранного диктора */
  ariaLabel: string;
  /** Значения по порядку. `null` пропускает точку */
  values: readonly (number | null)[];
  /** Цвет линии. @default "blue" */
  tone?: ChartTone;
  /** Залить под линией. @default true */
  area?: boolean;
  /** Шкала от нуля, а не от наименьшего значения: высота линии показывает саму величину, ровный ряд идёт поверху, а нули понизу. Так рисует `Stat` */
  fromZero?: boolean;
  /** Ширина в пикселях. По умолчанию во всю ширину места */
  width?: number;
  /** Высота в пикселях. @default 32 */
  height?: number;
  /** Числа в подписи для диктора. @default "number" */
  format?: ChartFormat;
}

const unit = (part: number) => Math.round(part * 10000) / 10;

/** Маленькая линия без осей: как менялась величина. Ставьте рядом с числом или в `Stat` через `trend`. */
export function Sparkline({ ariaLabel: label, values, tone = "blue", area = true, fromZero, width, height = 32, format = "number", className, style, id, ref }: SparklineProps) {
  // Заливка под линией уходит вниз в прозрачность: у каждого графика свой градиент
  const shade = `pui-spark-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const points = values.map((value) => numberOf(value));
  const numbers = points.filter((value): value is number => value !== null);
  if (numbers.length < 2) return null;
  const low = Math.min(...numbers);
  const high = Math.max(...numbers);
  const count = points.length;
  const xOf = (index: number) => index / (count - 1);
  // От нуля: низ шкалы это ноль (или наименьшее, если оно отрицательное), ряд из одних нулей лежит понизу
  const floor = fromZero ? Math.min(0, low) : low;
  const yOf = (value: number) => (high > floor ? 1 - (value - floor) / (high - floor) : fromZero ? 1 : 0.5);
  const runs: number[][] = [[]];
  points.forEach((value, index) => (value === null ? runs.push([]) : runs[runs.length - 1]!.push(index)));
  const lines = runs.filter((run) => run.length > 1);
  const point = (index: number) => `${unit(xOf(index))},${unit(yOf(points[index]!))}`;
  const line = lines.map((run) => `M${run.map(point).join("L")}`).join("");
  const fill = lines.map((run) => `M${unit(xOf(run[0]!))},1000L${run.map(point).join("L")}L${unit(xOf(run[run.length - 1]!))},1000Z`).join("");
  let last = count - 1;
  while (points[last] === null) last -= 1;
  const said = `${label}: последнее значение ${formatValue(points[last], format)}, наименьшее ${formatValue(low, format)}, наибольшее ${formatValue(high, format)}`;

  return (
    <span
      ref={ref}
      id={id}
      className={cx("pui-spark", `pui-chart-${tone}`, className)}
      style={{ width: width === undefined ? undefined : `${width}px`, height: `${height}px`, ...style } as CSSProperties}
      role="img"
      aria-label={said}
    >
      <span className="pui-spark-box" aria-hidden="true">
        <svg className="pui-spark-svg" viewBox="0 0 1000 1000" preserveAspectRatio="none">
          {area && (
            <>
              <defs>
                <linearGradient id={shade} x1="0" y1="0" x2="0" y2="1">
                  <stop className="pui-spark-shade-top" offset="0" />
                  <stop className="pui-spark-shade-bottom" offset="1" />
                </linearGradient>
              </defs>
              <path className="pui-spark-fill" d={fill} fill={`url(#${shade})`} />
            </>
          )}
          <path className="pui-spark-line" d={line} />
        </svg>
        <span className="pui-spark-dot" style={{ left: `${xOf(last) * 100}%`, top: `${yOf(points[last]!) * 100}%` }} />
      </span>
    </span>
  );
}
