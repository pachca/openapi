import { useMemo } from "react";
import { Combobox as Parts } from "@base-ui/react/combobox";
import { Spinner } from "./Spinner.js";
import type { Base } from "./internal/base.js";
import { useBusy } from "./internal/busy.js";
import { Chevron, Guard, toItems, type ChoiceItem } from "./internal/choice.js";
import { FieldFrame, useField, type FieldBase } from "./internal/field.js";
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
}

/** Выбор одного из многих вариантов: список с поиском, регистр и «ё» не важны. */
export function Combobox<V extends string>({
  value,
  onChange,
  options,
  placeholder = "Выберите значение",
  name,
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
  const items = useMemo(() => toItems(options), [options]);
  const chosen = items?.find((item) => item.value === value);
  const search = useSearch(items, value, true);

  return (
    <FieldFrame ids={ids} label={label} hideLabel={hideLabel} hint={hint} error={error} required={required} className={className} style={style}>
      <div className="pui-choice">
        <Parts.Root<string, false, ChoiceItem>
          {...search.root}
          value={chosen ? chosen.value : null}
          onValueChange={(next) => {
            if (next !== null && next !== value) void run(() => onChange(next as V));
          }}
          onOpenChange={search.setOpen}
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
            <Parts.Positioner className="pui-positioner" positionMethod="fixed" align="start" sideOffset={8} collisionPadding={8}>
              <Parts.Popup className="pui-popup pui-choice-popup pui-choice-popup-search" aria-label={label}>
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
