import { useEffect, useLayoutEffect, useRef, useSyncExternalStore, type MouseEvent } from "react";
import { Icon } from "../Icon.js";
import { errorText } from "../errorText.js";
import { cx } from "./cx.js";
import { mountPart } from "./host.js";

interface ToastData {
  id: number;
  text: string;
  tone?: "success" | "error" | undefined;
  action?: { label: string; onClick: () => unknown } | undefined;
  leaving?: boolean;
}

const SECONDS = 5;
const MAX = 3;
const LEAVE = 500; // гаснет, потом убирается
const GAP = 10;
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
  const others = toasts.filter((t) => t.text !== data.text || t.leaving); // повтор того же текста не копится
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

function Toast({ toast }: { toast: ToastData }) {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const held = useRef({ pointer: false, focus: false });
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
    >
      {toast.tone && <Icon name={toast.tone === "error" ? "circle-alert" : "circle-check"} size={20} />}
      <div className="pui-toast-text">
        <p>{toast.text}</p>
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
