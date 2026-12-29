import { useEffect, useId, useRef, useState, type CSSProperties, type DragEvent, type ReactNode } from "react";
import { Dot } from "./Dot.js";
import { IconButton } from "./IconButton.js";
import { Menu, type MenuItem } from "./Menu.js";
import { Skeleton } from "./Skeleton.js";
import type { Base, Tone } from "./internal/base.js";
import { checkResult } from "./internal/result.js";
import { useBusy } from "./internal/busy.js";
import { cx } from "./internal/cx.js";
import { useEdges } from "./internal/edges.js";
import { pressedItself } from "./internal/press.js";
import { reportError } from "./internal/toasts.js";
import { isTouch } from "./internal/touch.js";

export interface BoardColumn {
  /** Значение, по которому карточка попадает в колонку */
  id: string;
  /** Заголовок колонки */
  title: string;
  /** Цвет кружка перед заголовком */
  tone?: Tone;
  /** Свой цвет кружка вместо `tone`: цвет этапа из цветов тегов Пачки, который выбрали в настройках (`ColorPicker`) */
  color?: string;
  /** Вторая строка под заголовком: сумма этапа, лимит колонки */
  description?: ReactNode;
}

export interface BoardProps<T> extends Base<HTMLDivElement> {
  /** Название доски для экранного диктора: «Заявки» */
  ariaLabel: string;
  /** Карточки всех колонок. Пока `undefined`, доска рисует заготовки */
  items: readonly T[] | undefined;
  /** Колонки слева направо */
  columns: readonly BoardColumn[];
  /** Колонка карточки: `(item) => item.status`. Карточка с другим значением не рисуется */
  columnOf: (item: T) => string;
  /** Чем карточки отличаются: `(item) => item._id` */
  itemKey: (item: T) => string | number;
  /** Содержимое карточки, обычно `BoardCard` */
  card: (item: T) => ReactNode;
  /** Нажатие на карточку или Enter на ней */
  onOpen?: (item: T) => unknown;
  /** Карточку перетащили или переместили из её меню. Верните промис: карточка стоит на новом месте, при отказе вернётся сама */
  onMove?: (item: T, columnId: string) => unknown;
  /** Какие карточки можно перемещать. По умолчанию все */
  canMove?: (item: T) => boolean;
  /** Добавить карточку прямо в колонку: «+» справа в строке названия колонки. Откройте форму, где колонка уже выбрана */
  onAdd?: (columnId: string) => unknown;
  /** Меню «…» колонки рядом с «+»: изменить, переставить, удалить этап. Пункты как у `Menu`, пустой список прячет меню у этой колонки */
  columnMenu?: (column: BoardColumn) => readonly MenuItem[];
  /** В каких колонках есть «+». По умолчанию во всех */
  canAdd?: (columnId: string) => boolean;
  /** Подсказка у «+» и его имя для диктора: «Новая задача», «Новая сделка». Колонку диктор слышит из её названия. @default "Новая карточка" */
  addLabel?: string;
  /** Что показать вместо доски, когда карточек нет совсем. Без него видны пустые колонки */
  empty?: ReactNode;
}

interface Move {
  from: string;
  to: string;
  /** Обработчик закончил, ждём новые данные */
  done: boolean;
}

// Сколько ждать новых данных после успешного перемещения, прежде чем поверить старым
const SETTLE_MS = 3000;

