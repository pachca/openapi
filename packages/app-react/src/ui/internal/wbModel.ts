// Модель доски `Whiteboard`: элементы, изменения и геометрия. Здесь нет React: это же считает миниатюра `WhiteboardPreview`.

/** Цвет бумаги стикера, заливки фигуры и области, линии и рисунка. */
export type WhiteboardTone = "yellow" | "orange" | "red" | "purple" | "blue" | "green" | "gray";
export type WhiteboardShape = "rect" | "round" | "ellipse" | "diamond" | "triangle";

export const WB_TONES: readonly WhiteboardTone[] = ["yellow", "orange", "red", "purple", "blue", "green", "gray"];
export const WB_TONE_LABELS: Record<WhiteboardTone, string> = { yellow: "Жёлтый", orange: "Оранжевый", red: "Розовый", purple: "Фиолетовый", blue: "Голубой", green: "Зелёный", gray: "Серый" };
export const WB_SHAPES: readonly { shape: WhiteboardShape; label: string }[] = [
  { shape: "rect", label: "Прямоугольник" },
  { shape: "round", label: "Скруглённый" },
  { shape: "ellipse", label: "Овал" },
  { shape: "diamond", label: "Ромб" },
  { shape: "triangle", label: "Треугольник" },
];

export interface WhiteboardPerson {
  /** Имя: подпись на стикере и подсказка у штампа */
  name: string;
  /** Адрес аватара. Без него кружок с инициалами */
  src?: string | null;
}

/**
 * Элемент доски одной записью, как строка таблицы. Координаты в пикселях доски при масштабе 100%.
 * Какие поля читаются, решает `type`: у стикера `w`, `h`, `text`, `tone`, у линии `x2`, `y2`, `from`, `to`.
 */
export interface WhiteboardItem {
  /** Ключ элемента. Новому его придумывает доска: с ним элемент приходит в `onChange` и с ним же должен вернуться в `items` */
  id: string;
  /** `note` стикер, `text` надпись, `shape` фигура с текстом, `section` область с заголовком, `line` линия или стрелка, `draw` рисунок от руки, `stamp` штамп-эмодзи */
  type: "note" | "text" | "shape" | "section" | "line" | "draw" | "stamp" | "table" | "image";
  /** Левый верхний угол, у линии её начало */
  x: number;
  y: number;
  /** Ширина и высота: стикер, фигура, область, рисунок, таблица, картинка. У надписи только ширина, высоту даёт текст */
  w?: number;
  h?: number;
  /** Порядок: больший выше. Области всегда под остальным, штампы поверх */
  z?: number;
  /** Текст стикера, надписи и фигуры, заголовок области. У таблицы её ячейки: строки через перевод строки, ячейки через табуляцию */
  text?: string;
  /** @default "yellow" у стикера, "gray" у остального */
  tone?: WhiteboardTone;
  /** Вид фигуры. @default "rect" */
  shape?: WhiteboardShape;
  /** Размер надписи: 14, 18 или 24. @default "m" */
  size?: "s" | "m" | "l";
  /** Конец линии */
  x2?: number;
  y2?: number;
  /** Линия привязана к элементам: её концы идут за ними. Пустая строка значит «не привязан» */
  from?: string;
  to?: string;
  /** Наконечники линии. @default "end" */
  arrow?: "none" | "end" | "both";
  /** Ход линии: прямая или ломаная под прямым углом, как в блок-схеме. @default "straight" */
  route?: "straight" | "elbow";
  /** Точки рисунка от его угла: `"0,4 12,9.5 30,2"` */
  points?: string;
  /** Толщина рисунка: 3 у ручки, 14 у маркера. @default 3 */
  width?: number;
  /** Эмодзи штампа */
  emoji?: string;
  /** Картинка: ключ файла, который вернул `onUpload`. Его хранит приложение */
  image?: string;
  /** Адрес картинки для показа. Его подставляет приложение, когда отдаёт элементы. В `onChange` доска его не присылает */
  src?: string;
  /** Кто положил элемент. Имя видно на стикере, аватар на штампе */
  author?: WhiteboardPerson;
}

