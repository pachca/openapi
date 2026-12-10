import { useCallback, useEffect, useId, useMemo, useRef, useState, type FocusEvent, type MouseEvent, type ReactElement, type ReactNode } from "react";
import { Popover } from "@base-ui/react/popover";
import { Avatar } from "./Avatar.js";
import { Badge } from "./Badge.js";
import { Tag } from "./Tag.js";
import type { Base } from "./internal/base.js";
import { runReported } from "./internal/busy.js";
import { cx } from "./internal/cx.js";
import { DialogContext } from "./internal/dialogContext.js";
import { popupPadding } from "./internal/hostControls.js";
import { setOpener } from "./internal/layers.js";
import { lastSeenText } from "./internal/presence.js";
import { focusByKeyboard, listen, TipContext } from "./internal/tip.js";

export interface PersonCardTag {
  /** Название тега */
  name: string;
  /** Цвет кружка: цвет тега из данных, например `#54D169` */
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
  /** Статус: эмодзи и текст, «🏖 В отпуске» */
  status?: string;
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
  /** Теги сотрудника: название или `PersonCardTag` с цветом */
  tags?: readonly (string | PersonCardTag)[];
  /** «Бот» или «Гость» рядом с именем */
  kind?: "bot" | "guest";
}

export interface PersonCardProps extends Base<HTMLDivElement> {
  /** Сотрудник. Пока `undefined`, карточка рисует заготовку, `null` значит «Сотрудник не найден» */
  person: PersonCardPerson | null | undefined;
  /** На что навести: `Person`, `Avatar` или имя */
  children: ReactElement;
  /** Кнопки внизу обычного размера: «Написать», «Профиль». Нажатие закрывает карточку */
  actions?: ReactNode;
  /** Карточку открыли или закрыли: удобно загрузить сотрудника только при открытии */
  onOpenChange?: (open: boolean) => unknown;
}

const DELAY = 450;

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
  const seen = person && person.presence !== "online" && person.presence !== "away" && person.lastSeen ? lastSeenText(person.lastSeen) : undefined;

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
                      <span className="pui-pcard-avatar" data-presence={person.presence === "online" || person.presence === "away" ? person.presence : undefined}>
                        <Avatar name={person.name} src={person.src} size={48} decorative />
                      </span>
                      <div className="pui-pcard-names">
                        {person.nickname && <span className="pui-pcard-muted">@{person.nickname.replace(/^@/, "")}</span>}
                        <span className="pui-pcard-line">
                          <span className="pui-pcard-name">{person.name}</span>
                          {person.status && <span className="pui-pcard-status">{person.status}</span>}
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
                  {person.tags && person.tags.length > 0 && (
                    <div className="pui-pcard-tags">
                      {person.tags.map((tag, i) => {
                        const { name, color } = typeof tag === "string" ? { name: tag, color: undefined } : tag;
                        return (
                          <Tag key={`${i}-${name}`} {...(color ? { color } : {})}>
                            {name}
                          </Tag>
                        );
                      })}
                    </div>
                  )}
                  {actions && (
                    <div
                      className="pui-pcard-actions"
                      onClick={(event: MouseEvent<HTMLDivElement>) => {
                        if ((event.target as Element).closest("button, a")) change(false);
                      }}
                    >
                      {actions}
                    </div>
                  )}
                </>
              ) : person === null ? (
                <p className="pui-pcard-missing">Сотрудник не найден</p>
              ) : (
                <div className="pui-pcard-head" role="img" aria-label="Загрузка">
                  <span className="pui-skeleton-circle pui-pcard-wait" />
                  <div className="pui-pcard-names pui-pcard-wait-lines">
                    <span className="pui-skeleton-line" />
                  </div>
                </div>
              )}
            </DialogContext>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
