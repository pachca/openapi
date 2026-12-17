import { useContext, useEffect, useLayoutEffect } from "react";
import { createPortal } from "react-dom";
import type { Base } from "./internal/base.js";
import { runReported } from "./internal/busy.js";
import { cx } from "./internal/cx.js";
import { isTouch } from "./internal/touch.js";
import { usePageAround } from "./internal/pageHead.js";
import { useDialog } from "./internal/dialogContext.js";
import { useOwnRef } from "./internal/refs.js";
import { warnOnce } from "./internal/warn.js";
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
  /** Текст в пустой строке. Обычно не задают: «Поиск…» понятнее перечисления полей, а что именно ищут, диктору говорит `ariaLabel`. @default "Поиск…" */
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
  /** Поставить поиск в шапку экрана: между вкладками и кнопками `Page`, в узком окне строкой под вкладками. Для поиска одного раздела, когда шапка с вкладками общая на все разделы: состояние поиска остаётся в экране раздела. Там, где поиск написан в коде, он не рисуется. В окне и панели (`Dialog`, `Sheet`, `Drawer`) не действует: шапка экрана за ними не видна, поле остаётся на месте и предупреждает */
  head?: boolean;
}

// Белые места, где поиск стоит на подложке: карточка, список, таблица, окно, панель, шапка экрана
const SURFACES = ".pui-card, .pui-list, .pui-table, .pui-accordion, .pui-sidebar-panel, .pui-command, .pui-dialog, .pui-drawer, .pui-sheet, .pui-popup, .pui-page-head";

// Совет зависит от места поля: шапка (`search` у `Page`, `head`) есть только у экрана, а в панели и окне `head` не действует, шапка экрана за ними не видна
type Place = "screen" | "card" | "sheet" | "window";
const placeOf = (field: Element): Place => (field.closest(".pui-sheet") ? "sheet" : field.closest(".pui-dialog, .pui-drawer") ? "window" : field.closest(".pui-card") ? "card" : "screen");
const SECTION = "Поиск раздела стоит в шапке: `search` у `Page` или `head` у самого `SearchInput`";
const SCREEN_TOOLBAR = `SearchInput: поиск в строке фильтров \`Toolbar\`. ${SECTION}, а поиск по карточке прямо в \`Card\`, без \`Toolbar\``;
const IN_TOOLBAR: Record<Place, string> = {
  screen: SCREEN_TOOLBAR,
  card: SCREEN_TOOLBAR,
  sheet: "SearchInput: поиск в строке фильтров `Toolbar` панели. Поиск по панели стоит прямо в ней, без `Toolbar`, а под вкладками панели это `search` у `Tabs`",
  window: "SearchInput: поиск в строке фильтров `Toolbar` окна. Поиск в окне стоит прямо в нём, без `Toolbar`",
};
const BESIDE_TABS: Record<Place, string> = {
  screen: "SearchInput: поиск в строке вкладок. Поиск раздела стоит в шапке справа от вкладок: `search` у `Page` или `head` у самого `SearchInput`",
  card: `SearchInput: поиск в строке вкладок карточки. Поиск по карточке стоит под вкладками своей строкой. ${SECTION}`,
  sheet: "SearchInput: поиск в строке вкладок панели. Под вкладками панели поиск это `search` у `Tabs`",
  window: "SearchInput: поиск в строке вкладок окна. В окне поиск стоит под вкладками своей строкой",
};

// Поле в строке вкладок: на месте вкладок в шапке или рядом с `Tabs` в ряду (`Row` или своя раскладка flex в ряд). Под вкладками в столбце
// (тело карточки, окна, панели, колонка экрана) поле стоит своей строкой, это не строка вкладок
function besideTabs(row: Element): boolean {
  if (row.closest(".pui-page-tabs")) return true;
  if (![...row.children].some((part) => part.classList.contains("pui-tabs"))) return false;
  if (row.classList.contains("pui-row")) return true;
  const { display, flexDirection } = getComputedStyle(row);
  return display.endsWith("flex") && !flexDirection.startsWith("column");
}

/** Строка поиска: лупа, крестик, Esc очищает. Подпись не видна, её заменяет лупа. Поиск раздела стоит в шапке экрана: `search` у `Page` или `head` у самого поиска, как поиск в шапке «Участники» и «Боты» в Пачке, рядом со вкладками шапки справа перед кнопками. Ещё его ставят прямо в карточку, список и окно, под их вкладки своей строкой, а под вкладки панели `Sheet` через `search` у `Tabs`. В строку фильтров `Toolbar` поиск не ставят, в том числе в `Toolbar` внутри карточки, а прямо в карточке можно; на сером фоне экрана поле без подложки сливается с фоном. Ширину задаёт место: в шапке до 360 пикселей, в узком окне и в карточке во всю ширину. */
export function SearchInput<V extends string = string>({ value, onChange, ariaLabel: label = "Поиск", placeholder = "Поиск…", busy, disabled, autoFocus, name, filter, head, className, style, id, ref }: SearchInputProps<V>) {
  const [own, attach] = useOwnRef(ref);
  const aria = useContext(SearchAria);
  // `head`: поиск раздела рисуется в шапке внешнего экрана, место в ней держится, пока поиск на экране. В окне и панели шапка экрана
  // за затемнением, до поля там не добраться: оно остаётся на месте
  const around = usePageAround();
  const dialog = useDialog();
  const lifted = Boolean(head) && dialog === null;
  const take = lifted ? around?.take : undefined;
  useLayoutEffect(() => take?.("search"), [take]);
  // Место проверяется при каждой отрисовке, а не только когда поле встало: вкладки и строка фильтров рядом могут появиться позже,
  // после загрузки данных. Предупреждение звучит один раз
  useEffect(() => {
    const field = own.current;
    const box = field?.closest(".pui-search");
    const row = box?.parentElement;
    if (lifted || !field || !box || !row) return;
    if (head) warnOnce("SearchInput: head в окне или панели. Шапка экрана за ними не видна: поиск стоит прямо в них, уберите `head`");
    // Строка фильтров держит отбор, строка вкладок вкладки: поиск раздела стоит в шапке. В строке вкладок шапки место поиска своё (`.pui-page-search`),
    // под вкладками панели `Sheet` тоже (`search` у `Tabs`): поле там не рядом с вкладками, а в своей обёртке
    const place = placeOf(field);
    if (field.closest(".pui-toolbar")) warnOnce(IN_TOOLBAR[place]);
    else if (besideTabs(row)) warnOnce(BESIDE_TABS[place]);
    // Своё поле сразу под вкладками панели стоит ниже и уже поиска вкладок, который встаёт вплотную под ними
    else if (row.classList.contains("pui-sheet-body") && box.previousElementSibling?.classList.contains("pui-tabs")) warnOnce("SearchInput: поиск под вкладками панели отдельным полем. Передайте его вкладкам, `search` у `Tabs`: поле встанет вплотную под ними");
    else if (field.closest(".pui-page-body") && !field.closest(SURFACES)) warnOnce("SearchInput: поиск стоит на фоне экрана без подложки. Поставьте его в шапку: `search` у `Page` или `head` у самого `SearchInput`, либо внутрь `Card`");
  });
  const chosen = filter?.options.find((option) => option.value === filter.value)?.label;
  const clear = () => {
    runReported(() => onChange(""));
    own.current?.focus();
  };
  const field = (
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
  // Вне `Page` шапки нет: поиск остаётся там, где написан
  if (!lifted || !around) return field;
  return around.search ? createPortal(field, around.search) : null;
}
