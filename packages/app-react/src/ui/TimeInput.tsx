import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Icon } from "./Icon.js";
import type { Base } from "./internal/base.js";
import { runReported } from "./internal/busy.js";
import { ClearButton, ControlBox } from "./internal/control.js";
import { FieldFrame, useField, type FieldBase } from "./internal/field.js";
import { FieldPopup } from "./internal/fieldPopup.js";
import { useOwnRef } from "./internal/refs.js";
import { completeTime, fromMinutes, isTime, maskTime, timesOf } from "./internal/times.js";
import { warnOnce } from "./internal/warn.js";

export interface TimeInputProps extends FieldBase, Base<HTMLInputElement> {
  /** Время `HH:MM` или пустая строка */
  value: string;
  /** Новое время `HH:MM`, пустая строка когда поле очистили */
  onChange: (value: string) => unknown;
  /** Самое раннее время, `HH:MM` */
  min?: string;
  /** Самое позднее время, `HH:MM` */
  max?: string;
  /** Через сколько минут идут времена в списке. Набрать можно любое. @default 30 */
  step?: number;
  /** Текст в пустом поле. @default "Укажите время" */
  placeholder?: string;
  /** Поставить курсор сюда, когда экран открылся */
  autoFocus?: boolean;
  /** Имя поля, его передаёт `form.field` */
  name?: string;
}

