import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { Base } from "./internal/base.js";
import { runReported, useBusy } from "./internal/busy.js";
import { cx } from "./internal/cx.js";
import { useOwnRef } from "./internal/refs.js";
import { isTouch } from "./internal/touch.js";
import { Spinner } from "./Spinner.js";

// Значок отправки из поля сообщения Пачки, сетка 20: контур в пустом поле, залитый с текстом
const PLANE_LINE =
  "m4.92 3.279 11.996 5.665a1.17 1.17 0 0 1 0 2.112L4.918 16.722a1.167 1.167 0 0 1-1.595-1.467l1.894-5.081a.499.499 0 0 0 0-.348L3.323 4.745a1.167 1.167 0 0 1 1.596-1.466Zm1.833 7.556-1.436 3.851L15.242 10 5.317 5.313l1.436 3.852H10.5a.835.835 0 1 1 0 1.67H6.753Z";
const PLANE_FILL =
  "M17.404 9.375a1.17 1.17 0 0 0-.488-.431L4.919 3.279a1.167 1.167 0 0 0-1.596 1.466l1.647 4.42h5.195a.835.835 0 1 1 0 1.67H4.97l-1.647 4.42a1.167 1.167 0 0 0 1.595 1.467l11.998-5.666a1.169 1.169 0 0 0 .488-1.681Z";
/** Сколько значок улетает после отправки, мс: столько же в css */
const FLIGHT = 300;

export interface MessageInputProps extends Base<HTMLTextAreaElement> {
  /** Отправить текст: приходит без пробелов по краям. На компьютере отправляет Enter, строку переносит Shift+Enter; на телефоне Enter переносит строку, отправляет кнопка. Вернули промис: пока он не завершился, кнопка крутится и второй раз не отправить, после успеха поле очищается, при отказе текст остаётся, а отказ показывает уведомление. Ничего не вернули: поле очищается сразу, отправку показывает само сообщение в ленте (`state` у `Message`) */
  onSend: (text: string) => unknown;
  /** Текст в пустом поле: «Сообщение», «Комментарий к задаче». @default "Сообщение" */
  placeholder?: string;
  /** Что пишут, для экранного диктора. Без него читается `placeholder` */
  ariaLabel?: string;
  /** Черновик хранит приложение, например свой у каждой задачи: текст поля, вместе с `onChange`. Без них поле хранит текст само */
  value?: string;
  /** Новый текст после каждой буквы и пустая строка после отправки */
  onChange?: (value: string) => unknown;
  /** Значки слева под текстом: `IconButton` «Прикрепить файл», «Упомянуть». Кнопку отправки поле ставит справа само */
  actions?: ReactNode;
  /**
   * Ответ в ветке комментариев: пока поле пустое и курсор не в нём, это одна строка с кнопкой отправки справа. С курсором
   * или текстом поле раскрывается, и значки `actions` встают под текст
   */
  compact?: boolean;
  /** Слева от поля: `Avatar` того, кто пишет. Так поле встаёт в один столбец с сообщениями ветки */
  start?: ReactNode;
  /** Больше букв не набрать */
  maxLength?: number;
  /** Писать пока нельзя */
  disabled?: boolean;
  /** Поставить курсор сюда, когда экран открылся */
  autoFocus?: boolean;
}

/**
 * Поле сообщения или комментария, как поле ввода в чате Пачки: текст растёт вместе с написанным, внизу слева значки
 * приложения, справа кнопка отправки. Для чата под `MessageList`, обсуждения задачи, комментариев к записи: отдельные
 * `Textarea` и кнопку «Отправить» для этого не собирают. Стоит под лентой во всю её ширину, в панели `Sheet` внизу.
 * Под комментариями к записи и в ветке на доске поле ставят с `compact` и аватаром в `start`.
 */
