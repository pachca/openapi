import { useId, type CSSProperties, type ReactNode, type Ref } from "react";
import { Combobox as Parts } from "@base-ui/react/combobox";
import { Spinner } from "../Spinner.js";
import { useBusy } from "./busy.js";
import { Chevron, Cross, Guard, type ChoiceItem } from "./choice.js";
import { cx } from "./cx.js";
import { FieldFrame, useField, type FieldBase } from "./field.js";
import { popupPadding } from "./hostControls.js";
import { Rows, useSearch } from "./search.js";

interface PickerProps extends FieldBase {
  items: readonly ChoiceItem[] | undefined;
  placeholder: string;
  name?: string | undefined;
  className?: string | undefined;
  style?: CSSProperties | undefined;
  id?: string | undefined;
  inputRef?: Ref<HTMLInputElement> | undefined;
  /** Подпись значения, которого в списке нет */
  unknown: (value: string) => string;
}

/** Enter в открытом списке выбирает строку, а когда выбирать нечего, форму не отправляет. */
const keepForm = (open: boolean) => (event: { key: string; preventDefault: () => void }) => {
  if (open && event.key === "Enter") event.preventDefault();
};

/** Список под полем. Сотрудники как в вебе: на 5 пикселей ниже поля, до 240 пикселей; подписи на 8 ниже, до 250. */
function Popup({ people, children }: { people: boolean; children: ReactNode }) {
  return (
    <Parts.Portal className="pui-portal">
      <Parts.Positioner className="pui-positioner" positionMethod="fixed" align="start" sideOffset={people ? 5 : 8} collisionPadding={popupPadding()}>
        <Parts.Popup className={cx("pui-popup pui-choice-popup pui-choice-popup-field", people && "pui-choice-popup-people")}>{children}</Parts.Popup>
      </Parts.Positioner>
    </Parts.Portal>
  );
}

interface SinglePickerProps extends PickerProps {
  value: string;
  onChange: (value: string) => unknown;
}

/** Поле с поиском внутри, выбирают одно: пока список закрыт, в поле стоит выбранное. */
export function SinglePicker({ value, onChange, items, placeholder, unknown, name, className, style, id, inputRef, ...field }: SinglePickerProps) {
  const ids = useField(field, id);
  const saidId = useId();
  const [busy, run] = useBusy();
  const search = useSearch(items, value, false);
  const chosen = items?.find((item) => item.value === value);
  const said = chosen ? chosen.label : value && items ? unknown(value) : "";
  const { control } = ids;

  return (
    <FieldFrame {...field} ids={ids} className={className} style={style}>
      <div className="pui-choice">
        <Parts.Root<string, false, ChoiceItem>
          {...search.root}
          value={value === "" ? null : value}
          onValueChange={(next, details) => {
            // Стёртый запрос и Esc выбора не снимают: для этого есть крестик
            if (details.reason === "escape-key") details.allowPropagation();
            else if (next !== null && next !== value) void run(() => onChange(next));
          }}
          onOpenChange={search.setOpen}
          onInputValueChange={search.setQuery}
          disabled={field.disabled}
          readOnly={busy}
        >
          <Parts.InputGroup className={cx("pui-picker pui-picker-single", !!ids.error && "pui-invalid")} aria-labelledby={ids.labelId}>
            {chosen?.start !== undefined && search.query === "" && <span className="pui-choice-start">{chosen.start}</span>}
            <Parts.Input
              {...control}
              ref={inputRef}
              className="pui-picker-input"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              data-chosen={(said !== "" && !search.open) || undefined}
              placeholder={said || (value && !items ? "" : placeholder)}
              aria-describedby={cx(said !== "" && saidId, control["aria-describedby"]) || undefined}
              aria-busy={busy || undefined}
              onKeyDown={keepForm(search.open)}
            />
            {said !== "" && (
              <span id={saidId} className="pui-hidden">
                Выбрано: {said}
              </span>
            )}
            {busy ? (
              <Spinner size={16} className="pui-choice-spinner" />
            ) : said !== "" && !field.required && !field.disabled ? (
              <button
                type="button"
                className="pui-icon-button pui-icon-button-sm"
                aria-label="Очистить"
                onClick={() => {
                  void run(() => onChange(""));
                  document.getElementById(ids.id)?.focus();
                }}
              >
                <Cross />
              </button>
            ) : (
              <Chevron />
            )}
          </Parts.InputGroup>
          <Popup people>
            <Rows items={items} label={field.label} onScroll={search.onScroll} />
          </Popup>
        </Parts.Root>
        <Guard filled={value !== ""} required={field.required} disabled={field.disabled} name={name} value={value} controlId={ids.id} />
      </div>
    </FieldFrame>
  );
}

