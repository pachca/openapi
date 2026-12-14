import { Children, Fragment, cloneElement, isValidElement, useEffect, useRef, useState, type ReactElement, type ReactNode } from "react";
import { IconButton } from "./IconButton.js";
import { MessageDivider, type MessageDividerProps } from "./MessageDivider.js";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";

export interface MessageListProps extends Base<HTMLDivElement> {
  /** Имя ленты для экранного диктора: «Переписка с ассистентом» */
  ariaLabel: string;
  /** `Message`, `MessageDivider`, `ActivityLog` по порядку, новые внизу. Плашку даты `MessageDivider` кладите прямо в ленту, можно в массиве или фрагменте: она прилипает к верху, пока листают её день. В своей обёртке плашка не прилипает */
  children: ReactNode;
  /** Высота ленты. Число в пикселях: дальше лента прокручивается, на телефоне она не выше 70% экрана, а на её краю палец листает уже экран. `fill` занимает всё место экрана под остальным, как переписка в Пачке: для экрана-чата, лента прямо в `Page` (не в `Card`), не ниже 200. @default 420 */
  height?: number | "fill";
  /** Сотрудник долистал до самого верха: подгрузите более ранние. Вернули промис: пока он идёт, повторно не вызывается */
  onReachTop?: () => unknown;
}

const NEAR = 48;

/** Дети ленты одним списком: массивы и фрагменты раскрыты, ключи внутри фрагмента получают его ключ, чтобы не совпасть с соседями. */
function flat(children: ReactNode, prefix = ""): ReactNode[] {
  return Children.toArray(children).flatMap((child) =>
    isValidElement<{ children?: ReactNode }>(child) && child.type === Fragment
      ? flat(child.props.children, `${prefix}${String(child.key)}/`)
      : prefix && isValidElement(child)
        ? [cloneElement(child, { key: `${prefix}${String(child.key)}` })]
        : [child]
  );
}

const isDate = (child: ReactNode): child is ReactElement<MessageDividerProps> => isValidElement<MessageDividerProps>(child) && child.type === MessageDivider && (child.props.tone ?? "neutral") === "neutral";

/** День ленты: плашка даты в начале прилипает, пока листают его. */
function days(children: ReactNode): ReactNode[] {
  const out: ReactNode[] = [];
  let day: { key: string; items: ReactNode[] } | undefined;
  const close = () => {
    if (day) out.push(<div key={day.key} className="pui-scroller-day">{day.items}</div>);
    day = undefined;
  };
  for (const child of flat(children)) {
    if (isDate(child)) {
      close();
      day = { key: `day${String(child.key)}`, items: [child] };
    } else if (day) day.items.push(child);
    else out.push(child);
  }
  close();
  return out;
}

/** Лента сообщений с прокруткой: новое внизу, пока сотрудник читает внизу, лента едет за ним, даже когда догружаются картинки; если он ушёл вверх, остаётся на месте и снизу выезжает кнопка «К последним». Диктор читает новые сообщения сам. Как переписка в Пачке: свой фон, поля 10, пока сообщений мало, они прижаты книзу, плашка даты прилипает к верху, пока листают её день; в `Card`, `Dialog` или `Sheet` фон карточки. */
export function MessageList({ ariaLabel: label, children, height = 420, onReachTop, className, style, id, ref }: MessageListProps) {
  const box = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const stuck = useRef(true);
  const loading = useRef(false);
  const [away, setAway] = useState(false);
  // Лента едет вниз сама (новое сообщение, догрузилась картинка): это не прокрутка сотрудником
  const auto = useRef(false);
  const idle = useRef<ReturnType<typeof setTimeout>>(undefined);
  const toBottom = (element: HTMLDivElement) => {
    if (Math.abs(element.scrollHeight - element.clientHeight - element.scrollTop) < 1) return;
    auto.current = true;
    element.scrollTop = element.scrollHeight;
  };

  useEffect(() => {
    const element = box.current;
    if (element && stuck.current) toBottom(element);
  });
  useEffect(() => () => clearTimeout(idle.current), []);

  // Содержимое выросло после отрисовки (картинка загрузилась, код раскрасился, шрифт), или лента стала ниже: низ остаётся внизу
  useEffect(() => {
    const element = box.current;
    const inner = content.current;
    if (!element || !inner || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      if (stuck.current) toBottom(element);
    });
    observer.observe(element);
    observer.observe(inner);
    return () => observer.disconnect();
  }, []);

  const onScroll = () => {
    const element = box.current;
    if (!element) return;
    // В узкой ленте плашка дня, прилипшая к верху, видна, пока ленту листают, и гаснет через секунду после остановки:
    // над неподвижной лентой она закрывала бы имя автора и время первого сообщения. Что с отметками делать, решают стили
    const top = element.getBoundingClientRect().top;
    for (const day of element.querySelectorAll<HTMLElement>(".pui-scroller-day")) day.toggleAttribute("data-stuck", day.getBoundingClientRect().top < top - 8);
    if (auto.current) auto.current = false;
    else {
      element.setAttribute("data-scrolling", "");
      clearTimeout(idle.current);
      idle.current = setTimeout(() => element.removeAttribute("data-scrolling"), 1000);
    }
    const near = element.scrollHeight - element.scrollTop - element.clientHeight <= NEAR;
    stuck.current = near;
    setAway(!near);
    if (element.scrollTop <= 0 && onReachTop && !loading.current) {
      loading.current = true;
      const before = element.scrollHeight;
      Promise.resolve(onReachTop())
        .then(() => requestAnimationFrame(() => void (element.scrollTop = element.scrollHeight - before)))
        .catch(() => undefined)
        .finally(() => void (loading.current = false));
    }
  };

  return (
    <div ref={ref} id={id} className={cx("pui-scroller", height === "fill" && "pui-scroller-fill", className)} style={style}>
      <div ref={box} className="pui-scroller-box" role="log" aria-label={label} aria-live="polite" tabIndex={0} style={typeof height === "number" ? { height } : undefined} onScroll={onScroll}>
        {/* Поля внутри обёртки, прижатой книзу */}
        <div ref={content} className="pui-scroller-content">
          {days(children)}
        </div>
      </div>
      {/* Кнопка есть всегда: выезжает снизу и уезжает обратно. Пока не нужна, её не нажать, не выбрать с клавиатуры и не услышать */}
      {/* Обычный шеврон вниз: chevron-right, повёрнутый стилем.
          Значок chevron-down приплюснутый, как у полей выбора */}
      <IconButton
        icon="chevron-right"
        label="К последним"
        className="pui-scroller-down"
        data-away={away || undefined}
        inert={!away}
        onClick={(event) => {
          stuck.current = true;
          const element = box.current;
          if (!element) return;
          // Уехавшая кнопка недоступна: фокус с неё переходит на ленту, а не теряется
          if (document.activeElement === event.currentTarget) element.focus({ preventScroll: true });
          element.scrollTo({ top: element.scrollHeight, behavior: "smooth" });
        }}
      />
    </div>
  );
}
