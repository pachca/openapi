import type { PointerEvent, ReactNode } from "react";
import type { Base } from "./internal/base.js";
import { formatShare, formatTick, formatValue, numberOf, tonesOf, type ChartFormat, type ChartTone } from "./internal/chart.js";
import { ChartLive, ChartTable, useActive } from "./internal/chartParts.js";
import { cx } from "./internal/cx.js";
import { warnOnce } from "./internal/warn.js";

export interface RadialChartProps<T> extends Base<HTMLElement> {
  /** Что на графике: подпись для экранного диктора и таблицы */
  ariaLabel: string;
  /** Показатели: каждому своё кольцо. Пока `undefined`, рисуется заготовка */
  data: readonly T[] | undefined;
  /** Название показателя */
  category: (row: T) => string;
  /** Сколько набрано */
  value: (row: T) => number | null | undefined;
  /** Что считается целым: полное кольцо это `max`. @default 100 */
  max?: number;
  /** Цвет кольца. По умолчанию по порядку: синий, зелёный, жёлтый, фиолетовый, красный */
  tone?: (row: T) => ChartTone;
  /** `full` полные кольца, `half` дуги-спидометр. @default "full" */
  shape?: "full" | "half";
  /** Числа: `percent` для процентов, `currency` для рублей. @default "number" */
  format?: ChartFormat;
  /** Что показать без данных. @default "Нет данных" */
  empty?: ReactNode;
}

const MOST = 5; // больше колец не различить
const OUTER = 46;
const HOLE = 20; // в середине остаётся место под число
const LONG = 6;
const THICK = 8; // толщина дуги из 100: 16 пикселей у полукруга, 13 у полного кольца

