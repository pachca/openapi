import { useEffect, useId, useLayoutEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent, type PointerEvent } from "react";
import { Icon } from "./Icon.js";
import { IconButton } from "./IconButton.js";
import { Menu } from "./Menu.js";
import type { Base } from "./internal/base.js";
import { runReported } from "./internal/busy.js";
import { cx } from "./internal/cx.js";
import { FieldFrame, useField, type FieldBase } from "./internal/field.js";

export interface AnswersInputItem {
  /** Ключ строки, по нему поле различает их при перестановке. Свой или от поля */
  id: string;
  /** Текст варианта, у варианта из одной картинки пустой */
  label: string;
  /** Картинка варианта: выбранный файл или адрес уже загруженной */
  image?: File | string;
  /** Правильный ответ, отмечают со свойством `correct` у поля */
  correct?: boolean;
}

export interface AnswersInputProps extends FieldBase, Base<HTMLDivElement> {
  /** Варианты по порядку. Пустые строки до `min` поле показывает само: начинать можно с `[]` */
  value: readonly AnswersInputItem[];
  /** Варианты поменялись: набрали, добавили, убрали или переставили */
  onChange: (value: AnswersInputItem[]) => unknown;
  /** Меньше заполненных с `required` форма не отправит, столько строк видно сразу. @default 2 */
  min?: number;
  /** Больше вариантов не добавить. @default 10 */
  max?: number;
  /** Больше букв в варианте не набрать */
  maxLength?: number;
  /** Текст в пустой строке. @default "Вариант" */
  placeholder?: string;
  /** К варианту можно приложить картинку: выбрать файл или вставить из буфера. Хватит и одной картинки без текста */
  images?: boolean;
  /** Больший файл картинки поле не возьмёт, в байтах */
  maxImageSize?: number;
  /** Отмечать правильные ответы: `one` один, `many` несколько. С `required` форма не уйдёт, пока не отмечен ни один */
  correct?: "one" | "many";
  /** Имя поля, его передаёт `form.field` */
  name?: string;
}

const filled = (option: AnswersInputItem) => option.label.trim() !== "" || option.image !== undefined;

/** Адрес картинки для показа: у файла временный, пока строка на экране. */
function useImageSrc(image: File | string | undefined): string | undefined {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!(image instanceof File)) return;
    const next = URL.createObjectURL(image);
    setUrl(next);
    return () => {
      URL.revokeObjectURL(next);
      setUrl(undefined);
    };
  }, [image]);
  return image instanceof File ? url : image;
}

function Thumb({ image, label, disabled, onPick, onRemove }: { image: File | string; label: string; disabled: boolean | undefined; onPick: () => void; onRemove: () => void }) {
  const src = useImageSrc(image);
  return (
    <Menu
      align="start"
      trigger={
        <button type="button" className="pui-options-thumb" aria-label={`Картинка: ${label}`} disabled={disabled}>
          {src && <img src={src} alt="" />}
        </button>
      }
      items={[
        { label: "Заменить картинку", icon: "image", onSelect: onPick },
        { label: "Убрать картинку", icon: "trash", danger: true, onSelect: onRemove },
      ]}
    />
  );
}

// Маркер или номер строки списка: «- », «• », «1. », «2) »
const LIST_MARK = /^\s*(?:[-–—•*·]|\d{1,2}[.)])\s+/;

/**
 * Список вариантов ответа: строки с текстом и по желанию картинкой, которые добавляют, убирают и переставляют.
 * Enter добавляет строку следом, перетаскивают за значок слева (мышью и пальцем) или стрелками с клавиатуры на нём.
 * Список из буфера обмена встаёт по варианту на строку: маркеры и номера строк убираются, повторы пропускаются.
 */
