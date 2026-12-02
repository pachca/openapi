import { useEffect, useLayoutEffect, useRef, type CSSProperties, type PointerEvent } from "react";
import { Spinner } from "../Spinner.js";
import { runReported, useBusy } from "./busy.js";
import { cx } from "./cx.js";
import { decimals, formatGrouped } from "./numbers.js";
import { warnOnce } from "./warn.js";

/** Число с разрядами через неразрывный пробел: «4 990», «1 234,5». Нет числа: «—». */
export const formatValue = (value: number): string => formatGrouped(value);

/** «1 000 – 5 000 ₽»: общая единица в конце пишется один раз. */
export function rangeText(from: string, to: string): string {
  const tail = (text: string) => (/\d/.test(text) ? (/\D*$/.exec(text)?.[0] ?? "") : "");
  const unit = tail(from);
  const start = unit && /\S/.test(unit) && unit === tail(to) ? from.slice(0, from.length - unit.length).trimEnd() : from;
  return `${start} – ${to}`;
}

/**
 * Класс и стиль поля ползунка. Число стоит справа в строке подписи, и подпись не заходит под него;
 * без видимой подписи число справа от полосы. Место под число по самому длинному тексту, чтобы ничего не прыгало.
 */
export function sliderField(className: string | undefined, style: CSSProperties | undefined, hideLabel: boolean | undefined, texts: readonly string[]) {
  return {
    className: cx("pui-slider-field", hideLabel && "pui-slider-inline", className),
    style: { ...style, "--pui-slider-value": `${Math.max(...texts.map((t) => t.length))}ch` } as CSSProperties,
  };
}

interface SliderValueProps {
  text: string;
  busy: boolean;
  disabled: boolean | undefined;
}

/** Число ползунка. Диктор слышит его из самого поля, поэтому здесь оно только для глаз. Пока идёт сохранение, рядом крутится значок. */
export function SliderValue({ text, busy, disabled }: SliderValueProps) {
  return (
    <span className="pui-slider-value" data-disabled={disabled || undefined}>
      {busy && <Spinner size={16} className="pui-slider-spinner" />}
      <span aria-hidden="true">{text}</span>
    </span>
  );
}

/** Значение в пределах, с предупреждением автору, если пришло за ними. */
export function within(component: string, prop: string, value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) {
    warnOnce(`${component}: ${prop} не число, показано ${min}`);
    return min;
  }
  if (value < min || value > max) warnOnce(`${component}: ${prop} ${value} вне пределов ${min}…${max}, показано ближайшее`);
  return Math.min(max, Math.max(min, value));
}

/** Доля полосы от 0 до 1. */
export const ratioOf = (value: number, min: number, max: number): number => (max > min ? (value - min) / (max - min) : 0);

/** Ближайшее значение на шаге от начала. */
export function snap(value: number, min: number, max: number, step: number): number {
  const digits = Math.max(decimals(step), decimals(min));
  const snapped = Number((Math.round((value - min) / step) * step + min).toFixed(digits));
  return Math.min(max, Math.max(min, snapped));
}

/** PageUp и PageDown: десятая часть полосы, но не меньше шага. */
export function pageJump(min: number, max: number, step: number): number {
  return Math.max(step, Math.round((max - min) / 10 / step) * step);
}

/** Значение под указателем на полосе: ползунок шириной 14 px, его центр ходит от 7 px до ширины минус 7. */
export function valueAt(box: Element, clientX: number, min: number, max: number, step: number): number {
  const rect = box.getBoundingClientRect();
  const span = rect.width - 14;
  const ratio = span > 0 ? Math.min(1, Math.max(0, (clientX - rect.left - 7) / span)) : 0;
  return snap(min + ratio * (max - min), min, max, step);
}