export function MessageInput({ onSend, placeholder = "Сообщение", ariaLabel, value, onChange, actions, compact, start, maxLength, disabled, autoFocus, className, style, id, ref }: MessageInputProps) {
  const [own, attach] = useOwnRef(ref);
  const [kept, setKept] = useState("");
  const text = value ?? kept;
  const latest = useRef(text);
  latest.current = text;
  const [busy, run] = useBusy();
  // После отправки значок улетает вправо, как в чате Пачки: кнопка на это время остаётся синей
  const [flying, setFlying] = useState(false);
  const flight = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(flight.current), []);
  const set = (next: string) => {
    if (value === undefined) setKept(next);
    if (onChange) runReported(() => onChange(next));
  };

  // Высота по тексту: от одной строки до предела из css, дальше прокрутка внутри
  useLayoutEffect(() => {
    if (own.current) fit(own.current);
  }, [text, own]);
  useEffect(() => {
    const element = own.current;
    if (!element || typeof ResizeObserver === "undefined") return;
    let width = element.clientWidth;
    const observer = new ResizeObserver(() => {
      if (element.clientWidth === width) return;
      width = element.clientWidth;
      fit(element);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [own]);

  const body = text.trim();
  const send = async () => {
    if (!body || busy || disabled) return;
    setFlying(true);
    clearTimeout(flight.current);
    flight.current = setTimeout(() => setFlying(false), FLIGHT);
    const sent = await run(() => onSend(body));
    // Пока шла отправка, могли дописать: такой текст остаётся в поле
    if (sent && latest.current.trim() === body) set("");
    own.current?.focus();
  };

  const field = (
    <div
      className={cx("pui-message-input", compact && "pui-message-input-compact", !start && className)}
      style={start ? undefined : style}
      data-disabled={disabled || undefined}
      // Свёрнутым остаётся только пустое поле: с текстом значки и кнопка стоят под ним
      data-filled={text ? "" : undefined}
      onMouseDown={(event) => {
        // Нажатие в любом месте поля ставит курсор в текст, как в поле сообщения Пачки
        if ((event.target as Element).closest("textarea, button, a, input, label")) return;
        event.preventDefault();
        own.current?.focus();
      }}
    >
      <textarea
        ref={attach}
        id={id}
        className="pui-message-input-text"
        rows={1}
        aria-label={ariaLabel ?? placeholder}
        aria-keyshortcuts="Enter"
        enterKeyHint={isTouch() ? "enter" : "send"}
        placeholder={placeholder}
        maxLength={maxLength}
        disabled={disabled}
        autoFocus={autoFocus}
        value={text}
        onChange={(event) => set(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== "Enter" || event.shiftKey || event.altKey || event.nativeEvent.isComposing) return;
          // На телефоне Enter переносит строку: отправляет кнопка. Ctrl и ⌘ с Enter отправляют везде
          if (isTouch() && !event.metaKey && !event.ctrlKey) return;
          event.preventDefault();
          void send();
        }}
      />
      <div className="pui-message-input-bar">
        {actions && <div className="pui-message-input-actions">{actions}</div>}
        <button type="button" className="pui-message-input-send" aria-label="Отправить" aria-busy={busy || undefined} data-flying={flying ? "" : undefined} disabled={!body || busy || disabled} onClick={() => void send()}>
          <span className="pui-message-input-send-box">
            {busy && !flying ? (
              <Spinner size={16} />
            ) : (
              <svg className="pui-message-input-plane" width={20} height={20} viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" focusable="false">
                <path className="pui-message-input-plane-line" fillRule="evenodd" clipRule="evenodd" d={PLANE_LINE} />
                <path className="pui-message-input-plane-fill" d={PLANE_FILL} />
              </svg>
            )}
          </span>
        </button>
      </div>
    </div>
  );
  if (!start) return field;
  return (
    <div className={cx("pui-message-input-row", className)} style={style}>
      <div className="pui-message-input-start">{start}</div>
      {field}
    </div>
  );
}

function fit(element: HTMLTextAreaElement): void {
  const { scrollTop } = element;
  element.style.height = "auto";
  if (element.scrollHeight > element.clientHeight) element.style.height = `${element.scrollHeight + element.offsetHeight - element.clientHeight}px`;
  element.scrollTop = scrollTop;
}
