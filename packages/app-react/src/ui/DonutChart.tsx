import { useRef, type PointerEvent, type ReactNode } from "react";
import type { Base } from "./internal/base.js";
import { runReported } from "./internal/busy.js";
import { formatShare, formatTick, formatValue, numberOf, sharesOf, tonesOf, type ChartFormat, type ChartTone } from "./internal/chart.js";
import { ChartLive, ChartTable, useActive, useWidth } from "./internal/chartParts.js";
import { cx } from "./internal/cx.js";
import { warnOnce } from "./internal/warn.js";

export interface DonutChartProps<T> extends Base<HTMLElement> {
  /** Что на графике: подпись для экранного диктора и таблицы */
  label: string;
  /** Части целого. Пока `undefined`, рисуется заготовка */
  data: readonly T[] | undefined;
  /** Название части */
  category: (row: T) => string;
  /** Величина части */
  value: (row: T) => number | null | undefined;
  /** Цвет части. По умолчанию по порядку: синий, зелёный, жёлтый, фиолетовый, красный, бирюзовый */
  tone?: (row: T) => ChartTone;
  /** Числа: `currency` для рублей, `percent` для процентов. @default "number" */
  format?: ChartFormat;
  /** Подпись под суммой в центре. @default "Всего" */
  centerLabel?: string;
  /** Сплошной круг без отверстия и суммы в центре: то же, что `PieChart`. @default false */
  pie?: boolean;
  /** Нажатие на часть. На телефоне первое касание показывает значение, второе нажимает */
  onClick?: (row: T) => unknown;
  /** Что показать без данных. @default "Нет данных" */
  empty?: ReactNode;
}

interface Slice<T> {
  name: string;
  value: number;
  /** Строка данных, у «Другое» её нет */
  row?: T | undefined;
  tone?: ChartTone | undefined;
}

const MOST = 6; // больше частей не различить: мелкие складываются в «Другое»
const RADIUS = 42;
const PIE_RADIUS = 21; // обводка в 42 закрашивает круг до самого центра
const LONG = 9; // длиннее в центре не помещается, тогда коротко: «1,2 млн ₽»