interface MultiPickerProps extends PickerProps {
  value: readonly string[];
  onChange: (value: string[]) => unknown;
  /** Вид выбранного: плотные подписи в поле или аватары с именами */
  look: "tags" | "people";
}

/** Поле с поиском внутри, выбирают несколько: выбранное стоит в поле, каждое можно убрать. */
export function MultiPicker({ value, onChange, items, placeholder, unknown, look, name, className, style, id, inputRef, ...field }: MultiPickerProps) {
  const ids = useField(field, id);
  const [busy, run] = useBusy();
  const search = useSearch(items, undefined, false);

  return (
    <FieldFrame {...field} ids={ids} className={className} style={style}>
      <div className="pui-choice">
        <Parts.Root<string, true, ChoiceItem>
          {...search.root}
          multiple
          value={value}
          onValueChange={(next, details) => {
            if (details.reason === "escape-key") return details.allowPropagation();
            if (details.reason === "item-press") search.setQuery("");
            void run(() => onChange(next));
          }}
          onOpenChange={(next, details) => {
            if (!next && details.reason === "item-press") return details.cancel(); // выбирают дальше
            search.setOpen(next);
          }}
          onInputValueChange={search.setQuery}
          disabled={field.disabled}
          readOnly={busy}
        >
          <Parts.InputGroup className={cx("pui-picker", `pui-picker-${look}`, !!ids.error && "pui-invalid")} aria-labelledby={ids.labelId}>
            <Parts.Chips className="pui-picker-chips" aria-label={value.length > 0 ? "Выбрано" : undefined}>
              {value.map((one) => {
                const item = items?.find((option) => option.value === one);
                const text = item ? item.label : items ? unknown(one) : "…";
                return (
                  <Parts.Chip key={one} className="pui-picked" aria-label={item?.spoken ? `${text}, ${item.spoken}` : text} {...(item?.color ? { "data-tag": "" } : {})}>
                    {item?.start !== undefined && <span className="pui-choice-start">{item.start}</span>}
                    <span className="pui-choice-title">{text}</span>
                    {!field.disabled && (
                      <Parts.ChipRemove className="pui-picked-remove" aria-label={`Удалить ${text}`}>
                        <Cross />
                      </Parts.ChipRemove>
                    )}
                  </Parts.Chip>
                );
              })}
              <Parts.Input
                {...ids.control}
                ref={inputRef}
                className="pui-picker-input"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                placeholder={value.length === 0 ? placeholder : ""}
                aria-busy={busy || undefined}
                onKeyDown={keepForm(search.open)}
              />
            </Parts.Chips>
            {busy && <Spinner size={16} className="pui-picker-busy" />}
          </Parts.InputGroup>
          <Popup people={look === "people"}>
            <Rows items={items} label={field.label} picked={value} onScroll={search.onScroll} />
          </Popup>
        </Parts.Root>
        <Guard filled={value.length > 0} required={field.required} disabled={field.disabled} name={name} value={value.join(",")} controlId={ids.id} />
      </div>
    </FieldFrame>
  );
}
