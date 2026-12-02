import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import type { Base } from "./internal/base.js";
import { runReported } from "./internal/busy.js";
import { FieldFrame, useField, type FieldBase } from "./internal/field.js";
import { useOwnRef } from "./internal/refs.js";
import { formatValue, Marks, pageJump, ratioOf, sliderField, SliderValue, snap, useCommit, useTrackPress, within } from "./internal/sliderTrack.js";

export interface SliderProps extends FieldBase, Base<HTMLInputElement> {
  /** Число */
  value: number;
  /** Новое число при каждом шаге, пока тянут ползунок или жмут стрелки */
  onChange: (value: number) => unknown;
  /** Отпустили ползунок или закончили стрелками: сохранить. Может вернуть промис */
  onCommit?: (value: number) => unknown;
  /** Наименьшее. @default 0 */
  min?: number;
  /** Наибольшее. @default 100 */
  max?: number;
  /** Шаг. @default 1 */
  step?: number;
  /** Как показать число, например с единицей: 50%. По умолчанию с разрядами: 12 500 */
  format?: (value: number) => string;
  /** Подписи под полосой в этих точках */
  marks?: readonly number[];
  /** Имя поля, его передаёт `form.field` */
  name?: string;
}

/** Ползунок для числа в пределах: громкость, процент, порог. Стрелки двигают на шаг, PageUp и PageDown на десятую часть. На телефоне полосу тянут пальцем в любом месте, касание ставит ползунок туда. */
export function Slider({ value, onChange, onCommit, min = 0, max = 100, step = 1, format = formatValue, marks, name, className, style, id, ref, ...field }: SliderProps) {
  const ids = useField(field, id);
  const [input, attach] = useOwnRef(ref);
  const commit = useCommit(onCommit);
  const [dragging, setDragging] = useState(false);
  const by = useRef<"pointer" | "key" | null>(null);
  const shown = within("Slider", "value", value, min, max);
  const ratio = ratioOf(shown, min, max);
  const text = format(shown);
  // Последнее число, которое поставил палец: родное change после такого перетаскивания не приходит
  const current = useRef(shown);
  useLayoutEffect(() => {
    current.current = shown;
  });
  const press = useTrackPress<"value">({
    disabled: field.disabled,
    min,
    max,
    step,
    pick: () => "value",
    move: (_, raw) => {
      if (raw === current.current) return;
      current.current = raw;
      runReported(() => onChange(raw));
    },
    start: () => {
      by.current = "pointer";
      setDragging(true);
      input.current?.focus({ preventScroll: true });
    },
    stop: () => {
      setDragging(false);
      commit.now(current.current);
    },
  });

  // Родное change приходит, когда ползунок отпустили, и после каждой клавиши
  const latest = useRef({ commit, by });
  useLayoutEffect(() => {
    latest.current = { commit, by };
  });
  useEffect(() => {
    const element = input.current;
    if (!element) return;
    const changed = () => {
      const next = Number(element.value);
      if (latest.current.by.current === "pointer") {
        setDragging(false);
        latest.current.commit.now(next);
      } else latest.current.commit.later(next);
    };
    element.addEventListener("change", changed);
    return () => element.removeEventListener("change", changed);
  }, [input]);

  useEffect(() => {
    if (!dragging) return;
    const stop = () => setDragging(false);
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
    return () => {
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
    };
  }, [dragging]);

  return (
    <FieldFrame {...field} ids={ids} {...sliderField(className, style, field.hideLabel, [format(min), format(max)])}>
      <div className="pui-slider" style={{ "--pui-fill": `${ratio * 100}%`, "--pui-ratio": ratio } as CSSProperties}>
        <div className="pui-slider-track">
          <div
            className="pui-slider-box"
            onPointerDown={press.onPointerDown}
            onPointerMove={press.onPointerMove}
            onPointerUp={press.onPointerUp}
            onPointerCancel={press.onPointerCancel}
          >
            <input
              {...ids.control}
              aria-required={undefined}
              ref={attach}
              type="range"
              className="pui-slider-input"
              name={name}
              min={min}
              max={max}
              step={step}
              value={shown}
              disabled={field.disabled}
              aria-valuetext={text}
              aria-busy={commit.busy || undefined}
              onChange={(event) => {
                const next = Number(event.currentTarget.value);
                if (next !== value) runReported(() => onChange(next));
              }}
              onPointerDown={(event) => {
                by.current = "pointer";
                if (event.button === 0) setDragging(true);
              }}
              onKeyDown={(event) => {
                by.current = "key";
                if (event.key !== "PageUp" && event.key !== "PageDown") return;
                event.preventDefault();
                const next = snap(shown + pageJump(min, max, step) * (event.key === "PageUp" ? 1 : -1), min, max, step);
                if (next === shown) return;
                runReported(() => onChange(next));
                commit.later(next);
              }}
              onBlur={() => {
                setDragging(false);
                commit.flush();
              }}
            />
            {dragging && (
              <span className="pui-slider-bubble" aria-hidden="true">
                {text}
              </span>
            )}
          </div>
          {marks && marks.length > 0 && <Marks marks={marks} min={min} max={max} format={format} />}
        </div>
        <SliderValue text={text} busy={commit.busy} disabled={field.disabled} />
      </div>
    </FieldFrame>
  );
}
