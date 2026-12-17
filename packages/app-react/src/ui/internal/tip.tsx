import { createContext, useContext, useEffect, useId, useLayoutEffect, useRef, useState, type FocusEvent, type PointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { hostCorner } from "./hostControls.js";

// Своя подсказка вместо base-ui Tooltip: он весит 27 КБ gzip, а подсказка есть у каждой IconButton
const OPEN = 300; // задержка первой
const NEXT = 200; // столько после закрытия следующая открывается сразу
const LEAVE = 150; // исчезает
const GAP = 8; // от элемента
const EDGE = 5; // от края окна
const ARROW = 10; // половина стрелки
const PADDING = 8;

interface Shown {
  anchor: Element;
  instant: boolean;
  leaving: boolean;
}

let hideCurrent: ((instant: boolean) => void) | undefined;
let dropLeaving: (() => void) | undefined;
let hiddenAt = -NEXT;
let byKeyboard = false; // фокус перешёл с клавиатуры, а не вернулся после закрытия меню или окна
let listening = false;

/** Начать следить, откуда приходит фокус: с клавиатуры или от указателя. */
export function listen() {
  if (listening) return;
  listening = true;
  document.addEventListener("keydown", (e) => void (byKeyboard = e.key === "Tab" || e.key.startsWith("Arrow")), true);
  document.addEventListener("pointerdown", () => void (byKeyboard = false), true);
}

/** Фокус пришёл с клавиатуры, а не от нажатия и не вернулся после закрытия окна. Работает после `listen()`. */
export const focusByKeyboard = (): boolean => byKeyboard;

/** Внутри `Tooltip` кнопка из значка свою подсказку не показывает. */
export const TipContext = createContext(false);

interface TipHandlers {
  onPointerOver: (event: PointerEvent<HTMLElement>) => void;
  onPointerOut: (event: PointerEvent<HTMLElement>) => void;
  onPointerDown: () => void;
  onFocus: (event: FocusEvent<HTMLElement>) => void;
  onBlur: () => void;
}

/** Подсказка к элементу: обработчики для него и сама подсказка. `describe` связывает её с элементом для диктора. */
export function useTip(content: ReactNode, describe: boolean): [TipHandlers, ReactNode] {
  const id = useId();
  const [shown, setShown] = useState<Shown | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const over = useRef(false);

  const hide = (instant: boolean) => {
    clearTimeout(timer.current);
    if (hideCurrent !== hideRef.current) return setShown(null);
    hideCurrent = undefined;
    hiddenAt = Date.now();
    if (instant) return setShown(null);
    setShown((s) => s && { ...s, leaving: true });
    timer.current = setTimeout(() => setShown(null), LEAVE);
    dropLeaving = () => {
      clearTimeout(timer.current);
      setShown(null);
    };
  };
  const hideRef = useRef(hide);
  const show = (anchor: Element) => {
    clearTimeout(timer.current);
    if (!anchor.isConnected || anchor.getAttribute("aria-expanded") === "true") return;
    const instant = hideCurrent !== undefined || Date.now() - hiddenAt < NEXT;
    if (hideCurrent !== hideRef.current) hideCurrent?.(true);
    hideCurrent = hideRef.current;
    dropLeaving?.();
    dropLeaving = undefined;
    setShown({ anchor, instant, leaving: false });
  };

  useEffect(() => {
    listen();
    return () => {
      clearTimeout(timer.current);
      if (hideCurrent === hideRef.current) hideCurrent = undefined;
    };
  }, []);

  const open = shown !== null && !shown.leaving;
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && hideRef.current(false);
    const onMove = () => hideRef.current(true);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onMove, true);
    window.addEventListener("resize", onMove);
    return () => {
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onMove, true);
      window.removeEventListener("resize", onMove);
    };
  }, [open]);

  const anchor = shown?.anchor;
  useEffect(() => {
    if (!open || !describe || !anchor) return;
    const before = anchor.getAttribute("aria-describedby");
    anchor.setAttribute("aria-describedby", before ? `${before} ${id}` : id);
    return () => (before ? anchor.setAttribute("aria-describedby", before) : anchor.removeAttribute("aria-describedby"));
  }, [open, describe, anchor, id]);

  const handlers: TipHandlers = {
    onPointerOver: (event) => {
      const place = event.currentTarget;
      // Меню и окна в порталах внутри элемента в DOM лежат не в нём
      if (event.pointerType === "touch" || over.current || !place.contains(event.target as Node)) return;
      over.current = true;
      clearTimeout(timer.current);
      const now = hideCurrent !== undefined || Date.now() - hiddenAt < NEXT;
      if (now) show(anchorOf(place));
      else timer.current = setTimeout(() => show(anchorOf(place)), OPEN);
    },
    onPointerOut: (event) => {
      if (!over.current || event.currentTarget.contains(event.relatedTarget as Node | null)) return;
      over.current = false;
      if (shown?.leaving) return;
      hide(false);
    },
    onPointerDown: () => hide(true),
    onFocus: (event) => {
      if (byKeyboard && event.currentTarget.contains(event.target)) show(anchorOf(event.currentTarget));
    },
    onBlur: () => hide(false),
  };

  if (!shown || content === null || content === undefined || content === "") return [handlers, null];
  return [handlers, createPortal(<Tip key={id} id={id} shown={shown} decorative={!describe} content={content} />, document.body)];
}

