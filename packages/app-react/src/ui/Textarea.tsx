import { useEffect, useLayoutEffect } from "react";
import type { Base } from "./internal/base.js";
import { runReported } from "./internal/busy.js";
import { FieldFrame, useField, type FieldBase } from "./internal/field.js";
import { useKeyboardFocus } from "./internal/keyboardFocus.js";
import { useOwnRef } from "./internal/refs.js";

export interface TextareaProps extends FieldBase, Base<HTMLTextAreaElement> {
  /** Текст в поле */
  value: string;
  /** Новый текст после каждой буквы */
  onChange: (value: string) => unknown;
  /** Высота пустого поля в строках. @default 3 */
  rows?: number;
  /** Расти вместе с текстом. Если выключить, на компьютере высоту тянут за угол, на телефоне текст прокручивается внутри поля. @default true */
  autosize?: boolean;
  /** Пример значения, пока поле пустое */
  placeholder?: string;
  /** Больше букв не набрать */
  maxLength?: number;
  /** Меньше букв форма не отправит */
  minLength?: number;
  /** Поставить курсор сюда, когда экран открылся */
  autoFocus?: boolean;
  /** Только показать: текст можно выделить, но не поменять */
  readOnly?: boolean;
  /** Имя поля, его передаёт `form.field` */
  name?: string;
}

/** Поле для текста в несколько строк: комментарий, описание. Растёт вместе с текстом. */
export function Textarea({
  value,
  onChange,
  rows = 3,
  autosize = true,
  placeholder,
  maxLength,
  minLength,
  autoFocus,
  readOnly,
  name,
  className,
  style,
  id,
  ref,
  ...field
}: TextareaProps) {
  const ids = useField(field, id);
  const [own, attach] = useOwnRef(ref);
  const { keyboard, onFocus, onBlur } = useKeyboardFocus(readOnly && !field.disabled);

  useLayoutEffect(() => {
    if (own.current && autosize) fit(own.current);
  }, [value, rows, autosize]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const element = own.current;
    if (!element || !autosize || typeof ResizeObserver === "undefined") return;
    let width = element.clientWidth;
    const observer = new ResizeObserver(() => {
      if (element.clientWidth === width) return;
      width = element.clientWidth;
      fit(element);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [autosize]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <FieldFrame {...field} ids={ids} className={className} style={style}>
      <textarea
        {...ids.control}
        ref={attach}
        className="pui-textarea"
        data-invalid={ids.error ? true : undefined}
        data-autosize={autosize || undefined}
        data-keyboard={keyboard || undefined}
        onFocus={onFocus}
        onBlur={onBlur}
        name={name}
        rows={rows}
        value={value}
        placeholder={placeholder}
        maxLength={maxLength}
        minLength={minLength}
        required={field.required}
        disabled={field.disabled}
        readOnly={readOnly}
        autoFocus={autoFocus}
        onChange={(event) => runReported(() => onChange(event.target.value))}
      />
    </FieldFrame>
  );
}

// Высота по тексту: от rows строк до предела из css, дальше прокрутка внутри
function fit(element: HTMLTextAreaElement): void {
  const { scrollTop } = element;
  element.style.height = "auto";
  if (element.scrollHeight > element.clientHeight) element.style.height = `${element.scrollHeight + element.offsetHeight - element.clientHeight}px`;
  element.scrollTop = scrollTop;
}
