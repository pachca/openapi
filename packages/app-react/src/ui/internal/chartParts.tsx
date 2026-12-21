// Части графиков: легенда, оси, подсказка, таблица для диктора, заготовка, выбор столбца мышью и клавишами.
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { cx } from "./cx.js";
import { formatTick, placeOf, thinLabels, type ChartFormat, type ChartScale, type ChartTone, type LabelAlign } from "./chart.js";
import { hostCorner } from "./hostControls.js";

/** Ширина элемента в пикселях. До первого замера и без `ResizeObserver` это `fallback`. */
export function useWidth(ref: RefObject<HTMLElement | null>, fallback: number): number {
  const [width, setWidth] = useState(fallback);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      if (el.clientWidth > 0) setWidth(el.clientWidth);
    };
    update();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref]);
  return width;
}

/** Ключ цвета ряда: квадрат для столбцов и частей, черта для линий. */
export function ChartKey({ tone, kind, dashed }: { tone: ChartTone; kind: "bar" | "line"; dashed?: boolean }) {
  return <span className={cx("pui-chart-key", `pui-chart-key-${kind}`, dashed && "pui-chart-key-dashed", `pui-chart-${tone}`)} />;
}

export interface LegendItem {
  label: string;
  tone: ChartTone;
  /** Ряд пунктиром: черта в легенде тоже пунктирная */
  dashed?: boolean;
}

/** Легенда над графиком: только когда рядов два и больше. Для диктора её заменяет таблица. */
export function ChartLegend({ items, kind }: { items: readonly LegendItem[]; kind: "bar" | "line" }) {
  if (items.length < 2) return null;
  return (
    <ul className="pui-chart-legend" aria-hidden="true">
      {items.map((item, index) => (
        <li key={index}>
          <ChartKey tone={item.tone} kind={kind} dashed={item.dashed} />
          <span>{item.label}</span>
        </li>
      ))}
    </ul>
  );
}

export interface TableRow {
  head: string;
  cells: readonly string[];
}

/** Таблица значений для экранного диктора: на экране её нет. */
export function ChartTable({ label, head, rows }: { label: string; head: readonly string[]; rows: readonly TableRow[] }) {
  return (
    <div className="pui-hidden">
      <table>
      <caption>{label}</caption>
      <thead>
        <tr>
          <td />
          {head.map((title, index) => (
            <th key={index} scope="col">
              {title}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, index) => (
          <tr key={index}>
            <th scope="row">{row.head}</th>
            {row.cells.map((cell, at) => (
              <td key={at}>{cell}</td>
            ))}
          </tr>
        ))}
      </tbody>
      </table>
    </div>
  );
}

/** Горизонтальные линии сетки на делениях, ноль чуть темнее. */
export function ChartGridlines({ scale }: { scale: ChartScale }) {
  return (
    <div className="pui-chart-lines" aria-hidden="true">
      {scale.ticks.map((tick) => (
        <span
          key={tick}
          className={cx("pui-chart-gridline", tick === 0 && !scale.hidden && "pui-chart-zero")}
          style={{ bottom: `${placeOf(scale, tick) * 100}%` }}
        />
      ))}
    </div>
  );
}

/** Подписи делений слева. Невидимые копии задают ширину колонки, видимые стоят на своих делениях. */
export function ChartYAxis({ scale, format }: { scale: ChartScale; format: ChartFormat }) {
  const texts = scale.hidden ? [] : scale.ticks.map((tick) => formatTick(tick, format, scale.compact));
  return (
    <div className="pui-chart-y" aria-hidden="true">
      {texts.map((text, index) => (
        <span key={`size${index}`} className="pui-chart-ysize">
          {text}
        </span>
      ))}
      {texts.map((text, index) => (
        <span key={index} className="pui-chart-ytick" style={{ bottom: `${placeOf(scale, scale.ticks[index]!) * 100}%` }}>
          {text}
        </span>
      ))}
    </div>
  );
}

/**
 * Подписи под осью X: каждая под своей точкой, лишние прореживаются по ширине.
 * `centers` от 0 до 1 по ширине ряда подписей.
 */
export function ChartXAxis({ texts, centers, width }: { texts: readonly string[]; centers: readonly number[]; width: number }) {
  const shown = thinLabels(texts, centers.map((center) => center * width), width);
  return (
    <div className="pui-chart-x" aria-hidden="true">
      {[...shown].map(([index, align]: [number, LabelAlign]) => (
        <span
          key={index}
          className="pui-chart-xtick"
          data-align={align}
          style={align === "start" ? { left: 0 } : align === "end" ? { right: 0 } : { left: `${centers[index]! * 100}%` }}
        >
          {texts[index]}
        </span>
      ))}
    </div>
  );
}

/** Заготовка, пока данные грузятся: сетка и пять серых столбцов. */
export function ChartWaitColumns() {
  return (
    <div className="pui-chart-wait" aria-hidden="true">
      {[45, 70, 55, 85, 60].map((height) => (
        <span key={height}>
          <span className="pui-chart-wait-bar" style={{ height: `${height}%` }} />
        </span>
      ))}
    </div>
  );
}