/** Обёртка `Tooltip` сама места не занимает: целиться надо в элемент внутри неё. */
function anchorOf(place: Element): Element {
  return place.hasAttribute("data-pui-tooltip") ? (place.firstElementChild ?? place) : place;
}

function Tip({ id, shown, decorative, content }: { id: string; shown: Shown; decorative: boolean; content: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const tip = ref.current!;
    // После переноса строк ширина по самой длинной из них, а не по пределу
    const text = tip.firstElementChild as HTMLElement;
    tip.style.width = "";
    if (text.getClientRects().length > 1) tip.style.width = `${text.offsetWidth + PADDING * 2 + 1}px`;
    const at = shown.anchor.getBoundingClientRect();
    const { offsetWidth: width, offsetHeight: height } = tip;
    const middle = at.left + at.width / 2;
    const left = Math.max(EDGE, Math.min(middle - width / 2, window.innerWidth - EDGE - width));
    // Над элементом подсказка встаёт, только если не заходит под кнопку Пачки в углу: иначе под ним
    const corner = hostCorner();
    const top = corner && left + width > corner.left ? corner.bottom : EDGE;
    const fitsAbove = at.top - GAP - height >= top;
    const above = fitsAbove || (top === EDGE && at.top > window.innerHeight - at.bottom);
    const arrow = Math.max(ARROW + 4, Math.min(middle - left, width - ARROW - 4));
    tip.dataset.side = above ? "top" : "bottom";
    tip.style.left = `${left}px`;
    tip.style.top = `${above ? at.top - GAP - height : at.bottom + GAP}px`;
    tip.style.setProperty("--pui-tip-arrow", `${arrow}px`);
  }, [shown.anchor, content]);
  return (
    <div
      ref={ref}
      id={id}
      className="pui-tip"
      role="tooltip"
      aria-hidden={decorative || undefined}
      data-instant={shown.instant || undefined}
      data-leaving={shown.leaving || undefined}
    >
      <span>{content}</span>
      <svg className="pui-tip-arrow" width="20" height="10" viewBox="0 0 20 10" aria-hidden="true">
        <path d="M9.66437 2.60207L4.80758 6.97318C4.07308 7.63423 3.11989 8 2.13172 8H0V9H20V8H18.5349C17.5468 8 16.5936 7.63423 15.8591 6.97318L11.0023 2.60207C10.622 2.2598 10.0447 2.25979 9.66437 2.60207Z" />
        <path d="M10.3333 3.34539L5.47654 7.71648C4.55842 8.54279 3.36693 9 2.13172 9H0V8H2.13172C3.11989 8 4.07308 7.63423 4.80758 6.97318L9.66437 2.60207C10.0447 2.25979 10.622 2.2598 11.0023 2.60207L15.8591 6.97318C16.5936 7.63423 17.5468 8 18.5349 8H20V9H18.5349C17.2998 9 16.1083 8.54278 15.1901 7.71648L10.3333 3.34539Z" />
      </svg>
    </div>
  );
}
