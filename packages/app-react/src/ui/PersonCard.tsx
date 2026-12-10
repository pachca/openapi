import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type FocusEvent, type MouseEvent, type ReactElement, type ReactNode } from "react";
import { Popover } from "@base-ui/react/popover";
import { Avatar } from "./Avatar.js";
import { Badge } from "./Badge.js";
import { Dot } from "./Dot.js";
import type { PersonStatus } from "./Person.js";
import { Tag } from "./Tag.js";
import type { Base } from "./internal/base.js";
import { runReported } from "./internal/busy.js";
import { cx } from "./internal/cx.js";
import { DialogContext } from "./internal/dialogContext.js";
import { fitTags } from "./internal/fitTags.js";
import { popupPadding } from "./internal/hostControls.js";
import { setOpener } from "./internal/layers.js";
import { lastSeenText, presenceOf, presenceText } from "./internal/presence.js";
import { StatusEmoji } from "./internal/status.js";
import { focusByKeyboard, listen, TipContext } from "./internal/tip.js";

export interface PersonCardTag {
  /** Название тега */
  name: string;
  /** Цвет кружка: цвет тега из данных, например `#54D169`. Без него кружок бледный, как у тега без цвета в Пачке */
  color?: string;
}

export interface PersonCardPerson {
  /** Имя и фамилия */
  name: string;
  /** Адрес фото */
  src?: string | null;
  /** Ник без собачки: «anna» */
  nickname?: string;
  /** Должность */
  title?: string;
  /** Статус: эмодзи после имени, название и срок в подсказке под указателем, на телефоне название рядом, как в Пачке */
  status?: PersonStatus;
  /** Сообщение «нет на месте»: показано жёлтым блоком */
  away?: string;
  /** В сети: `online` зелёная точка, `away` жёлтая */
  presence?: "online" | "away" | "offline";
  /** Когда был в сети, `YYYY-MM-DDTHH:MM` или строка ISO с поясом: показано, если не в сети */
  lastSeen?: string;
  /** Почта */
  email?: string;
  /** Телефон */
  phone?: string;
  /** Теги сотрудника: название или `PersonCardTag` с цветом. В одну строку, что не влезло, собрано в «+N» с цветами скрытых тегов и их названиями в подсказке, как в Пачке; на телефоне теги переносятся */
  tags?: readonly (string | PersonCardTag)[];
  /** «Бот» или «Гость» рядом с именем */
  kind?: "bot" | "guest";
}

export interface PersonCardProps extends Base<HTMLDivElement> {
  /** Сотрудник. Пока `undefined`, карточка рисует заготовку, `null` значит «Сотрудник не найден» */
  person: PersonCardPerson | null | undefined;
  /** На что навести: `Person`, `Avatar` или имя */
  children: ReactElement;
  /** Кнопки внизу обычного размера: «Написать», «Профиль». Видны и пока сотрудник грузится, как в Пачке; у ненайденного их нет. Нажатие закрывает карточку */
  actions?: ReactNode;
  /** Карточку открыли или закрыли: удобно загрузить сотрудника только при открытии */
  onOpenChange?: (open: boolean) => unknown;
}

const DELAY = 450;
const GAP = 8;

/**
 * Теги в одну строку, как UserGroupTags веба: невидимая копия меряет теги и счётчик, лишние уходят в «+N» с кружками первых
 * трёх скрытых и их названиями в подсказке. Скрытые теги не убраны, а спрятаны: диктор прочитает все. Без наведения (телефон)
 * подсказок нет, поэтому CSS переносит теги на нужное число строк, а «+N» и копию не показывает.
 */
