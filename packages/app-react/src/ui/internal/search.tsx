import { useMemo, useRef, useState } from "react";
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

/** Строка поиска над списком. */
export function SearchField({ query, onClear }: { query: string; onClear: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="pui-choice-search">
      <svg className="pui-icon" width="20" height="20" viewBox="-2.667 -2.667 29.333 29.333" fill="none" stroke="currentColor" strokeWidth="2.347" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="m21 21-4.34-4.34M3 11a8 8 0 1 0 16 0a8 8 0 1 0 -16 0" />
      </svg>
      <Parts.Input ref={input} className="pui-choice-search-input" placeholder="Поиск…" aria-label="Поиск" autoCapitalize="none" autoCorrect="off" spellCheck={false} />
      {query !== "" && (
        <button
          type="button"
          className="pui-icon-button"
          aria-label="Очистить"
          onClick={() => {
            onClear();
            input.current?.focus();
          }}
        >
          <svg className="pui-icon" width="20" height="20" viewBox="-8 -8 40 40" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" aria-hidden="true">
            <path d="M18 6 6 18M6 6l12 12" />
          </svg>
        </button>
      )}
    </div>
  );
}
