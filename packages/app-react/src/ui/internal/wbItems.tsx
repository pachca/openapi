import { memo, useLayoutEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { useFileSrc } from "../../files.js";
import { Avatar } from "../Avatar.js";
import { Icon } from "../Icon.js";
import { cx } from "./cx.js";
import { WB_NOTE, WB_STAMP, WB_TEXT_SIZES, lineAngle, linePoints, parsePoints, pathOf, tableCells, type LineEnds, type WhiteboardItem, type WhiteboardShape } from "./wbModel.js";

/** Текст стикера и фигуры сжимается, пока помещается: от 18 до 10. Высоту поля ввода даёт его текст. */
function fitText(box: HTMLElement | null): void {
  const text = box?.firstElementChild as HTMLElement | null;
  if (!box || !text) return;
  for (let size = 18; size >= 10; size--) {
    text.style.fontSize = `${size}px`;
    if (text instanceof HTMLTextAreaElement) {
      text.style.height = "auto";
      text.style.height = `${text.scrollHeight}px`;
    }
    if (text.scrollHeight <= box.clientHeight && text.scrollWidth <= box.clientWidth) break;
  }
}

interface EditorProps {
  value: string;
  label: string;
  placeholder?: string;
  /** Одна строка: Enter заканчивает правку */
  single?: boolean;
  /** Ячейка таблицы: Tab ведёт в соседнюю ячейку, Enter в ячейку ниже */
  cell?: boolean;
  onInput?: () => void;
  /** `next`: сотрудник нажал Ctrl+Enter и ждёт следующий такой же элемент. `move`: куда он ушёл из ячейки таблицы */
  onDone: (text: string, next: boolean, move?: CellMove) => void;
}

/** Куда сотрудник ушёл из ячейки: Tab вправо, Shift+Tab влево, Enter вниз. */
export type CellMove = "right" | "left" | "down";

/** Поле правки на месте текста элемента. Щелчок мимо, Escape и Ctrl+Enter сохраняют. */
function Editor({ value, label, placeholder, single, cell, onInput, onDone }: EditorProps) {
  const field = useRef<HTMLTextAreaElement>(null);
  const finished = useRef(false);
  useLayoutEffect(() => {
    const element = field.current;
    if (!element) return;
    element.focus({ preventScroll: true });
    element.setSelectionRange(element.value.length, element.value.length);
    input();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Поле ячейки высотой в свой текст: ячейка ставит его по середине, как и готовую запись
  const input = () => {
    const element = field.current;
    if (cell && element) {
      element.style.height = "auto";
      element.style.height = `${element.scrollHeight}px`;
    }
    onInput?.();
  };
  const finish = (next: boolean, move?: CellMove) => {
    if (finished.current) return;
    finished.current = true;
    onDone(field.current?.value ?? value, next, move);
  };
  return (
    <textarea
      ref={field}
      className="pui-wb-editor"
      aria-label={label}
      placeholder={placeholder}
      rows={1}
      maxLength={600}
      defaultValue={value}
      onInput={input}
      onBlur={() => finish(false)}
      onPointerDown={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (cell && (event.key === "Tab" || (event.key === "Enter" && !event.metaKey && !event.ctrlKey))) {
          event.preventDefault();
          finish(false, event.key === "Enter" ? "down" : event.shiftKey ? "left" : "right");
          return;
        }
        if (event.key === "Escape" || (single && event.key === "Enter") || (event.key === "Enter" && (event.metaKey || event.ctrlKey))) {
          event.preventDefault();
          finish(event.key === "Enter" && !single);
        }
      }}
    />
  );
}

const SHAPES: Record<WhiteboardShape, ReactNode> = {
  rect: <rect x="1" y="1" width="98" height="98" rx="4" />,
  round: <rect x="1" y="1" width="98" height="98" rx="50" />,
  ellipse: <ellipse cx="50" cy="50" rx="49" ry="49" />,
  diamond: <polygon points="50,1 99,50 50,99 1,50" />,
  triangle: <polygon points="50,2 99,98 1,98" />,
};

/** Контур фигуры растянут на её прямоугольник, толщина линии от размера не зависит. */
export function ShapeOutline({ shape }: { shape: WhiteboardShape }) {
  return (
    <svg className="pui-wb-shape-outline" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      {SHAPES[shape]}
    </svg>
  );
}

/** Ход линии значком: прямая или ломаная под прямым углом. */
export function RouteOutline({ route }: { route: "straight" | "elbow" }) {
  return (
    <svg className="pui-wb-route-outline" viewBox="0 0 20 16" aria-hidden="true">
      <path d={route === "elbow" ? "M3 13H10V3H17" : "M3 13L17 3"} />
    </svg>
  );
}

export interface WbItemProps {
  item: WhiteboardItem;
  /** Концы линии с учётом привязки: считает доска */
  ends?: LineEnds;
  selected?: boolean;
  editing?: boolean;
  /** Штампов на стикере: с двух видно числом */
  votes?: number;
  /** Подпись области справа от заголовка: «5 стикеров · 12 голосов» */
  summary?: string;
  /** Ручки размера: элемент выбран один и его можно менять */
  handles?: boolean;
  /** Ластик прошёл по рисунку: он бледнеет, пока палец не отпустили */
  fading?: boolean;
  /** Ячейка таблицы, в которой стоит сотрудник: строка и столбец с нуля */
  cell?: readonly [row: number, col: number] | undefined;
  /** Адрес картинки: из элемента или тот, что доска держит у себя, пока приложение не вернуло свой */
  picture?: string | undefined;
  onEdit?: (id: string, text: string, next: boolean) => void;
  onCell?: (id: string, row: number, col: number, text: string, move?: CellMove) => void;
}

/** Картинка элемента. Адрес файла приложения держит `useFileSrc`: новый адрес того же файла её не перекачивает. */
function Picture({ src }: { src: string | undefined }) {
  const file = useFileSrc(src);
  if (!file.src) {
    return (
      <span className="pui-wb-image-none">
        <Icon name="image" size={24} />
      </span>
    );
  }
  return (
    <img
      className="pui-wb-image-picture"
      src={file.src}
      alt=""
      draggable={false}
      onError={(event) => {
        // Свежего адреса нет: картинка действительно не загрузилась, остаётся серая плитка под ней
        if (!file.onError(event)) event.currentTarget.hidden = true;
      }}
      onLoad={(event) => void (event.currentTarget.hidden = false)}
    />
  );
}

const CORNERS = ["nw", "ne", "sw", "se"] as const;
const SIDES = ["w", "e"] as const;
function Handles({ sides }: { sides: readonly string[] }) {
  return (
    <>
      {sides.map((side) => (
        <span key={side} className={`pui-wb-handle pui-wb-handle-${side}`} data-wb-handle={side} />
      ))}
    </>
  );
}

const ARROW = 11;
function head(x: number, y: number, angle: number): string {
  const wing = (turn: number) => `${x - ARROW * Math.cos(angle + turn)} ${y - ARROW * Math.sin(angle + turn)}`;
  return `M${wing(0.45)}L${x} ${y}L${wing(-0.45)}`;
}

/** Элемент доски в её координатах. Попадание указателя доска узнаёт по `data-wb-id`. */
export const WbItem = memo(function WbItem({ item, ends, selected, editing, votes = 0, summary, handles, fading, cell, picture, onEdit, onCell }: WbItemProps) {
  const body = useRef<HTMLDivElement>(null);
  const { id, type, x, y } = item;
  const tone = item.tone ?? (type === "note" ? "yellow" : "gray");
  useLayoutEffect(() => {
    if (type === "note" || type === "shape") fitText(body.current);
  }, [type, item.text, item.w, item.h, editing]);
  const fit = () => fitText(body.current);
  const common = { "data-wb-id": id, "data-selected": selected || undefined, "data-fading": fading || undefined };
  const done = (text: string, next: boolean) => onEdit?.(id, text, next);

  if (type === "line") {
    const at = ends ?? { x1: x, y1: y, x2: item.x2 ?? x, y2: item.y2 ?? y };
    const { x1, y1, x2, y2 } = at;
    const points = linePoints(at);
    const path = `M${points.map(([px, py]) => `${px} ${py}`).join("L")}`;
    const arrow = item.arrow ?? "end";
    const d = `${path}${arrow !== "none" ? head(x2, y2, lineAngle(points, true)) : ""}${arrow === "both" ? head(x1, y1, lineAngle(points, false)) : ""}`;
    return (
      <>
        <svg className={cx("pui-wb-item pui-wb-line", `pui-wb-${tone}`)} {...common} aria-label={item.text ? `Линия: ${item.text}` : "Линия"}>
          <path className="pui-wb-hit" d={path} />
          <path className="pui-wb-stroke" d={d} />
        </svg>
        {/* Подпись сидит на середине линии и едет вместе с ней: «да» и «нет» у условия в схеме */}
        {(editing || item.text) && (
          <div className={cx("pui-wb-item pui-wb-line-label", `pui-wb-${tone}`)} data-wb-id={id} style={{ left: (x1 + x2) / 2, top: (y1 + y2) / 2 }}>
            {editing ? <Editor value={item.text ?? ""} label="Подпись линии" placeholder="Подпись" single onDone={done} /> : item.text}
          </div>
        )}
      </>
    );
  }
  if (type === "draw") {
    const d = pathOf(parsePoints(item.points));
    const width = item.width ?? 3;
    return (
      <svg className={cx("pui-wb-item pui-wb-draw", `pui-wb-${tone}`, width >= 10 && "pui-wb-marker")} {...common} style={{ left: x, top: y }} aria-label="Рисунок">
        <path className="pui-wb-hit" d={d} style={{ strokeWidth: Math.max(14, width + 8) }} />
        <path className="pui-wb-stroke" d={d} style={{ strokeWidth: width }} />
      </svg>
    );
  }
  if (type === "stamp") {
    return (
      <div className="pui-wb-item pui-wb-stamp" {...common} style={{ left: x, top: y, width: WB_STAMP, height: WB_STAMP }} title={item.author?.name} aria-label={`Штамп ${item.emoji ?? "👍"}${item.author ? `, ${item.author.name}` : ""}`}>
        <span className="pui-wb-stamp-emoji">{item.emoji ?? "👍"}</span>
        {item.author && <Avatar className="pui-wb-stamp-by" name={item.author.name} src={item.author.src} size={20} decorative />}
      </div>
    );
  }
  if (type === "section") {
    const style: CSSProperties = { left: x, top: y, width: item.w ?? 520, height: item.h ?? 360 };
    return (
      <div className={cx("pui-wb-item pui-wb-section", `pui-wb-${tone}`)} {...common} style={style} role="group" aria-label={item.text || "Область"}>
        <div className="pui-wb-section-head">
          {editing ? (
            <Editor value={item.text ?? ""} label="Заголовок области" placeholder="Заголовок" single onDone={done} />
          ) : (
            <span className="pui-wb-section-title">{item.text || "Область"}</span>
          )}
          {summary && !editing && <span className="pui-wb-section-note">{summary}</span>}
        </div>
        <svg className="pui-wb-section-frame" aria-hidden="true">
          <rect className="pui-wb-hit" width="100%" height="100%" rx="12" />
        </svg>
        {handles && <Handles sides={CORNERS} />}
      </div>
    );
  }
  if (type === "text") {
    return (
      <div className={cx("pui-wb-item pui-wb-text", `pui-wb-${tone}`)} {...common} style={{ left: x, top: y, width: item.w ?? 240, fontSize: WB_TEXT_SIZES[item.size ?? "m"] }}>
        {editing ? <Editor value={item.text ?? ""} label="Надпись" placeholder="Текст" onInput={() => autoHeight(body.current)} onDone={done} /> : item.text}
        <span ref={body} hidden />
        {handles && !editing && <Handles sides={SIDES} />}
      </div>
    );
  }
  const style: CSSProperties = { left: x, top: y, width: item.w ?? WB_NOTE, height: item.h ?? WB_NOTE };
  if (type === "table") {
    const cells = tableCells(item.text);
    return (
      <div className={cx("pui-wb-item pui-wb-table", `pui-wb-${tone}`)} {...common} style={style} role="table" aria-label="Таблица">
        <div className="pui-wb-table-grid" style={{ gridTemplateColumns: `repeat(${cells[0]!.length}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${cells.length}, minmax(0, 1fr))` }}>
          {cells.map((row, r) =>
            row.map((value, c) => {
              const active = cell?.[0] === r && cell[1] === c;
              return (
                <div key={`${r}:${c}`} className="pui-wb-cell" role="cell" data-wb-cell={`${r},${c}`} data-head={r === 0 || undefined} data-active={(active && selected) || undefined}>
                  {editing && active ? <Editor value={value} label={`Ячейка: строка ${r + 1}, столбец ${c + 1}`} cell onDone={(text, _next, move) => onCell?.(id, r, c, text, move)} /> : <span className="pui-wb-cell-text">{value}</span>}
                </div>
              );
            })
          )}
        </div>
        {handles && <Handles sides={CORNERS} />}
      </div>
    );
  }
  if (type === "image") {
    return (
      <div className="pui-wb-item pui-wb-image" {...common} style={style} role="img" aria-label={`Картинка${item.author ? `, ${item.author.name}` : ""}`}>
        <Picture src={picture} />
        {handles && <Handles sides={CORNERS} />}
      </div>
    );
  }
  if (type === "shape") {
    return (
      <div className={cx("pui-wb-item pui-wb-shape", `pui-wb-shape-${item.shape ?? "rect"}`, `pui-wb-${tone}`)} {...common} style={style}>
        <ShapeOutline shape={item.shape ?? "rect"} />
        <div ref={body} className="pui-wb-body">
          {editing ? <Editor value={item.text ?? ""} label="Текст фигуры" onInput={fit} onDone={done} /> : <span className="pui-wb-label">{item.text}</span>}
        </div>
        {handles && <Handles sides={CORNERS} />}
      </div>
    );
  }
  return (
    <div className={cx("pui-wb-item pui-wb-note", `pui-wb-${tone}`)} {...common} style={style}>
      <div ref={body} className="pui-wb-body">
        {editing ? <Editor value={item.text ?? ""} label="Текст стикера" placeholder="Идея" onInput={fit} onDone={done} /> : <span className="pui-wb-label">{item.text}</span>}
      </div>
      {item.author && <span className="pui-wb-author">{item.author.name}</span>}
      {votes >= 2 && (
        <span className="pui-wb-votes" aria-label={`Штампов: ${votes}`}>
          {votes}
        </span>
      )}
      {handles && <Handles sides={CORNERS} />}
    </div>
  );
});

/** Поле надписи растёт по тексту: оно стоит перед невидимой меткой, по ней его и находим. */
function autoHeight(marker: HTMLElement | null): void {
  const field = marker?.previousElementSibling;
  if (!(field instanceof HTMLTextAreaElement)) return;
  field.style.height = "auto";
  field.style.height = `${field.scrollHeight}px`;
}
