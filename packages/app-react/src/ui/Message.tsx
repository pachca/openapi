import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { Avatar } from "./Avatar.js";
import { Badge } from "./Badge.js";
import { Icon } from "./Icon.js";
import type { IconName } from "./icons.js";
import { PlacedMenu } from "./Menu.js";
import { toast } from "./toast.js";
import type { Base } from "./internal/base.js";
import { copyText } from "./internal/clipboard.js";
import { cx } from "./internal/cx.js";
import { presenceOf, presenceText } from "./internal/presence.js";
import { useTip } from "./internal/tip.js";

export interface MessageProps extends Base<HTMLDivElement> {
  /** Содержимое: текст, `Markdown`, картинки `Gallery`, файлы `Attachment` */
  children: ReactNode;
  /** Имя автора. Не передавайте у подряд идущих сообщений одного автора: останется место под аватар */
  name?: string;
  /** Картинка автора. Без неё буквы имени */
  avatar?: string | null;
  /** Значок вместо букв: `bot` для ассистента */
  icon?: IconName;
  /** Автор бот: после имени серая метка «Бот», как в Пачке. Значок робота вместо букв даёт `icon="bot"` */
  bot?: boolean;
  /** Автор в сети: точка на аватаре, как в ленте Пачки. Только с `name` */
  presence?: "online" | "away" | "offline";
  /** Время: «10:42». Рядом с именем, а у сообщения без имени слева, на месте аватара: видно при наведении, на телефоне всегда */
  time?: string;
  /** Отправка, как в Пачке: `sending` через 4 секунды показывает часы после времени, `failed` красный треугольник, нажатие открывает справа меню «Повторить отправку», «Скопировать текст» (если в сообщении есть текст) и «Удалить сообщение» */
  status?: "sending" | "failed";
  /** Пункт «Повторить отправку» в меню неотправленного сообщения. Может вернуть промис, отказ покажет уведомление */
  onRetry?: () => unknown;
  /** Пункт «Удалить сообщение» в том же меню: убрать неотправленное из ленты. Может вернуть промис, отказ покажет уведомление */
  onDelete?: () => unknown;
}

const FAILED = "Сообщение не отправлено. Попробуйте повторить отправку";

// Часы отправки как MessageStatusPending веба: круг и две стрелки, поле и толщина как scaleFeatherSVG(12 / 20). В вебе стрелки крутятся,
// здесь без вращения: кадр его анимации на 2,4 с, большая стрелка вверх, малая на четыре часа, как у обычных часов (в нулевом кадре обе смотрят вверх)
function Clock() {
  return (
    <svg className="pui-message-clock" width="18" height="18" viewBox="-6.333 -6.333 36.667 36.667" fill="none" stroke="currentColor" strokeWidth="2.933" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="10" />
      <line x1="12" y1="12" x2="12" y2="5" />
      <line x1="12" y1="12" x2="15.464" y2="14" />
    </svg>
  );
}

// Треугольник неотправленного: контур и восклицательный знак толще, чем у значка набора, чтобы читались в 12 пикселях
function Alert() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path strokeWidth="3" d="M21.73 18l-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3" />
      <path strokeWidth="3.6" d="M12 9.5v3.5M12 17h.01" />
    </svg>
  );
}

/** Текст сообщения, как его видно: для пункта «Скопировать текст». */
const textOf = (body: HTMLElement | null): string => (body ? (body.innerText ?? body.textContent ?? "").trim() : "");

/**
 * Состояние отправки, как OptimisticMessageStatus веба: часы не сразу, а через 4 секунды; неотправленное открывает меню справа
 * от треугольника (side="right" sideOffset 5, ширина 236): повторить, скопировать текст, если он есть, удалить.
 */