interface TrackPressOptions<K extends string> {
  /** Ползунок недоступен */
  disabled: boolean | undefined;
  min: number;
  max: number;
  step: number;
  /** Какой ползунок поедет к значению `raw`. `dx` куда повели палец, 0 у нажатия без движения */
  pick: (raw: number, dx: number) => K;
  /** Поставить ползунок на значение */
  move: (end: K, raw: number) => void;
  /** Ползунок поехал: число над ним, фокус на его поле */
  start: (end: K) => void;
  /** Отпустили: сохранить последнее значение */
  stop: () => void;
}

export interface TrackPress {
  /** Ползунок сейчас ведут от полосы */
  active: () => boolean;
  onPointerDown: (event: PointerEvent<HTMLDivElement>) => void;
  /** `true`, если движение относится к нажатию на полосу */
  onPointerMove: (event: PointerEvent<HTMLDivElement>) => boolean;
  onPointerUp: (event: PointerEvent<HTMLDivElement>) => void;
  onPointerCancel: (event: PointerEvent<HTMLDivElement>) => void;
}

/**
 * Нажатие на полосу мимо родного поля. Мышь ставит ближний ползунок сюда и тянет дальше.
 * Палец: на iOS родной ползунок ловит касание только точно на кружке, поэтому на телефоне поля касаний не ловят и полосу ведёт компонент.
 * Касание без движения ставит ближний ползунок, движение вбок от 4 px тянет его, вертикальное браузер отдаёт прокрутке экрана.
 */
export function useTrackPress<K extends string>(options: TrackPressOptions<K>): TrackPress {
  const press = useRef<{ id: number; x: number; y: number; end: K | null } | null>(null);
  const latest = useRef(options);
  useLayoutEffect(() => {
    latest.current = options;
  });
  const at = (box: Element, x: number) => valueAt(box, x, latest.current.min, latest.current.max, latest.current.step);
  const begin = (box: Element, end: K, x: number) => {
    latest.current.move(end, at(box, x));
    latest.current.start(end);
  };
  const own = (event: PointerEvent<HTMLDivElement>) => {
    const now = press.current;
    return now && now.id === event.pointerId ? now : null;
  };

  return {
    active: () => press.current !== null,
    onPointerDown: (event) => {
      if (latest.current.disabled || event.button !== 0 || event.target instanceof HTMLInputElement) return;
      event.preventDefault();
      event.currentTarget.setPointerCapture?.(event.pointerId);
      const now = { id: event.pointerId, x: event.clientX, y: event.clientY, end: null as K | null };
      press.current = now;
      // Мышь тянет сразу. Палец ждёт первого движения: это может быть прокрутка экрана
      if (event.pointerType === "mouse") {
        now.end = latest.current.pick(at(event.currentTarget, event.clientX), 0);
        begin(event.currentTarget, now.end, event.clientX);
      }
    },
    onPointerMove: (event) => {
      const now = own(event);
      if (!now) return false;
      if (now.end) {
        latest.current.move(now.end, at(event.currentTarget, event.clientX));
        return true;
      }
      const dx = event.clientX - now.x;
      if (Math.abs(dx) < 4 || Math.abs(dx) <= Math.abs(event.clientY - now.y)) return true;
      now.end = latest.current.pick(at(event.currentTarget, now.x), dx);
      begin(event.currentTarget, now.end, event.clientX);
      return true;
    },
    onPointerUp: (event) => {
      const now = own(event);
      if (!now) return;
      press.current = null;
      // Касание без движения: ближний ползунок встаёт сюда
      if (!now.end) begin(event.currentTarget, latest.current.pick(at(event.currentTarget, event.clientX), 0), event.clientX);
      latest.current.stop();
    },
    onPointerCancel: (event) => {
      const now = own(event);
      if (!now) return;
      press.current = null;
      // Жест забрала прокрутка экрана: ничего не меняется, а если ползунок уже ехал, он остаётся, где его оставили
      if (now.end) latest.current.stop();
    },
  };
}

export interface Commit<V> {
  /** Идёт сохранение, которое вернул `onCommit` */
  busy: boolean;
  /** Отпустили ползунок: сохранить сразу */
  now: (value: V) => void;
  /** Шаг стрелкой: сохранить через 400 мс после последнего */
  later: (value: V) => void;
  /** Ушли с ползунка: отложенное сохранить сейчас */
  flush: () => void;
}

