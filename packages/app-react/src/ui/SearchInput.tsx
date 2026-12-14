import { useContext } from "react";
import type { Base } from "./internal/base.js";
import { runReported } from "./internal/busy.js";
import { cx } from "./internal/cx.js";
import { isTouch } from "./internal/touch.js";
import { useOwnRef } from "./internal/refs.js";
import { SearchAria } from "./internal/searchAria.js";
import { Icon } from "./Icon.js";
import { Spinner } from "./Spinner.js";
import { PlacedMenu } from "./Menu.js";
import { Chevron } from "./internal/choice.js";

export interface SearchFilter<V extends string = string> {
  /** Что отбирают, для экранного диктора: «Кого показать» */
  ariaLabel: string;
  /** Что выбрано */
  value: V;
  /** Получает выбранное */
  onChange: (value: V) => unknown;
  /** Варианты по порядку, первым обычно «Все» */
  options: readonly { value: V; label: string }[];
}

export interface SearchInputProps<V extends string = string> extends Base<HTMLInputElement> {
  /** Что ищут */
  value: string;
  /** Новый текст после каждой буквы, пустая строка после крестика или Esc */
  onChange: (value: string) => unknown;
  /** Что ищут, для экранного диктора: «Поиск заявок». @default "Поиск" */
  ariaLabel?: string;
  /** Текст в пустой строке. @default "Поиск…" */
  placeholder?: string;
  /** Показать, что ответ ещё грузится */
  busy?: boolean;
  /** Поиск пока недоступен */
  disabled?: boolean;
  /** Поставить курсор сюда, когда экран открылся */
  autoFocus?: boolean;
  /** Имя поля, его передаёт `form.field` */
  name?: string;
  /** Отбор внутри поиска: выбранное написано на кнопке перед текстом, как «Все» в поиске участников Пачки */
  filter?: SearchFilter<V>;
}

/** Строка поиска над списком: лупа, крестик, Esc очищает. Подпись не видна, её заменяет лупа. Ширину задаёт место: в шапке `Page` и в `Toolbar` широкого экрана до 360 пикселей, в узком месте и в колонке во всю ширину. */
export function SearchInput<V extends string = string>({ value, onChange, ariaLabel: label = "Поиск", placeholder = "Поиск…", busy, disabled, autoFocus, name, filter, className, style, id, ref }: SearchInputProps<V>) {
  const [own, attach] = useOwnRef(ref);
  const aria = useContext(SearchAria);
  const chosen = filter?.options.find((option) => option.value === filter.value)?.label;
  const clear = () => {
    runReported(() => onChange(""));
    own.current?.focus();
  };
  return (
    <div
      className={cx("pui-search", className)}
      style={style}
      data-disabled={disabled || undefined}
      onMouseDown={(event) => {
        const pressed = (event.target as Element).closest("input, button");
        if (pressed && event.currentTarget.contains(pressed)) return;
        event.preventDefault();
        own.current?.focus();
      }}
    >
      {busy ? <Spinner size={16} className="pui-search-spinner" /> : <Icon name="search" className="pui-search-icon" />}
      {filter && (
        <PlacedMenu
          align="start"
          sideOffset={5}
          trigger={
            <button type="button" className="pui-search-filter" aria-label={`${filter.ariaLabel}: ${chosen ?? ""}`} disabled={disabled}>
              <span className="pui-search-filter-text">{chosen}</span>
              <Chevron />
            </button>
          }
          items={filter.options.map((option) => ({ label: option.label, checked: option.value === filter.value, onSelect: () => filter.onChange(option.value) }))}
        />
      )}
      <input
        ref={attach}
        id={id}
        name={name}
        className="pui-search-input"
        type="text"
        role="searchbox"
        inputMode="search"
        enterKeyHint="search"
        aria-label={label}
        aria-keyshortcuts="Escape"
        autoComplete="off"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        placeholder={placeholder}
        value={value}
        disabled={disabled}
        autoFocus={autoFocus}
        {...aria}
        onChange={(event) => runReported(() => onChange(event.target.value))}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault(); // ищет по мере набора, форму вокруг не отправляет
            // На телефоне «Найти» прячет клавиатуру: она закрывает половину найденного
            if (isTouch()) event.currentTarget.blur();
          }
          if (event.key !== "Escape" || !value) return;
          event.preventDefault();
          event.stopPropagation(); // окно вокруг не закрывается
          clear();
        }}
      />
      {value && !disabled && (
        <button type="button" className="pui-search-clear" tabIndex={-1} aria-label="Очистить поиск" onMouseDown={(event) => event.preventDefault()} onClick={clear}>
          <Icon name="x" />
        </button>
      )}
    </div>
  );
}
