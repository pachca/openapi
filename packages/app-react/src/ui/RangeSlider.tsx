import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import type { Base } from "./internal/base.js";
import { FieldFrame, useField, type FieldBase } from "./internal/field.js";
import { formatValue, Marks, pageJump, rangeText, ratioOf, sliderField, SliderValue, snap, useCommit, valueAt, within } from "./internal/sliderTrack.js";
import { warnOnce } from "./internal/warn.js";

export interface NumberRange {
  /** Начало */
  from: number;
  /** Конец */
  to: number;
}

export interface RangeSliderProps extends FieldBase, Base<HTMLDivElement> {
  /** Отрезок */
  value: NumberRange;
  /** Новый отрезок при каждом шаге */
  onChange: (value: NumberRange) => void;
  /** Отпустили ползунок: сохранить или искать. Может вернуть промис */
  onCommit?: (value: NumberRange) => unknown;
  /** Наименьшее. @default 0 */
  min?: number;
  /** Наибольшее. @default 100 */
  max?: number;
  /** Шаг. @default 1 */
  step?: number;
  /** Наименьшая длина отрезка. @default 0 */
  minGap?: number;
  /** Как показать число */
  format?: (value: number) => string;
  /** Подписи под полосой в этих точках */
  marks?: readonly number[];
}

type End = "from" | "to";