function Status({ status, onRetry, onDelete, body }: Pick<MessageProps, "status" | "onRetry" | "onDelete"> & { body: RefObject<HTMLDivElement | null> }) {
  const [late, setLate] = useState(false);
  useEffect(() => {
    if (status !== "sending") return;
    const timer = setTimeout(() => setLate(true), 4000);
    return () => clearTimeout(timer);
  }, [status]);
  // Есть ли в сообщении текст: картинкам и файлам пункт копирования не нужен. После отрисовки, а не в useLayoutEffect: тело
  // сообщения стоит в дереве после строки с именем, и в её useLayoutEffect ссылки на него ещё нет
  const [hasText, setHasText] = useState(false);
  useEffect(() => {
    const next = textOf(body.current) !== "";
    if (next !== hasText) setHasText(next);
  });
  const [tip, hint] = useTip(FAILED, false);
  if (status === "sending") {
    return late ? (
      <span className="pui-message-status" role="img" aria-label="Отправляется">
        <Clock />
      </span>
    ) : null;
  }
  if (!onRetry && !onDelete) {
    return (
      <span className="pui-message-status pui-message-failed" role="img" aria-label="Не отправлено">
        <Alert />
      </span>
    );
  }
  const copy = () => {
    const text = textOf(body.current);
    // Копирует прямо в нажатии: команда копирования работает только в нём. Подтверждение как у «Скопировать текст» в меню сообщения веба
    return copyText(text, body.current).then(
      () => toast("Текст скопирован", { tone: "success" }),
      () => toast("Не удалось скопировать", { tone: "error" })
    );
  };
  return (
    <>
      <PlacedMenu
        side="right"
        sideOffset={5}
        className="pui-message-menu"
        trigger={
          <button
            type="button"
            className="pui-message-status pui-message-failed"
            aria-label={FAILED}
            onPointerOver={tip.onPointerOver}
            onPointerOut={tip.onPointerOut}
            onPointerDown={tip.onPointerDown}
            onFocus={tip.onFocus}
            onBlur={tip.onBlur}
          >
            <Alert />
          </button>
        }
        items={[
          onRetry && { label: "Повторить отправку", icon: "rotate-cw", onSelect: onRetry },
          hasText && { label: "Скопировать текст", icon: "copy", onSelect: copy },
          onDelete && { label: "Удалить сообщение", icon: "trash", onSelect: onDelete },
        ]}
      />
      {hint}
    </>
  );
}

/** Сообщение в ленте, как в Пачке: строка во всю ширину, слева аватар, справа имя со временем и текст. Свои и чужие выглядят одинаково. Подряд идущие сообщения одного автора ставьте одно под другим без `name`: время у них слева, на месте аватара. Несколько сообщений кладите в `MessageScroller` или `Card` вплотную, без промежутков: строку выделяет наведение. Пузырь вокруг текста для ответов ассистента даёт `Bubble`. */
export function Message({ children, name, avatar, icon, bot, presence, time, status, onRetry, onDelete, className, style, id, ref }: MessageProps) {
  const pictured = Boolean(name || icon);
  const body = useRef<HTMLDivElement>(null);
  const state = status && <Status key={status} status={status} onRetry={onRetry} onDelete={onDelete} body={body} />;
  // Аватар рядом с именем скрыт от диктора: что автор в сети, он прочитает после имени, как у Person
  const dot = name ? presenceOf(presence) : undefined;
  return (
    <div ref={ref} id={id} className={cx("pui-message", className)} style={style} data-status={status}>
      {pictured ? (
        <Avatar name={name ?? "Бот"} src={avatar} icon={icon} size={36} presence={name ? presence : undefined} decorative={!!name} />
      ) : (
        // Без аватара на его месте время, видное при наведении, и состояние отправки, как в вебе
        <span className="pui-message-gap">
          {time && <span className="pui-message-gap-time">{time}</span>}
          {state}
        </span>
      )}
      <div className="pui-message-main">
        {pictured && (name || bot || time || status) && (
          <div className="pui-message-head">
            {name && <span className="pui-message-name">{name}</span>}
            {dot && <span className="pui-hidden">, {presenceText(dot)}</span>}
            {bot && <Badge>Бот</Badge>}
            {time && <span className="pui-message-time">{time}</span>}
            {state}
          </div>
        )}
        <div ref={body} className="pui-message-body">
          {children}
        </div>
      </div>
    </div>
  );
}