export function AnswersInput({
  value,
  onChange,
  min = 2,
  max = 10,
  maxLength,
  placeholder = "Вариант",
  images = false,
  maxImageSize,
  correct: mark,
  name,
  className,
  style,
  id,
  ref,
  ...field
}: AnswersInputProps) {
  const base = useId();
  const next = useRef(0);
  const blanks = useRef<AnswersInputItem[]>([]);
  while (blanks.current.length < min) blanks.current.push({ id: `${base}blank${blanks.current.length}`, label: "" });
  // Пустые строки до min дописывает поле: пока в них ничего не ввели, в значении их нет
  const rows = [...value, ...blanks.current.filter((blank) => !value.some((option) => option.id === blank.id))].slice(0, Math.max(min, value.length));

  const list = useRef<HTMLUListElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const picking = useRef<string>(undefined);
  const focus = useRef<string>(undefined);
  const [dragged, setDragged] = useState<string>();
  const [refused, setRefused] = useState<string>();

  const shown = { ...field, error: field.error || refused };
  const ids = useField(shown, id);
  const { "aria-describedby": described } = ids.control;

  useEffect(() => {
    if (focus.current === undefined) return;
    list.current?.querySelector<HTMLElement>(`[data-option="${CSS.escape(focus.current)}"] input.pui-control-input`)?.focus();
    focus.current = undefined;
  });

  // Проверка формы: мало вариантов, два одинаковых или правильный ответ не отмечен
  useLayoutEffect(() => {
    const inputs = list.current?.querySelectorAll<HTMLInputElement>("input.pui-control-input");
    if (!inputs) return;
    const short = !!field.required && rows.filter(filled).length < min;
    const firstEmpty = rows.findIndex((option) => !filled(option));
    const unmarked = !!mark && !!field.required && !short && !rows.some((option) => filled(option) && option.correct);
    const firstFilled = rows.findIndex(filled);
    const seen = new Set<string>();
    rows.forEach((option, i) => {
      const text = option.label.trim().toLowerCase();
      const repeat = text !== "" && option.image === undefined && seen.has(text);
      if (text !== "" && option.image === undefined) seen.add(text);
      const few = short && i === Math.max(firstEmpty, 0);
      const none = unmarked && i === Math.max(firstFilled, 0);
      inputs[i]?.setCustomValidity(repeat ? "Такой вариант уже есть" : few ? `Нужно вариантов: не меньше ${min}` : none ? "Отметьте правильный ответ" : "");
    });
  });

  const emit = (options: AnswersInputItem[]) => {
    setRefused(undefined);
    void runReported(() => onChange(options));
  };
  const change = (key: string, patch: Partial<AnswersInputItem>) => emit(rows.map((option) => (option.id === key ? { ...option, ...patch } : option)));
  const add = (after: number) => {
    if (rows.length >= max) return;
    const fresh = { id: `${base}${next.current++}`, label: "" };
    focus.current = fresh.id;
    emit([...rows.slice(0, after + 1), fresh, ...rows.slice(after + 1)]);
  };
  const remove = (index: number) => {
    const gone = rows[index]!;
    blanks.current = blanks.current.filter((blank) => blank.id !== gone.id);
    focus.current = rows[index - 1]?.id ?? rows[index + 1]?.id;
    emit(rows.filter((_, i) => i !== index));
  };
  const move = (from: number, to: number) => {
    if (to < 0 || to >= rows.length || to === from) return;
    const options = [...rows];
    options.splice(to, 0, ...options.splice(from, 1));
    emit(options);
  };

  const attach = (key: string, file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) return setRefused("Приложить можно только картинку");
    if (maxImageSize !== undefined && file.size > maxImageSize) return setRefused(`Картинка больше ${Math.round(maxImageSize / 1024 / 1024)} МБ`);
    setRefused(undefined);
    change(key, { image: file });
  };
  const pick = (key: string) => {
    picking.current = key;
    picker.current?.click();
  };

  // Список из буфера: каждая строка становится вариантом. Первая идёт в пустую строку под курсором, остальные следом за ней
  const pasteList = (event: ClipboardEvent<HTMLInputElement>, index: number) => {
    const lines = event.clipboardData
      .getData("text/plain")
      .split(/\r?\n/)
      .map((line) => line.replace(LIST_MARK, "").trim().slice(0, maxLength))
      .filter(Boolean);
    if (lines.length < 2) return;
    event.preventDefault();
    const options = [...rows];
    const blank = (option: AnswersInputItem | undefined) => !!option && option.label === "" && option.image === undefined;
    const known = new Set(options.map((option) => option.label.trim().toLowerCase()).filter(Boolean));
    let at = options[index]!.label === "" ? index : index + 1;
    let placed = 0;
    let skipped = 0;
    for (const label of lines) {
      if (known.has(label.toLowerCase())) continue;
      if (options[at]?.label === "" && (blank(options[at]) || at === index)) options[at] = { ...options[at]!, label };
      else if (options.length < max) options.splice(at, 0, { id: `${base}${next.current++}`, label });
      else {
        skipped += 1;
        continue;
      }
      known.add(label.toLowerCase());
      focus.current = options[at]!.id;
      at += 1;
      placed += 1;
    }
    if (placed > 0) emit(options);
    if (skipped > 0) setRefused(`Вариантов не больше ${max}: из списка не поместилось ${skipped}`);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>, index: number) => {
    if (event.key === "Enter" && !event.nativeEvent.isComposing) {
      event.preventDefault();
      // Пустая строка ниже уже есть: переходим в неё, а не плодим новые
      const below = rows[index + 1];
      if (below && below.label === "" && below.image === undefined) {
        list.current?.querySelector<HTMLElement>(`[data-option="${CSS.escape(below.id)}"] input.pui-control-input`)?.focus();
      } else add(index);
    } else if (event.key === "Backspace" && rows[index]!.label === "" && rows[index]!.image === undefined && rows.length > min) {
      event.preventDefault();
      remove(index);
    }
  };

  // Перетаскивание указателем: строка встаёт туда, над чьей серединой он оказался
  const drag = (event: PointerEvent<HTMLButtonElement>) => {
    if (dragged === undefined) return;
    const items = [...(list.current?.querySelectorAll(":scope > .pui-options-row") ?? [])];
    const to = items.findIndex((item) => event.clientY < item.getBoundingClientRect().bottom);
    move(
      rows.findIndex((option) => option.id === dragged),
      to === -1 ? rows.length - 1 : to
    );
  };

  return (
    <FieldFrame {...shown} ids={ids} group className={cx("pui-options-field", className)} style={style}>
      <div ref={ref} className="pui-options" role="group" aria-labelledby={ids.labelId} aria-describedby={described}>
        <ul ref={list} className="pui-options-list" data-invalid={!!ids.error || undefined} data-disabled={field.disabled || undefined}>
          {rows.map((option, i) => {
            const title = `Вариант ${i + 1}`;
            return (
              <li key={option.id} data-option={option.id} className="pui-options-row" data-dragged={dragged === option.id || undefined}>
                <button
                  type="button"
                  className="pui-options-grip"
                  aria-label={`Переставить: ${title.toLowerCase()}, стрелками вверх и вниз`}
                  disabled={field.disabled}
                  onPointerDown={(event) => {
                    event.preventDefault();
                    event.currentTarget.setPointerCapture?.(event.pointerId);
                    setDragged(option.id);
                  }}
                  onPointerMove={drag}
                  onPointerUp={() => setDragged(undefined)}
                  onPointerCancel={() => setDragged(undefined)}
                  onKeyDown={(event) => {
                    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
                    event.preventDefault();
                    move(i, i + (event.key === "ArrowUp" ? -1 : 1));
                    // Строка переезжает вместе с фокусом, но React переставляет узел: ставим фокус заново
                    const grip = event.currentTarget;
                    requestAnimationFrame(() => grip.focus());
                  }}
                >
                  <Icon name="grip-vertical" size={16} />
                </button>
                {mark && (
                  <button
                    type="button"
                    className={cx("pui-options-mark", mark === "many" && "pui-options-mark-many")}
                    aria-label={`Правильный ответ: ${title.toLowerCase()}`}
                    aria-pressed={!!option.correct}
                    disabled={field.disabled}
                    onClick={() =>
                      mark === "many" ? change(option.id, { correct: !option.correct }) : emit(rows.map((row) => ({ ...row, correct: row.id === option.id })))
                    }
                  >
                    {option.correct && <Icon name="check" size={14} />}
                  </button>
                )}
                <input
                  className="pui-control-input pui-options-input"
                  type="text"
                  aria-label={title}
                  aria-invalid={(!!ids.error && !filled(option)) || undefined}
                  value={option.label}
                  placeholder={option.image !== undefined ? "Подпись к картинке" : `${placeholder} ${i + 1}`}
                  maxLength={maxLength}
                  disabled={field.disabled}
                  autoComplete="off"
                  onChange={(event) => change(option.id, { label: event.target.value })}
                  onKeyDown={(event) => onKeyDown(event, i)}
                  onPaste={(event) => {
                    const file = images ? event.clipboardData.files[0] : undefined;
                    if (!file) return pasteList(event, i);
                    event.preventDefault();
                    attach(option.id, file);
                  }}
                />
                {!images ? null : option.image !== undefined ? (
                  <Thumb image={option.image} label={title.toLowerCase()} disabled={field.disabled} onPick={() => pick(option.id)} onRemove={() => change(option.id, { image: undefined })} />
                ) : (
                  <IconButton icon="image" tone="muted" label={`Приложить картинку: ${title.toLowerCase()}`} disabled={field.disabled} onClick={() => pick(option.id)} />
                )}
                <IconButton icon="x" tone="muted" label={`Убрать: ${title.toLowerCase()}`} disabled={field.disabled || rows.length <= min} onClick={() => remove(i)} />
              </li>
            );
          })}
          {rows.length < max && (
            <li className="pui-options-more">
              <button type="button" className="pui-options-add" disabled={field.disabled} onClick={() => add(rows.length - 1)}>
                <Icon name="plus" size={16} />
                Добавить вариант
              </button>
            </li>
          )}
        </ul>
        {images && (
          <input
            ref={picker}
            type="file"
            accept="image/*"
            hidden
            name={name}
            onChange={(event) => {
              if (picking.current !== undefined) attach(picking.current, event.target.files?.[0]);
              event.target.value = "";
            }}
          />
        )}
      </div>
    </FieldFrame>
  );
}
