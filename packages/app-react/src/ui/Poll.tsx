import { useState, type KeyboardEvent } from "react";
import { AvatarGroup, type AvatarGroupPerson } from "./AvatarGroup.js";
import { Button } from "./Button.js";
import { Icon } from "./Icon.js";
import { IconButton } from "./IconButton.js";
import { Lightbox } from "./Lightbox.js";
import { Spinner } from "./Spinner.js";
import type { Base } from "./internal/base.js";
import { useBusy } from "./internal/busy.js";
import { cx } from "./internal/cx.js";

export interface PollOption<Value extends string | number = string> {
  /** Значение варианта, по нему отмечают выбранное */
  value: Value;
  /** Текст варианта, длинный переносится. У варианта из одной картинки пустой */
  label: string;
  /** Картинка варианта: стоит справа в строке и открывается крупно. Когда картинка есть у каждого варианта, они встают плиткой */
  image?: string;
  /** Приглушённое под текстом: «Добавил Иван» */
  note?: string;
  /** Сколько голосов у варианта */
  votes?: number;
  /** Кто выбрал: до трёх аватаров у правого края и «+5», в узком окне и на плитке их нет. Без них справа число голосов */
  voters?: readonly AvatarGroupPerson[];
  /** Викторина: верный ли это ответ. Отмечают, когда ответ уже можно показать: верный вариант зелёный, неверный выбор сотрудника красный с крестиком */
  correct?: boolean;
}

interface PollCommon<Value extends string | number> extends Base<HTMLDivElement> {
  /** Вопрос для диктора. На экране его пишут заголовком рядом */
  ariaLabel: string;
  /** Варианты ответа по порядку */
  options: readonly PollOption<Value>[];
  /** Сколько человек ответило: от этого числа считаются доли. Без него доли от суммы голосов */
  total?: number;
  /** Выбрать нельзя: опрос закончен или голос не меняют. Пустых кружков у вариантов тогда нет */
  disabled?: boolean;
  /** Показывать доли, проценты и кто выбрал. `false`, пока итоги скрыты. @default true */
  results?: boolean;
  /** Выделить варианты, набравшие больше всех: кубок и золотая полоса, итог завершённого опроса */
  leaders?: boolean;
  /** Участники добавляют свой вариант: строка под списком */
  onAdd?: (label: string) => unknown;
  /** Больше букв в своём варианте не набрать */
  maxLength?: number;
  /** Как стоят варианты с картинками: `rows` строками с картинкой справа, `tiles` плиткой. По умолчанию плитка, когда картинка есть у каждого */
  layout?: "rows" | "tiles";
  /** Один ответ тоже отправляют кнопкой, а не нажатием на вариант: для опроса, где голос потом не изменить */
  confirm?: boolean;
}

export type PollProps<Value extends string | number = string> = PollCommon<Value> &
  (
    | {
        /** Несколько ответов: варианты отмечают и отправляют кнопкой «Проголосовать» */
        multiple?: false;
        /** Мой вариант: отмечен галочкой и цветом полосы. С `multiple` список */
        value?: NoInfer<Value>;
        /** Выбрать вариант, с `multiple` отправить выбранные. Может вернуть промис: пока он не завершится, крутится кружок */
        onChange: (value: NoInfer<Value>) => unknown;
      }
    | {
        multiple: true;
        value?: readonly NoInfer<Value>[];
        onChange: (value: NoInfer<Value>[]) => unknown;
      }
  );

const votesText = (count: number): string => {
  const one = count % 10;
  const two = count % 100;
  return `${count} ${one === 1 && two !== 11 ? "голос" : one >= 2 && one <= 4 && (two < 12 || two > 14) ? "голоса" : "голосов"}`;
};

function AddOption({ onAdd, maxLength, many }: { onAdd: (label: string) => unknown; maxLength: number | undefined; many: boolean }) {
  const [text, setText] = useState("");
  const [busy, run] = useBusy();
  const add = () => {
    const label = text.trim();
    if (!label || busy) return;
    // Отказ оставляет набранное в поле
    void run(() => onAdd(label)).then((ok) => {
      if (ok) setText((current) => current === text ? "" : current);
    });
  };
  return (
    <div className="pui-poll-add">
      <span className={cx("pui-poll-plus", many && "pui-poll-mark-many")}>
        <Icon name="plus" size={14} />
      </span>
      <input
        className="pui-poll-add-input"
        type="text"
        aria-label="Свой вариант"
        placeholder="Свой вариант"
        value={text}
        maxLength={maxLength}
        autoComplete="off"
        enterKeyHint="done"
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event: KeyboardEvent) => {
          if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
          event.preventDefault();
          add();
        }}
      />
      {text.trim() && (
        <Button variant="link" busy={busy} onClick={add}>
          Добавить
        </Button>
      )}
    </div>
  );
}

/**
 * Опрос: вариант строкой, доля голосов заливает её слева, справа кто выбрал и процент. Один ответ отправляется нажатием
 * на вариант, с `multiple` или `confirm` варианты отмечают и отправляют кнопкой. Картинка варианта стоит справа в строке,
 * а когда она есть у каждого, варианты встают плиткой.
 */
