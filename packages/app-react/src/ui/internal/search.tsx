import { useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Combobox as Parts } from "@base-ui/react/combobox";
import { Icon } from "../Icon.js";
import { ChoiceText, Tick, emptyText, matches, type ChoiceItem } from "./choice.js";
import { cx } from "./cx.js";
import { isTouch } from "./touch.js";

// Сколько строк рисовать сразу: остальные добавляются, когда до них долистали
const STEP = 50;

interface Search {
  open: boolean;
  query: string;
  setQuery: (text: string) => void;
  setOpen: (next: boolean) => void;
  /** Общие свойства корня списка */
  root: {
    open: boolean;
    /** Собрание строк. Его тип чужой, наружу не выходит */
    items: never;
    filter: (item: ChoiceItem, query: string) => boolean;
    limit: number;
    autoHighlight: boolean;
    inputValue: string;
    modal: boolean;
    onItemHighlighted: (item: unknown, details: { index: number }) => void;
  };
  /** Прокрутили почти до конца */
  onScroll: (event: { currentTarget: HTMLElement }) => void;
}

/** Список с поиском: запрос, отбор строк и дорисовка длинного списка по мере прокрутки. */
export function useSearch(items: readonly ChoiceItem[] | undefined, chosen: string | undefined, labels: boolean): Search {
  const [open, setOpen] = useState(false);
  const [query, setQueryText] = useState("");
  const [limit, setLimit] = useState(STEP);
  const [touch] = useState(isTouch);
  const collection = useMemo(
    () =>
      Parts.createItems<ChoiceItem, string>(items ?? [], {
        getValue: (item) => item.value,
        getLabel: (item) => (labels ? item.label : ""),
      }),
    [items, labels]
  );
  const total = items?.length ?? 0;
  const chosenAt = useMemo(() => items?.findIndex((item) => item.value === chosen) ?? -1, [items, chosen]);
  // Выбранная строка нарисована всегда: список открывается на ней
  const shown = query === "" ? Math.max(limit, chosenAt + STEP) : limit;
  const more = () => {
    if (shown < total) setLimit(shown + STEP);
  };

  const setQuery = (text: string) => {
    setQueryText(text);
    setLimit(STEP);
  };
  return {
    open,
    query,
    setQuery,
    setOpen: (next: boolean) => {
      setOpen(next);
      if (next) setLimit(STEP);
    },
    root: {
      open,
      items: collection as never,
      filter: matches,
      limit: shown,
      // Пальцем список открывают, чтобы листать: первая строка подсвечивается, только когда что-то набрали
      autoHighlight: !touch || query !== "",
      inputValue: query,
      modal: false,
      onItemHighlighted: (_, details) => {
        if (details.index > shown - 5) more();
      },
    },
    onScroll: ({ currentTarget: list }) => {
      if (list.scrollHeight - list.scrollTop - list.clientHeight < 300) more();
    },
  };
}

interface RowsProps {
  items: readonly ChoiceItem[] | undefined;
  label: string;
  /** Выбранные значения: строки с флажками. Без них выбранную строку отмечает галочка */
  picked?: readonly string[];
  onScroll: (event: { currentTarget: HTMLElement }) => void;
}

/** Строки списка с поиском и текст, когда показать нечего. */
export function Rows({ items, label, picked, onScroll }: RowsProps) {
  const set = picked && new Set(picked);
  return (
    <>
      <Parts.Empty className="pui-choice-empty">{emptyText(items)}</Parts.Empty>
      <Parts.List className="pui-choice-list" aria-label={label} onScroll={onScroll}>
        {(item: ChoiceItem) => (
          <Parts.Item key={item.value} value={item.value} disabled={item.disabled} className={cx("pui-choice-row", set && "pui-choice-row-many")} data-muted={item.muted || undefined}>
            {set && <Tick checked={set.has(item.value)} />}
            <ChoiceText item={item} />
            {!set && (
              <Parts.ItemIndicator className="pui-choice-check">
                <Icon name="check" size={20} />
              </Parts.ItemIndicator>
            )}
          </Parts.Item>
        )}
      </Parts.List>
    </>
  );
}

/** Буква на кнопке списка открывает его и начинает поиск, а не выбирает первое похожее. Пока фокус не в строке поиска, буквы копятся здесь. */
export function typeToSearch(search: Pick<Search, "open" | "query" | "setOpen" | "setQuery">) {
  return (event: KeyboardEvent & { preventBaseUIHandler: () => void }) => {
    if (event.key.length !== 1 || (event.key === " " && !search.open) || event.ctrlKey || event.metaKey || event.altKey) return;
    event.preventBaseUIHandler();
    event.preventDefault();
    if (!search.open) search.setOpen(true);
    search.setQuery(search.query + event.key);
  };
}

/** Строка поиска над списком. */
export function SearchField({ query, onClear }: { query: string; onClear: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="pui-search pui-choice-search">
      <Icon name="search" className="pui-search-icon" />
      <Parts.Input ref={input} className="pui-search-input pui-choice-search-input" placeholder="Поиск…" aria-label="Поиск" autoCapitalize="none" autoCorrect="off" spellCheck={false} />
      {query !== "" && (
        <button
          type="button"
          className="pui-search-clear"
          tabIndex={-1}
          aria-label="Очистить"
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            onClear();
            input.current?.focus();
          }}
        >
          <Icon name="x" />
        </button>
      )}
    </div>
  );
}