/** Готовая раскладка доски: ею начинают новую доску или кладут её на готовую. */
export interface WhiteboardTemplate {
  /** Название: «Мозговой штурм», «Ретроспектива» */
  name: string;
  /** Одна строка о том, для чего шаблон */
  description?: string;
  /** Элементы шаблона. Ключи и место любые: доска кладёт копии с новыми ключами в середину экрана */
  items: readonly WhiteboardItem[];
}

/** Что сотрудник сделал одним действием. Одно перетаскивание группы это несколько `set` в одном вызове `onChange`. */
export type WhiteboardChange =
  | { type: "add"; item: WhiteboardItem }
  | { type: "set"; id: string; patch: Partial<Omit<WhiteboardItem, "id" | "type" | "author">> }
  | { type: "remove"; id: string };

/** Сообщение ветки комментариев. */
export interface WhiteboardCommentMessage {
  id: string;
  text: string;
  /** Кто написал: аватар и имя над текстом */
  author?: WhiteboardPerson;
  /** Когда написали, время в миллисекундах: сегодня показано часами, раньше днём */
  at?: number;
}

/** Ветка комментариев на доске: метка в точке доски и сообщения под ней. */
export interface WhiteboardComment {
  /** Ключ ветки. Новой ветке его придумывает доска и отдаёт в `onComment` */
  id: string;
  /** Точка доски, на которую показывает метка */
  x: number;
  y: number;
  /** Вопрос решён: метка серая с галочкой */
  resolved?: boolean;
  /** Сообщения по порядку, первое открыло ветку */
  messages: readonly WhiteboardCommentMessage[];
}

/** Действие с веткой комментариев: новая ветка в точке, ответ, отметка «решено», удаление ветки. */
export type WhiteboardCommentChange =
  | { type: "add"; id: string; x: number; y: number; text: string }
  | { type: "reply"; id: string; text: string }
  | { type: "resolve"; id: string; resolved: boolean }
  | { type: "remove"; id: string };

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Сторона штампа и стикера по умолчанию. */
export const WB_STAMP = 32;
export const WB_NOTE = 200;
export const WB_TEXT_SIZES = { s: 14, m: 18, l: 24 } as const;

const ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";
/** Ключ нового элемента: 12 случайных знаков, совпадение двух ключей на одной доске не встретить. */
export function newId(): string {
  const bytes = new Uint8Array(12);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) crypto.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  return Array.from(bytes, (byte) => ALPHABET[byte % ALPHABET.length]).join("");
}

export const round = (value: number): number => Math.round(value * 10) / 10;

export function parsePoints(points: string | undefined): [number, number][] {
  if (!points) return [];
  return points
    .split(" ")
    .map((pair) => pair.split(",").map(Number) as [number, number])
    .filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y));
}

/** Плавная линия через точки: дуги между серединами отрезков. Две точки дают прямую, одна точку. */
export function pathOf(points: readonly (readonly [number, number])[]): string {
  if (points.length === 0) return "";
  const [first, ...rest] = points as [readonly [number, number], ...(readonly [number, number])[]];
  if (rest.length === 0) return `M${first[0]} ${first[1]}l0.01 0`;
  if (rest.length === 1) return `M${first[0]} ${first[1]}L${rest[0]![0]} ${rest[0]![1]}`;
  let d = `M${first[0]} ${first[1]}`;
  for (let i = 1; i < points.length - 1; i++) {
    const [x, y] = points[i]!;
    const [nx, ny] = points[i + 1]!;
    d += `Q${x} ${y} ${round((x + nx) / 2)} ${round((y + ny) / 2)}`;
  }
  const last = points[points.length - 1]!;
  return `${d}L${last[0]} ${last[1]}`;
}