export function Poll<Value extends string | number = string>(props: PollProps<Value>) {
  const { ariaLabel: label, options, total, disabled, results = true, leaders, onAdd, maxLength, layout, confirm, className, style, id, ref } = props;
  const [busy, run] = useBusy();
  const [chosen, setChosen] = useState<Value>();
  const [open, setOpen] = useState<number>();
  const voted: readonly Value[] = props.multiple ? (props.value ?? []) : props.value === undefined ? [] : [props.value];
  // Отмеченное до отправки. Пока сотрудник ничего не трогал, это его голос
  const staged = !!props.multiple || !!confirm;
  const [draft, setDraft] = useState<readonly Value[]>();
  const picked = staged ? (draft ?? voted) : voted;
  const changed = picked.length !== voted.length || picked.some((value) => !voted.includes(value));

  const all = total ?? options.reduce((sum, option) => sum + (option.votes ?? 0), 0);
  const best = leaders && results ? Math.max(0, ...options.map((option) => option.votes ?? 0)) : 0;
  const images = options.filter((option) => option.image !== undefined);
  const tiles = layout ? layout === "tiles" && images.length > 0 : images.length > 0 && images.length === options.length;
  // Место под кружок есть у всех вариантов или ни у одного: иначе названия стоят вразнобой
  const marks = !disabled || voted.length > 0;

  const press = (value: Value) => {
    if (busy) return;
    if (props.multiple) {
      setDraft(picked.includes(value) ? picked.filter((other) => other !== value) : [...picked, value]);
    } else if (confirm) {
      setDraft([value]);
    } else if (value !== props.value) {
      setChosen(value);
      void run(() => props.onChange(value));
    }
  };
  const send = () =>
    void run(() => props.multiple ? props.onChange([...picked]) : props.onChange(picked[0]!)).then((ok) => {
      if (ok) setDraft(undefined);
    });

  return (
    <div ref={ref} id={id} style={style} className={cx("pui-poll", className)} role="group" aria-label={label}>
      <div className={cx("pui-poll-options", tiles && "pui-poll-tiles")}>
        {options.map((option, i) => {
          const votes = option.votes ?? 0;
          const percent = all ? Math.round((votes / all) * 100) : 0;
          const mine = voted.includes(option.value);
          const marked = picked.includes(option.value);
          const waiting = !staged && busy && chosen === option.value;
          const leader = best > 0 && votes === best;
          const right = results && option.correct === true;
          const wrong = results && option.correct === false && mine;
          const name = option.label || `Вариант ${i + 1}`;
          const thumb = option.image !== undefined && !tiles;
          const card = tiles && option.image !== undefined;
          // В плитке отметка лежит на картинке, как при выборе фотографий: названию достаётся вся ширина
          const mark = marks && (
            <span className={cx("pui-poll-mark", props.multiple && "pui-poll-mark-many", disabled && !marked && "pui-poll-mark-none", card && "pui-poll-mark-over")}>
              {waiting ? <Spinner size={16} /> : marked && <Icon name={wrong ? "x" : "check"} size={14} />}
            </span>
          );
          return (
            <div key={option.value} className="pui-poll-item" data-thumb={thumb || undefined}>
              <button
                type="button"
                className={cx("pui-poll-option", card && "pui-poll-card")}
                aria-pressed={marked}
                aria-busy={waiting || undefined}
                data-voted={mine || undefined}
                data-leader={leader || undefined}
                data-right={right || undefined}
                data-wrong={wrong || undefined}
                disabled={disabled}
                onClick={() => press(option.value)}
              >
                {card && <img className="pui-poll-image" src={option.image} alt={name} />}
                {card && mark}
                <span className="pui-poll-line">
                  {results && <span className="pui-poll-bar" style={{ width: `${percent}%` }} />}
                  {!card && mark}
                  <span className="pui-poll-text">
                    <span className={cx("pui-poll-label", !option.label && "pui-poll-label-none")}>
                      {name}
                      {leader && !right && !wrong && option.correct === undefined && (
                        <span className="pui-poll-verdict pui-poll-trophy" role="img" aria-label="Больше всего голосов">
                          <Icon name="trophy" size={16} />
                        </span>
                      )}
                    </span>
                    {right && <span className="pui-hidden">Правильный ответ</span>}
                    {mine && <span className="pui-hidden">{wrong ? "Ваш голос, неверно" : "Ваш голос"}</span>}
                    {option.note && <span className="pui-poll-note">{option.note}</span>}
                  </span>
                  {results && !tiles && option.voters && option.voters.length > 0 && <AvatarGroup className="pui-poll-voters" people={option.voters} max={3} size={20} />}
                  {results && !tiles && !option.voters?.length && votes > 0 && <span className="pui-poll-count">{votesText(votes)}</span>}
                  {results && <span className="pui-poll-percent">{percent}%</span>}
                </span>
              </button>
              {option.image !== undefined &&
                (tiles ? (
                  <IconButton className="pui-poll-zoom" icon="maximize-2" size={24} label={`Открыть картинку: ${name}`} onClick={() => setOpen(images.indexOf(option))} />
                ) : (
                  <button type="button" className="pui-poll-thumb" aria-label={`Открыть картинку: ${name}`} onClick={() => setOpen(images.indexOf(option))}>
                    <img src={option.image} alt="" />
                  </button>
                ))}
            </div>
          );
        })}
      </div>
      {onAdd && !disabled && <AddOption onAdd={onAdd} maxLength={maxLength} many={!!props.multiple} />}
      {staged && !disabled && (voted.length === 0 || (changed && picked.length > 0)) && (
        <Button variant="primary" wide busy={busy} disabled={picked.length === 0} onClick={send}>
          {voted.length > 0 ? "Изменить голос" : "Проголосовать"}
        </Button>
      )}
      {open !== undefined && (
        <Lightbox
          files={images.map((option) => ({ src: option.image!, name: option.label || `Вариант ${options.indexOf(option) + 1}`, kind: "image" }))}
          defaultIndex={open}
          onClose={() => setOpen(undefined)}
        />
      )}
    </div>
  );
}
