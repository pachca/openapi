import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from "react";
import type { Base } from "./internal/base.js";
import { isPromise } from "./internal/busy.js";
import { cx } from "./internal/cx.js";
import { plural } from "./internal/plural.js";
import { useOwnRef } from "./internal/refs.js";
import { reportError } from "./internal/toasts.js";
import { ShapeOutline, WbItem } from "./internal/wbItems.js";
import {
  WB_NOTE,
  WB_SHAPES,
  WB_STAMP,
  WB_TONES,
  WB_TONE_LABELS,
  applyWhiteboardChanges,
  arrangeByVotes,
  boundsOf,
  byOrder,
  carried,
  cloned,
  inside,
  intersects,
  inverse,
  lineEnds,
  newId,
  pathOf,
  reflected,
  round,
  shifted,
  simplify,
  unionOf,
  whiteboardVotes,
  type Rect,
  type WhiteboardChange,
  type WhiteboardItem,
  type WhiteboardPerson,
  type WhiteboardShape,
  type WhiteboardTone,
} from "./internal/wbModel.js";
import { AvatarGroup } from "./AvatarGroup.js";
import { Button } from "./Button.js";
import { Dialog } from "./Dialog.js";
import { Icon } from "./Icon.js";
import { IconButton } from "./IconButton.js";
import type { IconName } from "./icons.js";
import { WhiteboardPreview } from "./WhiteboardPreview.js";

export interface WhiteboardTemplate {
  /** Название: «Мозговой штурм», «Ретроспектива» */
  name: string;
  /** Одна строка о том, для чего шаблон */
  description?: string;
  /** Элементы шаблона. Ключи и место любые: доска кладёт копии с новыми ключами в середину экрана */
  items: readonly WhiteboardItem[];
}

export interface WhiteboardProps extends Base<HTMLDivElement> {
  /** Название доски для программ чтения с экрана */
  label: string;
  /** Элементы доски. `undefined`: ещё загружаются */
  items: readonly WhiteboardItem[] | undefined;
  /**
   * Действие сотрудника одним списком: перенос группы, новый стикер, удаление. Доска показывает его сразу и ждёт, пока
   * оно появится в `items`. Может вернуть промис: отказ покажет уведомление и вернёт всё как было. Без обработчика доску только смотрят
   */
  onChange?: (changes: WhiteboardChange[]) => unknown;
  /** Кто работает с доской: подпись на новых стикерах и штампах, пока приложение не вернуло автора */
  me?: WhiteboardPerson;
  /** Только смотреть: двигать и приближать можно, менять нельзя */
  readOnly?: boolean;
  /** Эмодзи штампов. Штамп на стикере считается голосом. @default 👍 ❤️ 🔥 ⭐ 🎉 🤔 ❓ ✅ */
  stamps?: readonly string[];
  /** Готовые раскладки: кнопка «Шаблоны» в панели инструментов и на пустой доске */
  templates?: readonly WhiteboardTemplate[];
  /** Участники доски: лица в углу рядом с масштабом. На узком экране их не видно */
  people?: readonly WhiteboardPerson[];
}

type Tool = "select" | "hand" | "note" | "text" | "shape" | "line" | "draw" | "section" | "stamp";
interface View {
  x: number;
  y: number;
  k: number;
}
interface Pending {
  id: number;
  changes: WhiteboardChange[];
  /** Номер списка `items`, при котором приложение ответило. Следующий список снимает показ поверх */
  settledAt: number | null;
}
type Gesture =
  | { kind: "pan"; x: number; y: number; view: View; moved: boolean; tap: boolean }
  | { kind: "pinch"; distance: number; cx: number; cy: number; view: View }
  | { kind: "move"; x: number; y: number; start: [number, number]; hit: string; moved: boolean; origin: Map<string, WhiteboardItem> | null }
  | { kind: "marquee"; start: [number, number]; keep: ReadonlySet<string>; moved: boolean }
  | { kind: "resize"; id: string; side: string; start: [number, number]; origin: Rect; type: WhiteboardItem["type"] }
  | { kind: "end"; id: string; which: "from" | "to" }
  | { kind: "create"; type: "shape" | "section" | "line"; id: string; x: number; y: number; start: [number, number]; from: string; moved: boolean }
  | { kind: "place"; x: number; y: number }
  | { kind: "draw"; points: [number, number][] }
  | { kind: "erase"; ids: Set<string> };

const TOOLS: readonly { tool: Tool; icon: IconName; label: string; code: string }[] = [
  { tool: "select", icon: "mouse-pointer-2", label: "Выбор", code: "KeyV" },
  { tool: "hand", icon: "hand", label: "Рука", code: "KeyH" },
  { tool: "note", icon: "sticky-note", label: "Стикер", code: "KeyN" },
  { tool: "text", icon: "type", label: "Надпись", code: "KeyT" },
  { tool: "shape", icon: "shapes", label: "Фигура", code: "KeyR" },
  { tool: "line", icon: "move-up-right", label: "Стрелка", code: "KeyL" },
  { tool: "draw", icon: "pencil", label: "Рисование", code: "KeyP" },
  { tool: "section", icon: "frame", label: "Область", code: "KeyF" },
  { tool: "stamp", icon: "stamp", label: "Штамп", code: "KeyE" },
];
const STAMPS = ["👍", "❤️", "🔥", "⭐", "🎉", "🤔", "❓", "✅"] as const;
const ZOOMS = [0.1, 0.25, 0.5, 0.75, 1, 1.5, 2, 4];
const MIN_ZOOM = 0.1;
const MAX_ZOOM = 4;
const NONE: ReadonlySet<string> = new Set();
const EMPTY: readonly WhiteboardItem[] = [];
/** Место панели инструментов внизу: содержимое встаёт выше неё */
const DOCK = 64;
const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));
const hasText = (item: WhiteboardItem): boolean => item.type === "note" || item.type === "text" || item.type === "shape" || item.type === "section" || item.type === "line";
const bindable = (item: WhiteboardItem | undefined): boolean => !!item && (item.type === "note" || item.type === "shape" || item.type === "text");
const ARROWS = { none: { icon: "minus", label: "Без наконечников" }, end: { icon: "arrow-right", label: "Стрелка" }, both: { icon: "move-horizontal", label: "Стрелка в обе стороны" } } as const;