function PersonTags({ tags }: { tags: readonly (string | PersonCardTag)[] }) {
  const list = tags.map((tag) => (typeof tag === "string" ? { name: tag, color: undefined } : tag));
  const n = list.length;
  const [fit, setFit] = useState(n);
  const box = useRef<HTMLDivElement>(null);
  const key = list.map((tag) => `${tag.name}\u0000${tag.color ?? ""}`).join("\u0001");
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      // offsetWidth, а не getBoundingClientRect: карточка появляется с масштабом, как в вебе. Не разложено (ширина 0): все теги
      const width = el.clientWidth;
      if (width === 0) return setFit(n);
      const widths = [...el.querySelectorAll<HTMLElement>(".pui-pcard-measure > .pui-tag")].map((tag) => tag.offsetWidth);
      const counter = el.querySelector<HTMLElement>(".pui-pcard-measure > .pui-pcard-more")?.offsetWidth ?? 0;
      setFit(fitTags(width, widths, counter, GAP));
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [key, n]);
  const shown = Math.min(fit, n);
  const dots = (from: number, labelled: boolean) =>
    list.slice(from, from + 3).map((tag, i) => <Dot key={i} size="lg" color={tag.color ?? "var(--pui-accent-elevated)"} {...(labelled ? { label: tag.name } : {})} />);
  return (
    <div ref={box} className="pui-pcard-tags">
      {list.map(({ name, color }, i) => (
        <Tag key={`${i}-${name}`} className={cx(i >= shown && "pui-pcard-over", i === shown - 1 && shown < n && "pui-pcard-last")} {...(color ? { color } : {})}>
          {name}
        </Tag>
      ))}
      {shown < n && (
        <span className="pui-pcard-more" aria-hidden="true">
          <span>+{n - shown}</span>
          <span className="pui-pcard-dots">{dots(shown, true)}</span>
        </span>
      )}
      <div className="pui-pcard-measure" aria-hidden="true">
        {list.map(({ name, color }, i) => (
          <Tag key={`${i}-${name}`} {...(color ? { color } : {})}>
            {name}
          </Tag>
        ))}
        <span className="pui-pcard-more">
          <span>+{n}</span>
          <span className="pui-pcard-dots">{dots(0, false)}</span>
        </span>
      </div>
    </div>
  );
}