/** Кольцо: из чего складывается целое, с суммой в центре и легендой с долями. */
export function DonutChart<T>({
  label,
  data,
  category,
  value,
  tone,
  format = "number",
  centerLabel = "Всего",
  pie = false,
  onClick,
  empty = "Нет данных",
  className,
  style,
  id,
  ref,
}: DonutChartProps<T>) {
  const ring = useRef<HTMLDivElement>(null);
  const size = useWidth(ring, 160);
  const parts: Slice<T>[] = [];
  for (const row of data ?? []) {
    const amount = numberOf(value(row));
    if (amount !== null && amount < 0) warnOnce("DonutChart: отрицательные значения пропущены: в кольце только части целого");
    if (amount !== null && amount > 0) parts.push({ name: category(row), value: amount, row, tone: tone?.(row) });
  }
  const state = data === undefined ? "wait" : parts.length ? "ready" : "empty";
  const solid = pie && state === "ready";
  const radius = solid ? PIE_RADIUS : RADIUS;
  const round = 2 * Math.PI * radius;

  let slices = parts;
  if (parts.length > MOST) {
    const largest = new Set([...parts].sort((a, b) => b.value - a.value).slice(0, MOST - 1));
    const rest = parts.filter((part) => !largest.has(part));
    slices = [...parts.filter((part) => largest.has(part)), { name: "Другое", value: rest.reduce((sum, part) => sum + part.value, 0), tone: "gray" }];
  }
  const tones = tonesOf("DonutChart", slices.map((slice) => slice.tone));
  const shares = sharesOf(slices.map((slice) => slice.value));
  const total = slices.reduce((sum, slice) => sum + slice.value, 0);
  const enter = (index: number) => {
    const row = slices[index]?.row;
    if (onClick && row !== undefined) runReported(() => onClick(row));
  };
  const active = useActive(state === "ready" ? slices.length : 0, ["ArrowLeft", "ArrowUp"], ["ArrowRight", "ArrowDown"], enter);
  const shown = active.index;

  const center = (amount: number) => {
    const full = formatValue(amount, format);
    const text = full.length > LONG ? formatTick(amount, format, true) : full;
    return <b className={cx(text.length > 7 && "pui-donut-long")}>{text}</b>;
  };
  // Зазор 2 px между частями в долях окружности при нынешнем размере кольца; у круга он у края вдвое шире, чем на средней линии
  const gap = slices.length > 1 ? (solid ? 100 : 200) / size : 0;
  let start = 0;
  const arcs = slices.map((slice) => {
    const length = (slice.value / total) * round;
    const arc = { dash: Math.max(0.001, length - gap), offset: -(start + gap / 2) };
    start += length;
    return arc;
  });
  const allShares = sharesOf(parts.map((part) => part.value));
  const pick = (event: { target: EventTarget }) => {
    const found = (event.target as Element).closest<HTMLElement>("[data-index]");
    return found ? Number(found.dataset.index) : null;
  };
  // Палец сначала показывает значение: нажимает второе касание той же части
  const armed = useRef(true);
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
            const index = pick(event);
            armed.current = event.pointerType !== "touch" || (index !== null && index === active.index);
            active.set(index);
          },
          onPointerLeave: (event: PointerEvent<HTMLElement>) => {
            if (event.pointerType !== "touch") active.set(null);
          },
          onClick: onClick
            ? (event: { target: EventTarget }) => {
                const index = pick(event);
                if (index !== null && armed.current) enter(index);
              }
            : undefined,
        }
      : undefined;
  const clickable = Boolean(onClick);

  return (
    <figure
      ref={ref}
      id={id}
      style={style}
      className={cx("pui-chart", "pui-donut", solid && "pui-donut-pie", clickable && "pui-chart-clickable", className)}
      aria-label={label}
      aria-busy={state === "wait" || undefined}
    >
      <div className="pui-donut-body" {...focus}>
        <div ref={ring} className="pui-donut-ring" data-active={shown !== null || undefined} aria-hidden="true">
          <svg viewBox="0 0 100 100">
            {state !== "ready" ? (
              <circle className={state === "wait" ? "pui-donut-wait" : "pui-donut-none"} cx="50" cy="50" r={RADIUS} />
            ) : (
              <g className="pui-donut-segs" transform="rotate(-90 50 50)">
                {slices.map((slice, index) => (
                  <circle
                    key={index}
                    data-index={index}
                    data-active={shown === index || undefined}
                    className={cx("pui-donut-seg", `pui-chart-${tones[index]}`, slice.row === undefined && "pui-donut-other")}
                    cx="50"
                    cy="50"
                    r={radius}
                    strokeDasharray={`${arcs[index]!.dash} ${round}`}
                    strokeDashoffset={arcs[index]!.offset}
                  />
                ))}
              </g>
            )}
          </svg>
          <div className="pui-donut-center">
            {state === "ready" && !pie && shown === null && (
              <>
                {center(total)}
                <span>{centerLabel}</span>
              </>
            )}
            {state === "ready" && !pie && shown !== null && (
              <>
                {center(slices[shown]!.value)}
                <span>{formatShare(shares[shown]!)}</span>
              </>
            )}
            {state === "empty" && <span className="pui-donut-empty">{empty}</span>}
            {state === "wait" && <span className="pui-hidden">Загрузка</span>}
          </div>
        </div>
        {state === "wait" && (
          <div className="pui-donut-legend" aria-hidden="true">
            {[80, 65, 50].map((width) => (
              <span key={width} className="pui-chart-wait-line" style={{ width: `${width}%` }} />
            ))}
          </div>
        )}
        {state === "ready" && (
          <ul className="pui-donut-legend" aria-hidden="true">
            {slices.map((slice, index) => (
              <li key={index} data-index={index} data-active={shown === index || undefined} className={cx(slice.row === undefined && "pui-donut-other")}>
                <span className={cx("pui-chart-key", "pui-chart-key-bar", `pui-chart-${tones[index]}`)} />
                <span className="pui-donut-name" title={slice.name}>
                  {slice.name}
                </span>
                <span className="pui-donut-value">{formatValue(slice.value, format)}</span>
                <span className="pui-donut-share">{formatShare(shares[index]!)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      {state === "ready" && (
        <ChartTable
          label={label}
          head={["Значение", "Доля"]}
          rows={parts.map((part, index) => ({ head: part.name, cells: [formatValue(part.value, format), formatShare(allShares[index]!)] }))}
        />
      )}
      <ChartLive
        text={
          shown !== null && active.byKey
            ? `${slices[shown]!.name}: ${formatValue(slices[shown]!.value, format)}, ${formatShare(shares[shown]!)}`
            : ""
        }
      />
    </figure>
  );
}

export type PieChartProps<T> = Omit<DonutChartProps<T>, "centerLabel" | "pie">;

/** Круг: доли целого сплошными секторами, с легендой, где значения и доли. Без суммы в центре, для неё есть `DonutChart`. */
export function PieChart<T>(props: PieChartProps<T>) {
  return <DonutChart {...props} pie />;
}
