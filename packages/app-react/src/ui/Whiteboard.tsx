import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState, type ClipboardEvent as ReactClipboardEvent, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from "react";
import type { Base } from "./internal/base.js";
import type { Result, ResultAsync } from "@pachca/app-sdk";
import { checkResult } from "./internal/result.js";
import { isPromise, runReported } from "./internal/busy.js";
import { cx } from "./internal/cx.js";
import { plural } from "./internal/plural.js";
import { useOwnRef } from "./internal/refs.js";
import { reportError } from "./internal/toasts.js";
import { RouteOutline, ShapeOutline, WbItem, type CellMove } from "./internal/wbItems.js";
import {
  WB_NOTE,
  WB_SHAPES,
  WB_STAMP,
  WB_TABLE,
  WB_TONES,
  WB_TONE_LABELS,
  applyWhiteboardChanges,
  arrangeByVotes,
  arranged,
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
  snapped,
  tableCells,
  tableChange,
  tableText,
  unionOf,
  whiteboardVotes,
  type Rect,
  type WhiteboardArrange,
  type WhiteboardChange,
  type WhiteboardComment,
  type WhiteboardCommentChange,
  type WhiteboardGuide,
  type WhiteboardItem,
  type WhiteboardPerson,
  type WhiteboardShape,
  type WhiteboardTableEdit,
  type WhiteboardTemplate,
  type WhiteboardTone,
} from "./internal/wbModel.js";
import { Avatar } from "./Avatar.js";
import { AvatarGroup } from "./AvatarGroup.js";
import { Button } from "./Button.js";
import { confirm } from "./confirm.js";
import { Dialog } from "./Dialog.js";
import { Icon } from "./Icon.js";
import { IconButton } from "./IconButton.js";
import type { IconName } from "./icons.js";
import { Kbd } from "./Kbd.js";
import { PlacedMenu } from "./Menu.js";
import { Message } from "./Message.js";
import { MessageInput } from "./MessageInput.js";
import { WhiteboardPreview } from "./WhiteboardPreview.js";

export interface WhiteboardProps extends Base<HTMLDivElement> {
  /** Название доски для программ чтения с экрана */
  ariaLabel: string;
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
  /** Эмодзи штампов. Штамп на стикере считается голосом. По умолчанию 24 штампа: от 👍 и ❤️ до ⚠️ и 🎯 */
  stamps?: readonly string[];
  /** Готовые раскладки: кнопка «Шаблоны» в панели инструментов и на пустой доске */
  templates?: readonly WhiteboardTemplate[];
  /** Участники доски: лица в углу рядом с масштабом. На узком экране их не видно */
  people?: readonly WhiteboardPerson[];
  /**
   * Загрузить картинку: получает файл и возвращает его ключ, который доска кладёт в поле `image` нового элемента.
   * С обработчиком на доске есть кнопка «Картинка», а картинку можно перетащить на доску и вставить из буфера обмена
   */
  onUpload?: (file: File) => Promise<string | Result<string, unknown>> | ResultAsync<string, unknown>;
  /** Ветки комментариев: метки с аватаром автора на доске, по нажатию открывается ветка с ответами */
  comments?: readonly WhiteboardComment[];
  /**
   * Действие с веткой: новая в точке доски, ответ, «решено», удаление. С обработчиком на доске есть инструмент
   * «Комментарий» (C), а в ветке поле ответа; комментировать можно и доску, закрытую для правок. Может вернуть промис:
   * отказ покажет уведомление, текст останется в поле
   */
  onComment?: (change: WhiteboardCommentChange) => unknown;
}

type Tool = "select" | "hand" | "note" | "text" | "shape" | "line" | "draw" | "section" | "stamp" | "table" | "comment";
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
  | { kind: "move"; x: number; y: number; start: [number, number]; hit: string; moved: boolean; origin: Map<string, WhiteboardItem> | null; copies: WhiteboardItem[] | null; box: Rect | undefined; targets: Rect[]; cell: readonly [number, number] | null; alone: boolean; edit: boolean }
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
const STAMPS = ["👍", "👎", "❤️", "🔥", "⭐", "🎉", "✅", "❌", "❓", "❗", "🤔", "👀", "💡", "🚀", "🙌", "👏", "😂", "😢", "😡", "💯", "⚠️", "🐞", "⏳", "🎯"] as const;
const ZOOMS = [0.1, 0.25, 0.5, 0.75, 1, 1.5, 2, 4];
const MIN_ZOOM = 0.1;
const MAX_ZOOM = 4;
const NONE: ReadonlySet<string> = new Set();
const EMPTY: readonly WhiteboardItem[] = [];
/** Место панели инструментов внизу: содержимое встаёт выше неё */
const DOCK = 64;
const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));
const hasText = (item: WhiteboardItem): boolean => item.type === "note" || item.type === "text" || item.type === "shape" || item.type === "section" || item.type === "line";
const bindable = (item: WhiteboardItem | undefined): boolean => !!item && (item.type === "note" || item.type === "shape" || item.type === "text" || item.type === "table" || item.type === "image");
const ARROWS = { none: { icon: "minus", label: "Без наконечников" }, end: { icon: "arrow-right", label: "Стрелка" }, both: { icon: "move-horizontal", label: "Стрелка в обе стороны" } } as const;
const ROUTES = { straight: "Прямая линия", elbow: "Ломаная линия" } as const;
const NO_GUIDES: readonly WhiteboardGuide[] = [];
/** Стикеры, фигуры, надписи, таблицы, картинки и области прилипают друг к другу при переносе. Штамп и рисунок ставят точно туда, куда несут */
const solid = (item: WhiteboardItem): boolean => item.type !== "line" && item.type !== "draw" && item.type !== "stamp";
/** Конец линии с Shift: угол кратен 45°, длина та же. */
const straightened = (x: number, y: number, tx: number, ty: number): [number, number] => {
  const step = Math.PI / 4;
  const angle = Math.round(Math.atan2(ty - y, tx - x) / step) * step;
  const length = Math.hypot(tx - x, ty - y);
  return [round(x + Math.cos(angle) * length), round(y + Math.sin(angle) * length)];
};
const ALIGNS: readonly { how: WhiteboardArrange; icon: IconName; label: string }[] = [
  { how: "left", icon: "align-start-vertical", label: "По левому краю" },
  { how: "center", icon: "align-center-vertical", label: "По центру" },
  { how: "right", icon: "align-end-vertical", label: "По правому краю" },
  { how: "top", icon: "align-start-horizontal", label: "По верхнему краю" },
  { how: "middle", icon: "align-center-horizontal", label: "По середине" },
  { how: "bottom", icon: "align-end-horizontal", label: "По нижнему краю" },
];
const SPREADS: readonly { how: WhiteboardArrange; icon: IconName; label: string }[] = [
  { how: "spread-x", icon: "align-horizontal-distribute-center", label: "Равные промежутки по горизонтали" },
  { how: "spread-y", icon: "align-vertical-distribute-center", label: "Равные промежутки по вертикали" },
  { how: "grid", icon: "layout-grid", label: "Разложить сеткой" },
];
/** Ширина окна ветки комментариев и сторона её метки на доске */
const THREAD = 320;
const PIN = 36;
/** Время сообщения ветки: сегодня часы и минуты, раньше день и месяц. */
const stampOf = (at: number | undefined): string | undefined => {
  if (at === undefined) return undefined;
  const date = new Date(at);
  const today = new Date();
  if (date.toDateString() === today.toDateString()) return date.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
  return date.toLocaleDateString("ru-RU", { day: "numeric", month: "short", ...(date.getFullYear() === today.getFullYear() ? {} : { year: "numeric" }) });
};
const PICTURES = ["image/png", "image/jpeg", "image/gif", "image/webp"];
/** Большая сторона новой картинки на доске. Сам файл не уменьшается */
const PICTURE = 480;
/** Ключ картинки сам может быть адресом: тогда доска показывает её и без `src` */
const addressOf = (image: string | undefined): string | undefined => (image && /^(https?:|blob:|data:image\/|\/)/.test(image) ? image : undefined);
const cellOf = (target: Element): readonly [number, number] | null => {
  const at = target.closest<HTMLElement>("[data-wb-cell]")?.dataset.wbCell?.split(",").map(Number);
  return at?.length === 2 ? [at[0]!, at[1]!] : null;
};
/** Размер картинки узнаём до загрузки: по нему она встаёт на доску. */
const sizeOf = (url: string): Promise<{ w: number; h: number }> =>
  new Promise((resolve, reject) => {
    const probe = new Image();
    probe.onload = () => resolve({ w: probe.naturalWidth || 320, h: probe.naturalHeight || 240 });
    probe.onerror = () => reject(new Error("Файл не открылся как картинка"));
    probe.src = url;
  });
