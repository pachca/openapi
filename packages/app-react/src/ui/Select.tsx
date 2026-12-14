import { useMemo } from "react";
import { Select as Parts } from "@base-ui/react/select";
import { Icon } from "./Icon.js";
import { Spinner } from "./Spinner.js";
import type { Base } from "./internal/base.js";
import { useBusy } from "./internal/busy.js";
import { Chevron, ChoiceText, Guard, emptyText, toItems, type ChoiceItem } from "./internal/choice.js";
import { cx } from "./internal/cx.js";
import { FieldFrame, useField, type FieldBase } from "./internal/field.js";
import { popupPadding } from "./internal/hostControls.js";
import type { Options } from "./internal/options.js";
import { SearchSelect } from "./internal/SearchSelect.js";
import { usePlace } from "./internal/place.js";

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
   * вариант виден обычным цветом. @default "filter" в `Toolbar`, иначе "field"
   */
  variant?: "field" | "filter";
  /** Поиск в списке, регистр и «ё» не важны: когда вариантов больше двадцати (города, чаты, отделы) */
  searchable?: boolean;
  /**
   * Подпись строки, которая сбрасывает выбор, только для `variant="filter"`: «Все отделы». Выбор сбросили: `onChange("")`. Пока выбора нет,
   * она же стоит в поле, если не задан `placeholder`. С поиском строка есть всегда («Все»), `false` её убирает; без поиска появляется, когда подпись задана
   */
  allLabel?: string | false;
}

// Значение строки «Все»: у вариантов такого нет
const ALL = "\u0000all";

/** Выбор одного из нескольких вариантов в выпадающем списке. Когда вариантов больше двадцати, добавьте `searchable`: в списке появится поиск. */
export function Select<V extends string>(props: SelectProps<V>) {
  const place = usePlace();
  const variant = props.variant ?? (place === "filters" ? "filter" : "field");
  return props.searchable ? <SearchSelect {...props} variant={variant} /> : <PlainSelect {...props} variant={variant} />;
}

function PlainSelect<V extends string>({
  value,
  onChange,
  options,
  placeholder,
  name,
  variant = "field",
  allLabel,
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
  const filter = variant === "filter";
  // Строка «Все» первой в списке фильтра: выбор сбрасывает, отдаёт пустое значение
  const all = filter && typeof allLabel === "string" ? allLabel : undefined;
  const items = useMemo(() => {
    const own = toItems(options);
    return own && all !== undefined ? [{ value: ALL, label: all, muted: true } as ChoiceItem, ...own] : own;
  }, [options, all]);
  const chosen = value === "" ? undefined : items?.find((item) => item.value === value);
  const empty = placeholder ?? all ?? "Выберите значение";
  // Фильтр по умолчанию (первый вариант или ничего) приглушён, другой выбор виден обычным цветом
  const quiet = filter && (value === "" || value === items?.[0]?.value);
  // Список с пояснениями шире поля: встаёт под его правым краем
  const described = items?.some((item) => item.description) ?? false;

  return (
    <FieldFrame ids={ids} label={label} hideLabel={hideLabel || filter} hint={filter ? undefined : hint} error={filter ? undefined : error} required={required} className={cx(filter && "pui-field-filter", quiet && "pui-field-filter-quiet", className)} style={style}>
      <div className="pui-choice">
        <Parts.Root
          value={chosen ? chosen.value : all !== undefined && value === "" ? ALL : null}
          onValueChange={(next) => {
            const picked = next === ALL ? "" : next;
            if (picked !== null && picked !== value) void run(() => onChange(picked as V));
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
              <span className="pui-choice-title">{chosen ? chosen.label : !value ? empty : items ? "Нет в списке" : null}</span>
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
