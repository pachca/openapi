import { useEffect, useLayoutEffect, useRef, useSyncExternalStore, type MouseEvent, type PointerEvent } from "react";
import { Icon } from "../Icon.js";
import { errorText } from "../errorText.js";
import type { IconName } from "../icons.js";
import type { ToastOptions } from "../toast.js";
import { cx } from "./cx.js";
import { mountPart } from "./host.js";

interface ToastData {
  id: number;
  text: string;
  description?: string | undefined;
  tone?: ToastOptions["tone"] | undefined;
  action?: { label: string; onClick: () => unknown } | undefined;
  leaving?: boolean;
}

// Значки как в уведомлениях веба (ToastManager.tsx): CircleCheck, CircleAlert, Info, CircleQuestionMark, 20 px цветом текста
const ICON = { success: "circle-check", error: "circle-alert", info: "info", help: "circle-question-mark" } as const satisfies Record<NonNullable<ToastOptions["tone"]>, IconName>;

const SECONDS = 5;
const MAX = 3;
const LEAVE = 500; // гаснет, потом убирается
const GAP = 10;
const SWIPE = 40; // смахнуть пальцем вправо или вниз дальше 40 px, как уведомления веба (base-ui Toast)
let toasts: ToastData[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const set = (next: ToastData[]) => {
  toasts = next;
  for (const listener of listeners) listener();
};
const subscribe = (onChange: () => void) => {
  listeners.add(onChange);
  return () => listeners.delete(onChange);
};
const close = (id: number) => {
  if (!toasts.some((t) => t.id === id && !t.leaving)) return;
  set(toasts.map((t) => (t.id === id ? { ...t, leaving: true } : t)));
  setTimeout(() => set(toasts.filter((t) => t.id !== id)), LEAVE);
};

export function showToast(data: Omit<ToastData, "id" | "leaving">): void {
  mountPart("toasts", Toasts);
  const others = toasts.filter((t) => t.text !== data.text || t.description !== data.description || t.leaving); // повтор того же текста не копится
  set([...others, { ...data, id: nextId++ }]);
  const shown = toasts.filter((t) => !t.leaving);
  for (const old of shown.slice(0, -MAX)) close(old.id);
}

/** Отказ действия: автору в консоль целиком, сотруднику уведомление понятным текстом. */
export function reportError(error: unknown): void {
  console.error(error);
  showToast({ text: errorText(error), tone: "error" });
}

function Toasts() {
  const list = useSyncExternalStore(subscribe, () => toasts);
  const region = useRef<HTMLDivElement>(null);
  // Новое внизу, прежние поднимаются на его высоту. Уходящие места не занимают
  useLayoutEffect(() => {
    let offset = 0;
    for (const el of [...(region.current?.children ?? [])].reverse() as HTMLElement[]) {
      el.style.setProperty("--pui-toast-offset", `${offset}px`);
      if (!el.dataset.leaving) offset += el.offsetHeight + GAP;
    }
  }, [list]);
  return (
    <div ref={region} className="pui-toasts" role="region" aria-label="Уведомления" aria-live="polite" aria-relevant="additions">
      {list.map((t) => (
        <Toast key={t.id} toast={t} />
      ))}
    </div>
  );
}

/** Нажатие мышью оставляет фокус там, где он был: в поле или в окне под уведомлением. */
const keepFocus = (event: MouseEvent) => event.preventDefault();

interface Swipe {
  pointer: number;
  x: number;
  y: number;
  /** Ось выбирает первое движение пальца: вбок уведомление едет за ним, вниз остаётся на месте */
  axis?: "x" | "y";
  dx: number;
  dy: number;
}

function Toast({ toast }: { toast: ToastData }) {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const held = useRef({ pointer: false, focus: false });
  const swipe = useRef<Swipe | null>(null);
  const start = () => {
    clearTimeout(timer.current);
    if (held.current.pointer || held.current.focus) return;
    timer.current = setTimeout(() => close(toast.id), SECONDS * 1000);
  };
  useEffect(() => {
    start();
    return () => clearTimeout(timer.current);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const hold = (what: "pointer" | "focus", on: boolean) => {
    held.current[what] = on;
    start();
  };
  // Пальцем уведомление смахивают вправо или вниз, как в вебе: вправо оно уезжает за край, вниз гаснет,
  // короче 40 px возвращается на место. Мышь не смахивает: у неё есть крестик, а текст можно выделить
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "mouse" || event.button !== 0 || toast.leaving) return;
    if ((event.target as Element).closest("button, a")) return;
    swipe.current = { pointer: event.pointerId, x: event.clientX, y: event.clientY, dx: 0, dy: 0 };
    event.currentTarget.dataset.swiping = "";
    hold("pointer", true);
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const now = swipe.current;
    if (!now || now.pointer !== event.pointerId) return;
    const dx = event.clientX - now.x;
    const dy = event.clientY - now.y;
    if (!now.axis && Math.hypot(dx, dy) >= 1) now.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
    now.dx = now.axis === "x" ? dx : 0;
    now.dy = now.axis === "y" ? dy : 0;
    // Влево не смахивается: уведомление поддаётся, но всё слабее, как в вебе
    const shift = now.dx >= 0 ? now.dx : -Math.sqrt(-now.dx);
    event.currentTarget.style.setProperty("--pui-toast-swipe", `${shift}px`);
  };
  const onPointerEnd = (event: PointerEvent<HTMLDivElement>) => {
    const now = swipe.current;
    if (!now || now.pointer !== event.pointerId) return;
    swipe.current = null;
    const el = event.currentTarget;
    delete el.dataset.swiping;
    const away = event.type === "pointerup" ? (now.dx > SWIPE ? "right" : now.dy > SWIPE ? "down" : undefined) : undefined;
    if (away) {
      el.dataset.swipe = away;
      close(toast.id);
    } else el.style.removeProperty("--pui-toast-swipe");
    hold("pointer", false);
  };
  return (
    <div
      className={cx("pui-toast", toast.tone && `pui-toast-${toast.tone}`)}
      role={toast.tone === "error" ? "alert" : "status"}
      data-leaving={toast.leaving || undefined}
      // Палец держит уведомление, только пока лежит на нём: касание уходит сразу, как его подняли
      onPointerEnter={() => hold("pointer", true)}
      onPointerLeave={() => hold("pointer", false)}
      onFocus={() => hold("focus", true)}
      onBlur={() => hold("focus", false)}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
    >
      {toast.tone && <Icon name={ICON[toast.tone]} size={20} />}
      <div className="pui-toast-text">
        <p>{toast.text}</p>
        {toast.description && <p className="pui-toast-description">{toast.description}</p>}
        {toast.action && (
          <button
            type="button"
            className="pui-link"
            onMouseDown={keepFocus}
            onClick={() => {
              const { onClick } = toast.action!;
              if (toast.leaving) return;
              close(toast.id);
              Promise.resolve()
                .then(onClick)
                .catch(reportError);
            }}
          >
            {toast.action.label}
          </button>
        )}
      </div>
      <button type="button" className="pui-icon-button" aria-label="Закрыть" onMouseDown={keepFocus} onClick={() => close(toast.id)}>
        <Icon name="x" size={12} />
      </button>
    </div>
  );
}