/**
 * Сохранение значения ползунка: сразу, когда его отпустили, и через паузу после стрелок.
 * Пока идёт прежнее сохранение, новое ждёт и уходит следом, последним значением. Отказ показывает уведомление.
 */
export function useCommit<V>(onCommit: ((value: V) => unknown) | undefined): Commit<V> {
  const [busy, run] = useBusy();
  const latest = useRef(onCommit);
  useLayoutEffect(() => {
    latest.current = onCommit;
  });
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const pending = useRef<{ value: V } | null>(null);
  const queued = useRef<{ value: V } | null>(null);
  const saving = useRef(false);

  const send = (value: V) => {
    const handler = latest.current;
    if (!handler) return;
    if (saving.current) {
      queued.current = { value };
      return;
    }
    saving.current = true;
    void run(() => handler(value)).then(() => {
      saving.current = false;
      const next = queued.current;
      queued.current = null;
      if (next) send(next.value);
    });
  };
  const take = () => {
    clearTimeout(timer.current);
    const waiting = pending.current;
    pending.current = null;
    return waiting;
  };

  // Ползунок убрали, пока сохранение ждало паузы: сохранить, а отказ всё равно показать
  useEffect(
    () => () => {
      const waiting = take();
      const handler = latest.current;
      if (waiting && handler) runReported(() => handler(waiting.value));
    },
    []
  );

  return {
    busy,
    now: (value) => {
      take();
      send(value);
    },
    later: (value) => {
      take();
      pending.current = { value };
      timer.current = setTimeout(() => {
        const waiting = take();
        if (waiting) send(waiting.value);
      }, 400);
    },
    flush: () => {
      const waiting = take();
      if (waiting) send(waiting.value);
    },
  };
}

interface MarksProps {
  marks: readonly number[];
  min: number;
  max: number;
  format: (value: number) => string;
}

/** Подписи под полосой: первая от своей точки вправо, последняя влево, остальные по центру. */
export function Marks({ marks, min, max, format }: MarksProps) {
  const shown = [...new Set(marks)].filter((mark) => mark >= min && mark <= max).sort((a, b) => a - b);
  const box = useRef<HTMLDivElement>(null);

  // Подписи, которым не хватило места, прячутся: первая и последняя важнее средних
  useLayoutEffect(() => {
    const place = box.current;
    if (!place) return;
    const fit = () => {
      const all = [...place.children];
      for (const one of all) one.removeAttribute("data-hidden");
      const rects = all.map((one) => one.getBoundingClientRect());
      const apart = (a: number, b: number) => rects[a]!.right + 8 <= rects[b]!.left || rects[b]!.right + 8 <= rects[a]!.left;
      const kept: number[] = [];
      rects.forEach((_, i) => {
        if (kept.length === 0 || apart(kept[kept.length - 1]!, i)) kept.push(i);
      });
      const last = all.length - 1;
      if (last > 0 && !kept.includes(last)) {
        while (kept.length > 1 && !apart(kept[kept.length - 1]!, last)) kept.pop();
        if (apart(kept[kept.length - 1]!, last)) kept.push(last);
      }
      all.forEach((one, i) => one.toggleAttribute("data-hidden", !kept.includes(i)));
    };
    fit();
    if (typeof ResizeObserver === "undefined") return;
    const watch = new ResizeObserver(fit);
    watch.observe(place);
    return () => watch.disconnect();
  });

  return (
    <div ref={box} className="pui-slider-marks" aria-hidden="true">
      {shown.map((mark, index) => (
        <span
          key={mark}
          className="pui-slider-mark"
          data-edge={shown.length > 1 ? (index === 0 ? "start" : index === shown.length - 1 ? "end" : undefined) : undefined}
          style={{ "--pui-at": ratioOf(mark, min, max) } as CSSProperties}
        >
          {format(mark)}
        </span>
      ))}
    </div>
  );
}