type Side = "n" | "e" | "s" | "w";
const SIDES: Record<Side, { to: readonly [number, number]; label: string; code: string }> = {
  n: { to: [0, -1], label: "сверху", code: "ArrowUp" },
  e: { to: [1, 0], label: "справа", code: "ArrowRight" },
  s: { to: [0, 1], label: "снизу", code: "ArrowDown" },
  w: { to: [-1, 0], label: "слева", code: "ArrowLeft" },
};
/** Сочетания клавиш в окне подсказки. `mod` это Ctrl, на компьютерах Apple клавиша ⌘ */
const keysOf = (mod: string, comments: boolean): readonly (readonly [title: string, rows: readonly (readonly [what: string, ...keys: string[]])[]])[] => [
  ["Инструменты", [["Выбор", "V"], ["Рука", "H"], ["Стикер", "N"], ["Надпись", "T"], ["Фигура", "R"], ["Овал", "O"], ["Стрелка", "L"], ["Рисование", "P"], ["Область", "F"], ["Штамп", "E"], ...(comments ? [["Комментарий", "C"] as const] : [])]],
  ["Доска", [["Двигать доску", "Пробел", "перенос"], ["Приблизить и отдалить", mod, "колесо"], ["Показать всё", "Shift", "1"], ["Масштаб 100%", mod, "0"], ["Отменить", mod, "Z"], ["Вернуть", mod, "Shift", "Z"]]],
  [
    "Элементы",
    [
      ["Новый стикер", "двойной щелчок"],
      ["Изменить текст", "Enter"],
      ["Следующий стикер рядом", mod, "Enter"],
      ["Связанный элемент рядом", mod, "стрелка"],
      ["Копия при переносе", "Alt", "перенос"],
      ["Дублировать", mod, "D"],
      ["Копировать и вставить", mod, "C", "V"],
      ["Текст или картинка из буфера обмена", mod, "V"],
      ["Выбрать всё", mod, "A"],
      ["Сдвинуть на 1, с Shift на 10", "стрелки"],
      ["Выше и ниже остальных", "]", "["],
      ["Удалить", "Delete"],
    ],
  ],
  ["Таблица", [["Следующая ячейка", "Tab"], ["Предыдущая ячейка", "Shift", "Tab"], ["Ячейка ниже", "Enter"], ["Закончить", "Esc"]]],
  ["Пока несёте или рисуете", [["Ровно по оси, квадрат, угол кратен 45°", "Shift"], ["Не прилипать к соседям", mod]]],
];

/**
 * Доска без краёв: стикеры, надписи, фигуры, стрелки, таблицы, картинки, рисунки от руки, области и штампы. Двигается и
 * приближается мышью, тачпадом и пальцами. Каждое действие уходит в `onChange` одним списком изменений, когда сотрудник
 * отпустил элемент. Одна на экране занимает его целиком, без полей.
 */
