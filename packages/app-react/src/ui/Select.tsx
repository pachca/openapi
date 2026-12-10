import { useMemo } from "react";
import { Select as Parts } from "@base-ui/react/select";
import { Icon } from "./Icon.js";
import { Spinner } from "./Spinner.js";
import type { Base } from "./internal/base.js";
import { useBusy } from "./internal/busy.js";
import { Chevron, ChoiceText, Guard, emptyText, toItems } from "./internal/choice.js";
import { cx } from "./internal/cx.js";
import { FieldFrame, useField, type FieldBase } from "./internal/field.js";
import { popupPadding } from "./internal/hostControls.js";
import type { Options } from "./internal/options.js";

export interface SelectProps<V extends string = string> extends FieldBase, Base<HTMLButtonElement> {
  /** Выбранное значение, `""` пока ничего не выбрано */
  value: V | "";
  /** Выбрали другое значение. Вернули промис: поле само покажет, что сохраняет, и сообщит об отказе */
  onChange: (value: V) => unknown;
  /** Варианты словарём `{ open: "Открыта" }` или массивом `{ value, label }`. `undefined` пока они загружаются. Ключи-числа (id записей) словарь ставит первыми по возрастанию, поэтому варианты из записей передавайте массивом */
  options: Options<V> | undefined;
  /** Текст, пока ничего не выбрано. @default "Выберите значение" */
  placeholder?: string;
  /** Имя поля, его передаёт `form.field` */
  name?: string;
  /**
   * `filter` для строки фильтров над списком: текст со стрелкой без обводки и подписи, подпись читает только диктор. Пока выбран
   * первый вариант (обычно «Все» или порядок по умолчанию), текст приглушён и темнеет при наведении и открытии, другой выбранный
   * вариант виден обычным цветом, как фильтры тредов и задач в вебе. @default "field"
   */
  variant?: "field" | "filter";
}

/** Выбор одного из нескольких вариантов в выпадающем списке. Когда вариантов больше двадцати, берите `Combobox`: в нём есть поиск. */
export function Select<V extends string>({
  value,
  onChange,
  options,
  placeholder = "Выберите значение",
  name,
  variant = "field",
  label,
  hideLabel,
  hint,
  error,
  required,
  disabled,
  className,
  style,
  id,
  ref,
}: SelectProps<V>) {
  const ids = useField({ hint, error, required }, id);
  const [busy, run] = useBusy();
  const items = useMemo(() => toItems(options), [options]);
  const chosen = items?.find((item) => item.value === value);
  const filter = variant === "filter";
  // Фильтр по умолчанию (первый вариант или ничего) приглушён, другой выбор виден, как text-foreground у фильтров тредов веба
  const quiet = filter && (value === "" || value === items?.[0]?.value);
  // Список с пояснениями шире поля: встаёт под его правым краем, как поля выбора в настройках веба
  const described = items?.some((item) => item.description) ?? false;

  return (
    <FieldFrame ids={ids} label={label} hideLabel={hideLabel || filter} hint={filter ? undefined : hint} error={filter ? undefined : error} required={required} className={cx(filter && "pui-field-filter", quiet && "pui-field-filter-quiet", className)} style={style}>
      <div className="pui-choice">
        <Parts.Root
          value={chosen ? chosen.value : null}
          onValueChange={(next) => {
            if (next !== null && next !== value) void run(() => onChange(next as V));
          }}
          modal={false}
          disabled={disabled}
          readOnly={busy}
        >
          <Parts.Trigger
            {...ids.control}
            ref={ref}
            className="pui-choice-button"
            aria-labelledby={ids.labelId}
            aria-busy={busy || undefined}
          >
            <span className="pui-choice-value" data-empty={!chosen || undefined}>
              {chosen?.start !== undefined && <span className="pui-choice-start">{chosen.start}</span>}
              <span className="pui-choice-title">{chosen ? chosen.label : !value ? placeholder : items ? "Нет в списке" : null}</span>
            </span>
            {busy ? <Spinner size={16} className="pui-choice-spinner" /> : <Chevron />}
          </Parts.Trigger>
          <Parts.Portal className="pui-portal">
            <Parts.Positioner className="pui-positioner" positionMethod="fixed" align={described ? "end" : "start"} sideOffset={filter ? 5 : 8} collisionPadding={popupPadding()} alignItemWithTrigger={false}>
              <Parts.Popup className={cx("pui-popup pui-choice-popup", described ? "pui-choice-popup-described" : filter && "pui-choice-popup-hug")}>
                <Parts.List className="pui-choice-list">
                  {items?.length ? (
                    items.map((item) => (
                      <Parts.Item key={item.value} value={item.value} label={item.label} disabled={item.disabled} className="pui-choice-row">
                        <ChoiceText item={item} title={<Parts.ItemText className="pui-choice-title">{item.label}</Parts.ItemText>} />
                        <Parts.ItemIndicator className="pui-choice-check">
                          <Icon name="check" size={20} />
                        </Parts.ItemIndicator>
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
        <Guard filled={value !== ""} required={required} disabled={disabled} name={name} value={value} controlId={ids.id} />
      </div>
    </FieldFrame>
  );
}
