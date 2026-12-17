import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Dialog as BaseDialog } from "@base-ui/react/dialog";
import { Icon } from "./Icon.js";
import { IconButton } from "./IconButton.js";
import { Kbd } from "./Kbd.js";
import { SearchInput } from "./SearchInput.js";
import type { IconName } from "./icons.js";
import type { Base } from "./internal/base.js";
import { runReported } from "./internal/busy.js";
import { cx } from "./internal/cx.js";
import { DialogScope } from "./internal/dialogContext.js";
import { returnTarget } from "./internal/layers.js";
import { SearchAria } from "./internal/searchAria.js";
import { useOverlay } from "./internal/overlay.js";

export interface CommandItem {
  /** Чем команда отличается от других */
  id: string;
  /** Название: по нему и ищут */
  label: string;
  /** Значок слева */
  icon?: IconName;
  /** Сочетание клавиш справа, одной клавишей на элемент: `["⌘", "N"]`. Только подсказка, команду оно не вызывает */
  keys?: readonly string[];
  /** Другие слова, по которым команду тоже найдут: «создать» для «Новая заявка» */
  keywords?: readonly string[];
  /** Видна, но не выбирается */
  disabled?: boolean;
  /** Выбрали: окно закрывается, потом вызывается обработчик. Вернул промис: отказ покажет уведомление */
  onSelect: () => unknown;
}

export interface CommandGroup {
  /** Подпись группы: «Переход», «Действия» */
  title?: string;
  /** Команды группы по порядку */
  items: readonly CommandItem[];
}

export interface CommandProps extends Base<HTMLDivElement> {
  /** Имя палитры для экранного диктора: «Команды» */
  ariaLabel: string;
  /** Команды по порядку: сразу или группами с подписью */
  items: readonly (CommandItem | CommandGroup)[];
  /** Закрыть: Esc, нажатие мимо окна, выбор команды или кнопка рядом с поиском, когда окно во весь экран (уже 720 пикселей): на телефоне крестик справа, в узком окне на компьютере стрелка «Назад» слева. Уберите окно из разметки */
  onClose: () => unknown;
  /** Текст в пустой строке поиска. @default "Что сделать?" */
  placeholder?: string;
  /** Что показать, когда ничего не нашлось. @default "Ничего не найдено" */
  empty?: ReactNode;
}

const isGroup = (entry: CommandItem | CommandGroup): entry is CommandGroup => "items" in entry;
const fold = (text: string) => text.toLowerCase().replaceAll("ё", "е");

