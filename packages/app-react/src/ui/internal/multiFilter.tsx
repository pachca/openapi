import type { CSSProperties, Ref } from "react";
import { Select as Parts } from "@base-ui/react/select";
import { Spinner } from "../Spinner.js";
import { useBusy } from "./busy.js";
import { Chevron, ChoiceText, Guard, Tick, emptyText, type ChoiceItem } from "./choice.js";
import { cx } from "./cx.js";
import { FieldFrame, useField } from "./field.js";
import { popupPadding } from "./hostControls.js";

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
}

/** Фильтр над списком с выбором нескольких: кнопка «Первый +2» и список с флажками. */
export function MultiFilter({ label, items, value, onChange, placeholder, name, disabled, className, style, id, buttonRef }: Props) {
  const ids = useField({}, id);
  const [busy, run] = useBusy();
  const first = value[0] === undefined ? undefined : items?.find((item) => item.value === value[0]);
  const text = value.length === 0 ? placeholder : `${first ? first.label : "Нет в списке"}${value.length > 1 ? ` +${value.length - 1}` : ""}`;
  return (
    <FieldFrame ids={ids} label={label} hideLabel className={cx("pui-field-filter", className)} style={style}>
      <div className="pui-choice">
        <Parts.Root multiple value={[...value]} onValueChange={(next) => void run(() => onChange(next as string[]))} modal={false} disabled={disabled} readOnly={busy}>
          <Parts.Trigger {...ids.control} ref={buttonRef} className="pui-choice-button" aria-labelledby={ids.labelId} aria-busy={busy || undefined}>
            <span className="pui-choice-value" data-empty={value.length === 0 || undefined}>
              <span className="pui-choice-title">{text}</span>
            </span>
            {busy ? <Spinner size={16} className="pui-choice-spinner" /> : <Chevron />}
          </Parts.Trigger>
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
        <Guard filled={value.length > 0} required={false} disabled={disabled} name={name} value={value.join(",")} controlId={ids.id} />
      </div>
    </FieldFrame>
  );
}