export function Whiteboard({ ariaLabel: label, items, onChange, me, readOnly: locked, stamps = STAMPS, templates, people, onUpload, comments, onComment, className, style, id, ref }: WhiteboardProps) {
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
  const [panel, setPanel] = useState<"color" | "align" | null>(null);
  /** Ячейка таблицы, в которой стоит сотрудник: рядом с ней добавляют строки и столбцы, её открывает Enter */
  const [cell, setCell] = useState<{ id: string; row: number; col: number } | null>(null);
  const [more, setMore] = useState(false);
  const barRef = useRef<HTMLDivElement>(null);
  const [barWidth, setBarWidth] = useState(0);
  // После каждого кадра: кнопок в панели выбранного становится больше и меньше вместе с выбором
  useLayoutEffect(() => {
    const now = barRef.current?.offsetWidth ?? 0;
    if (now !== barWidth) setBarWidth(now);
  });
  /** Картинки, которые ещё загружаются: видны только здесь, на доску встают после загрузки */
  const [uploads, setUploads] = useState<readonly { id: string; rect: Rect; url: string }[]>([]);
  /** Свои только что загруженные картинки по ключу файла: показываются сразу, не дожидаясь адреса от приложения */
  const pictures = useRef(new Map<string, string>());
  const picker = useRef<HTMLInputElement>(null);
  const [picking, setPicking] = useState(false);
  const [help, setHelp] = useState(false);
  // Открытая ветка комментариев. С `at` это новая: её ещё нет в `comments`, метка стоит в точке, пока ветка не пришла
  const [thread, setThread] = useState<{ id: string; at?: readonly [number, number] } | null>(null);
  const threadRef = useRef<HTMLDivElement>(null);
  const [threadHeight, setThreadHeight] = useState(0);
  useLayoutEffect(() => {
    const height = threadRef.current?.offsetHeight ?? 0;
    if (height !== threadHeight) setThreadHeight(height);
  });
  const [guides, setGuides] = useState<readonly WhiteboardGuide[]>(NO_GUIDES);
  const [choice, setChoice] = useState({ note: "yellow" as WhiteboardTone, shape: "rect" as WhiteboardShape, draw: "pen" as "pen" | "marker" | "eraser", ink: "gray" as WhiteboardTone, stamp: stamps[0] ?? "👍", arrow: "end" as "none" | "end", route: "straight" as "straight" | "elbow" });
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
  /** Выбран один стикер или фигура: от него можно протянуть связь к новому такому же */
  const linkable = selected.length === 1 && (selected[0]!.type === "note" || selected[0]!.type === "shape") ? selected[0]! : undefined;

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
      // Адрес картинки приложение подставляет само, когда отдаёт элементы: обратно он не уходит
      const result = onChange?.(changes.map((change) => (change.type === "add" && change.item.src !== undefined ? { type: "add", item: (({ src: _src, ...item }) => item)(change.item) } : change)));
      if (isPromise(result)) void Promise.resolve(result).then(checkResult).then(settle, refuse);
      else {
        checkResult(result);
        settle();
      }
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
    setPanel(null);
    setMore(false);
    if (next !== "select") setSelection(NONE);
    focus();
  };

  /** Положить стикер, надпись, штамп или таблицу серединой в точку. */
  const place = (kind: "note" | "text" | "stamp" | "table", x: number, y: number, tone = choice.note) => {
    const id = newId();
    if (kind === "table") {
      const [w, h] = [WB_TABLE.cols * WB_TABLE.col, WB_TABLE.rows * WB_TABLE.row];
      const text = tableText(Array.from({ length: WB_TABLE.rows }, () => Array<string>(WB_TABLE.cols).fill("")));
      commit([{ type: "add", item: { id, type: "table", x: round(x - w / 2), y: round(y - h / 2), w, h, z: topZ(), text, author: me } }]);
      setSelection(new Set([id]));
      // Таблицу сразу заполняют: открыта первая ячейка
      setCell({ id, row: 0, col: 0 });
      setEditing(id);
      setTool("select");
      return;
    }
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
  const editCell = (table: WhiteboardItem) => {
    setCell((now) => (now?.id === table.id ? now : { id: table.id, row: 0, col: 0 }));
    setEditing(table.id);
  };
  /** Ячейка дописана: текст и, если Tab ушёл за последнюю ячейку, новая строка сохраняются одним изменением. */
  const finishCell = (id: string, row: number, col: number, value: string, move?: CellMove) => {
    const item = settledById.get(id);
    const stop = () => {
      setEditing((current) => (current === id ? null : current));
      focus();
    };
    if (!item) return stop();
    const cells = tableCells(item.text);
    const [rows, cols] = [cells.length, cells[0]!.length];
    const patch: Partial<WhiteboardItem> = {};
    const text = value.trim();
    if (cells[row]?.[col] !== undefined && cells[row][col] !== text) {
      cells[row][col] = text;
      patch.text = tableText(cells);
    }
    let next: [number, number] | undefined;
    if (move === "right") next = col + 1 < cols ? [row, col + 1] : [row + 1, 0];
    else if (move === "left") next = col > 0 ? [row, col - 1] : row > 0 ? [row - 1, cols - 1] : undefined;
    else if (move === "down") next = row + 1 < rows ? [row + 1, col] : undefined;
    // Tab из последней ячейки добавляет строку: таблицу заполняют подряд, не отрываясь от клавиатуры
    if (next && next[0] >= rows) {
      if (rows >= WB_TABLE.maxRows) next = undefined;
      else {
        cells.push(Array<string>(cols).fill(""));
        const { h } = boundsOf(item);
        Object.assign(patch, { text: tableText(cells), h: round(h + h / rows) });
      }
    }
    if (Object.keys(patch).length) commit([{ type: "set", id, patch }]);
    if (next) setCell({ id, row: next[0], col: next[1] });
    else stop();
  };
  /** Строка или столбец у ячейки `at`; без неё у края таблицы. */
  const editTable = (table: WhiteboardItem, edit: WhiteboardTableEdit, at?: readonly [number, number]) => {
    const patch = tableChange(table, edit, at);
    if (!patch) return;
    commit([{ type: "set", id: table.id, patch }]);
    // Отметка остаётся на своей ячейке: вставили строку выше или столбец левее, и она сдвигается вместе с ней
    const cells = tableCells(patch.text);
    if (at) setCell({ id: table.id, row: Math.min(at[0] + (edit === "row-above" ? 1 : 0), cells.length - 1), col: Math.min(at[1] + (edit === "col-left" ? 1 : 0), cells[0]!.length - 1) });
    focus();
  };
  const finishRef = useRef({ finishEdit, finishCell });
  finishRef.current = { finishEdit, finishCell };
  const onEdit = useCallback((id: string, text: string, next: boolean) => finishRef.current.finishEdit(id, text, next), []);
  const onCell = useCallback((id: string, row: number, col: number, text: string, move?: CellMove) => finishRef.current.finishCell(id, row, col, text, move), []);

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
  /** Что наша копия положила в буфер обмена системы. `null`: браузер события копирования не прислал, и в буфере осталось прежнее */
  const clipText = useRef<string | null>(null);
  const pasteTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const pasteOwn = () => {
    const box = unionOf(clip.current);
    const [cx, cy] = center();
    if (box) paste(clip.current, round(cx - (box.x + box.w / 2)), round(cy - (box.y + box.h / 2)));
  };
  /** Текст из другой программы: строки с табуляцией встают таблицей, остальное стикером. */
  const pasteText = (value: string) => {
    const id = newId();
    const [x, y] = center();
    const z = topZ();
    if (value.includes("\t")) {
      const cells = tableCells(value.trim().replace(/\r/g, ""))
        .slice(0, WB_TABLE.maxRows)
        .map((row) => row.slice(0, WB_TABLE.maxCols).map((text) => text.trim().slice(0, 200)));
      const [w, h] = [cells[0]!.length * WB_TABLE.col, cells.length * WB_TABLE.row];
      commit([{ type: "add", item: { id, type: "table", x: round(x - w / 2), y: round(y - h / 2), w, h, z, text: tableText(cells), author: me } }]);
    } else commit([{ type: "add", item: { id, type: "note", x: round(x - WB_NOTE / 2), y: round(y - WB_NOTE / 2), w: WB_NOTE, h: WB_NOTE, z, text: value.trim().slice(0, 600), tone: choice.note, author: me } }]);
    setSelection(new Set([id]));
  };
  // Картинка загружается дольше одного показа: к её концу нужны свежие commit и порядок, а не те, что были в начале
  const latest = useRef({ commit, topZ });
  latest.current = { commit, topZ };
  /** Картинки встают в точку доски: сначала видна своя копия, после загрузки элемент уходит приложению. */
  const addPictures = async (files: readonly File[], at: readonly [number, number] = center()) => {
    if (!onUpload || readOnly) return;
    for (const [index, file] of files.slice(0, 10).entries()) {
      const id = newId();
      const url = URL.createObjectURL(file);
      try {
        const size = await sizeOf(url);
        const scale = Math.min(1, PICTURE / Math.max(size.w, size.h));
        const [w, h] = [Math.max(40, round(size.w * scale)), Math.max(40, round(size.h * scale))];
        const rect = { x: round(at[0] - w / 2 + index * 24), y: round(at[1] - h / 2 + index * 24), w, h };
        setUploads((list) => [...list, { id, rect, url }]);
        try {
          const upload = await onUpload(file);
          if (typeof upload !== "string" && upload.isErr()) throw upload.error;
          const image = typeof upload === "string" ? upload : upload.value;
          pictures.current.set(image, url);
          latest.current.commit([{ type: "add", item: { id, type: "image", ...rect, z: latest.current.topZ(), image, author: me } }]);
          setSelection(new Set([id]));
        } finally {
          setUploads((list) => list.filter((entry) => entry.id !== id));
        }
      } catch (error) {
        URL.revokeObjectURL(url);
        reportError(error);
      }
    }
  };
  useEffect(() => {
    const kept = pictures.current;
    return () => {
      for (const url of kept.values()) URL.revokeObjectURL(url);
      clearTimeout(pasteTimer.current);
    };
  }, []);
  const onCopy = (event: ReactClipboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget || clip.current.length === 0) return;
    const text = clip.current
      .map((item) => item.text)
      .filter(Boolean)
      .join("\n");
    // Пустую строку буфер не примет. Пробел вытесняет из него прежнее, иначе оно вставилось бы вместо скопированного
    clipText.current = text || " ";
    event.clipboardData.setData("text/plain", clipText.current);
    event.preventDefault();
  };
  const onPaste = (event: ReactClipboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget || readOnly) return;
    clearTimeout(pasteTimer.current);
    event.preventDefault();
    // Буфер системы нашу копию не получил: в нём может лежать старое, и вставляется своё
    const fresh = clip.current.length === 0 || clipText.current !== null;
    const files = [...event.clipboardData.files].filter((file) => PICTURES.includes(file.type));
    const text = event.clipboardData.getData("text/plain");
    if (fresh && files.length > 0 && onUpload) void addPictures(files);
    else if (fresh && text.trim() && text !== clipText.current) pasteText(text);
    else pasteOwn();
  };
  const patchSelected = (patch: Partial<WhiteboardItem>, only: (item: WhiteboardItem) => boolean = () => true) => commit(selected.filter(only).map((item) => ({ type: "set" as const, id: item.id, patch })));
  const restack = (front: boolean) => {
    const others = shown.filter((item) => !selection.has(item.id));
    const edge = others.reduce((value, item) => (front ? Math.max(value, item.z ?? 0) : Math.min(value, item.z ?? 0)), 0);
    const sorted = [...selected].sort(byOrder);
    commit(sorted.map((item, i) => ({ type: "set" as const, id: item.id, patch: { z: front ? edge + 1 + i : edge - sorted.length + i } })));
  };
  /** Такой же стикер или фигура рядом, уже связанные линией: ветка карты мыслей, следующий шаг схемы. */
  const connect = (side: Side) => {
    if (!linkable || readOnly) return;
    const rect = boundsOf(linkable);
    const [ux, uy] = SIDES[side].to;
    let place = { ...rect, x: rect.x + ux * (rect.w + 80), y: rect.y + uy * (rect.h + 80) };
    // Место занято: сдвигаемся поперёк, чтобы ветки вставали рядом, а не друг на друга
    const busy = shown.filter((other) => other.id !== linkable.id && (other.type === "note" || other.type === "shape")).map((other) => boundsOf(other));
    for (let step = 0; step < 40 && busy.some((other) => intersects(other, place)); step++) place = { ...place, x: place.x + (ux ? 0 : rect.w + 24), y: place.y + (ux ? rect.h + 24 : 0) };
    // Линия такая же, как уже идущие от элемента: у карты мыслей без наконечников, у схемы ломаная
    const like = shown.find((line) => line.type === "line" && (line.from === linkable.id || line.to === linkable.id));
    const [arrow, route] = like ? [like.arrow ?? "end", like.route ?? "straight"] : [choice.arrow, choice.route];
    const id = newId();
    const z = topZ();
    const tone = linkable.tone ?? (linkable.type === "note" ? "yellow" : "gray");
    const next: WhiteboardItem = { id, type: linkable.type, x: round(place.x), y: round(place.y), w: rect.w, h: rect.h, z, text: "", tone, ...(linkable.type === "shape" ? { shape: linkable.shape ?? "rect" } : {}), author: me };
    const line: WhiteboardItem = { id: newId(), type: "line", x: round(rect.x + rect.w / 2), y: round(rect.y + rect.h / 2), x2: round(place.x + rect.w / 2), y2: round(place.y + rect.h / 2), z: z + 1, from: linkable.id, to: id, arrow, ...(route === "elbow" ? { route } : {}), author: me };
    commit([
      { type: "add", item: next },
      { type: "add", item: line },
    ]);
    setSelection(new Set([id]));
    setEditing(id);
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
    setGuides(NO_GUIDES);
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
    setMore(false);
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
    // Комментарий ставят и на доску, закрытую для правок
    if (tool === "comment" && onComment && event.button === 0 && !space.current) {
      gesture.current = { kind: "place", ...point };
      return;
    }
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
        setPanel(null);
        gesture.current = { kind: "move", ...point, start: [wx, wy], hit, moved: false, origin: null, copies: null, box: undefined, targets: [], cell: item.type === "table" ? cellOf(target) : null, alone: selection.size === 1 && selection.has(hit), edit: editing === hit };
        return;
      }
      if (event.pointerType === "touch") return pan(true);
      gesture.current = { kind: "marquee", start: [wx, wy], keep: event.shiftKey ? selection : NONE, moved: false };
      return;
    }
    if (tool === "note" || tool === "text" || tool === "stamp" || tool === "table") gesture.current = { kind: "place", ...point };
    else if (tool === "draw") {
      if (choice.draw === "eraser") gesture.current = { kind: "erase", ids: new Set() };
      else {
        gesture.current = { kind: "draw", points: [[round(wx), round(wy)]] };
        setStroke([[round(wx), round(wy)]]);
      }
    } else if (tool !== "comment") gesture.current = { kind: "create", type: tool, id: newId(), ...point, start: [wx, wy], from: tool === "line" && bindable(byId.get(hit)) ? hit : "", moved: false };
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
        if (!current.origin) {
          // Что едет вместе, решается в начале переноса: штампы со стикером, содержимое с областью
          const picked = selection.has(current.hit) ? selection : new Set([current.hit]);
          const ids = carried(picked, settled);
          if (event.altKey) {
            // С Alt оригинал остаётся на месте, едет копия. Голоса со стикера в копию не переходят
            current.copies = cloned(settled.filter((item) => ids.has(item.id) && (item.type !== "stamp" || picked.has(item.id))), 0, 0, topZ(), me);
            current.origin = new Map(current.copies.map((item) => [item.id, item]));
          } else current.origin = new Map([...ids].map((key) => [key, settledById.get(key)!] as const).filter(([, item]) => item));
          current.box = unionOf([...current.origin.values()].filter(solid));
          current.targets = current.box ? settled.filter((item) => solid(item) && (current.copies || !ids.has(item.id))).map((item) => boundsOf(item)) : [];
        }
        let [dx, dy] = [wx - current.start[0], wy - current.start[1]];
        // С Shift перенос идёт ровно по горизонтали или вертикали
        const along = event.shiftKey ? (Math.abs(dx) >= Math.abs(dy) ? "x" : "y") : undefined;
        if (along === "x") dy = 0;
        if (along === "y") dx = 0;
        let lines = NO_GUIDES;
        // Край или середина встают на край или середину соседа. С Ctrl элемент идёт свободно
        if (current.box && !event.ctrlKey && !event.metaKey) {
          const snap = snapped({ ...current.box, x: current.box.x + dx, y: current.box.y + dy }, current.targets, 6 / viewRef.current.k);
          if (along !== "y") dx += snap.dx;
          if (along !== "x") dy += snap.dy;
          lines = snap.guides.filter((guide) => !along || guide.axis === along);
        }
        setGuides(lines.length ? lines : NO_GUIDES);
        setDraft(current.copies ? current.copies.map((item) => ({ type: "add", item: { ...item, ...shifted(item, dx, dy) } })) : [...current.origin].map(([key, item]) => ({ type: "set", id: key, patch: shifted(item, dx, dy) })));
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
        const cells = current.type === "table" ? tableCells(byId.get(current.id)?.text) : undefined;
        const [minW, minH] = current.type === "section" ? [160, 120] : cells ? [cells[0]!.length * 48, cells.length * 28] : current.type === "image" ? [40, 40] : [80, 60];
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
        if (current.type === "image") {
          // Картинка держит пропорции: размер задаёт сторона, которую потянули дальше
          const scale = Math.max(w / current.origin.w, h / current.origin.h);
          [w, h] = [current.origin.w * scale, current.origin.h * scale];
          if (current.side.includes("w")) x = current.origin.x + current.origin.w - w;
          if (current.side.includes("n")) y = current.origin.y + current.origin.h - h;
        }
        setDraft([{ type: "set", id: current.id, patch: current.type === "text" ? { x: round(x), w: round(w) } : { x: round(x), y: round(y), w: round(w), h: round(h) } }]);
        return;
      }
      case "end": {
        const bound = under(event.clientX, event.clientY, current.id);
        let [ex, ey] = [round(wx), round(wy)];
        // С Shift свободный конец встаёт под углом, кратным 45°, к другому концу
        const at = ends.get(current.id);
        if (event.shiftKey && !bound && at) [ex, ey] = current.which === "from" ? straightened(at.x2, at.y2, wx, wy) : straightened(at.x1, at.y1, wx, wy);
        setDraft([{ type: "set", id: current.id, patch: current.which === "from" ? { x: ex, y: ey, from: bound } : { x2: ex, y2: ey, to: bound } }]);
        return;
      }
      case "create": {
        if (!current.moved && Math.hypot(event.clientX - current.x, event.clientY - current.y) < 6) return;
        current.moved = true;
        const [sx, sy] = current.start;
        const z = topZ();
        // С Shift линия идёт под углом, кратным 45°, а фигура и область выходят с равными сторонами
        let [ex, ey] = [wx, wy];
        if (event.shiftKey && current.type === "line") [ex, ey] = straightened(sx, sy, wx, wy);
        else if (event.shiftKey) {
          const size = Math.max(Math.abs(wx - sx), Math.abs(wy - sy));
          [ex, ey] = [sx + (wx < sx ? -size : size), sy + (wy < sy ? -size : size)];
        }
        const item: WhiteboardItem =
          current.type === "line"
            ? { id: current.id, type: "line", x: round(sx), y: round(sy), x2: round(ex), y2: round(ey), z, from: current.from, to: under(event.clientX, event.clientY, current.from), arrow: choice.arrow, ...(choice.route === "elbow" ? { route: choice.route } : {}), author: me }
            : { id: current.id, type: current.type, x: round(Math.min(sx, ex)), y: round(Math.min(sy, ey)), w: round(Math.abs(ex - sx)), h: round(Math.abs(ey - sy)), z, text: "", ...(current.type === "shape" ? { shape: choice.shape } : {}), author: me };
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
        setGuides(NO_GUIDES);
        if (!current.moved) {
          if (selection.size > 1) setSelection(new Set([current.hit]));
          // Щелчок по ячейке отмечает её: у её строки и столбца встают ручки. Если таблицу правили, правка переходит в эту ячейку
          if (current.cell) {
            setCell({ id: current.hit, row: current.cell[0], col: current.cell[1] });
            if (current.edit && current.alone) setEditing(current.hit);
          }
        } else if (draft) {
          commit(draft);
          if (current.copies) setSelection(new Set(current.copies.map((item) => item.id)));
        }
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
        if (Math.hypot(event.clientX - current.x, event.clientY - current.y) >= 10) return;
        if (tool === "comment") {
          // Метка встала, дальше пишут текст: инструмент возвращается к выбору, чтобы следующий щелчок не ставил вторую
          setThread({ id: newId(), at: [round(wx), round(wy)] });
          setTool("select");
        } else place(tool as "note" | "text" | "stamp" | "table", wx, wy);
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
      if (item.type === "table") {
        const at = cellOf(target);
        setSelection(new Set([item.id]));
        setCell({ id: item.id, row: at?.[0] ?? 0, col: at?.[1] ?? 0 });
        setEditing(item.id);
      } else if (hasText(item)) {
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
      const side = (Object.keys(SIDES) as Side[]).find((one) => SIDES[one].code === code);
      if (side) {
        if (!linkable || readOnly) return;
        connect(side);
        return stop();
      }
      if (code === "Digit0") zoomAt(1, root.current!.clientWidth / 2, root.current!.clientHeight / 2);
      else if (code === "Equal") zoomStep(1);
      else if (code === "Minus") zoomStep(-1);
      else if (code === "KeyA") setSelection(new Set(shown.map((item) => item.id)));
      else if (code === "KeyC") {
        // Без stop(): следом браузер шлёт своё событие копирования, и текст скопированного попадает в буфер системы
        clip.current = copyable();
        clipText.current = null;
        return;
      } else if (readOnly) return;
      else if (code === "KeyZ") (event.shiftKey ? redo : undo)();
      else if (code === "KeyY") redo();
      else if (code === "KeyD") duplicate();
      else if (code === "KeyX") {
        clip.current = copyable();
        clipText.current = null;
        removeSelected();
        return;
      } else if (code === "KeyV") {
        // Вставку решает событие браузера: в буфере может быть картинка или текст из другой программы.
        // Если событие не пришло, вставляется своё
        clearTimeout(pasteTimer.current);
        pasteTimer.current = setTimeout(pasteOwn, 80);
        return;
      } else return;
      return stop();
    }
    if (event.altKey) return;
    if (event.shiftKey && code === "Slash") {
      setHelp(true);
      return stop();
    }
    if (event.shiftKey && code === "Digit1") {
      fitTo(unionOf(shown, byId));
      return stop();
    }
    if (code === "Escape") {
      if (thread) setThread(null);
      else if (more) setMore(false);
      else if (tool !== "select") setTool("select");
      else setSelection(NONE);
      setPanel(null);
      return;
    }
    if (code === "KeyC" && onComment) return pick("comment");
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
      else if (selected.length === 1 && selected[0]!.type === "table") editCell(selected[0]!);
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
  const tones = selected.some((item) => item.type !== "stamp" && item.type !== "image");
  const table = single?.type === "table" ? single : undefined;
  const cellAt = useMemo(() => (cell ? ([cell.row, cell.col] as const) : undefined), [cell]);
  // Узкой доске кнопки «Таблица», «Картинка» и «Шаблоны» в один ряд с инструментами не помещаются: они уходят под «Ещё»
  const compact = (root.current?.clientWidth ?? 0) > 0 && (root.current?.clientWidth ?? 0) < 512;
  const commentTool = { key: "comment", icon: "message-circle" as const, label: "Комментарий", code: "C", pressed: tool === "comment", run: () => pick(tool === "comment" ? "select" : "comment") };
  const extras: readonly { key: string; icon: IconName; label: string; code?: string; pressed?: boolean; run: () => void }[] = [
    ...(onComment ? [commentTool] : []),
    { key: "table", icon: "table", label: "Таблица", pressed: tool === "table", run: () => pick(tool === "table" ? "select" : "table") },
    ...(onUpload ? [{ key: "image", icon: "image" as const, label: "Картинка", run: () => picker.current?.click() }] : []),
    ...(templates && templates.length > 0 ? [{ key: "templates", icon: "layout-template" as const, label: "Шаблоны", run: () => setPicking(true) }] : []),
  ];
  const lines = selected.length > 0 && selected.every((item) => item.type === "line");
  const texts = selected.length > 0 && selected.every((item) => item.type === "text");
  const shapes = selected.length > 0 && selected.every((item) => item.type === "shape");
  // Выравнивать есть что, когда выбрано хотя бы два элемента, не считая линий: они идут за своими элементами
  const loose = selected.filter((item) => item.type !== "line").length;
  const count = (tones ? 1 : 0) + (lines ? 2 : 0) + (texts ? 3 : 0) + (single && hasText(single) ? 1 : 0) + (single?.type === "section" ? 1 : 0) + (table ? 1 : 0) + (loose > 1 ? 1 : 0) + 4;
  // Ширина панели известна после первого кадра: до него расчёт по числу кнопок, у пальца кнопки крупнее
  const half = (barWidth || Math.max(count * 32 + 12, panel === "align" ? 228 : 0)) / 2;
  // Над стикером и фигурой стоит кнопка «+» новой связи, над областью её заголовок: панель встаёт выше них
  // У таблицы над отмеченным столбцом стоит его ручка, а под таблицей полоса новой строки
  const marked = table && cell?.id === table.id ? cell : undefined;
  const lift = single?.type === "section" ? 36 : linkable ? 44 : marked ? 36 : 12;
  const drop = linkable ? 44 : table ? 36 : 12;
  // Место таблицы на экране и число её строк и столбцов: по ним стоят полосы «+» и ручки
  const sheet = useMemo(() => {
    if (!table || readOnly || quiet || tool !== "select") return undefined;
    const rect = boundsOf(table);
    const cells = tableCells(table.text);
    return { x: rect.x * view.k + view.x, y: rect.y * view.k + view.y, w: rect.w * view.k, h: rect.h * view.k, rows: cells.length, cols: cells[0]!.length };
  }, [table, readOnly, quiet, tool, view]);
  const [boxTop, boxBottom] = box ? [box.y * view.k + view.y, (box.y + box.h) * view.k + view.y] : [0, 0];
  const floor = (root.current?.clientHeight ?? 0) - DOCK - 8;
  // Панель стоит над выбранным и растёт вверх. Нет места сверху: встаёт под ним и растёт вниз. Не видно и низа: прижата к панели инструментов
  const above = boxTop - lift - 40 >= 52;
  const below = !above && boxBottom + drop + 40 <= floor;
  const bar: CSSProperties | undefined = box && {
    left: clamp(box.x * view.k + view.x + (box.w * view.k) / 2, half + 8, Math.max(half + 8, width - half - 8)),
    top: above ? boxTop - lift : below ? boxBottom + drop : floor,
  };
  const mod = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent) ? "⌘" : "Ctrl";
  const swatches = (value: WhiteboardTone | undefined, onPick: (tone: WhiteboardTone) => void, ink = false) => (
    <div className="pui-wb-swatches" role="radiogroup" aria-label="Цвет">
      {WB_TONES.map((tone) => (
        <button key={tone} type="button" role="radio" aria-checked={tone === value} aria-label={WB_TONE_LABELS[tone]} title={WB_TONE_LABELS[tone]} className={cx("pui-wb-swatch", `pui-wb-${tone}`, ink && "pui-wb-swatch-ink")} onClick={() => onPick(tone)} />
      ))}
    </div>
  );
  const blank = items !== undefined && shown.length === 0 && !stroke;
  // Ветка комментариев: метка стоит в точке доски и не растёт с масштабом, окно встаёт справа от неё, а у правого края слева
  const openThread = thread ? comments?.find((entry) => entry.id === thread.id) : undefined;
  const threadAt = openThread ? ([openThread.x, openThread.y] as const) : thread?.at;
  const toScreen = (x: number, y: number) => ({ left: x * view.k + view.x, top: y * view.k + view.y });
  const height = root.current?.clientHeight ?? 0;
  const threadStyle = ((): CSSProperties | undefined => {
    if (!threadAt || compact) return undefined;
    const pin = toScreen(threadAt[0], threadAt[1]);
    const right = pin.left + PIN + 8;
    const left = right + THREAD <= width - 8 ? right : pin.left - 8 - THREAD;
    return { left: clamp(left, 8, Math.max(8, width - THREAD - 8)), top: clamp(pin.top - PIN, 8, Math.max(8, height - 8 - threadHeight)) };
  })();
  const closeThread = () => {
    setThread(null);
    focus();
  };
  const removeThread = async (entry: WhiteboardComment) => {
    if (!(await confirm({ title: "Удаление ветки", text: "Комментарии ветки пропадут у всех. Действие нельзя отменить.", confirm: "Удалить", danger: true }))) return;
    setThread(null);
    runReported(() => onComment?.({ type: "remove", id: entry.id }));
  };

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
      onCopy={onCopy}
      onCut={onCopy}
      onPaste={onPaste}
      onDragOver={(event) => {
        // Без этого браузер откроет брошенный файл вместо доски
        if (onUpload && !readOnly && event.dataTransfer.types.includes("Files")) event.preventDefault();
      }}
      onDrop={(event) => {
        if (!onUpload || readOnly) return;
        const files = [...event.dataTransfer.files].filter((file) => PICTURES.includes(file.type));
        if (files.length === 0) return;
        event.preventDefault();
        void addPictures(files, toWorld(event.clientX, event.clientY));
      }}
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
            cell={cell?.id === item.id ? cellAt : undefined}
            picture={item.type === "image" ? (pictures.current.get(item.image ?? "") ?? item.src ?? addressOf(item.image)) : undefined}
            onEdit={onEdit}
            onCell={onCell}
          />
        ))}
        {uploads.map((entry) => (
          <div key={entry.id} className="pui-wb-item pui-wb-image" data-loading="" style={{ left: entry.rect.x, top: entry.rect.y, width: entry.rect.w, height: entry.rect.h }} role="img" aria-label="Картинка загружается">
            <img className="pui-wb-image-picture" src={entry.url} alt="" draggable={false} />
          </div>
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
        {guides.map((guide) => (
          <div key={`${guide.axis}${guide.at}`} className={`pui-wb-guide pui-wb-guide-${guide.axis}`} style={guide.axis === "x" ? { left: guide.at, top: guide.from, height: guide.to - guide.from } : { left: guide.from, top: guide.at, width: guide.to - guide.from }} />
        ))}
        {linkable &&
          !readOnly &&
          !quiet &&
          tool === "select" &&
          (Object.keys(SIDES) as Side[]).map((side) => {
            const rect = boundsOf(linkable);
            const [ux, uy] = SIDES[side].to;
            // Кнопка стоит у середины стороны и не растёт вместе с доской, поэтому отступ делится на масштаб
            const out = 24 / view.k;
            const text = `Добавить ${linkable.type === "note" ? "стикер" : "фигуру"} ${SIDES[side].label} и связать`;
            return (
              <button key={side} type="button" className="pui-wb-ui pui-wb-plus" style={{ left: rect.x + rect.w / 2 + ux * (rect.w / 2 + out), top: rect.y + rect.h / 2 + uy * (rect.h / 2 + out) }} aria-label={text} title={text} onClick={() => connect(side)}>
                <Icon name="plus" size={14} />
              </button>
            );
          })}
      </div>

      {comments?.map((entry) => {
        const first = entry.messages[0]?.author;
        const text = `${entry.resolved ? "Решённый комментарий" : "Комментарий"}${first ? `: ${first.name}` : ""}, ${plural(entry.messages.length, "сообщение", "сообщения", "сообщений")}`;
        return (
          <button key={entry.id} type="button" className="pui-wb-ui pui-wb-pin" style={toScreen(entry.x, entry.y)} data-resolved={entry.resolved || undefined} aria-label={text} title={text} aria-expanded={thread?.id === entry.id} onClick={() => setThread(thread?.id === entry.id ? null : { id: entry.id })}>
            {entry.resolved ? <Icon name="check" size={16} /> : <Avatar name={first?.name ?? "Комментарий"} src={first?.src} size={28} decorative />}
          </button>
        );
      })}
      {thread?.at && !openThread && (
        <span className="pui-wb-ui pui-wb-pin" style={toScreen(thread.at[0], thread.at[1])} data-draft="">
          {me ? <Avatar name={me.name} src={me.src} size={28} decorative /> : <Icon name="message-circle" size={16} />}
        </span>
      )}
      {thread && threadAt && (openThread || onComment) && (
        <div
          ref={threadRef}
          className="pui-wb-ui pui-wb-thread"
          style={threadStyle}
          // Узкой доске окно рядом с меткой не помещается: оно встаёт вверху на всю её ширину
          data-narrow={compact || undefined}
          role="dialog"
          aria-label="Комментарий"
          onKeyDown={(event) => {
            // Фокус в окне ветки, и доска клавишу не услышит: Esc закрывает его и возвращает фокус доске
            if (event.key === "Escape") closeThread();
          }}
        >
          <div className="pui-wb-thread-head">
            <span className="pui-wb-thread-title">{openThread?.resolved ? "Решённый комментарий" : "Комментарий"}</span>
            {openThread && onComment && (
              <>
                <PlacedMenu className="pui-wb-ui" align="end" trigger={<IconButton icon="ellipsis" label="Действия с веткой" />} items={[{ label: "Удалить ветку", icon: "trash", danger: true, onSelect: () => removeThread(openThread) }]} />
                <IconButton icon="circle-check" label={openThread.resolved ? "Вернуть в работу" : "Отметить решённым"} aria-pressed={!!openThread.resolved} onClick={() => onComment({ type: "resolve", id: openThread.id, resolved: !openThread.resolved })} />
              </>
            )}
            <IconButton icon="x" label="Закрыть" onClick={closeThread} />
          </div>
          {openThread && (
            <div className="pui-wb-thread-list">
              {openThread.messages.map((message) => (
                <Message key={message.id} name={message.author?.name ?? "Сотрудник"} src={message.author?.src} time={stampOf(message.at)}>
                  {message.text}
                </Message>
              ))}
            </div>
          )}
          {onComment && (
            <MessageInput
              // key: у каждой ветки свой черновик, а новой ветке курсор ставится сразу
              key={thread.id}
              className="pui-wb-thread-input"
              compact={!!openThread}
              autoFocus={!openThread}
              placeholder={openThread ? "Ответить" : "Комментарий"}
              maxLength={2000}
              onSend={(text) => onComment(openThread ? { type: "reply", id: thread.id, text } : { type: "add", id: thread.id, x: threadAt[0], y: threadAt[1], text })}
            />
          )}
        </div>
      )}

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
        {!readOnly && <span className="pui-wb-sep pui-wb-zoom-step" />}
        {!readOnly && <IconButton className="pui-wb-zoom-step" icon="keyboard" label="Сочетания клавиш" onClick={() => setHelp(true)} />}
      </div>

      {sheet && table && (
        <>
          {sheet.rows < WB_TABLE.maxRows && (
            <button type="button" className="pui-wb-ui pui-wb-grow" data-side="bottom" style={{ left: sheet.x, top: sheet.y + sheet.h + 6, width: sheet.w }} aria-label="Добавить строку" title="Добавить строку" onClick={() => editTable(table, "row-below")}>
              <Icon name="plus" size={12} />
            </button>
          )}
          {sheet.cols < WB_TABLE.maxCols && (
            <button type="button" className="pui-wb-ui pui-wb-grow" data-side="right" style={{ left: sheet.x + sheet.w + 6, top: sheet.y, height: sheet.h }} aria-label="Добавить столбец" title="Добавить столбец" onClick={() => editTable(table, "col-right")}>
              <Icon name="plus" size={12} />
            </button>
          )}
          {marked &&
            (["col", "row"] as const).map((axis) => {
              const at = [marked.row, marked.col] as const;
              const [before, after, remove] = axis === "col" ? (["col-left", "col-right", "col-remove"] as const) : (["row-above", "row-below", "row-remove"] as const);
              const [name, full, last] = axis === "col" ? ["столбец", sheet.cols >= WB_TABLE.maxCols, sheet.cols <= 1] : ["строку", sheet.rows >= WB_TABLE.maxRows, sheet.rows <= 1];
              return (
                <PlacedMenu
                  key={axis}
                  // Меню открывается вне доски, но его события всплывают к ней: с этим классом доска их не трогает
                  className="pui-wb-ui"
                  sideOffset={4}
                  align="start"
                  trigger={
                    <button
                      type="button"
                      className="pui-wb-ui pui-wb-grip"
                      data-axis={axis}
                      style={axis === "col" ? { left: sheet.x + ((marked.col + 0.5) * sheet.w) / sheet.cols, top: sheet.y - 8 } : { left: sheet.x - 8, top: sheet.y + ((marked.row + 0.5) * sheet.h) / sheet.rows }}
                      aria-label={axis === "col" ? `Столбец ${marked.col + 1}` : `Строка ${marked.row + 1}`}
                      onKeyDown={(event) => {
                        // Фокус на ручке, и доска клавишу не услышит: Esc возвращает фокус доске
                        if (event.key === "Escape") focus();
                      }}
                    >
                      <Icon name={axis === "col" ? "ellipsis" : "ellipsis-vertical"} size={14} />
                    </button>
                  }
                  items={[
                    { label: axis === "col" ? "Вставить столбец слева" : "Вставить строку выше", icon: axis === "col" ? "arrow-left" : "arrow-up", disabled: full, onSelect: () => editTable(table, before, at) },
                    { label: axis === "col" ? "Вставить столбец справа" : "Вставить строку ниже", icon: axis === "col" ? "arrow-right" : "arrow-down", disabled: full, onSelect: () => editTable(table, after, at) },
                    "divider",
                    { label: `Удалить ${name}`, icon: "trash", danger: true, disabled: last, onSelect: () => editTable(table, remove, at) },
                  ]}
                />
              );
            })}
        </>
      )}

      {bar && !readOnly && (
        <div
          ref={barRef}
          className="pui-wb-ui pui-wb-bar"
          style={bar}
          data-below={below || undefined}
          role="toolbar"
          aria-label="Выбранное"
          onKeyDown={(event) => {
            // Фокус на кнопке панели, и доска клавишу не услышит: Esc закрывает ряд и возвращает фокус доске
            if (event.key !== "Escape") return;
            setPanel(null);
            focus();
          }}
        >
          {panel === "color" && tones && (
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
          {shapes && panel === "color" && (
            <div className="pui-wb-bar-row">
              {WB_SHAPES.map(({ shape, label: name }) => (
                <button key={shape} type="button" className="pui-wb-option" aria-pressed={selected.every((item) => (item.shape ?? "rect") === shape)} aria-label={name} title={name} onClick={() => patchSelected({ shape })}>
                  <ShapeOutline shape={shape} />
                </button>
              ))}
            </div>
          )}
          {panel === "align" &&
            loose > 1 &&
            [ALIGNS, SPREADS].map((row, at) => (
              <div key={at} className="pui-wb-bar-row">
                {row.map(({ how, icon, label: name }) => (
                  <button
                    key={how}
                    type="button"
                    className="pui-wb-option"
                    aria-label={name}
                    title={name}
                    // Равные промежутки бывают между тремя и больше
                    disabled={how.startsWith("spread") && loose < 3}
                    onClick={() => {
                      commit(arranged(selection, shown, how));
                      focus();
                    }}
                  >
                    <Icon name={icon} size={18} />
                  </button>
                ))}
              </div>
            ))}
          <div className="pui-wb-bar-row">
            {tones && <IconButton icon="palette" label="Цвет" aria-expanded={panel === "color"} onClick={() => setPanel((open) => (open === "color" ? null : "color"))} />}
            {loose > 1 && <IconButton icon="align-start-vertical" label="Выровнять" aria-expanded={panel === "align"} onClick={() => setPanel((open) => (open === "align" ? null : "align"))} />}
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
                const route = selected[0]!.route ?? "straight";
                return (
                  <>
                    <IconButton icon={ARROWS[now].icon} label={ARROWS[now].label} onClick={() => patchSelected({ arrow: order[(order.indexOf(now) + 1) % order.length] })} />
                    <button type="button" className="pui-wb-option" aria-label={ROUTES[route]} title={ROUTES[route]} onClick={() => patchSelected({ route: route === "elbow" ? "straight" : "elbow" })}>
                      <RouteOutline route={route} />
                    </button>
                  </>
                );
              })()}
            {single && hasText(single) && <IconButton icon="edit" label="Изменить текст" onClick={() => setEditing(single.id)} />}
            {table && <IconButton icon="edit" label="Изменить ячейку" onClick={() => editCell(table)} />}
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
            <IconButton icon="trash" danger label="Удалить" onClick={removeSelected} />
          </div>
        </div>
      )}

      {!readOnly && !(compact && more) && (tool === "note" || tool === "shape" || tool === "line" || tool === "draw" || tool === "stamp") && (
        <div className={cx("pui-wb-ui pui-wb-options", tool === "stamp" && "pui-wb-options-grid")} role="toolbar" aria-label="Настройки инструмента">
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
          {tool === "line" && <span className="pui-wb-sep" />}
          {tool === "line" &&
            (["straight", "elbow"] as const).map((route) => (
              <button key={route} type="button" className="pui-wb-option" aria-pressed={choice.route === route} aria-label={ROUTES[route]} title={ROUTES[route]} onClick={() => setChoice((current) => ({ ...current, route }))}>
                <RouteOutline route={route} />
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
        <div className="pui-wb-ui pui-wb-locked">
          <span className="pui-wb-locked-text" role="status">
            <Icon name="lock" size={16} />
            Только просмотр
          </span>
          {onComment && <span className="pui-wb-sep" />}
          {onComment && <IconButton className="pui-wb-tool" size={36} tone="default" icon={commentTool.icon} label="Комментарий (C)" aria-pressed={commentTool.pressed} aria-keyshortcuts="C" onClick={commentTool.run} />}
        </div>
      )}
      {!readOnly && (
        <div
          className="pui-wb-ui pui-wb-toolbar"
          role="toolbar"
          aria-label="Инструменты"
          onKeyDown={(event) => {
            // Фокус на кнопке «Ещё», и доска клавишу не услышит: Esc закрывает её ряд и возвращает фокус доске
            if (event.key !== "Escape" || !more) return;
            setMore(false);
            focus();
          }}
        >
          {TOOLS.map((entry) => (
            <IconButton key={entry.tool} className={cx("pui-wb-tool", `pui-wb-tool-button-${entry.tool}`)} size={36} tone="default" icon={entry.icon} label={`${entry.label} (${entry.code.slice(3)})`} aria-pressed={tool === entry.tool} aria-keyshortcuts={entry.code.slice(3)} onClick={() => pick(entry.tool)} />
          ))}
          <span className="pui-wb-sep" />
          {compact ? (
            <IconButton className="pui-wb-tool" size={36} tone="default" icon="ellipsis" label="Ещё" aria-expanded={more} aria-pressed={tool === "table"} onClick={() => setMore((open) => !open)} />
          ) : (
            extras.map((extra) => <IconButton key={extra.key} className="pui-wb-tool" size={36} tone="default" icon={extra.icon} label={extra.code ? `${extra.label} (${extra.code})` : extra.label} aria-pressed={extra.pressed} aria-keyshortcuts={extra.code} onClick={extra.run} />)
          )}
        </div>
      )}

      {!readOnly && compact && more && (
        <div
          className="pui-wb-ui pui-wb-options"
          role="toolbar"
          aria-label="Ещё"
          onKeyDown={(event) => {
            if (event.key !== "Escape") return;
            setMore(false);
            focus();
          }}
        >
          {extras.map((extra) => (
            <button
              key={extra.key}
              type="button"
              className="pui-wb-option pui-wb-option-text"
              aria-pressed={extra.pressed}
              onClick={() => {
                setMore(false);
                extra.run();
              }}
            >
              <Icon name={extra.icon} size={18} />
              {extra.label}
            </button>
          ))}
        </div>
      )}
      {onUpload && !readOnly && (
        <input
          ref={picker}
          className="pui-wb-ui"
          type="file"
          accept={PICTURES.join(",")}
          multiple
          hidden
          tabIndex={-1}
          aria-label="Картинка с устройства"
          onChange={(event) => {
            const files = [...(event.currentTarget.files ?? [])];
            event.currentTarget.value = "";
            void addPictures(files);
          }}
        />
      )}

      {help && (
        <Dialog className="pui-wb-ui" title="Сочетания клавиш" size="lg" onClose={() => setHelp(false)}>
          <div className="pui-wb-keys">
            {keysOf(mod, !!onComment).map(([title, rows]) => (
              <section key={title} className="pui-wb-keys-group">
                <h3 className="pui-wb-keys-title">{title}</h3>
                {rows.map(([what, ...keys]) => (
                  <div key={what} className="pui-wb-keys-row">
                    <span>{what}</span>
                    <span className="pui-wb-keys-combo">
                      {keys.map((key) => (
                        <Kbd key={key}>{key}</Kbd>
                      ))}
                    </span>
                  </div>
                ))}
              </section>
            ))}
          </div>
        </Dialog>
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