export interface TipRow {
  tone?: ChartTone | undefined;
  value: string;
  label: string;
}

/** Где показать подсказку: точка в окне, над которой она встаёт, и низ, под который уходит, если сверху тесно. */
export interface TipAnchor {
  x: number;
  top: number;
  bottom: number;
}

const TIP_GAP = 8;
const TIP_EDGE = 5;

/** Подсказка с значениями столбца или точки: своя, поверх всего, мышь сквозь неё проходит. */
export function ChartTip({ title, rows, kind, locate }: { title: string; rows: readonly TipRow[]; kind: "bar" | "line"; locate: () => TipAnchor | null }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const tip = ref.current;
    const at = locate();
    if (!tip || !at) return;
    const { offsetWidth: width, offsetHeight: height } = tip;
    const left = Math.max(TIP_EDGE, Math.min(at.x - width / 2, window.innerWidth - TIP_EDGE - width));
    // Над столбцом подсказка встаёт, только если не заходит под кнопку Пачки в углу
    const corner = hostCorner();
    const edge = corner && left + width > corner.left ? corner.bottom : TIP_EDGE;
    const above = at.top - TIP_GAP - height >= edge;
    const top = above ? at.top - TIP_GAP - height : Math.min(at.bottom + TIP_GAP, window.innerHeight - TIP_EDGE - height);
    tip.style.left = `${left}px`;
    tip.style.top = `${Math.max(edge, top)}px`;
    tip.style.visibility = "";
  });
  return createPortal(
    <div ref={ref} className="pui-chart-tip" aria-hidden="true" style={{ visibility: "hidden" }}>
      <div className="pui-chart-tip-title">{title}</div>
      {rows.map((row, index) => (
        <div key={index} className={cx("pui-chart-tip-row", !row.tone && "pui-chart-tip-total")}>
          {row.tone ? <ChartKey tone={row.tone} kind={kind} /> : <span />}
          <span className="pui-chart-tip-value">{row.value}</span>
          <span className="pui-chart-tip-label">{row.label}</span>
        </div>
      ))}
    </div>,
    document.body
  );
}

export interface Active {
  /** Какой столбец, точка или часть выбраны, `null` когда никакие */
  index: number | null;
  /** Выбрано с клавиатуры: тогда значение читает диктор */
  byKey: boolean;
  set: (index: number | null, byKey?: boolean) => void;
  onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
}

/**
 * Выбор столбца, точки или части: стрелками, Home и End, Enter нажимает, Escape, прокрутка и смена размера окна снимают.
 * `back` и `forward` это стрелки назад и вперёд.
 */
export function useActive(count: number, back: readonly string[], forward: readonly string[], onEnter?: (index: number) => void): Active {
  const [state, setState] = useState<{ index: number | null; byKey: boolean }>({ index: null, byKey: false });
  const index = state.index !== null && state.index < count ? state.index : null;
  const set = (next: number | null, byKey = false) =>
    setState((old) => (old.index === next && old.byKey === byKey ? old : { index: next, byKey }));
  const shown = index !== null;
  useEffect(() => {
    if (!shown) return;
    const off = () => setState({ index: null, byKey: false });
    const onKey = (event: globalThis.KeyboardEvent) => event.key === "Escape" && off();
    window.addEventListener("scroll", off, true);
    window.addEventListener("resize", off);
    document.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("scroll", off, true);
      window.removeEventListener("resize", off);
      document.removeEventListener("keydown", onKey);
    };
  }, [shown]);

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (!count) return;
    let next: number | null | undefined;
    if (forward.includes(event.key)) next = index === null ? 0 : Math.min(count - 1, index + 1);
    else if (back.includes(event.key)) next = index === null ? count - 1 : Math.max(0, index - 1);
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = count - 1;
    else if (event.key === "Enter" && index !== null && onEnter) {
      event.preventDefault();
      onEnter(index);
      return;
    } else if (event.key === "Escape" && index !== null) next = null;
    if (next === undefined) return;
    event.preventDefault();
    set(next, next !== null);
  };
  return { index, byKey: state.byKey, set, onKeyDown };
}

/** Строка для диктора о выбранном: «Март 2026: Заявки 12, Сумма 4 990 ₽». */
export const readout = (title: string, rows: readonly TipRow[]): string => `${title}: ${rows.map((row) => `${row.label} ${row.value}`).join(", ")}`;

/** Скрытая строка, которую диктор читает при выборе с клавиатуры. */
export function ChartLive({ text }: { text: string }) {
  return (
    <div className="pui-hidden" aria-live="polite">
      {text}
    </div>
  );
}

/** Пусто: сетка и надпись по центру. */
export function ChartEmpty({ children }: { children: ReactNode }) {
  return <div className="pui-chart-empty">{children}</div>;
}