/** Убрать точки, без которых линия почти та же (Рамер, Дуглас, Пекер): рисунок в базе в несколько раз короче. */
export function simplify(points: [number, number][], tolerance: number): [number, number][] {
  if (points.length < 3) return points;
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack: [number, number][] = [[0, points.length - 1]];
  while (stack.length) {
    const [from, to] = stack.pop()!;
    const [ax, ay] = points[from]!;
    const [bx, by] = points[to]!;
    const length = Math.hypot(bx - ax, by - ay) || 1;
    let worst = 0;
    let at = -1;
    for (let i = from + 1; i < to; i++) {
      const [px, py] = points[i]!;
      const distance = Math.abs((bx - ax) * (ay - py) - (ax - px) * (by - ay)) / length;
      if (distance > worst) [worst, at] = [distance, i];
    }
    if (worst > tolerance && at > 0) {
      keep[at] = 1;
      stack.push([from, at], [at, to]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

const middle = (rect: Rect): [number, number] => [rect.x + rect.w / 2, rect.y + rect.h / 2];
export const inside = (rect: Rect, x: number, y: number): boolean => x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
export const intersects = (a: Rect, b: Rect): boolean => a.x <= b.x + b.w && b.x <= a.x + a.w && a.y <= b.y + b.h && b.y <= a.y + a.h;

/** Высота надписи заранее неизвестна: её даёт текст. Для рамки выделения и попадания хватает оценки по числу строк. */
function textHeight(item: WhiteboardItem): number {
  const size = WB_TEXT_SIZES[item.size ?? "m"];
  const width = item.w ?? 240;
  const lines = (item.text ?? "").split("\n").reduce((sum, line) => sum + Math.max(1, Math.ceil((line.length * size * 0.56) / width)), 0);
  return Math.max(1, lines) * Math.round(size * 1.4);
}

/** Точка на рамке элемента по дороге от его середины к точке `(x, y)`: отсюда выходит привязанная линия. */
function edgePoint(rect: Rect, x: number, y: number, gap = LINE_GAP): [number, number] {
  const [cx, cy] = middle(rect);
  const dx = x - cx;
  const dy = y - cy;
  if (dx === 0 && dy === 0) return [cx, cy];
  const scale = Math.min(rect.w / 2 / Math.abs(dx || 1e-9), rect.h / 2 / Math.abs(dy || 1e-9));
  if (scale >= 1) return [cx, cy]; // точка внутри элемента
  const distance = Math.hypot(dx, dy);
  const out = scale + gap / distance;
  return [round(cx + dx * out), round(cy + dy * out)];
}

export interface LineEnds {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** Ломаная: первый отрезок идёт по горизонтали `h` или по вертикали `v` */
  turn?: "h" | "v";
}

/** Зазор между рамкой элемента и концом привязанной линии. */
const LINE_GAP = 6;

/**
 * Концы линии. Привязанный конец прямой стоит на рамке своего элемента и смотрит на другой конец.
 * У ломаной он выходит из середины стороны: из той, с которой между элементами есть просвет.
 */
export function lineEnds(item: WhiteboardItem, byId: ReadonlyMap<string, WhiteboardItem>): LineEnds {
  const from = item.from ? byId.get(item.from) : undefined;
  const to = item.to ? byId.get(item.to) : undefined;
  const a = from && from.type !== "line" ? boundsOf(from, byId) : undefined;
  const b = to && to.type !== "line" ? boundsOf(to, byId) : undefined;
  const start: [number, number] = a ? middle(a) : [item.x, item.y];
  const end: [number, number] = b ? middle(b) : [item.x2 ?? item.x, item.y2 ?? item.y];
  if (item.route === "elbow") {
    // Свободный конец это точка: прямоугольник без размера
    const ra = a ?? { x: start[0], y: start[1], w: 0, h: 0 };
    const rb = b ?? { x: end[0], y: end[1], w: 0, h: 0 };
    const gapX = Math.max(rb.x - (ra.x + ra.w), ra.x - (rb.x + rb.w));
    const gapY = Math.max(rb.y - (ra.y + ra.h), ra.y - (rb.y + rb.h));
    const turn = gapX >= gapY ? "h" : "v";
    const side = (rect: Rect | undefined, own: [number, number], other: [number, number]): [number, number] => {
      if (!rect) return own;
      if (turn === "h") return [other[0] >= own[0] ? rect.x + rect.w + LINE_GAP : rect.x - LINE_GAP, own[1]];
      return [own[0], other[1] >= own[1] ? rect.y + rect.h + LINE_GAP : rect.y - LINE_GAP];
    };
    const [x1, y1] = side(a, start, end);
    const [x2, y2] = side(b, end, start);
    return { x1: round(x1), y1: round(y1), x2: round(x2), y2: round(y2), turn };
  }
  const [x1, y1] = a ? edgePoint(a, end[0], end[1]) : start;
  const [x2, y2] = b ? edgePoint(b, start[0], start[1]) : end;
  return { x1, y1, x2, y2 };
}

/** Точки линии по её концам: две у прямой, четыре у ломаной, поворот посередине. */
export function linePoints({ x1, y1, x2, y2, turn }: LineEnds): [number, number][] {
  if (turn === "h") {
    const mid = round((x1 + x2) / 2);
    return [[x1, y1], [mid, y1], [mid, y2], [x2, y2]];
  }
  if (turn === "v") {
    const mid = round((y1 + y2) / 2);
    return [[x1, y1], [x1, mid], [x2, mid], [x2, y2]];
  }
  return [[x1, y1], [x2, y2]];
}

/** Куда смотрит конец линии: угол последнего отрезка ненулевой длины, с конца или с начала. */
export function lineAngle(points: readonly (readonly [number, number])[], atEnd: boolean): number {
  const list = atEnd ? points : [...points].reverse();
  for (let i = list.length - 1; i > 0; i--) {
    const [x, y] = list[i]!;
    const [px, py] = list[i - 1]!;
    if (x !== px || y !== py) return Math.atan2(y - py, x - px);
  }
  return 0;
}

/** Прямоугольник, который занимает элемент. */
export function boundsOf(item: WhiteboardItem, byId?: ReadonlyMap<string, WhiteboardItem>): Rect {
  if (item.type === "line") {
    const { x1, y1, x2, y2 } = byId ? lineEnds(item, byId) : { x1: item.x, y1: item.y, x2: item.x2 ?? item.x, y2: item.y2 ?? item.y };
    return { x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x2 - x1), h: Math.abs(y2 - y1) };
  }
  if (item.type === "stamp") return { x: item.x, y: item.y, w: WB_STAMP, h: WB_STAMP };
  if (item.type === "text") return { x: item.x, y: item.y, w: item.w ?? 240, h: item.h ?? textHeight(item) };
  return { x: item.x, y: item.y, w: item.w ?? WB_NOTE, h: item.h ?? WB_NOTE };
}

export function unionOf(items: readonly WhiteboardItem[], byId?: ReadonlyMap<string, WhiteboardItem>): Rect | undefined {
  let box: Rect | undefined;
  for (const item of items) {
    const rect = boundsOf(item, byId);
    if (!box) box = { ...rect };
    else {
      const right = Math.max(box.x + box.w, rect.x + rect.w);
      const bottom = Math.max(box.y + box.h, rect.y + rect.h);
      box.x = Math.min(box.x, rect.x);
      box.y = Math.min(box.y, rect.y);
      box.w = right - box.x;
      box.h = bottom - box.y;
    }
  }
  return box;
}

const LAYER = { section: 0, stamp: 2 } as const;
const layerOf = (item: WhiteboardItem): number => (item.type === "section" ? LAYER.section : item.type === "stamp" ? LAYER.stamp : 1);
/** Порядок отрисовки: области, потом всё по `z`, сверху штампы. */
export const byOrder = (a: WhiteboardItem, b: WhiteboardItem): number => layerOf(a) - layerOf(b) || (a.z ?? 0) - (b.z ?? 0) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

const holdsStamps = (item: WhiteboardItem): boolean => item.type === "note" || item.type === "shape" || item.type === "text" || item.type === "table" || item.type === "image";

/**
 * Что едет вместе с выбранным: всё, что лежит в выбранной области, и штампы на выбранных стикерах.
 * Принадлежность считается по месту в момент действия, а не хранится: штамп, который сдвинули со стикера, больше не его голос.
 */
export function carried(ids: ReadonlySet<string>, items: readonly WhiteboardItem[]): Set<string> {
  const all = new Set(ids);
  for (const section of items) {
    if (section.type !== "section" || !ids.has(section.id)) continue;
    const area = boundsOf(section);
    for (const item of items) {
      if (all.has(item.id) || item.id === section.id) continue;
      const rect = boundsOf(item);
      if (inside(area, rect.x + rect.w / 2, rect.y + rect.h / 2)) all.add(item.id);
    }
  }
  for (const holder of items) {
    if (!all.has(holder.id) || !holdsStamps(holder)) continue;
    const area = boundsOf(holder);
    for (const stamp of items) if (stamp.type === "stamp" && !all.has(stamp.id) && inside(area, stamp.x + WB_STAMP / 2, stamp.y + WB_STAMP / 2)) all.add(stamp.id);
  }
  return all;
}

/** Сдвиг элемента: у линии едут оба конца. */
export function shifted(item: WhiteboardItem, dx: number, dy: number): Partial<WhiteboardItem> {
  const patch: Partial<WhiteboardItem> = { x: round(item.x + dx), y: round(item.y + dy) };
  if (item.type === "line") {
    patch.x2 = round((item.x2 ?? item.x) + dx);
    patch.y2 = round((item.y2 ?? item.y) + dy);
  }
  return patch;
}

export interface WhiteboardVotes {
  /** Ключ стикера или фигуры */
  id: string;
  text: string;
  /** Сколько штампов лежит на элементе */
  votes: number;
  /** Сами штампы, как их положили: «👍», «❤️» */
  emojis: string[];
  /** Кто положил элемент */
  author?: WhiteboardPerson;
}

/**
 * Голоса доски: сколько штампов лежит на каждом стикере и фигуре, от большего к меньшему. Штамп считается голосом
 * за элемент, на котором лежит его середина. `within` оставляет только элементы внутри этой области.
 */
export function whiteboardVotes(items: readonly WhiteboardItem[], within?: WhiteboardItem): WhiteboardVotes[] {
  const area = within ? boundsOf(within) : undefined;
  const stamps = items.filter((item) => item.type === "stamp");
  // Штамп один, а стикеры могут лежать внахлёст: голос получает верхний
  const holders = items.filter((item) => item.type === "note" || item.type === "shape").sort(byOrder);
  const votes = new Map<string, string[]>();
  for (const stamp of stamps) {
    const [x, y] = [stamp.x + WB_STAMP / 2, stamp.y + WB_STAMP / 2];
    for (let i = holders.length - 1; i >= 0; i--) {
      if (!inside(boundsOf(holders[i]!), x, y)) continue;
      const list = votes.get(holders[i]!.id) ?? [];
      list.push(stamp.emoji ?? "👍");
      votes.set(holders[i]!.id, list);
      break;
    }
  }
  return holders
    .filter((item) => {
      if (!area) return true;
      const rect = boundsOf(item);
      return inside(area, rect.x + rect.w / 2, rect.y + rect.h / 2);
    })
    .map((item) => ({ id: item.id, text: item.text ?? "", votes: votes.get(item.id)?.length ?? 0, emojis: votes.get(item.id) ?? [], author: item.author }))
    .sort((a, b) => b.votes - a.votes);
}

const GAP = 16;
const PAD = 24;
/** Разложить стикеры области сеткой, лучшие первыми. Штампы едут со своими стикерами, область растёт вниз, если не хватило места. */
export function arrangeByVotes(section: WhiteboardItem, items: readonly WhiteboardItem[]): WhiteboardChange[] {
  const area = boundsOf(section);
  const ranked = whiteboardVotes(items, section);
  const byId = new Map(items.map((item) => [item.id, item]));
  const holders = ranked.map((row) => byId.get(row.id)!).filter((item) => item.type === "note");
  if (holders.length === 0) return [];
  const cell = Math.max(...holders.map((item) => item.w ?? WB_NOTE));
  const columns = Math.max(1, Math.floor((area.w - PAD * 2 + GAP) / (cell + GAP)));
  const changes: WhiteboardChange[] = [];
  let y = area.y + PAD;
  for (let start = 0; start < holders.length; start += columns) {
    const row = holders.slice(start, start + columns);
    row.forEach((item, i) => {
      const x = area.x + PAD + i * (cell + GAP);
      const [dx, dy] = [x - item.x, y - item.y];
      if (dx === 0 && dy === 0) return;
      for (const id of carried(new Set([item.id]), items)) changes.push({ type: "set", id, patch: shifted(byId.get(id)!, dx, dy) });
    });
    y += Math.max(...row.map((item) => item.h ?? WB_NOTE)) + GAP;
  }
  const height = y - GAP + PAD - area.y;
  if (height > area.h) changes.push({ type: "set", id: section.id, patch: { h: round(height) } });
  return changes;
}

/**
 * Список элементов после изменений из `onChange` доски: для `withOptimisticUpdate`, пока приложение сохраняет действие.
 * Сам список не меняется, возвращается новый.
 */
export function applyWhiteboardChanges(items: readonly WhiteboardItem[], changes: readonly WhiteboardChange[]): WhiteboardItem[] {
  const map = new Map(items.map((item) => [item.id, item]));
  for (const change of changes) {
    if (change.type === "add") map.set(change.item.id, change.item);
    else if (change.type === "remove") map.delete(change.id);
    else {
      const item = map.get(change.id);
      if (item) map.set(change.id, { ...item, ...change.patch });
    }
  }
  return [...map.values()];
}

/** Изменение уже видно в списке приложения: показывать его поверх больше не нужно. */
export function reflected(change: WhiteboardChange, byId: ReadonlyMap<string, WhiteboardItem>): boolean {
  if (change.type === "add") return byId.has(change.item.id);
  if (change.type === "remove") return !byId.has(change.id);
  const item = byId.get(change.id) as Record<string, unknown> | undefined;
  return !item || Object.entries(change.patch).every(([key, value]) => item[key] === value);
}

/** Обратное действие для «Отменить»: что вернуть, чтобы доска стала прежней. */
export function inverse(changes: readonly WhiteboardChange[], byId: ReadonlyMap<string, WhiteboardItem>): WhiteboardChange[] {
  const back: WhiteboardChange[] = [];
  for (const change of changes) {
    if (change.type === "add") back.unshift({ type: "remove", id: change.item.id });
    else if (change.type === "remove") {
      const item = byId.get(change.id);
      if (item) back.unshift({ type: "add", item });
    } else {
      const item = byId.get(change.id) as Record<string, unknown> | undefined;
      if (!item) continue;
      const patch: Record<string, unknown> = {};
      // Поля раньше не было: возвращаем значение по умолчанию. `undefined` до сервера не доедет, и поле осталось бы новым
      const defaults: Record<string, unknown> = { text: "", from: "", to: "", z: 0, tone: item.type === "note" ? "yellow" : "gray", shape: "rect", size: "m", arrow: "end", route: "straight", w: item.type === "text" ? 240 : WB_NOTE, h: WB_NOTE, x2: item.x, y2: item.y, width: 3, emoji: "👍", points: "" };
      for (const key of Object.keys(change.patch)) patch[key] = item[key] ?? defaults[key];
      back.unshift({ type: "set", id: change.id, patch });
    }
  }
  return back;
}

/** Копии элементов с новыми ключами и сдвигом: вставка, дублирование, шаблон. Привязки линий внутри набора сохраняются. */
export function cloned(items: readonly WhiteboardItem[], dx: number, dy: number, z: number, author?: WhiteboardPerson): WhiteboardItem[] {
  const ids = new Map(items.map((item) => [item.id, newId()]));
  return [...items].sort(byOrder).map((item, i) => ({
    ...item,
    ...shifted(item, dx, dy),
    id: ids.get(item.id)!,
    z: z + i,
    ...(item.type === "line" ? { from: (item.from && ids.get(item.from)) || "", to: (item.to && ids.get(item.to)) || "" } : {}),
    ...(author ? { author } : {}),
  }));
}

/**
 * Копии элементов с новыми ключами: шаблон для новой доски или копия доски целиком. Привязки линий внутри набора
 * сохраняются, место остаётся прежним. Сам список не меняется, возвращается новый.
 */
export function copyWhiteboardItems(items: readonly WhiteboardItem[]): WhiteboardItem[] {
  return cloned(items, 0, 0, 1);
}

export type WhiteboardArrange = "left" | "center" | "right" | "top" | "middle" | "bottom" | "spread-x" | "spread-y" | "grid";

/**
 * Выровнять выбранное: по краю, по середине, через равные промежутки или сеткой. Двигаются выбранные элементы, кроме линий:
 * привязанная линия идёт за своими элементами сама. Штампы едут со своим стикером, содержимое области с областью.
 */
export function arranged(ids: ReadonlySet<string>, items: readonly WhiteboardItem[], how: WhiteboardArrange): WhiteboardChange[] {
  const byId = new Map(items.map((item) => [item.id, item]));
  const owned = new Set<string>();
  const units: { rect: Rect; ids: string[] }[] = [];
  // Сначала области, потом остальное, штампы последними: то, что уже едет с областью или стикером, отдельно не считается
  for (const item of items.filter((one) => ids.has(one.id) && one.type !== "line").sort((a, b) => layerOf(a) - layerOf(b))) {
    if (owned.has(item.id)) continue;
    const group = [...carried(new Set([item.id]), items)].filter((id) => !owned.has(id));
    for (const id of group) owned.add(id);
    units.push({ rect: boundsOf(item), ids: group });
  }
  if (units.length < 2) return [];
  const left = Math.min(...units.map((unit) => unit.rect.x));
  const top = Math.min(...units.map((unit) => unit.rect.y));
  const right = Math.max(...units.map((unit) => unit.rect.x + unit.rect.w));
  const bottom = Math.max(...units.map((unit) => unit.rect.y + unit.rect.h));
  const place = new Map<(typeof units)[number], [number, number]>();
  if (how === "spread-x" || how === "spread-y") {
    const [at, size] = how === "spread-x" ? (["x", "w"] as const) : (["y", "h"] as const);
    const sorted = [...units].sort((a, b) => a.rect[at] + a.rect[size] / 2 - (b.rect[at] + b.rect[size] / 2));
    const span = how === "spread-x" ? right - left : bottom - top;
    const gap = (span - sorted.reduce((sum, unit) => sum + unit.rect[size], 0)) / (sorted.length - 1);
    let next = how === "spread-x" ? left : top;
    for (const unit of sorted) {
      place.set(unit, how === "spread-x" ? [next, unit.rect.y] : [unit.rect.x, next]);
      next += unit.rect[size] + gap;
    }
  } else if (how === "grid") {
    const [w, h] = [Math.max(...units.map((unit) => unit.rect.w)), Math.max(...units.map((unit) => unit.rect.h))];
    // Порядок чтения: строками сверху вниз, в строке слева направо
    const sorted = [...units].sort((a, b) => Math.round((a.rect.y - top) / (h + GAP)) - Math.round((b.rect.y - top) / (h + GAP)) || a.rect.x - b.rect.x);
    const columns = Math.ceil(Math.sqrt(sorted.length));
    sorted.forEach((unit, i) => place.set(unit, [left + (i % columns) * (w + GAP), top + Math.floor(i / columns) * (h + GAP)]));
  } else {
    for (const unit of units) {
      const { x, y, w, h } = unit.rect;
      place.set(unit, how === "left" ? [left, y] : how === "center" ? [(left + right - w) / 2, y] : how === "right" ? [right - w, y] : how === "top" ? [x, top] : how === "middle" ? [x, (top + bottom - h) / 2] : [x, bottom - h]);
    }
  }
  const changes: WhiteboardChange[] = [];
  for (const unit of units) {
    const [x, y] = place.get(unit)!;
    const [dx, dy] = [round(x - unit.rect.x), round(y - unit.rect.y)];
    if (dx === 0 && dy === 0) continue;
    for (const id of unit.ids) changes.push({ type: "set", id, patch: shifted(byId.get(id)!, dx, dy) });
  }
  return changes;
}

/** Направляющая при переносе: вертикальная линия на `at` по оси x или горизонтальная по оси y, от `from` до `to` вдоль неё. */
export interface WhiteboardGuide {
  axis: "x" | "y";
  at: number;
  from: number;
  to: number;
}

/**
 * Прилипание при переносе: край или середина переносимого встаёт на край или середину соседа, если до него не дальше `reach`.
 * Возвращает поправку к сдвигу и направляющие, которые показывают, к чему прилипло.
 */
export function snapped(box: Rect, targets: readonly Rect[], reach: number): { dx: number; dy: number; guides: WhiteboardGuide[] } {
  const marks = (start: number, size: number) => [start, start + size / 2, start + size];
  const nearest = (at: "x" | "y", size: "w" | "h") => {
    let best: { delta: number; line: number; rects: Rect[] } | undefined;
    for (const target of targets) {
      for (const theirs of marks(target[at], target[size])) {
        for (const mine of marks(box[at], box[size])) {
          const delta = theirs - mine;
          if (Math.abs(delta) > reach) continue;
          if (!best || Math.abs(delta) < Math.abs(best.delta) - 0.01) best = { delta, line: theirs, rects: [target] };
          else if (Math.abs(delta - best.delta) < 0.01 && Math.abs(theirs - best.line) < 0.01 && !best.rects.includes(target)) best.rects.push(target);
        }
      }
    }
    return best;
  };
  const [x, y] = [nearest("x", "w"), nearest("y", "h")];
  const [dx, dy] = [x?.delta ?? 0, y?.delta ?? 0];
  const guides: WhiteboardGuide[] = [];
  // Линия тянется вдоль всех, кто на ней стоит: и переносимого, и соседей
  if (x) guides.push({ axis: "x", at: x.line, from: Math.min(box.y + dy, ...x.rects.map((rect) => rect.y)), to: Math.max(box.y + dy + box.h, ...x.rects.map((rect) => rect.y + rect.h)) });
  if (y) guides.push({ axis: "y", at: y.line, from: Math.min(box.x + dx, ...y.rects.map((rect) => rect.x)), to: Math.max(box.x + dx + box.w, ...y.rects.map((rect) => rect.x + rect.w)) });
  return { dx, dy, guides };
}

/** Новая таблица: три столбца и три строки. Больше `maxRows` строк и `maxCols` столбцов доска добавить не даёт. */
export const WB_TABLE = { cols: 3, rows: 3, col: 140, row: 40, maxCols: 10, maxRows: 30 } as const;

/** Ячейки таблицы из её текста: строки одной длины, не меньше одной ячейки. */
export function tableCells(text: string | undefined): string[][] {
  const rows = (text ?? "").split("\n").map((row) => row.split("\t"));
  const cols = Math.max(1, ...rows.map((row) => row.length));
  return rows.map((row) => [...row, ...Array<string>(cols - row.length).fill("")]);
}

/** Текст таблицы из её ячеек. Табуляция и перевод строки внутри ячейки становятся пробелом: ими разделены сами ячейки. */
export const tableText = (cells: readonly (readonly string[])[]): string => cells.map((row) => row.map((cell) => cell.replace(/[\t\n\r]+/g, " ")).join("\t")).join("\n");

export type WhiteboardTableEdit = "row-above" | "row-below" | "row-remove" | "col-left" | "col-right" | "col-remove";

/**
 * Вставить или убрать строку или столбец. `at` это ячейка, рядом с которой меняем: строка встаёт над ней или под ней,
 * столбец слева или справа от неё, убирается её строка или столбец. Без `at` меняется край таблицы: строка встаёт
 * последней, столбец крайним справа. Размер таблицы растёт и сжимается на столько же, сколько занимает строка или
 * столбец. Когда менять нечего, возвращает `undefined`.
 */
export function tableChange(item: WhiteboardItem, edit: WhiteboardTableEdit, at?: readonly [row: number, col: number]): Partial<WhiteboardItem> | undefined {
  const cells = tableCells(item.text);
  const [rows, cols] = [cells.length, cells[0]!.length];
  const { w, h } = boundsOf(item);
  const [row, col] = [Math.min(at?.[0] ?? rows - 1, rows - 1), Math.min(at?.[1] ?? cols - 1, cols - 1)];
  if (edit === "row-above" || edit === "row-below") {
    if (rows >= WB_TABLE.maxRows) return undefined;
    cells.splice(edit === "row-below" ? row + 1 : row, 0, Array<string>(cols).fill(""));
    return { text: tableText(cells), h: round(h + h / rows) };
  }
  if (edit === "row-remove") {
    if (rows <= 1) return undefined;
    cells.splice(row, 1);
    return { text: tableText(cells), h: round(h - h / rows) };
  }
  if (edit === "col-left" || edit === "col-right") {
    if (cols >= WB_TABLE.maxCols) return undefined;
    for (const line of cells) line.splice(edit === "col-right" ? col + 1 : col, 0, "");
    return { text: tableText(cells), w: round(w + w / cols) };
  }
  if (cols <= 1) return undefined;
  for (const line of cells) line.splice(col, 1);
  return { text: tableText(cells), w: round(w - w / cols) };
}