/** Кольца-показатели: сколько набрано из целого, у каждого показателя своё кольцо. Одно кольцо это прогресс, полукруг это спидометр. */
export function RadialChart<T>({ ariaLabel: label, data, category, value, max = 100, tone, shape = "full", format = "number", empty = "Нет данных", className, style, id, ref }: RadialChartProps<T>) {
  const half = shape === "half";
  const rows: { name: string; value: number; tone: ChartTone | undefined }[] = [];
  for (const row of data ?? []) {
    const amount = numberOf(value(row));
    if (amount === null) continue;
    if (amount < 0) warnOnce("RadialChart: отрицательные значения пропущены: кольцо показывает долю от целого");
    else rows.push({ name: category(row), value: amount, tone: tone?.(row) });
  }
  if (rows.length > MOST) warnOnce(`RadialChart: больше ${MOST} колец не различить, лишние не рисуются: возьмите BarChart`);
  const parts = rows.slice(0, MOST);
  const state = data === undefined ? "wait" : parts.length ? "ready" : "empty";
  const tones = tonesOf("RadialChart", parts.map((part) => part.tone));
  const fractions = parts.map((part) => (max > 0 ? Math.min(1, part.value / max) : 0));
  const active = useActive(state === "ready" ? parts.length : 0, ["ArrowLeft", "ArrowUp"], ["ArrowRight", "ArrowDown"]);
  const shown = parts.length === 1 ? 0 : active.index;

  const pitch = Math.min(THICK + 3, (OUTER - HOLE) / Math.max(1, parts.length));
  const stroke = Math.max(3, pitch - 3);
  const radiusOf = (index: number) => OUTER - pitch * index - stroke / 2;
  const sweepOf = (radius: number) => 2 * Math.PI * radius * (half ? 0.5 : 1);

  const share = (index: number) => formatShare(Math.round(fractions[index]! * 1000) / 10);
  // Целое 100 процентов: значение уже и есть доля, второй раз её не печатаем
  const same = format === "percent" && max === 100;
  const center = (amount: number) => {
    const full = formatValue(amount, format);
    const text = full.length > LONG ? formatTick(amount, format, true) : full;
    return <b className={cx(text.length > 4 && parts.length > 2 && "pui-donut-long")}>{text}</b>;
  };

  const pick = (event: { target: EventTarget }) => {
    const found = (event.target as Element).closest<HTMLElement>("[data-index]");
    return found ? Number(found.dataset.index) : null;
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
          onPointerDown: (event: PointerEvent<HTMLElement>) => active.set(pick(event)),
          onPointerLeave: (event: PointerEvent<HTMLElement>) => {
            if (event.pointerType !== "touch") active.set(null);
          },
        }
      : undefined;
  // Без данных и пока грузятся: одно серое кольцо
  const turn = half ? "rotate(180 50 50)" : "rotate(-90 50 50)";
  const ghost = OUTER - THICK / 2;
  const ghostSweep = sweepOf(ghost);

  return (
    <figure
      ref={ref}
      id={id}
      style={style}
      className={cx("pui-chart", "pui-donut", "pui-radial", half && "pui-radial-half", className)}
      aria-label={label}
      aria-busy={state === "wait" || undefined}
    >
      <div className="pui-donut-body" {...focus}>
        <div className="pui-donut-ring" data-active={(parts.length > 1 && shown !== null) || undefined} aria-hidden="true">
          <svg viewBox={half ? "0 0 100 52" : "0 0 100 100"}>
            {state !== "ready" ? (
              <circle className={state === "wait" ? "pui-donut-wait" : "pui-donut-none"} cx="50" cy="50" r={ghost} transform={turn} strokeDasharray={`${ghostSweep} ${2 * Math.PI * ghost}`} />
            ) : (
              <g transform={turn}>
                {parts.map((_, index) => {
                  const radius = radiusOf(index);
                  const sweep = sweepOf(radius);
                  const rest = 2 * Math.PI * radius;
                  return (
                    <g key={index} data-index={index} data-active={shown === index || undefined} className={cx("pui-radial-ring", `pui-chart-${tones[index]}`)} style={{ strokeWidth: stroke }}>
                      <circle className="pui-radial-track" cx="50" cy="50" r={radius} strokeDasharray={`${sweep} ${rest}`} />
                      {fractions[index]! > 0 && <circle className="pui-radial-arc" cx="50" cy="50" r={radius} strokeDasharray={`${Math.max(0.001, sweep * fractions[index]!)} ${rest}`} />}
                    </g>
                  );
                })}
              </g>
            )}
          </svg>
          <div className="pui-donut-center">
            {state === "ready" && shown !== null && (
              <>
                {center(parts[shown]!.value)}
                <span>{parts.length === 1 ? parts[0]!.name : same ? parts[shown]!.name : share(shown)}</span>
              </>
            )}
            {state === "empty" && <span className="pui-donut-empty">{empty}</span>}
            {state === "wait" && <span className="pui-hidden">Загрузка</span>}
          </div>
        </div>
        {state === "ready" && parts.length > 1 && (
          <ul className="pui-donut-legend" aria-hidden="true">
            {parts.map((part, index) => (
              <li key={index} data-index={index} data-active={shown === index || undefined}>
                <span className={cx("pui-chart-key", "pui-chart-key-bar", `pui-chart-${tones[index]}`)} />
                <span className="pui-donut-name" title={part.name}>
                  {part.name}
                </span>
                <span className="pui-donut-value">{formatValue(part.value, format)}</span>
                <span className="pui-donut-share">{same ? "" : share(index)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      {state === "ready" && <ChartTable label={label} head={same ? ["Значение"] : ["Значение", "Доля"]} rows={parts.map((part, index) => ({ head: part.name, cells: same ? [formatValue(part.value, format)] : [formatValue(part.value, format), share(index)] }))} />}
      <ChartLive text={shown !== null && active.byKey && parts.length > 1 ? `${parts[shown]!.name}: ${formatValue(parts[shown]!.value, format)}${same ? "" : `, ${share(shown)}`}` : ""} />
    </figure>
  );
}
