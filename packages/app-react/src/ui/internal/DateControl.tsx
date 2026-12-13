import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type Ref } from "react";
import { Icon } from "../Icon.js";
import { runReported } from "./busy.js";
import { Calendar } from "./Calendar.js";
import { ClearButton, ControlBox } from "./control.js";
import { fromText, maskDate, toText, within } from "./dates.js";
import { FieldPopup } from "./fieldPopup.js";
import type { FieldIds } from "./field.js";
import { useOwnRef } from "./refs.js";
import { isTouch } from "./touch.js";

interface DateControlProps {
  control: FieldIds["control"];
  invalid: boolean;
  /** Имя поля в паре «начало, конец», у одиночного поля подпись есть в рамке */
  ariaLabel?: string | undefined;
  value: string;
  onChange: (value: string) => unknown;
  min?: string | undefined;
  max?: string | undefined;
  range?: { from: string; to: string } | undefined;
  /** Стрелки на год в календаре */
  years?: boolean | undefined;
  /** Набранное не годится: текст ошибки, `undefined` когда годится */
  onProblem: (problem: string | undefined) => void;
  placeholder: string;
  required?: boolean | undefined;
  disabled?: boolean | undefined;
  autoFocus?: boolean | undefined;
  name?: string | undefined;
  inputRef?: Ref<HTMLInputElement> | undefined;
}

/** Поле даты: набирают «02.12.2026» или выбирают день в календаре. */
export function DateControl({
  control,
  invalid,
  ariaLabel,
  value,
  onChange,
  min,
  max,
  range,
  years,
  onProblem,
  placeholder,
  required,
  disabled,
  autoFocus,
  name,
  inputRef,
}: DateControlProps) {
  const [input, attach] = useOwnRef(inputRef);
  const box = useRef<HTMLDivElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const popupId = useId();
  const [open, setOpen] = useState(false);
  const [inGrid, setInGrid] = useState(false);
  const [draft, setDraft] = useState<string | null>(null); // текст, пока его набирают
  const [touch] = useState(isTouch);

  const text = draft ?? toText(value);
  const problem = problemOf(text, min, max);
  const parse = (typed: string) => fromText(typed, min, max);

  useLayoutEffect(() => input.current?.setCustomValidity(problem ?? ""), [input, problem]);
  // Дату поменяли снаружи: набранный до этого текст больше не нужен
  useEffect(() => {
    setDraft(null);
    onProblem(undefined);
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (next: string) => {
    if (next !== value) runReported(() => onChange(next));
  };
  const close = () => {
    setOpen(false);
    setInGrid(false);
  };
  const toInput = () => {
    input.current?.focus();
    close();
  };
  const settle = () => {
    if (draft === null) return;
    const date = parse(draft);
    if (!draft.trim()) set("");
    else if (!problem && date) set(date);
    onProblem(problem);
    if (!problem) setDraft(null);
  };
  const choose = (date: string) => {
    setDraft(null);
    onProblem(undefined);
    toInput();
    set(date);
  };
  const type = (raw: string, caretAtEnd: boolean) => {
    const next = caretAtEnd && raw.length > text.length ? maskDate(raw) : raw.replace(/[^\d./,\- ]/g, "");
    setDraft(next);
    onProblem(undefined);
    const date = /\d{4}$/.test(next) || !next ? parse(next) : undefined;
    if (!next) set("");
    else if (date && within(date, min, max)) set(date);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      settle();
      setOpen(true);
      setInGrid(true);
    } else if (event.key === "Escape" && open) {
      event.preventDefault();
      event.stopPropagation(); // окно вокруг не закрывается
      close();
    } else if (event.key === "Enter") {
      if (open) event.preventDefault(); // первый Enter закрывает календарь, второй отправляет форму
      settle();
      close();
    } else if (event.key === "Tab") close(); // иначе Tab уйдёт в стражи фокуса вокруг открытого календаря
  };

  return (
    <>
      <ControlBox
        ref={box}
        className="pui-date"
        invalid={invalid}
        disabled={disabled}
        open={open}
        start={<Icon name="calendar" />}
        end={text && !disabled && !required ? <ClearButton onClick={() => choose("")} /> : undefined}
        onClick={() => {
          if (!disabled) setOpen(true);
        }}
      >
        <input
          {...control}
          ref={attach}
          className="pui-control-input"
          role="combobox"
          aria-label={ariaLabel}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-controls={open ? popupId : undefined}
          name={name}
          type="text"
          inputMode={touch ? "none" : "numeric"}
          autoComplete="off"
          placeholder={placeholder}
          maxLength={10}
          value={text}
          required={required}
          disabled={disabled}
          autoFocus={autoFocus}
          onChange={(event) => type(event.target.value, event.target.selectionStart === event.target.value.length)}
          onKeyDown={onKeyDown}
          onBlur={(event) => {
            if (event.relatedTarget instanceof Node && popup.current?.contains(event.relatedTarget)) return;
            settle();
            close();
          }}
        />
      </ControlBox>
      <FieldPopup
        open={open && !disabled}
        onClose={close}
        anchor={box}
        popup={popup}
        id={popupId}
        label="Календарь"
        className="pui-calendar-popup"
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            toInput();
          } else if (event.key === "Tab") keepInside(event);
        }}
      >
        <Calendar value={value} min={min} max={max} range={range} years={years} focused={inGrid} onSelect={choose} />
      </FieldPopup>
    </>
  );
}

// Tab ходит по кругу внутри календаря, из него выходят по Esc или выбором дня
function keepInside(event: KeyboardEvent<Element>): void {
  const stops = [...event.currentTarget.querySelectorAll<HTMLElement>("button:not(:disabled)")].filter((button) => button.tabIndex >= 0);
  const at = stops.indexOf(document.activeElement as HTMLElement);
  event.preventDefault();
  stops[(at + (event.shiftKey ? stops.length - 1 : 1)) % stops.length]?.focus();
}

function problemOf(text: string, min: string | undefined, max: string | undefined): string | undefined {
  if (!text.trim()) return undefined;
  const date = fromText(text, min, max);
  if (!date) return "Укажите дату в виде 02.12.2026";
  if (min && date < min) return `Не раньше ${toText(min)}`;
  if (max && date > max) return `Не позже ${toText(max)}`;
  return undefined;
}