/** Поле для времени: его выбирают в списке или набирают «10:30». */
export function TimeInput({
  value,
  onChange,
  min: rawMin,
  max: rawMax,
  step = 30,
  placeholder = "Укажите время",
  autoFocus,
  name,
  className,
  style,
  id,
  ref,
  ...field
}: TimeInputProps) {
  const ids = useField(field, id);
  // «9:00» и «18:00:00» тоже пределы: сравниваются строки, поэтому всё приводится к HH:MM
  const min = limitOf("min", rawMin);
  const max = limitOf("max", rawMax);
  const [input, attach] = useOwnRef(ref);
  const box = useRef<HTMLDivElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<string | null>(null); // текст, пока его набирают
  const [active, setActive] = useState("");
  // Строку выделила мышь: список под ней не прокручивается, как в вебе (прокрутка только от стрелок и набора)
  const byPointer = useRef(false);
  const times = useMemo(() => timesOf(Math.max(1, step), min, max), [step, min, max]);
  const text = draft ?? value;

  useEffect(() => setDraft(null), [value]);

  // Без выбранной строки список открывается и стрелки начинают с ближайшего времени: к набранному, а пока пусто, к текущему
  const nearest = () => {
    const now = new Date();
    const from = value || fromMinutes(now.getHours() * 60 + now.getMinutes());
    return times.find((time) => time >= from) ?? times[times.length - 1] ?? "";
  };
  useLayoutEffect(() => {
    if (!open) return;
    if (byPointer.current) {
      byPointer.current = false;
      return;
    }
    const at = active || nearest();
    const frame = requestAnimationFrame(() => {
      const row = popup.current?.querySelector(`[data-time="${at}"]`);
      row?.scrollIntoView({ block: "nearest" });
    });
    return () => cancelAnimationFrame(frame);
  }, [open, active]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (next: string) => {
    if (next !== value) runReported(() => onChange(next));
  };
  const show = () => {
    if (open || field.disabled) return;
    byPointer.current = false;
    setActive(value && times.includes(value) ? value : "");
    setOpen(true);
  };
  const close = () => setOpen(false);
  const settle = () => {
    if (draft === null) return;
    const time = completeTime(draft);
    if (!draft) set("");
    else if (time) set(min && time < min ? min : max && time > max ? max : time);
    setDraft(null);
  };
  const choose = (time: string) => {
    setDraft(null);
    close();
    input.current?.focus();
    set(time);
  };
  const type = (raw: string) => {
    const next = raw.length > text.length || isTime(raw) ? maskTime(raw) : raw.replace(/[^\d:]/g, "");
    byPointer.current = false;
    setDraft(next);
    if (!next) set("");
    else if (isTime(next) && !(min && next < min) && !(max && next > max)) set(next);
    setActive(next ? (times.find((time) => time.startsWith(next)) ?? "") : "");
    if (!open) setOpen(true);
  };

  // Заливка одна: строка под мышью, а когда мышь ушла со списка, ни одной, как в списке веба (data-highlighted). Касание её не двигает
  const point = (time: string) => {
    if (time === active) return;
    byPointer.current = true;
    setActive(time);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    byPointer.current = false;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) return show();
      const next = times.indexOf(active) + (event.key === "ArrowDown" ? 1 : -1);
      setActive(active ? (times[(next + times.length) % times.length] ?? "") : nearest());
    } else if (event.key === "Escape" && open) {
      event.preventDefault();
      event.stopPropagation(); // окно вокруг не закрывается
      close();
    } else if (event.key === "Enter") {
      if (open) event.preventDefault(); // первый Enter выбирает время, второй отправляет форму
      if (open && active && (draft === null || active.startsWith(draft))) choose(active);
      else settle();
      close();
    } else if (event.key === "Tab") close(); // иначе Tab уйдёт в стражи фокуса вокруг открытого списка
  };

  return (
    <FieldFrame {...field} ids={ids} className={className} style={style}>
      <ControlBox
        ref={box}
        className="pui-time"
        invalid={!!ids.error}
        disabled={field.disabled}
        open={open}
        start={<Icon name="clock" />}
        end={text && !field.disabled && !field.required ? <ClearButton onClick={() => choose("")} /> : undefined}
        onClick={() => {
          if (!open) input.current?.select();
          show();
        }}
      >
        <input
          {...ids.control}
          ref={attach}
          className="pui-control-input"
          role="combobox"
          aria-expanded={open}
          aria-haspopup="listbox"
          aria-autocomplete="none"
          aria-controls={open ? listId : undefined}
          aria-activedescendant={open && active ? `${listId}-${active}` : undefined}
          name={name}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          placeholder={placeholder}
          value={text}
          required={field.required}
          disabled={field.disabled}
          autoFocus={autoFocus}
          onFocus={(event) => event.currentTarget.select()}
          onChange={(event) => type(event.target.value)}
          onKeyDown={onKeyDown}
          onBlur={() => {
            settle();
            close();
          }}
        />
      </ControlBox>
      <FieldPopup open={open && times.length > 0} onClose={close} anchor={box} popup={popup} id={`${listId}-popup`} label={field.label} role="presentation" className="pui-time-popup">
        <div id={listId} role="listbox" aria-label={field.label}>
          {times.map((time) => (
            <div
              key={time}
              id={`${listId}-${time}`}
              role="option"
              className="pui-time-row"
              aria-selected={time === value}
              data-time={time}
              data-active={time === active || undefined}
              onMouseMove={(event) => {
                // Список прокрутили под неподвижной мышью (Safari шлёт такое движение): выделение остаётся у стрелок
                if (event.movementX === 0 && event.movementY === 0) return;
                point(time);
              }}
              onPointerLeave={(event) => {
                if (event.pointerType === "touch" || (event.relatedTarget instanceof Element && event.relatedTarget.closest(".pui-time-row"))) return;
                point("");
              }}
              onClick={() => choose(time)}
            >
              {time}
              {time === value && <Icon name="check" className="pui-time-check" />}
            </div>
          ))}
        </div>
      </FieldPopup>
    </FieldFrame>
  );
}

function limitOf(name: "min" | "max", value: string | undefined): string | undefined {
  if (!value) return undefined;
  const time = completeTime(value);
  if (!time) warnOnce(`TimeInput: ${name} принимает время HH:MM, а получил «${value}». Предел не действует`);
  return time;
}