/** Два ползунка на одной полосе: цена от и до, диапазон дат в днях, часы работы. */
export function RangeSlider({
  value,
  onChange,
  onCommit,
  min = 0,
  max = 100,
  step = 1,
  minGap = 0,
  format = formatValue,
  marks,
  className,
  style,
  id,
  ref,
  ...field
}: RangeSliderProps) {
  const ids = useField(field);
  const commit = useCommit(onCommit);
  const box = useRef<HTMLDivElement>(null);
  const inputs = { from: useRef<HTMLInputElement>(null), to: useRef<HTMLInputElement>(null) };
  const [dragging, setDragging] = useState<End | null>(null);
  const [hovered, setHovered] = useState<End | null>(null);
  const by = useRef<"pointer" | "key" | null>(null);
  const pulling = useRef<End | null>(null); // тянут от голой полосы: ползунок ведём сами

  let from = within("RangeSlider", "value.from", value.from, min, max);
  let to = within("RangeSlider", "value.to", value.to, min, max);
  if (from > to) {
    warnOnce("RangeSlider: value.from больше value.to, показаны наоборот");
    [from, to] = [to, from];
  }
  const range = { from, to };
  const latest = useRef({ range, commit, by, onChange });
  useLayoutEffect(() => {
    latest.current = { range, commit, by, onChange };
  });

  /** Подвинуть один конец, не дав отрезку стать короче minGap. */
  const move = (end: End, raw: number) => {
    const now = latest.current.range;
    const next =
      end === "from" ? { from: Math.max(min, Math.min(raw, now.to - minGap)), to: now.to } : { from: now.from, to: Math.min(max, Math.max(raw, now.from + minGap)) };
    if (next.from === now.from && next.to === now.to) return;
    latest.current.range = next;
    latest.current.onChange(next);
  };

  useEffect(() => {
    const changed = () => {
      const { by: way, commit: save, range: now } = latest.current;
      if (way.current === "pointer") {
        setDragging(null);
        save.now(now);
      } else save.later(now);
    };
    const all = [inputs.from.current, inputs.to.current];
    for (const element of all) element?.addEventListener("change", changed);
    return () => all.forEach((element) => element?.removeEventListener("change", changed));
  }, [inputs.from, inputs.to]);

  useEffect(() => {
    if (!dragging) return;
    const stop = () => {
      if (!pulling.current) setDragging(null);
    };
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
    return () => {
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
    };
  }, [dragging]);

  // Ползунки в одной точке: сверху тот, который можно сдвинуть, а под указателем тот, к чьей стороне он ближе
  const atEdge = from === to && (to === max ? "from" : to === min ? "to" : null);
  const front = atEdge || hovered || "to";

  const key = (end: End) => (event: KeyboardEvent<HTMLInputElement>) => {
    by.current = "key";
    if (event.key !== "PageUp" && event.key !== "PageDown") return;
    event.preventDefault();
    const at = range[end];
    move(end, snap(at + pageJump(min, max, step) * (event.key === "PageUp" ? 1 : -1), min, max, step));
    commit.later(latest.current.range);
  };

  const thumb = (end: End) => (
    <input
      {...ids.control}
      aria-required={undefined}
      ref={inputs[end]}
      id={end === "from" ? ids.id : `${ids.id}-to`}
      type="range"
      className="pui-slider-input"
      min={min}
      max={max}
      step={step}
      value={range[end]}
      disabled={field.disabled}
      aria-label={`${field.label}, ${end === "from" ? "от" : "до"}`}
      aria-valuetext={format(range[end])}
      aria-busy={commit.busy || undefined}
      data-front={front === end || undefined}
      onChange={(event) => move(end, Number(event.currentTarget.value))}
      onKeyDown={key(end)}
      onBlur={() => commit.flush()}
    />
  );

  const rFrom = ratioOf(from, min, max);
  const rTo = ratioOf(to, min, max);
  const bubbleAt = dragging === "from" ? rFrom : rTo;
  return (
    <FieldFrame {...field} ids={ids} group {...sliderField(className, style, field.hideLabel, [rangeText(format(max), format(max)), rangeText(format(min), format(max))])}>
      <div
        ref={ref}
        id={id}
        className="pui-slider pui-slider-range"
        role="group"
        aria-labelledby={ids.labelId}
        style={{ "--pui-from": `${rFrom * 100}%`, "--pui-to": `${rTo * 100}%`, "--pui-fill": `${bubbleAt * 100}%`, "--pui-ratio": bubbleAt } as CSSProperties}
      >
        <div className="pui-slider-track">
          <div
            ref={box}
            className="pui-slider-box"
            data-disabled={field.disabled || undefined}
            onPointerDown={(event) => {
              if (field.disabled || event.button !== 0) return;
              by.current = "pointer";
              const target = event.target as Element;
              const end = target === inputs.from.current ? "from" : target === inputs.to.current ? "to" : null;
              if (end) return setDragging(end);
              // Нажали на полосу мимо ползунков: ближний переезжает сюда и тянется дальше
              event.preventDefault();
              const raw = valueAt(event.currentTarget, event.clientX, min, max, step);
              const now = latest.current.range;
              const near: End = Math.abs(raw - now.from) < Math.abs(raw - now.to) || (raw < now.from && now.from === now.to) ? "from" : "to";
              move(near, raw);
              pulling.current = near;
              setDragging(near);
              event.currentTarget.setPointerCapture?.(event.pointerId);
              inputs[near].current?.focus({ preventScroll: true });
            }}
            onPointerMove={(event) => {
              if (pulling.current) return move(pulling.current, valueAt(event.currentTarget, event.clientX, min, max, step));
              if (event.pointerType !== "mouse" || dragging) return;
              const rect = event.currentTarget.getBoundingClientRect();
              const span = rect.width - 14;
              const xFrom = rect.left + 7 + rFrom * span;
              const xTo = rect.left + 7 + rTo * span;
              const next: End | null = xTo - xFrom < 14 ? (event.clientX < (xFrom + xTo) / 2 ? "from" : "to") : null;
              if (next !== hovered) setHovered(next);
            }}
            onPointerLeave={() => hovered && setHovered(null)}
            onPointerUp={() => {
              if (!pulling.current) return;
              pulling.current = null;
              setDragging(null);
              commit.now(latest.current.range);
            }}
            onPointerCancel={() => {
              if (!pulling.current) return;
              pulling.current = null;
              setDragging(null);
              commit.now(latest.current.range);
            }}
          >
            <div className="pui-slider-rail" />
            {thumb("from")}
            {thumb("to")}
            {dragging && (
              <span className="pui-slider-bubble" aria-hidden="true">
                {format(range[dragging])}
              </span>
            )}
          </div>
          {marks && marks.length > 0 && <Marks marks={marks} min={min} max={max} format={format} />}
        </div>
        <SliderValue text={rangeText(format(from), format(to))} busy={commit.busy} disabled={field.disabled} />
      </div>
    </FieldFrame>
  );
}