/** Доска по колонкам: карточки перетаскивают мышью или перемещают из меню карточки, на телефоне только из меню. Отказ возвращает карточку сам. */
export function Board<T>({ ariaLabel: label, items, columns, columnOf, itemKey, card, onOpen, onMove, canMove, onAdd, canAdd, addLabel = "Новая карточка", columnMenu, empty, className, style, id, ref }: BoardProps<T>) {
  const prefix = useId();
  const scroll = useRef<HTMLDivElement>(null);
  const showsEmpty = items?.length === 0 && !!empty;
  const overflow = useEdges(scroll, !showsEmpty);
  const [busy, run] = useBusy();
  const adds = (column: string) => !!onAdd && (canAdd?.(column) ?? true);
  const [moves, setMoves] = useState<ReadonlyMap<string, Move>>(new Map());
  const [dragged, setDragged] = useState<string>();
  const [target, setTarget] = useState<string>();
  const [said, setSaid] = useState("");
  // Перетаскивание пальцем ненадёжно и спорит с прокруткой: на телефоне карточку перемещают из её меню
  const [touch] = useState(isTouch);
  const dragging = useRef<string>(undefined);
  const running = useRef(new Set<string>());
  const refocus = useRef<string>(undefined);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());

  const keyOf = (item: T) => String(itemKey(item));
  const placeOf = (item: T) => {
    const now = columnOf(item);
    const move = moves.get(keyOf(item));
    return move && move.from === now ? move.to : now;
  };
  const movable = (item: T) => Boolean(onMove) && columns.length > 1 && (!canMove || canMove(item));
  const cardOf = (key: string) => scroll.current?.querySelector<HTMLElement>(`[data-card="${CSS.escape(key)}"]`);
  const drop = (key: string, only?: Move) =>
    setMoves((current) => {
      if (!current.has(key) || (only && current.get(key) !== only)) return current;
      const next = new Map(current);
      next.delete(key);
      return next;
    });

  useEffect(() => {
    const pending = timers.current;
    return () => {
      for (const timer of pending) clearTimeout(timer);
    };
  }, []);

  // Новые данные пришли: место карточки снова решают они
  useEffect(() => {
    for (const [key, move] of moves) {
      const item = items?.find((one) => keyOf(one) === key);
      if (move.done && (!item || columnOf(item) !== move.from)) drop(key, move);
    }
  });

  // Карточка в другой колонке это новый элемент: вернуть на него фокус, если он был на карточке
  useEffect(() => {
    const key = refocus.current;
    if (key === undefined) return;
    refocus.current = undefined;
    const focus = () => cardOf(key)?.querySelector<HTMLElement>(".pui-board-menu button, .pui-board-open")?.focus({ preventScroll: true });
    cardOf(key)?.scrollIntoView({ block: "nearest", inline: "nearest" });
    focus();
    const timer = setTimeout(focus, 50); // меню закрывается позже и возвращает фокус на кнопку, которой больше нет
    return () => clearTimeout(timer);
  }, [moves]); // eslint-disable-line react-hooks/exhaustive-deps

  const move = async (item: T, to: string, byMenu: boolean) => {
    const key = keyOf(item);
    if (!onMove || running.current.has(key) || placeOf(item) === to) return;
    const from = columnOf(item);
    const name = cardOf(key)?.querySelector(".pui-board-title")?.textContent;
    const started: Move = { from, to, done: false };
    running.current.add(key);
    setSaid("");
    setMoves((current) => new Map(current).set(key, started));
    if (byMenu) refocus.current = key;
    try {
      checkResult(await onMove(item, to));
    } catch (error) {
      running.current.delete(key);
      if (byMenu || cardOf(key)?.contains(document.activeElement)) refocus.current = key;
      drop(key, started);
      reportError(error);
      return;
    }
    running.current.delete(key);
    const done: Move = { ...started, done: true };
    setMoves((current) => (current.get(key) === started ? new Map(current).set(key, done) : current));
    const timer = setTimeout(() => {
      timers.current.delete(timer);
      drop(key, done);
    }, SETTLE_MS);
    timers.current.add(timer);
    const column = columns.find((one) => one.id === to)?.title ?? to;
    setSaid(name ? `«${name}» теперь в колонке «${column}»` : `Карточка теперь в колонке «${column}»`);
  };

  const stopDrag = () => {
    dragging.current = undefined;
    setDragged(undefined);
    setTarget(undefined);
  };
  // Если данные убрали карточку посреди перетаскивания, dragend не придёт. Указатель снова двигается, значит, оно кончилось
  useEffect(() => {
    if (dragged === undefined) return;
    const timer = setTimeout(() => addEventListener("mousemove", stopDrag), 300);
    return () => {
      clearTimeout(timer);
      removeEventListener("mousemove", stopDrag);
    };
  }, [dragged]);
  const startDrag = (event: DragEvent<HTMLElement>, item: T) => {
    if (event.target !== event.currentTarget) return; // тянут ссылку внутри карточки
    dragging.current = keyOf(item);
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", event.currentTarget.querySelector(".pui-board-title")?.textContent ?? ""); // без данных Firefox не тянет
    setTimeout(() => setDragged(keyOf(item))); // после того как браузер снимет с карточки картинку
  };
  // За время перетаскивания данные могли обновиться: карточка ищется в новых
  const draggedItem = () => (dragging.current === undefined ? undefined : items?.find((item) => keyOf(item) === dragging.current));
  const overColumn = (event: DragEvent<HTMLElement>, column: string) => {
    const item = draggedItem();
    if (item === undefined) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    const next = placeOf(item) === column ? undefined : column;
    if (next !== target) setTarget(next);
  };
  const leaveBoard = (event: DragEvent<HTMLElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setTarget(undefined);
  };
  const dropIn = (event: DragEvent<HTMLElement>, column: string) => {
    const item = draggedItem();
    if (item === undefined) return;
    event.preventDefault();
    stopDrag();
    void move(item, column, false);
  };

  const open = (item: T) => {
    if (onOpen && !busy) void run(() => onOpen(item));
  };

  const renderCard = (item: T, column: string, place: number) => {
    const key = keyOf(item);
    const canMoveCard = movable(item);
    const canDrag = canMoveCard && !touch;
    const waiting = moves.get(key)?.done === false;
    return (
      <li
        key={key}
        data-card={key}
        className={cx(
          "pui-board-card",
          onOpen && "pui-board-clickable",
          canMoveCard && "pui-board-movable",
          dragged === key && "pui-board-dragged",
          waiting && "pui-board-waiting"
        )}
        aria-busy={waiting || undefined}
        draggable={canDrag && !waiting}
        onDragStart={canDrag ? (event) => startDrag(event, item) : undefined}
        onDragEnd={stopDrag}
        onClick={
          onOpen
            ? (event) => {
                if (pressedItself(event, event.currentTarget.querySelector(".pui-board-open"))) open(item);
              }
            : undefined
        }
      >
        {onOpen && (
          <div
            className="pui-board-open"
            role="button"
            tabIndex={0}
            aria-labelledby={`${prefix}-card-${key}`}
            onKeyDown={(event) => {
              if (event.key !== "Enter" && event.key !== " ") return;
              event.preventDefault();
              if (!event.repeat) open(item);
            }}
          />
        )}
        <div id={`${prefix}-card-${key}`} className="pui-board-content">
          {card(item)}
        </div>
        {canMoveCard && (
          <div className="pui-board-menu">
            <Menu
              trigger={<IconButton icon="ellipsis" label="Переместить" size={24} disabled={waiting} />}
              // Пункт это название этапа и стрелка в его сторону: что это перемещение, говорит кнопка меню
              items={columns.flatMap((one, at) =>
                one.id === column
                  ? []
                  : [{ label: one.title, icon: at > place ? ("arrow-right" as const) : ("arrow-left" as const), onSelect: () => void move(item, one.id, true) }]
              )}
            />
          </div>
        )}
      </li>
    );
  };

  return (
    <div ref={ref} id={id} style={style} className={cx("pui-board", className)}>
      {showsEmpty ? (
        empty
      ) : (
        <div
          ref={scroll}
          className="pui-board-scroll"
          role="group"
          aria-label={label}
          aria-busy={items === undefined || undefined}
          tabIndex={overflow ? 0 : undefined}
          onDragLeave={leaveBoard}
        >
          <div className="pui-board-columns" style={{ "--pui-columns": columns.length } as CSSProperties}>
            {columns.map((column, index) => {
              const inside = items?.filter((item) => placeOf(item) === column.id);
              return (
                <section
                  key={column.id}
                  className={cx("pui-board-column", target === column.id && "pui-board-target")}
                  aria-labelledby={`${prefix}-column-${index}`}
                  onDragOver={(event) => overColumn(event, column.id)}
                  onDrop={(event) => dropIn(event, column.id)}
                >
                  <div className="pui-board-head">
                    {(column.tone || column.color) && <Dot tone={column.tone} color={column.color} />}
                    <h3 id={`${prefix}-column-${index}`}>{column.title}</h3>
                    {inside && <span className="pui-board-count">{inside.length}</span>}
                    {(() => {
                      const items = columnMenu?.(column) ?? [];
                      const menu = items.some(Boolean);
                      if (!menu && !adds(column.id)) return null;
                      return (
                        <span className="pui-board-tools">
                          {menu && <Menu label={`Этап «${column.title}»`} items={items} trigger={<IconButton icon="ellipsis" label={`Этап «${column.title}»`} size={24} />} />}
                          {adds(column.id) && <IconButton className="pui-board-add" icon="plus" size={24} label={addLabel} disabled={busy} onClick={() => run(() => onAdd!(column.id))} />}
                        </span>
                      );
                    })()}
                  </div>
                  {column.description && <p className="pui-board-description pui-board-column-description">{column.description}</p>}
                  <ul className="pui-board-list">
                    {inside?.map((item) => renderCard(item, column.id, index))}
                    {!inside &&
                      Array.from({ length: index === 0 ? 2 : 1 }, (_, number) => (
                        <li key={number} className="pui-board-card pui-board-blank" aria-hidden="true">
                          <Skeleton lines={2} />
                        </li>
                      ))}
                    {inside?.length === 0 && <li className="pui-board-none">Пока пусто</li>}
                  </ul>
                </section>
              );
            })}
          </div>
        </div>
      )}
      <div className="pui-hidden" role="status">
        {said}
      </div>
    </div>
  );
}