/** Окно с поиском по командам, как «быстрый переход» в редакторах: сотрудник набирает слово, стрелки выбирают, Enter вызывает, внизу подсказка клавиш. В окне уже 720 пикселей оно во весь экран: на телефоне с крестиком, в узком окне на компьютере со стрелкой «Назад» слева. Открыто, пока отрисовано. Сочетание, которое его открывает, оставьте приложению (`keydown` на экране). На телефоне сочетаний нет: рядом поставьте кнопку, которая открывает окно, сочетание только дополняет её. */
export function Command({ ariaLabel: label, items, onClose, placeholder = "Что сделать?", empty = "Ничего не найдено", className, style, id, ref }: CommandProps) {
  const { opener, layer, handle, setPopup, setBackdrop, onOpenChange } = useOverlay(onClose, ref, "fade");
  const [query, setQuery] = useState("");
  const [at, setAt] = useState(0);
  const list = useRef<HTMLDivElement>(null);
  const base = useId();

  const needle = fold(query.trim());
  const groups = items
    .map((entry) => (isGroup(entry) ? entry : { items: [entry] }))
    .map((group) => ({ ...group, items: group.items.filter((item) => !needle || fold([item.label, ...(item.keywords ?? [])].join(" ")).includes(needle)) }))
    .filter((group) => group.items.length > 0);
  const flat = groups.flatMap((group) => group.items);
  const enabled = flat.filter((item) => !item.disabled);
  const active = enabled[Math.min(at, enabled.length - 1)];

  const pick = (item: CommandItem) => {
    if (item.disabled) return;
    handle.close();
    runReported(item.onSelect);
  };
  const move = (step: number) => {
    if (!enabled.length) return;
    const next = (Math.min(at, enabled.length - 1) + step + enabled.length) % enabled.length;
    setAt(next);
    queueMicrotask(() => list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView?.({ block: "nearest" }));
  };
  // Home и End остаются строке поиска: курсор в начало и в конец набранного, как в поле списка по правилам WAI-ARIA
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "ArrowDown") move(1);
    else if (event.key === "ArrowUp") move(-1);
    else if (event.key === "Enter" && active && !event.repeat) pick(active);
    else return;
    event.preventDefault();
  };

  return (
    <BaseDialog.Root open onOpenChange={onOpenChange}>
      <BaseDialog.Portal className="pui-portal">
        <BaseDialog.Backdrop ref={setBackdrop} className="pui-dialog-backdrop" />
        <BaseDialog.Popup
          ref={setPopup}
          id={id}
          className={cx("pui-command", className)}
          style={style}
          data-pui-layer=""
          aria-label={label}
          initialFocus={() => layer.popup?.querySelector<HTMLElement>("input") ?? layer.popup}
          finalFocus={() => returnTarget(opener) ?? true}
        >
          <DialogScope handle={handle}>
            {/* Во весь экран поиск и кнопка закрытия в одной строке: на телефоне крестик справа, рядом с кнопкой Пачки в углу
                стрелка слева. Какая видна, решают стили. Кнопки вне строки поиска: её Enter выбирает команду */}
            <div className="pui-command-top">
              <IconButton icon="chevron-left" label="Назад" className="pui-command-back" onClick={handle.close} />
              {/* Роль поля списка и выбранная строка на самом input: фокус у него, и диктор читает строку, на которую перешли стрелкой */}
              <div className="pui-command-search" onKeyDown={onKeyDown}>
                <SearchAria
                  value={{
                    role: "combobox",
                    "aria-expanded": true,
                    "aria-haspopup": "listbox",
                    "aria-autocomplete": "list",
                    "aria-controls": `${base}-list`,
                    "aria-activedescendant": active ? `${base}-${active.id}` : undefined,
                  }}
                >
                  <SearchInput
                    ariaLabel={label}
                    placeholder={placeholder}
                    value={query}
                    onChange={(next) => {
                      setQuery(next);
                      setAt(0);
                    }}
                  />
                </SearchAria>
              </div>
              <IconButton icon="x" label="Закрыть" className="pui-command-close" onClick={handle.close} />
            </div>
            <div ref={list} id={`${base}-list`} role="listbox" aria-label={label} className="pui-command-list">
              {groups.map((group, index) => (
                <div key={index} role="group" aria-label={group.title} className="pui-command-group">
                  {group.title && <div className="pui-command-title">{group.title}</div>}
                  {group.items.map((item) => (
                    <div
                      key={item.id}
                      id={`${base}-${item.id}`}
                      role="option"
                      aria-selected={item === active}
                      aria-disabled={item.disabled || undefined}
                      className="pui-command-item"
                      // Палец, который прокручивает список, строку не выбирает: выбор идёт за мышью и стрелками
                      onPointerMove={(event) => event.pointerType !== "touch" && !item.disabled && enabled[at] !== item && setAt(enabled.indexOf(item))}
                      onClick={() => pick(item)}
                    >
                      {item.icon && <Icon name={item.icon} size={20} />}
                      <span className="pui-command-label">{item.label}</span>
                      {item.keys && (
                        <span className="pui-command-keys" aria-hidden="true">
                          {item.keys.map((key, index) => (
                            <Kbd key={`${index}-${key}`}>{key}</Kbd>
                          ))}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              ))}
              {flat.length === 0 && <div className="pui-command-empty">{empty}</div>}
            </div>
            <div className="pui-command-hints" role="note">
              <span>
                <Kbd>↑</Kbd>
                <Kbd>↓</Kbd>
                Выбрать
              </span>
              <span className="pui-command-hints-end">
                <span>
                  <Kbd>↵</Kbd>
                  Открыть
                </span>
                <span>
                  <Kbd>Esc</Kbd>
                  Закрыть
                </span>
              </span>
            </div>
          </DialogScope>
        </BaseDialog.Popup>
      </BaseDialog.Portal>
    </BaseDialog.Root>
  );
}
