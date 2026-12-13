import { useState, type CSSProperties, type ReactNode, type Ref } from "react";
import { Combobox as Searched } from "@base-ui/react/combobox";
import { Select as Parts } from "@base-ui/react/select";
import { Spinner } from "../Spinner.js";
import { useBusy } from "./busy.js";
import { Chevron, ChoiceText, Guard, Tick, emptyText, type ChoiceItem } from "./choice.js";
import { cx } from "./cx.js";
import { FieldFrame, useField } from "./field.js";
import { popupPadding } from "./hostControls.js";
import { Rows, SearchField, typeToSearch, useSearch } from "./search.js";

interface Props {
  label: string;
  items: readonly ChoiceItem[] | undefined;
  value: readonly string[];
  onChange: (value: string[]) => unknown;
  placeholder: string;
  name?: string | undefined;
  disabled?: boolean | undefined;
  className?: string | undefined;
  style?: CSSProperties | undefined;
  id?: string | undefined;
  buttonRef?: Ref<HTMLButtonElement> | undefined;
  searchable?: boolean | undefined;
}

/** Фильтр над списком с выбором нескольких: кнопка «Первый +2» и список с флажками, с `searchable` ещё и с поиском. */
export function MultiFilter({ label, items, value, onChange, placeholder, name, disabled, className, style, id, buttonRef, searchable }: Props) {
  const ids = useField({}, id);
  const [busy, run] = useBusy();
  const first = value[0] === undefined ? undefined : items?.find((item) => item.value === value[0]);
  const text = value.length === 0 ? placeholder : `${first ? first.label : "Нет в списке"}${value.length > 1 ? ` +${value.length - 1}` : ""}`;
  const face = (
    <>
      <span className="pui-choice-value" data-empty={value.length === 0 || undefined}>
        <span className="pui-choice-title">{text}</span>
      </span>
      {busy ? <Spinner size={16} className="pui-choice-spinner" /> : <Chevron />}
    </>
  );
  const trigger = { ...ids.control, ref: buttonRef, className: "pui-choice-button", "aria-labelledby": ids.labelId, "aria-busy": busy || undefined };
  const shared = { value: [...value], onValueChange: (next: string[]) => void run(() => onChange(next)), disabled, readOnly: busy };
  return (
    <FieldFrame ids={ids} label={label} hideLabel className={cx("pui-field-filter", className)} style={style}>
      <div className="pui-choice">
        {searchable ? (
          <SearchedList label={label} items={items} picked={value} trigger={trigger} face={face} {...shared} />
        ) : (
          <Parts.Root multiple {...shared} modal={false}>
            <Parts.Trigger {...trigger}>{face}</Parts.Trigger>
            <Parts.Portal className="pui-portal">
              <Parts.Positioner className="pui-positioner" positionMethod="fixed" align="start" sideOffset={8} collisionPadding={popupPadding()} alignItemWithTrigger={false}>
                <Parts.Popup className="pui-popup pui-choice-popup pui-choice-popup-many">
                  <Parts.List className="pui-choice-list">
                    {items?.length ? (
                      items.map((item) => (
                        <Parts.Item key={item.value} value={item.value} label={item.label} disabled={item.disabled} className="pui-choice-row pui-choice-row-many">
                          <Tick checked={value.includes(item.value)} />
                          <ChoiceText item={item} title={<span className="pui-choice-title">{item.label}</span>} />
                        </Parts.Item>
                      ))
                    ) : (
                      <p className="pui-choice-empty">{emptyText(items)}</p>
                    )}
                  </Parts.List>
                </Parts.Popup>
              </Parts.Positioner>
            </Parts.Portal>
          </Parts.Root>
        )}
        <Guard filled={value.length > 0} required={false} disabled={disabled} name={name} value={value.join(",")} controlId={ids.id} />
      </div>
    </FieldFrame>
  );
}

interface SearchedProps {
  label: string;
  items: readonly ChoiceItem[] | undefined;
  picked: readonly string[];
  value: string[];
  onValueChange: (value: string[]) => void;
  disabled: boolean | undefined;
  readOnly: boolean;
  trigger: Record<string, unknown>;
  face: ReactNode;
}

/** Тот же список с поиском над строками, как отбор по тегам в Пачке. */
function SearchedList({ label, items, picked, value, onValueChange, disabled, readOnly, trigger, face }: SearchedProps) {
  const search = useSearch(items, undefined, false);
  // Строка не подсвечена, пока по списку не повели мышью или клавишами
  const [moved, setMoved] = useState(false);
  return (
    <Searched.Root<string, true, ChoiceItem>
      {...search.root}
      multiple
      autoHighlight={false}
      value={value}
      onValueChange={(next, details) => {
        if (details.reason === "escape-key") return details.allowPropagation();
        onValueChange(next);
      }}
      onItemHighlighted={(item, details) => {
        if (details.reason !== "none") setMoved(true);
        search.root.onItemHighlighted(item, details);
      }}
      onOpenChange={(next, details) => {
        if (!next && details.reason === "item-press") return details.cancel(); // выбирают дальше
        setMoved(false);
        if (!next) search.setQuery("");
        search.setOpen(next);
      }}
      onInputValueChange={search.setQuery}
      disabled={disabled}
      readOnly={readOnly}
    >
      <Searched.Trigger {...trigger} onKeyDown={typeToSearch(search)}>
        {face}
      </Searched.Trigger>
      <Searched.Portal className="pui-portal">
        <Searched.Positioner className="pui-positioner" positionMethod="fixed" align="start" sideOffset={8} collisionPadding={popupPadding()}>
          <Searched.Popup className="pui-popup pui-choice-popup pui-choice-popup-search pui-choice-popup-filter" data-moved={moved || undefined} aria-label={label}>
            <SearchField query={search.query} onClear={() => search.setQuery("")} />
            <Rows items={items} label={label} picked={picked} onScroll={search.onScroll} />
          </Searched.Popup>
        </Searched.Positioner>
      </Searched.Portal>
    </Searched.Root>
  );
}
