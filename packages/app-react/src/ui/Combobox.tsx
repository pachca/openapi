import { useMemo, useState } from "react";
import { Combobox as Parts } from "@base-ui/react/combobox";
import { Icon } from "./Icon.js";
import { Spinner } from "./Spinner.js";
import type { Base } from "./internal/base.js";
import { useBusy } from "./internal/busy.js";
import { Chevron, Guard, plain, toItems, type ChoiceItem } from "./internal/choice.js";
import { cx } from "./internal/cx.js";
import { FieldFrame, useField, type FieldBase } from "./internal/field.js";
import { popupPadding } from "./internal/hostControls.js";
import type { Options } from "./internal/options.js";
import { Rows, SearchField, useSearch } from "./internal/search.js";

export interface ComboboxProps<V extends string = string> extends FieldBase, Base<HTMLButtonElement> {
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
  /** `filter` для строки фильтров над списком: текст со стрелкой без обводки и подписи (её читает диктор), в списке первой строкой «Все» сбрасывает выбор. Пока выбора нет, стоит `placeholder`, приглушённый. @default "field" */
  variant?: "field" | "filter";
  /** Подпись строки, которая сбрасывает выбор, только для `variant="filter"`. Выбор сбросили: `onChange("")`. `false` убирает строку. @default "Все" */
  allLabel?: string | false;
}

// Значение строки «Все»: у вариантов такого нет
const ALL = "\u0000all";

/** Выбор одного из многих вариантов: список с поиском, регистр и «ё» не важны. */
export function Combobox<V extends string>({
  value,
  onChange,
  options,
  placeholder = "Выберите значение",
  name,
  variant = "field",
  allLabel = "Все",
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
}: ComboboxProps<V>) {
  const ids = useField({ hint, error, required }, id);
  const [busy, run] = useBusy();
  const filter = variant === "filter";
  const hasAll = filter && allLabel !== false;
  const items = useMemo(() => {
    const own = toItems(options);
    if (!own || !hasAll) return own;
    const all: ChoiceItem = { value: ALL, label: allLabel as string, search: plain(allLabel as string), muted: true, start: own.some((item) => item.start !== undefined) ? <Icon name="circle-user" size={20} /> : undefined };
    return [all, ...own];
  }, [options, hasAll, allLabel]);
  const chosen = items?.find((item) => item.value === value);
  const search = useSearch(items, hasAll && value === "" ? ALL : value, true);
  // Фильтр не подсвечивает строку, пока по списку не повели мышью или клавишами: выбранная при открытии не закрашена
  const [moved, setMoved] = useState(false);

  return (
    <FieldFrame ids={ids} label={label} hideLabel={hideLabel || filter} hint={filter ? undefined : hint} error={filter ? undefined : error} required={required} className={cx(filter && "pui-field-filter pui-field-filter-search", className)} style={style}>
      <div className="pui-choice">
        <Parts.Root<string, false, ChoiceItem>
          {...search.root}
          autoHighlight={filter ? false : search.root.autoHighlight}
          onItemHighlighted={(item, details) => {
            if (details.reason !== "none") setMoved(true);
            search.root.onItemHighlighted(item, details);
          }}
          value={chosen ? chosen.value : hasAll && value === "" ? ALL : null}
          onValueChange={(next) => {
            if (next === ALL) {
              if (value !== "") void run(() => onChange("" as V));
            } else if (next !== null && next !== value) void run(() => onChange(next as V));
          }}
          onOpenChange={(next) => {
            setMoved(false);
            search.setOpen(next);
          }}
          onInputValueChange={search.setQuery}
          disabled={disabled}
          readOnly={busy}
        >
          <Parts.Trigger
            {...ids.control}
            ref={ref}
            className="pui-choice-button"
            aria-labelledby={ids.labelId}
            aria-busy={busy || undefined}
            onKeyDown={(event) => {
              // Буква на поле начинает поиск, а не выбирает первое похожее. Пока фокус не в строке поиска, буквы копятся здесь
              if (event.key.length !== 1 || (event.key === " " && !search.open) || event.ctrlKey || event.metaKey || event.altKey) return;
              event.preventBaseUIHandler();
              event.preventDefault();
              if (!search.open) search.setOpen(true);
              search.setQuery(search.query + event.key);
            }}
          >
            <span className="pui-choice-value" data-empty={!chosen || undefined}>
              {chosen?.start !== undefined && <span className="pui-choice-start">{chosen.start}</span>}
              <span className="pui-choice-title">{chosen ? chosen.label : items || !value ? placeholder : null}</span>
            </span>
            {busy ? <Spinner size={16} className="pui-choice-spinner" /> : <Chevron />}
          </Parts.Trigger>
          <Parts.Portal className="pui-portal">
            <Parts.Positioner className="pui-positioner" positionMethod="fixed" align="start" sideOffset={filter ? 5 : 8} collisionPadding={popupPadding()}>
              <Parts.Popup className={cx("pui-popup pui-choice-popup pui-choice-popup-search", filter && "pui-choice-popup-filter")} data-moved={moved || undefined} aria-label={label}>
                <SearchField query={search.query} onClear={() => search.setQuery("")} />
                <Rows items={items} label={label} onScroll={search.onScroll} />
              </Parts.Popup>
            </Parts.Positioner>
          </Parts.Portal>
        </Parts.Root>
        <Guard filled={value !== ""} required={required} disabled={disabled} name={name} value={value} controlId={ids.id} />
      </div>
    </FieldFrame>
  );
}