/** Карточка сотрудника при наведении или нажатии на его имя или аватар: должность, статус, контакты и кнопки, как в Пачке. */
export function PersonCard({ person, children, actions, onOpenChange, className, style, id, ref }: PersonCardProps) {
  const [open, setOpen] = useState(false);
  const current = useRef(false);
  const by = useRef<"hover" | "focus" | "press">("press");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const popup = useRef<HTMLDivElement | null>(null);
  const triggerId = useId();
  const notify = useRef(onOpenChange);
  notify.current = onOpenChange;
  const change = useCallback((next: boolean) => {
    clearTimeout(timer.current);
    if (current.current === next) return;
    current.current = next;
    setOpen(next);
    runReported(() => notify.current?.(next));
  }, []);
  const handle = useMemo(() => ({ close: () => change(false), footer: null }), [change]);
  useEffect(() => {
    listen();
    return () => clearTimeout(timer.current);
  }, []);
  const setPopup = useCallback(
    (node: HTMLDivElement | null) => {
      popup.current = node;
      if (node) setOpener(node, document.getElementById(triggerId));
      if (typeof ref === "function") ref(node);
      else if (ref) ref.current = node;
    },
    [ref, triggerId]
  );

  // Обёртка нужна компоненту: `Person` и `Avatar` не принимают обработчики. Своему элементу хватает своих свойств
  const host = typeof children.type === "string";
  const trigger = host ? children : <span className="pui-pcard-wrap">{children}</span>;
  const name = person ? person.name : person === null ? "Сотрудник не найден" : "Загрузка";
  const dot = presenceOf(person?.presence);
  const seen = person && !dot && person.lastSeen ? lastSeenText(person.lastSeen) : undefined;
  // Кнопки видны и пока сотрудник грузится, как в вебе (UserPopper рисует их до загрузки), у ненайденного их нет
  const actionsBlock = actions && (
    <div
      className="pui-pcard-actions"
      onClick={(event: MouseEvent<HTMLDivElement>) => {
        if ((event.target as Element).closest("button, a")) change(false);
      }}
    >
      {actions}
    </div>
  );

  return (
    <Popover.Root
      open={open}
      triggerId={triggerId}
      onOpenChange={(next, details) => {
        if (next) by.current = details.reason === "trigger-hover" ? "hover" : "press";
        change(next);
      }}
    >
      {/* Аватар внутри без своей подсказки с именем: имя покажет сама карточка */}
      <TipContext value={true}>
        <Popover.Trigger
          id={triggerId}
          render={trigger}
          nativeButton={children.type === "button"}
          openOnHover
          delay={DELAY}
          closeDelay={0}
          className="pui-pcard-trigger"
          onFocus={(event: FocusEvent<HTMLElement>) => {
            if (!focusByKeyboard() || current.current || event.target !== event.currentTarget) return;
            clearTimeout(timer.current);
            timer.current = setTimeout(() => {
              by.current = "focus";
              change(true);
            }, DELAY);
          }}
          onBlur={(event: FocusEvent<HTMLElement>) => {
            clearTimeout(timer.current);
            const next = event.relatedTarget as Element | null;
            if (by.current !== "focus" || next?.hasAttribute("data-base-ui-focus-guard") || (next && popup.current?.contains(next))) return;
            change(false);
          }}
        />
      </TipContext>
      <Popover.Portal className="pui-portal">
        <Popover.Positioner
          className="pui-positioner"
          positionMethod="fixed"
          side="top"
          align="start"
          sideOffset={8}
          collisionPadding={popupPadding(5)}
          collisionAvoidance={{ side: "flip", align: "shift", fallbackAxisSide: "none" }}
        >
          <Popover.Popup
            ref={setPopup}
            id={id}
            style={style}
            className={cx("pui-popup pui-pcard", className)}
            data-pui-layer=""
            aria-label={name}
            initialFocus={(type) => by.current === "press" && type !== "mouse"}
          >
            <DialogContext value={handle}>
              {person ? (
                <>
                  <div className="pui-pcard-top">
                    <div className="pui-pcard-head">
                      <Avatar name={person.name} src={person.src} size={60} presence={dot} decorative />
                      <div className="pui-pcard-names">
                        {person.nickname && <span className="pui-pcard-muted">@{person.nickname.replace(/^@/, "")}</span>}
                        <span className="pui-pcard-line">
                          <span className="pui-pcard-name">{person.name}</span>
                          {dot && <span className="pui-hidden">, {presenceText(dot)}</span>}
                          {person.status?.emoji && <StatusEmoji status={person.status} inline />}
                          {person.kind && <Badge>{person.kind === "bot" ? "Бот" : "Гость"}</Badge>}
                        </span>
                        {person.title && <span className="pui-pcard-title">{person.title}</span>}
                      </div>
                    </div>
                    {seen && <p className="pui-pcard-muted">{seen}</p>}
                    {person.away && <p className="pui-pcard-away">{person.away}</p>}
                    {(person.email || person.phone) && (
                      <div className="pui-pcard-contacts">
                        {person.email && <p>{person.email}</p>}
                        {person.phone && <p>{person.phone}</p>}
                      </div>
                    )}
                  </div>
                  {person.tags && person.tags.length > 0 && <PersonTags tags={person.tags} />}
                  {actionsBlock}
                </>
              ) : person === null ? (
                <p className="pui-pcard-missing">Сотрудник не найден</p>
              ) : (
                <>
                  <div className="pui-pcard-head" role="img" aria-label="Загрузка">
                    <span className="pui-skeleton-circle pui-pcard-wait" />
                    <div className="pui-pcard-names pui-pcard-wait-lines">
                      <span className="pui-skeleton-line" />
                    </div>
                  </div>
                  {actionsBlock}
                </>
              )}
            </DialogContext>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