/**
 * Доска без краёв: стикеры, надписи, фигуры, стрелки, рисунки от руки, области и штампы. Двигается и приближается мышью,
 * тачпадом и пальцами. Каждое действие уходит в `onChange` одним списком изменений, когда сотрудник отпустил элемент.
 * Одна на экране занимает его целиком, без полей.
 */
export function Whiteboard({ label, items, onChange, me, readOnly: locked, stamps = STAMPS, templates, people, className, style, id, ref }: WhiteboardProps) {
  const [root, attach] = useOwnRef<HTMLDivElement>(ref);
  const readOnly = !!locked || !onChange;
  const base = items ?? EMPTY;
  const [view, setViewState] = useState<View>({ x: 0, y: 0, k: 1 });
  const [tool, setTool] = useState<Tool>("select");
  const [selection, setSelection] = useState<ReadonlySet<string>>(NONE);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<WhiteboardChange[] | null>(null);
  const [pending, setPending] = useState<Pending[]>([]);
  const [marquee, setMarquee] = useState<Rect | null>(null);
  const [stroke, setStroke] = useState<[number, number][] | null>(null);
  const [erasing, setErasing] = useState<ReadonlySet<string>>(NONE);
  const [panning, setPanning] = useState(false);
  const [palette, setPalette] = useState(false);
  const [picking, setPicking] = useState(false);
  const [choice, setChoice] = useState({ note: "yellow" as WhiteboardTone, shape: "rect" as WhiteboardShape, draw: "pen" as "pen" | "marker" | "eraser", ink: "gray" as WhiteboardTone, stamp: stamps[0] ?? "👍", arrow: "end" as "none" | "end" });
  const [, bump] = useReducer((n: number) => n + 1, 0);

  const settled = useMemo(() => (pending.length ? applyWhiteboardChanges(base, pending.flatMap((entry) => entry.changes)) : (base as WhiteboardItem[])), [base, pending]);
  const shown = useMemo(() => (draft ? applyWhiteboardChanges(settled, draft) : settled), [settled, draft]);
  const byId = useMemo(() => new Map(shown.map((item) => [item.id, item])), [shown]);
  const ordered = useMemo(() => [...shown].sort(byOrder), [shown]);
  const ends = useMemo(() => new Map(shown.filter((item) => item.type === "line").map((item) => [item.id, lineEnds(item, byId)])), [shown, byId]);
  const tally = useMemo(() => whiteboardVotes(shown), [shown]);
  const votes = useMemo(() => new Map(tally.map((row) => [row.id, row.votes])), [tally]);
  const summaries = useMemo(() => {
    const map = new Map<string, string>();
    for (const section of shown) {
      if (section.type !== "section") continue;
      const area = boundsOf(section);
      let notes = 0;
      let total = 0;
      for (const row of tally) {
        const item = byId.get(row.id);
        if (!item || item.type !== "note") continue;
        const rect = boundsOf(item);
        if (!inside(area, rect.x + rect.w / 2, rect.y + rect.h / 2)) continue;
        notes += 1;
        total += row.votes;
      }
      if (notes === 0) continue;
      map.set(section.id, `${plural(notes, "стикер", "стикера", "стикеров")}${total ? ` · ${plural(total, "голос", "голоса", "голосов")}` : ""}`);
    }
    return map;
  }, [shown, tally, byId]);
  const selected = useMemo(() => shown.filter((item) => selection.has(item.id)), [shown, selection]);

  // Вид: сдвиг и масштаб. Обработчики жестов читают его из ссылки, чтобы не ждать отрисовки
  const viewRef = useRef(view);
  const setView = useCallback((next: View) => {
    viewRef.current = next;
    setViewState(next);
  }, []);
  const toWorld = (clientX: number, clientY: number): [number, number] => {
    const rect = root.current!.getBoundingClientRect();
    const { x, y, k } = viewRef.current;
    return [(clientX - rect.left - x) / k, (clientY - rect.top - y) / k];
  };
  const center = (): [number, number] => {
    const element = root.current!;
    const { x, y, k } = viewRef.current;
    return [(element.clientWidth / 2 - x) / k, ((element.clientHeight - DOCK) / 2 - y) / k];
  };
  const zoomAt = (k: number, sx: number, sy: number) => {
    const current = viewRef.current;
    const next = clamp(k, MIN_ZOOM, MAX_ZOOM);
    setView({ k: next, x: sx - ((sx - current.x) / current.k) * next, y: sy - ((sy - current.y) / current.k) * next });
  };
  const zoomStep = (direction: 1 | -1) => {
    const element = root.current!;
    const { k } = viewRef.current;
    const next = direction > 0 ? (ZOOMS.find((zoom) => zoom > k + 0.001) ?? MAX_ZOOM) : ([...ZOOMS].reverse().find((zoom) => zoom < k - 0.001) ?? MIN_ZOOM);
    zoomAt(next, element.clientWidth / 2, element.clientHeight / 2);
  };
  const fitTo = useCallback(
    (rect: Rect | undefined, max = 1): boolean => {
      const element = root.current;
      if (!element || !element.clientWidth || !element.clientHeight) return false;
      const [width, height] = [element.clientWidth, Math.max(120, element.clientHeight - DOCK)];
      if (!rect) {
        setView({ x: width / 2, y: height / 2, k: 1 });
        return true;
      }
      // Заголовок области стоит над ней, поэтому сверху запас больше
      const pad = Math.min(56, width * 0.08);
      const k = clamp(Math.min((width - pad * 2) / Math.max(rect.w, 1), (height - pad * 2 - 16) / Math.max(rect.h, 1)), MIN_ZOOM, max);
      setView({ k, x: width / 2 - (rect.x + rect.w / 2) * k, y: height / 2 + 8 - (rect.y + rect.h / 2) * k });
      return true;
    },
    [root, setView]
  );
  const fitted = useRef(false);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  useLayoutEffect(() => {
    if (!fitted.current && items !== undefined) fitted.current = fitTo(unionOf(items));
  });
  useEffect(() => {
    const element = root.current;
    if (!element || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      if (!fitted.current && itemsRef.current !== undefined) fitted.current = fitTo(unionOf(itemsRef.current));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [root, fitTo]);

  // Колесо двигает доску, с Ctrl или ⌘ и щипком тачпада приближает. Слушатель свой: React вешает колесо без права отменить прокрутку
  useEffect(() => {
    const element = root.current;
    if (!element) return;
    const onWheel = (event: WheelEvent) => {
      if ((event.target as Element).closest?.(".pui-wb-ui")) return;
      event.preventDefault();
      const rect = element.getBoundingClientRect();
      const current = viewRef.current;
      if (event.ctrlKey || event.metaKey) {
        const next = clamp(current.k * Math.exp(-event.deltaY * (event.deltaMode === 1 ? 0.05 : 0.01)), MIN_ZOOM, MAX_ZOOM);
        const [sx, sy] = [event.clientX - rect.left, event.clientY - rect.top];
        setView({ k: next, x: sx - ((sx - current.x) / current.k) * next, y: sy - ((sy - current.y) / current.k) * next });
        return;
      }
      const unit = event.deltaMode === 1 ? 16 : 1;
      const [dx, dy] = event.shiftKey && !event.deltaX ? [event.deltaY, 0] : [event.deltaX, event.deltaY];
      setView({ ...current, x: current.x - dx * unit, y: current.y - dy * unit });
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
  }, [root, setView]);

  // Показ поверх: действие видно сразу, а снимается, когда оно пришло в `items` или приложение ответило и прислало новый список
  const version = useRef(0);
  const sequence = useRef(0);
  useEffect(() => {
    version.current += 1;
    const map = new Map(base.map((item) => [item.id, item]));
    setPending((list) => {
      const next = list.filter((entry) => !(entry.changes.every((change) => reflected(change, map)) || (entry.settledAt !== null && entry.settledAt < version.current)));
      return next.length === list.length ? list : next;
    });
  }, [base]);
  const send = (changes: WhiteboardChange[]) => {
    const entry: Pending = { id: ++sequence.current, changes, settledAt: null };
    setPending((list) => [...list, entry]);
    const drop = () => setPending((list) => list.filter((other) => other.id !== entry.id));
    const settle = () => {
      setPending((list) => list.map((other) => (other.id === entry.id ? { ...other, settledAt: version.current } : other)));
      // Приложение ответило, а список так и не прислало: дольше показывать своё поверх чужих правок нельзя
      setTimeout(drop, 4000);
    };
    const refuse = (error: unknown) => {
      reportError(error);
      drop();
    };
    try {
      const result = onChange?.(changes);
      if (isPromise(result)) Promise.resolve(result).then(settle, refuse);
      else settle();
    } catch (error) {
      refuse(error);
    }
  };
  const undoStack = useRef<WhiteboardChange[][]>([]);
  const redoStack = useRef<WhiteboardChange[][]>([]);
  const settledById = useMemo(() => new Map(settled.map((item) => [item.id, item])), [settled]);
  const commit = (changes: WhiteboardChange[]) => {
    if (changes.length === 0 || readOnly) return;
    undoStack.current.push(inverse(changes, settledById));
    if (undoStack.current.length > 100) undoStack.current.shift();
    redoStack.current = [];
    bump();
    send(changes);
  };
  const travel = (from: WhiteboardChange[][], to: WhiteboardChange[][]) => {
    const changes = from.pop();
    if (!changes || readOnly) return;
    to.push(inverse(changes, settledById));
    setSelection(NONE);
    bump();
    send(changes);
  };
  const undo = () => travel(undoStack.current, redoStack.current);
  const redo = () => travel(redoStack.current, undoStack.current);

  const topZ = () => shown.reduce((max, item) => Math.max(max, item.z ?? 0), 0) + 1;
  const focus = () => root.current?.focus({ preventScroll: true });
  const pick = (next: Tool) => {
    setTool(next);
    setPalette(false);
    if (next !== "select") setSelection(NONE);
    focus();
  };

  /** Положить стикер, надпись или штамп серединой в точку. */
  const place = (kind: "note" | "text" | "stamp", x: number, y: number, tone = choice.note) => {
    const id = newId();
    if (kind === "stamp") {
      commit([{ type: "add", item: { id, type: "stamp", x: round(x - WB_STAMP / 2), y: round(y - WB_STAMP / 2), z: topZ(), emoji: choice.stamp, author: me } }]);
      return;
    }
    const item: WhiteboardItem =
      kind === "note"
        ? { id, type: "note", x: round(x - WB_NOTE / 2), y: round(y - WB_NOTE / 2), w: WB_NOTE, h: WB_NOTE, z: topZ(), text: "", tone, author: me }
        : { id, type: "text", x: round(x), y: round(y - 12), w: 240, z: topZ(), text: "", size: "m", author: me };
    commit([{ type: "add", item }]);
    setSelection(new Set([id]));
    setEditing(id);
    setTool("select");
  };

  const finishEdit = (id: string, value: string, next: boolean) => {
    const item = settledById.get(id);
    setEditing((current) => (current === id ? null : current));
    if (!item) return;
    const text = value.trim();
    if (item.type === "text" && text === "") {
      commit([{ type: "remove", id }]);
      setSelection(NONE);
    } else if (text !== (item.text ?? "")) commit([{ type: "set", id, patch: { text } }]);
    if (next && item.type === "note") {
      // Ctrl+Enter: следующий стикер того же цвета справа, чтобы писать идеи подряд
      const rect = boundsOf(item);
      place("note", rect.x + rect.w + 16 + WB_NOTE / 2, rect.y + WB_NOTE / 2, item.tone ?? "yellow");
    } else focus();
  };
  const finishRef = useRef(finishEdit);
  finishRef.current = finishEdit;
  const onEdit = useCallback((id: string, text: string, next: boolean) => finishRef.current(id, text, next), []);

  /** Линии, привязанные к удаляемым элементам, остаются на месте: привязка снимается, конец запоминает, где стоял. */
  const removal = (ids: ReadonlySet<string>): WhiteboardChange[] => {
    const changes: WhiteboardChange[] = [];
    for (const item of shown) {
      if (ids.has(item.id) || item.type !== "line") continue;
      const at = ends.get(item.id);
      if (!at) continue;
      const patch: Partial<WhiteboardItem> = {};
      if (item.from && ids.has(item.from)) Object.assign(patch, { from: "", x: at.x1, y: at.y1 });
      if (item.to && ids.has(item.to)) Object.assign(patch, { to: "", x2: at.x2, y2: at.y2 });
      if (Object.keys(patch).length) changes.push({ type: "set", id: item.id, patch });
    }
    for (const id of ids) changes.push({ type: "remove", id });
    return changes;
  };
  const removeSelected = () => {
    if (selected.length === 0) return;
    // Штампы уходят вместе со стикером, а содержимое области остаётся на доске
    const holders = new Set(selected.filter((item) => item.type !== "section").map((item) => item.id));
    const ids = carried(holders, shown);
    for (const item of selected) ids.add(item.id);
    commit(removal(ids));
    setSelection(NONE);
  };
  const clip = useRef<WhiteboardItem[]>([]);
  const copyable = (): WhiteboardItem[] => {
    const ids = carried(selection, shown);
    return shown.filter((item) => ids.has(item.id) && (item.type !== "stamp" || selection.has(item.id)));
  };
  const paste = (source: readonly WhiteboardItem[], dx: number, dy: number) => {
    if (source.length === 0) return;
    const copies = cloned(source, dx, dy, topZ(), me);
    commit(copies.map((item) => ({ type: "add" as const, item })));
    setSelection(new Set(copies.map((item) => item.id)));
    return copies;
  };
  const duplicate = () => paste(copyable(), 24, 24);
  const patchSelected = (patch: Partial<WhiteboardItem>, only: (item: WhiteboardItem) => boolean = () => true) => commit(selected.filter(only).map((item) => ({ type: "set" as const, id: item.id, patch })));
  const restack = (front: boolean) => {
    const others = shown.filter((item) => !selection.has(item.id));
    const edge = others.reduce((value, item) => (front ? Math.max(value, item.z ?? 0) : Math.min(value, item.z ?? 0)), 0);
    const sorted = [...selected].sort(byOrder);
    commit(sorted.map((item, i) => ({ type: "set" as const, id: item.id, patch: { z: front ? edge + 1 + i : edge - sorted.length + i } })));
  };
  const insertTemplate = (template: WhiteboardTemplate) => {
    setPicking(false);
    const box = unionOf(template.items, new Map(template.items.map((item) => [item.id, item])));
    if (!box) return;
    // На пустую доску шаблон встаёт посередине, на занятую справа от всего, что на ней лежит: поверх чужих стикеров его не кладут
    const busy = unionOf(shown, byId);
    const [cx, cy] = center();
    const [dx, dy] = busy ? [busy.x + busy.w + 160 - box.x, busy.y - box.y] : [cx - (box.x + box.w / 2), cy - (box.y + box.h / 2)];
    const copies = paste(template.items, round(dx), round(dy));
    if (copies) fitTo(unionOf(copies, new Map(copies.map((item) => [item.id, item]))));
    setTool("select");
    focus();
  };

  // Жесты
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<Gesture | null>(null);
  const space = useRef(false);
  const cancel = () => {
    gesture.current = null;
    setDraft(null);
    setMarquee(null);
    setStroke(null);
    setErasing(NONE);
    setPanning(false);
  };
  /** Элемент под указателем, кроме `skip`: к нему привязывается конец линии. */
  const under = (clientX: number, clientY: number, skip: string): string => {
    if (typeof document.elementsFromPoint !== "function") return "";
    for (const element of document.elementsFromPoint(clientX, clientY)) {
      const id = element.closest<HTMLElement>("[data-wb-id]")?.dataset.wbId;
      if (id && id !== skip && bindable(byId.get(id))) return id;
    }
    return "";
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    const target = event.target as Element;
    if (target.closest(".pui-wb-ui, .pui-wb-editor")) return;
    focus();
    event.currentTarget.removeAttribute("data-ring");
    if (event.pointerType === "touch") {
      pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (pointers.current.size === 2) {
        cancel();
        const [a, b] = [...pointers.current.values()] as [{ x: number; y: number }, { x: number; y: number }];
        gesture.current = { kind: "pinch", distance: Math.hypot(a.x - b.x, a.y - b.y) || 1, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, view: viewRef.current };
        return;
      }
      if (pointers.current.size > 2) return;
    }
    if (event.button !== 0 && event.button !== 1) return;
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Указатель уже отпущен: жест просто не начнётся
    }
    const [wx, wy] = toWorld(event.clientX, event.clientY);
    const point = { x: event.clientX, y: event.clientY };
    const pan = (tap = false) => {
      gesture.current = { kind: "pan", ...point, view: viewRef.current, moved: false, tap };
      setPanning(true);
    };
    if (event.button === 1 || tool === "hand" || space.current || readOnly) return pan();
    const hit = target.closest<HTMLElement>("[data-wb-id]")?.dataset.wbId ?? "";
    if (tool === "select") {
      const end = target.closest<HTMLElement>("[data-wb-end]");
      if (end) {
        gesture.current = { kind: "end", id: end.dataset.wbLine!, which: end.dataset.wbEnd as "from" | "to" };
        return;
      }
      const handle = target.closest<HTMLElement>("[data-wb-handle]");
      const item = byId.get(hit);
      if (handle && item) {
        gesture.current = { kind: "resize", id: hit, side: handle.dataset.wbHandle!, start: [wx, wy], origin: boundsOf(item), type: item.type };
        return;
      }
      if (item) {
        if (event.shiftKey || event.metaKey || event.ctrlKey) {
          const next = new Set(selection);
          if (next.has(hit)) next.delete(hit);
          else next.add(hit);
          setSelection(next);
          return;
        }
        if (!selection.has(hit)) setSelection(new Set([hit]));
        setPalette(false);
        gesture.current = { kind: "move", ...point, start: [wx, wy], hit, moved: false, origin: null };
        return;
      }
      if (event.pointerType === "touch") return pan(true);
      gesture.current = { kind: "marquee", start: [wx, wy], keep: event.shiftKey ? selection : NONE, moved: false };
      return;
    }
    if (tool === "note" || tool === "text" || tool === "stamp") gesture.current = { kind: "place", ...point };
    else if (tool === "draw") {
      if (choice.draw === "eraser") gesture.current = { kind: "erase", ids: new Set() };
      else {
        gesture.current = { kind: "draw", points: [[round(wx), round(wy)]] };
        setStroke([[round(wx), round(wy)]]);
      }
    } else gesture.current = { kind: "create", type: tool, id: newId(), ...point, start: [wx, wy], from: tool === "line" && bindable(byId.get(hit)) ? hit : "", moved: false };
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const current = gesture.current;
    if (event.pointerType === "touch" && pointers.current.has(event.pointerId)) pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (!current) return;
    if (current.kind === "pinch") {
      if (pointers.current.size < 2) return;
      const [a, b] = [...pointers.current.values()] as [{ x: number; y: number }, { x: number; y: number }];
      const rect = root.current!.getBoundingClientRect();
      const k = clamp((current.view.k * Math.hypot(a.x - b.x, a.y - b.y)) / current.distance, MIN_ZOOM, MAX_ZOOM);
      // Точка доски, что была между пальцами, остаётся между ними
      const [wx, wy] = [(current.cx - rect.left - current.view.x) / current.view.k, (current.cy - rect.top - current.view.y) / current.view.k];
      setView({ k, x: (a.x + b.x) / 2 - rect.left - wx * k, y: (a.y + b.y) / 2 - rect.top - wy * k });
      return;
    }
    const [wx, wy] = toWorld(event.clientX, event.clientY);
    switch (current.kind) {
      case "pan": {
        const [dx, dy] = [event.clientX - current.x, event.clientY - current.y];
        if (!current.moved && Math.hypot(dx, dy) < 4) return;
        current.moved = true;
        setView({ ...current.view, x: current.view.x + dx, y: current.view.y + dy });
        return;
      }
      case "move": {
        if (!current.moved && Math.hypot(event.clientX - current.x, event.clientY - current.y) < 4) return;
        current.moved = true;
        // Что едет вместе, решается в начале переноса: штампы со стикером, содержимое с областью
        current.origin ??= new Map([...carried(selection.has(current.hit) ? selection : new Set([current.hit]), settled)].map((key) => [key, settledById.get(key)!] as const).filter(([, item]) => item));
        const [dx, dy] = [wx - current.start[0], wy - current.start[1]];
        setDraft([...current.origin].map(([key, item]) => ({ type: "set", id: key, patch: shifted(item, dx, dy) })));
        return;
      }
      case "marquee": {
        const rect = { x: Math.min(current.start[0], wx), y: Math.min(current.start[1], wy), w: Math.abs(wx - current.start[0]), h: Math.abs(wy - current.start[1]) };
        if (!current.moved && Math.hypot(rect.w, rect.h) * viewRef.current.k < 4) return;
        current.moved = true;
        setMarquee(rect);
        const next = new Set(current.keep);
        for (const item of shown) {
          const box = boundsOf(item, byId);
          // Область берётся только целиком: иначе её цепляла бы любая рамка внутри неё
          const whole = box.x >= rect.x && box.y >= rect.y && box.x + box.w <= rect.x + rect.w && box.y + box.h <= rect.y + rect.h;
          if (item.type === "section" ? whole : intersects(rect, box)) next.add(item.id);
        }
        setSelection(next);
        return;
      }
      case "resize": {
        const [dx, dy] = [wx - current.start[0], wy - current.start[1]];
        const [minW, minH] = current.type === "section" ? [160, 120] : [80, 60];
        let { x, y, w, h } = current.origin;
        if (current.side.includes("e")) w = Math.max(minW, current.origin.w + dx);
        if (current.side.includes("w")) {
          w = Math.max(minW, current.origin.w - dx);
          x = current.origin.x + current.origin.w - w;
        }
        if (current.side.includes("s")) h = Math.max(minH, current.origin.h + dy);
        if (current.side.includes("n")) {
          h = Math.max(minH, current.origin.h - dy);
          y = current.origin.y + current.origin.h - h;
        }
        setDraft([{ type: "set", id: current.id, patch: current.type === "text" ? { x: round(x), w: round(w) } : { x: round(x), y: round(y), w: round(w), h: round(h) } }]);
        return;
      }
      case "end": {
        const bound = under(event.clientX, event.clientY, current.id);
        setDraft([{ type: "set", id: current.id, patch: current.which === "from" ? { x: round(wx), y: round(wy), from: bound } : { x2: round(wx), y2: round(wy), to: bound } }]);
        return;
      }
      case "create": {
        if (!current.moved && Math.hypot(event.clientX - current.x, event.clientY - current.y) < 6) return;
        current.moved = true;
        const [sx, sy] = current.start;
        const z = topZ();
        const item: WhiteboardItem =
          current.type === "line"
            ? { id: current.id, type: "line", x: round(sx), y: round(sy), x2: round(wx), y2: round(wy), z, from: current.from, to: under(event.clientX, event.clientY, current.from), arrow: choice.arrow, author: me }
            : { id: current.id, type: current.type, x: round(Math.min(sx, wx)), y: round(Math.min(sy, wy)), w: round(Math.abs(wx - sx)), h: round(Math.abs(wy - sy)), z, text: "", ...(current.type === "shape" ? { shape: choice.shape } : {}), author: me };
        setDraft([{ type: "add", item }]);
        return;
      }
      case "draw": {
        const last = current.points[current.points.length - 1]!;
        if (Math.hypot(wx - last[0], wy - last[1]) * viewRef.current.k < 2) return;
        current.points.push([round(wx), round(wy)]);
        setStroke([...current.points]);
        return;
      }
      case "erase": {
        if (typeof document.elementsFromPoint !== "function") return;
        let found = false;
        for (const element of document.elementsFromPoint(event.clientX, event.clientY)) {
          const key = element.closest<HTMLElement>("[data-wb-id]")?.dataset.wbId;
          if (key && !current.ids.has(key) && byId.get(key)?.type === "draw") {
            current.ids.add(key);
            found = true;
          }
        }
        if (found) setErasing(new Set(current.ids));
        return;
      }
      default:
    }
  };

  const onPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    pointers.current.delete(event.pointerId);
    const current = gesture.current;
    if (!current) return;
    if (current.kind === "pinch") {
      if (pointers.current.size < 2) gesture.current = null;
      return;
    }
    gesture.current = null;
    const [wx, wy] = toWorld(event.clientX, event.clientY);
    switch (current.kind) {
      case "pan":
        setPanning(false);
        if (current.tap && !current.moved) setSelection(NONE);
        return;
      case "move":
        if (!current.moved) {
          if (selection.size > 1) setSelection(new Set([current.hit]));
        } else if (draft) commit(draft);
        setDraft(null);
        return;
      case "marquee":
        setMarquee(null);
        if (!current.moved) setSelection(current.keep);
        return;
      case "resize":
      case "end":
        if (draft) commit(draft);
        setDraft(null);
        return;
      case "place":
        if (Math.hypot(event.clientX - current.x, event.clientY - current.y) < 10) place(tool as "note" | "text" | "stamp", wx, wy);
        return;
      case "create": {
        setDraft(null);
        let item = draft?.[0]?.type === "add" ? draft[0].item : undefined;
        if (!current.moved || !item) {
          if (current.type === "line") return;
          const [w, h] = current.type === "section" ? [520, 360] : [160, 120];
          item = { id: current.id, type: current.type, x: round(wx - w / 2), y: round(wy - h / 2), w, h, z: topZ(), text: "", ...(current.type === "shape" ? { shape: choice.shape } : {}), author: me };
        } else if (item.type !== "line") {
          const [minW, minH] = item.type === "section" ? [160, 120] : [40, 40];
          item = { ...item, w: Math.max(minW, item.w ?? 0), h: Math.max(minH, item.h ?? 0) };
        }
        commit([{ type: "add", item }]);
        setSelection(new Set([item.id]));
        setTool("select");
        if (item.type === "section") setEditing(item.id);
        return;
      }
      case "draw": {
        setStroke(null);
        const { k } = viewRef.current;
        let tolerance = 0.75 / k;
        let points = simplify(current.points, tolerance);
        // Длинный росчерк не должен занимать в базе больше нескольких килобайт
        while (points.length > 400) points = simplify(current.points, (tolerance *= 1.6));
        const [minX, minY] = [Math.min(...points.map((p) => p[0])), Math.min(...points.map((p) => p[1]))];
        const [maxX, maxY] = [Math.max(...points.map((p) => p[0])), Math.max(...points.map((p) => p[1]))];
        const item: WhiteboardItem = { id: newId(), type: "draw", x: minX, y: minY, w: round(maxX - minX), h: round(maxY - minY), z: topZ(), points: points.map(([x, y]) => `${round(x - minX)},${round(y - minY)}`).join(" "), tone: choice.ink, width: choice.draw === "marker" ? 14 : 3, author: me };
        commit([{ type: "add", item }]);
        return;
      }
      case "erase":
        setErasing(NONE);
        commit([...current.ids].map((key) => ({ type: "remove" as const, id: key })));
        return;
      default:
    }
  };

  const onDoubleClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    // Доска держит указатель у себя, пока идёт жест, и двойной клик приходит ей самой: что под ним, узнаём по точке
    const target = document.elementFromPoint?.(event.clientX, event.clientY) ?? (event.target as Element);
    if (readOnly || tool !== "select" || target.closest(".pui-wb-ui, .pui-wb-editor")) return;
    const hit = target.closest<HTMLElement>("[data-wb-id]")?.dataset.wbId;
    const item = hit ? byId.get(hit) : undefined;
    if (item) {
      if (hasText(item)) {
        setSelection(new Set([item.id]));
        setEditing(item.id);
      }
      return;
    }
    place("note", ...toWorld(event.clientX, event.clientY));
  };

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return;
    const { code } = event;
    const stop = () => event.preventDefault();
    if (code === "Space") {
      space.current = true;
      return stop();
    }
    if (event.metaKey || event.ctrlKey) {
      if (code === "Digit0") zoomAt(1, root.current!.clientWidth / 2, root.current!.clientHeight / 2);
      else if (code === "Equal") zoomStep(1);
      else if (code === "Minus") zoomStep(-1);
      else if (code === "KeyA") setSelection(new Set(shown.map((item) => item.id)));
      else if (code === "KeyC") clip.current = copyable();
      else if (readOnly) return;
      else if (code === "KeyZ") (event.shiftKey ? redo : undo)();
      else if (code === "KeyY") redo();
      else if (code === "KeyD") duplicate();
      else if (code === "KeyX") {
        clip.current = copyable();
        removeSelected();
      } else if (code === "KeyV") {
        const box = unionOf(clip.current);
        const [cx, cy] = center();
        if (box) paste(clip.current, round(cx - (box.x + box.w / 2)), round(cy - (box.y + box.h / 2)));
      } else return;
      return stop();
    }
    if (event.altKey) return;
    if (event.shiftKey && code === "Digit1") {
      fitTo(unionOf(shown, byId));
      return stop();
    }
    if (code === "Escape") {
      if (tool !== "select") setTool("select");
      else setSelection(NONE);
      setPalette(false);
      return;
    }
    if (readOnly) return;
    const arrow = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[code];
    if (arrow) {
      if (selected.length === 0) return;
      const step = event.shiftKey ? 10 : 1;
      commit([...carried(selection, shown)].map((key) => ({ type: "set" as const, id: key, patch: shifted(byId.get(key)!, arrow[0]! * step, arrow[1]! * step) })));
      return stop();
    }
    if (code === "Delete" || code === "Backspace") {
      removeSelected();
      return stop();
    }
    if (code === "Enter") {
      if (tool === "note" || tool === "text" || tool === "stamp") place(tool, ...center());
      else if (selected.length === 1 && hasText(selected[0]!)) setEditing(selected[0]!.id);
      else return;
      return stop();
    }
    if (code === "BracketRight" || code === "BracketLeft") {
      if (selected.length) restack(code === "BracketRight");
      return;
    }
    if (code === "KeyO") {
      setChoice((current) => ({ ...current, shape: "ellipse" }));
      return pick("shape");
    }
    const next = TOOLS.find((entry) => entry.code === code || (code === "KeyS" && entry.tool === "note"));
    if (next) pick(next.tool);
  };
  const onKeyUp = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.code === "Space") space.current = false;
    // Обводка у всей доски нужна только тому, кто дошёл до неё клавишей Tab: после клика и ввода текста она лишняя
    if (event.code === "Tab" && event.target === event.currentTarget) event.currentTarget.setAttribute("data-ring", "");
  };

  // Сетка точек: при отдалении шаг удваивается, чтобы точки не слились в серый фон
  let grid = 24 * view.k;
  while (grid < 16) grid *= 2;
  const single = selected.length === 1 ? selected[0]! : undefined;
  const quiet = !!draft || !!marquee || !!editing || panning;
  const box = !quiet && tool === "select" && selected.length > 0 ? unionOf(selected, byId) : undefined;
  const width = root.current?.clientWidth ?? 0;
  const tones = selected.some((item) => item.type !== "stamp");
  const lines = selected.length > 0 && selected.every((item) => item.type === "line");
  const texts = selected.length > 0 && selected.every((item) => item.type === "text");
  const shapes = selected.length > 0 && selected.every((item) => item.type === "shape");
  const count = (tones ? 1 : 0) + (lines ? 1 : 0) + (texts ? 3 : 0) + (single && hasText(single) ? 1 : 0) + (single?.type === "section" ? 1 : 0) + 4;
  const half = (count * 32 + 12) / 2;
  const bar: CSSProperties | undefined = box && {
    left: clamp(box.x * view.k + view.x + (box.w * view.k) / 2, half + 8, Math.max(half + 8, width - half - 8)),
    top: box.y * view.k + view.y - (single?.type === "section" ? 76 : 52) < 52 ? Math.min(box.y * view.k + view.y + box.h * view.k + 12, (root.current?.clientHeight ?? 0) - DOCK - 48) : box.y * view.k + view.y - (single?.type === "section" ? 76 : 52),
  };
  const swatches = (value: WhiteboardTone | undefined, onPick: (tone: WhiteboardTone) => void, ink = false) => (
    <div className="pui-wb-swatches" role="radiogroup" aria-label="Цвет">
      {WB_TONES.map((tone) => (
        <button key={tone} type="button" role="radio" aria-checked={tone === value} aria-label={WB_TONE_LABELS[tone]} title={WB_TONE_LABELS[tone]} className={cx("pui-wb-swatch", `pui-wb-${tone}`, ink && "pui-wb-swatch-ink")} onClick={() => onPick(tone)} />
      ))}
    </div>
  );
  const blank = items !== undefined && shown.length === 0 && !stroke;

  return (
    <div
      ref={attach}
      id={id}
      className={cx("pui-wb", `pui-wb-tool-${tool}`, panning && "pui-wb-panning", readOnly && "pui-wb-readonly", className)}
      style={{ ...style, "--wb-grid": `${grid}px`, "--wb-x": `${view.x}px`, "--wb-y": `${view.y}px` } as CSSProperties}
      role="application"
      aria-label={label}
      aria-roledescription="Доска"
      aria-busy={items === undefined || undefined}
      tabIndex={0}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={(event) => {
        pointers.current.delete(event.pointerId);
        cancel();
      }}
      onDoubleClick={onDoubleClick}
      onKeyDown={onKeyDown}
      onKeyUp={onKeyUp}
      onBlur={(event) => {
        space.current = false;
        if (event.target === event.currentTarget) event.currentTarget.removeAttribute("data-ring");
      }}
    >
      <div className="pui-wb-world" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})`, "--wb-k": view.k } as CSSProperties}>
        {ordered.map((item) => (
          <WbItem
            key={item.id}
            item={item}
            ends={ends.get(item.id)}
            selected={selection.has(item.id)}
            handles={!readOnly && !quiet && single?.id === item.id}
            editing={editing === item.id}
            votes={votes.get(item.id)}
            summary={summaries.get(item.id)}
            fading={erasing.has(item.id)}
            onEdit={onEdit}
          />
        ))}
        {single?.type === "line" &&
          !readOnly &&
          !editing &&
          (["from", "to"] as const).map((which) => {
            const at = ends.get(single.id);
            return at && <span key={which} className="pui-wb-end" data-wb-end={which} data-wb-line={single.id} style={which === "from" ? { left: at.x1, top: at.y1 } : { left: at.x2, top: at.y2 }} />;
          })}
        {stroke && (
          <svg className={cx("pui-wb-item pui-wb-draw", `pui-wb-${choice.ink}`, choice.draw === "marker" && "pui-wb-marker")} aria-hidden="true">
            <path className="pui-wb-stroke" d={pathOf(stroke)} style={{ strokeWidth: choice.draw === "marker" ? 14 : 3 }} />
          </svg>
        )}
        {marquee && <div className="pui-wb-marquee" style={{ left: marquee.x, top: marquee.y, width: marquee.w, height: marquee.h }} />}
      </div>

      {blank && (
        <div className="pui-wb-blank">
          <span className="pui-wb-blank-title">{readOnly ? "На доске пока ничего нет" : "Доска пустая"}</span>
          {!readOnly && <span className="pui-wb-blank-text">Возьмите инструмент внизу или нажмите на доску дважды, чтобы положить стикер</span>}
          {!readOnly && templates && templates.length > 0 && (
            <Button className="pui-wb-ui" variant="secondary" size="sm" icon="layout-template" onClick={() => setPicking(true)}>
              Начать с шаблона
            </Button>
          )}
        </div>
      )}

      {!readOnly && (
        <div className="pui-wb-ui pui-wb-history" role="group" aria-label="История">
          <IconButton icon="undo-2" label="Отменить" disabled={undoStack.current.length === 0} onClick={undo} />
          <IconButton icon="redo-2" label="Вернуть" disabled={redoStack.current.length === 0} onClick={redo} />
        </div>
      )}
      <div className="pui-wb-ui pui-wb-zoom" role="group" aria-label="Масштаб">
        {people && people.length > 0 && <AvatarGroup className="pui-wb-people" people={people} max={3} size={20} />}
        {people && people.length > 0 && <span className="pui-wb-sep pui-wb-people" />}
        <IconButton className="pui-wb-zoom-step" icon="minus" label="Отдалить" disabled={view.k <= MIN_ZOOM} onClick={() => zoomStep(-1)} />
        <button type="button" className="pui-wb-zoom-value" title="Показать всё" aria-label={`Масштаб ${Math.round(view.k * 100)}%. Показать всё`} onClick={() => fitTo(unionOf(shown, byId))}>
          {Math.round(view.k * 100)}%
        </button>
        <IconButton className="pui-wb-zoom-step" icon="plus" label="Приблизить" disabled={view.k >= MAX_ZOOM} onClick={() => zoomStep(1)} />
      </div>

      {bar && !readOnly && (
        <div className="pui-wb-ui pui-wb-bar" style={bar} role="toolbar" aria-label="Выбранное">
          {palette && tones && (
            <div className="pui-wb-bar-row">
              {swatches(
                selected.every((item) => item.tone === selected[0]!.tone) ? (selected[0]!.tone ?? (selected[0]!.type === "note" ? "yellow" : "gray")) : undefined,
                (tone) => {
                  patchSelected({ tone }, (item) => item.type !== "stamp");
                  if (single?.type === "note") setChoice((current) => ({ ...current, note: tone }));
                },
                selected.every((item) => item.type === "line" || item.type === "draw" || item.type === "text")
              )}
            </div>
          )}
          {shapes && palette && (
            <div className="pui-wb-bar-row">
              {WB_SHAPES.map(({ shape, label: name }) => (
                <button key={shape} type="button" className="pui-wb-option" aria-pressed={selected.every((item) => (item.shape ?? "rect") === shape)} aria-label={name} title={name} onClick={() => patchSelected({ shape })}>
                  <ShapeOutline shape={shape} />
                </button>
              ))}
            </div>
          )}
          <div className="pui-wb-bar-row">
            {tones && <IconButton icon="palette" label="Цвет" aria-expanded={palette} onClick={() => setPalette((open) => !open)} />}
            {texts &&
              (["s", "m", "l"] as const).map((size) => (
                <button key={size} type="button" className="pui-wb-option pui-wb-size" aria-pressed={selected.every((item) => (item.size ?? "m") === size)} aria-label={{ s: "Мелкий текст", m: "Обычный текст", l: "Крупный текст" }[size]} onClick={() => patchSelected({ size })}>
                  {{ s: "S", m: "M", l: "L" }[size]}
                </button>
              ))}
            {lines &&
              (() => {
                const order = ["end", "both", "none"] as const;
                const now = selected[0]!.arrow ?? "end";
                return <IconButton icon={ARROWS[now].icon} label={ARROWS[now].label} onClick={() => patchSelected({ arrow: order[(order.indexOf(now) + 1) % order.length] })} />;
              })()}
            {single && hasText(single) && <IconButton icon="edit" label="Изменить текст" onClick={() => setEditing(single.id)} />}
            {single?.type === "section" && (
              <IconButton
                icon="arrow-down-wide-narrow"
                label="Упорядочить по голосам"
                onClick={() => {
                  commit(arrangeByVotes(single, shown));
                  focus();
                }}
              />
            )}
            <IconButton icon="copy" label="Дублировать" onClick={duplicate} />
            <IconButton icon="bring-to-front" label="На передний план" onClick={() => restack(true)} />
            <IconButton icon="send-to-back" label="На задний план" onClick={() => restack(false)} />
            <IconButton icon="trash" tone="danger" label="Удалить" onClick={removeSelected} />
          </div>
        </div>
      )}

      {!readOnly && (tool === "note" || tool === "shape" || tool === "line" || tool === "draw" || tool === "stamp") && (
        <div className="pui-wb-ui pui-wb-options" role="toolbar" aria-label="Настройки инструмента">
          {tool === "note" && swatches(choice.note, (note) => setChoice((current) => ({ ...current, note })))}
          {tool === "shape" &&
            WB_SHAPES.map(({ shape, label: name }) => (
              <button key={shape} type="button" className="pui-wb-option" aria-pressed={choice.shape === shape} aria-label={name} title={name} onClick={() => setChoice((current) => ({ ...current, shape }))}>
                <ShapeOutline shape={shape} />
              </button>
            ))}
          {tool === "line" &&
            (["end", "none"] as const).map((arrow) => (
              <button key={arrow} type="button" className="pui-wb-option" aria-pressed={choice.arrow === arrow} aria-label={arrow === "end" ? "Стрелка" : "Линия"} title={arrow === "end" ? "Стрелка" : "Линия"} onClick={() => setChoice((current) => ({ ...current, arrow }))}>
                <Icon name={arrow === "end" ? "move-up-right" : "minus"} size={18} />
              </button>
            ))}
          {tool === "draw" && (
            <>
              {(
                [
                  ["pen", "pencil", "Ручка"],
                  ["marker", "highlighter", "Маркер"],
                  ["eraser", "eraser", "Ластик"],
                ] as const
              ).map(([draw, icon, name]) => (
                <button key={draw} type="button" className="pui-wb-option" aria-pressed={choice.draw === draw} aria-label={name} title={name} onClick={() => setChoice((current) => ({ ...current, draw }))}>
                  <Icon name={icon} size={18} />
                </button>
              ))}
              {choice.draw !== "eraser" && <span className="pui-wb-sep" />}
              {choice.draw !== "eraser" && swatches(choice.ink, (ink) => setChoice((current) => ({ ...current, ink })), true)}
            </>
          )}
          {tool === "stamp" &&
            stamps.map((emoji) => (
              <button key={emoji} type="button" className="pui-wb-option pui-wb-emoji" aria-pressed={choice.stamp === emoji} aria-label={`Штамп ${emoji}`} onClick={() => setChoice((current) => ({ ...current, stamp: emoji }))}>
                {emoji}
              </button>
            ))}
        </div>
      )}

      {readOnly && items !== undefined && (
        <div className="pui-wb-ui pui-wb-locked" role="status">
          <Icon name="lock" size={16} />
          Только просмотр
        </div>
      )}
      {!readOnly && (
        <div className="pui-wb-ui pui-wb-toolbar" role="toolbar" aria-label="Инструменты">
          {TOOLS.map((entry) => (
            <IconButton key={entry.tool} className={cx("pui-wb-tool", `pui-wb-tool-button-${entry.tool}`)} size="lg" tone="default" icon={entry.icon} label={`${entry.label} (${entry.code.slice(3)})`} aria-pressed={tool === entry.tool} aria-keyshortcuts={entry.code.slice(3)} onClick={() => pick(entry.tool)} />
          ))}
          {templates && templates.length > 0 && (
            <>
              <span className="pui-wb-sep" />
              <IconButton className="pui-wb-tool" size="lg" tone="default" icon="layout-template" label="Шаблоны" onClick={() => setPicking(true)} />
            </>
          )}
        </div>
      )}

      {picking && templates && (
        <Dialog className="pui-wb-ui" title="Шаблоны" size="lg" onClose={() => setPicking(false)}>
          <div className="pui-wb-templates">
            {templates.map((template) => (
              <button key={template.name} type="button" className="pui-wb-template" onClick={() => insertTemplate(template)}>
                <WhiteboardPreview items={template.items} />
                <span className="pui-wb-template-name">{template.name}</span>
                {template.description && <span className="pui-wb-template-text">{template.description}</span>}
              </button>
            ))}
          </div>
        </Dialog>
      )}
    </div>
  );
}
