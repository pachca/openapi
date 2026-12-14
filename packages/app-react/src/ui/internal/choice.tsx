import { useEffect, useRef, useState, type ReactNode } from "react";
import { Dot } from "../Dot.js";
import { useBusy } from "./busy.js";
import { toOptions, type Options } from "./options.js";

/** Строка списка выбора: вариант или сотрудник. */
export interface ChoiceItem {
  value: string;
  label: string;
  description?: string | undefined;
  disabled?: boolean | undefined;
  start?: ReactNode;
  /** Цвет тега */
  color?: string | undefined;
  /** Приглушённая строка («Все» в фильтре) */
  muted?: boolean | undefined;
  /** Только для экранного диктора после подписи: «в сети» у сотрудника, чья точка на аватаре скрыта от диктора */
  spoken?: string | undefined;
  /** Текст, по которому строку находят: без регистра и «ё» */
  search: string;
}

/** Без регистра и «ё»: «Алёна» находится и как «алена». @internal */
export const plain = (text: string): string => text.toLowerCase().replaceAll("ё", "е");

/** Каждое слово запроса встречается в строке, порядок слов не важен. @internal */
export const matches = (item: ChoiceItem, query: string): boolean =>
  plain(query)
    .split(/\s+/)
    .every((word) => item.search.includes(word));

/** @internal */
export function toItems<V extends string>(options: Options<V> | undefined): readonly ChoiceItem[] | undefined {
  return (
    options &&
    toOptions(options).map((option) => ({
      ...option,
      start: option.start ?? (option.color ? <Dot size="lg" color={option.color} /> : undefined),
      search: plain(`${option.label} ${option.description ?? ""}`),
    }))
  );
}

/** Что написать в пустом списке: ещё грузится, вариантов нет совсем или ничего не нашлось. @internal */
export const emptyText = (items: readonly unknown[] | undefined): string =>
  !items ? "Загрузка…" : items.length === 0 ? "Список пуст" : "Ничего не найдено";

/** Выбор одного из нескольких: `pending` показывает, какой вариант сейчас применяется. @internal */
export function usePending<V>(onChange: (value: V) => unknown): [V | undefined, (value: V) => void] {
  const [busy, run] = useBusy();
  const [last, setLast] = useState<V>();
  const choose = (value: V) =>
    void run(() => {
      setLast(value);
      return onChange(value);
    });
  return [busy ? last : undefined, choose];
}

/** Стрелка поля выбора: ниже обычной. @internal */
export function Chevron() {
  return (
    <svg className="pui-icon pui-choice-chevron" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m6 9 4 3 4-3" />
    </svg>
  );
}

/** Маленький крестик: снять выбор. @internal */
export function Cross() {
  return (
    <svg className="pui-icon" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
      <path d="m7 7 6 6M13 7l-6 6" />
    </svg>
  );
}

/** Галочка и черта внутри флажка. @internal */
export function TickMarks() {
  return (
    <svg className="pui-tick-marks" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path className="pui-tick-check" d="M20 6 9 17l-5-5" />
      <path className="pui-tick-minus" d="M5 12h14" />
    </svg>
  );
}

/** Флажок строки списка: только вид, нажимают всю строку. @internal */
export function Tick({ checked }: { checked: boolean }) {
  return (
    <span className="pui-tick-place" aria-hidden="true">
      <span className="pui-tick" data-checked={checked || undefined}>
        <TickMarks />
      </span>
    </span>
  );
}

/** Значок, текст и пояснение варианта. `title` заменяет текст, когда его рисует список. @internal */
export function ChoiceText({ item, title }: { item: ChoiceItem; title?: ReactNode }) {
  return (
    <>
      {item.start !== undefined && <span className="pui-choice-start">{item.start}</span>}
      <span className="pui-choice-text">
        {title ?? <span className="pui-choice-title">{item.label}</span>}
        {item.spoken && <span className="pui-hidden">, {item.spoken}</span>}
        {item.description && <span className="pui-choice-more">{item.description}</span>}
      </span>
    </>
  );
}

const MESSAGE = "Пожалуйста, выберите значение";

interface GuardProps {
  filled: boolean;
  required: boolean | undefined;
  disabled: boolean | undefined;
  name: string | undefined;
  value: string;
  /** Куда перевести фокус, когда форма показывает ошибку */
  controlId: string;
}

/** Скрытое поле формы под выбором: обязательность проверяет сама форма, и подсказка браузера встаёт у поля. @internal */
export function Guard({ filled, required, disabled, name, value, controlId }: GuardProps) {
  const input = useRef<HTMLInputElement>(null);
  const last = useRef(value);
  useEffect(() => {
    if (filled || !required) input.current?.setCustomValidity("");
    if (last.current === value) return;
    last.current = value;
    input.current?.dispatchEvent(new Event("input", { bubbles: true })); // форма вокруг перепроверит поле
  }, [filled, required, value]);
  if (!required && name === undefined) return null;
  return (
    <input
      ref={input}
      className="pui-guard"
      tabIndex={-1}
      aria-hidden="true"
      autoComplete="off"
      name={name}
      required={required}
      disabled={disabled}
      value={value}
      onChange={() => {}}
      onFocus={() => document.getElementById(controlId)?.focus()}
      onInvalid={(event) => {
        if (!filled) event.currentTarget.setCustomValidity(MESSAGE);
      }}
    />
  );
}
