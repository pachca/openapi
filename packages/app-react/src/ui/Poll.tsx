import { useState } from "react";
import { AvatarGroup, type AvatarGroupPerson } from "./AvatarGroup.js";
import { Icon } from "./Icon.js";
import { Spinner } from "./Spinner.js";
import type { Base } from "./internal/base.js";
import { useBusy } from "./internal/busy.js";
import { cx } from "./internal/cx.js";

export interface PollOption<Value extends string | number = string> {
  /** Значение варианта, по нему отмечают выбранное */
  value: Value;
  /** Текст варианта, длинный переносится */
  label: string;
  /** Сколько голосов у варианта */
  votes: number;
  /** Кто выбрал: аватары у правого края, в узком окне их нет */
  voters?: readonly AvatarGroupPerson[];
}

export interface PollProps<Value extends string | number = string> extends Base<HTMLDivElement> {
  /** Вопрос для диктора. На экране его пишут заголовком рядом */
  label: string;
  /** Варианты ответа по порядку */
  options: readonly PollOption<Value>[];
  /** Мой вариант: отмечен галочкой и подписан «Ваш голос» */
  value?: NoInfer<Value>;
  /** Выбрать вариант. Может вернуть промис: пока он не завершится, на варианте крутится кружок */
  onChange: (value: NoInfer<Value>) => unknown;
  /** Сколько человек ответило: от этого числа считаются доли. Без него доли от суммы голосов */
  total?: number;
  /** Опрос закончен: доли видны, выбрать нельзя */
  disabled?: boolean;
}

/** Опрос с одним ответом: у каждого варианта полоса с долей голосов, проценты и кто выбрал. */
export function Poll<Value extends string | number = string>({ label, options, value, onChange, total, disabled, className, style, id, ref }: PollProps<Value>) {
  const [busy, run] = useBusy();
  const [chosen, setChosen] = useState<Value>();
  const all = total ?? options.reduce((sum, option) => sum + option.votes, 0);
  return (
    <div ref={ref} id={id} style={style} className={cx("pui-poll", className)} role="group" aria-label={label}>
      {options.map((option) => {
        const percent = all ? Math.round((option.votes / all) * 100) : 0;
        const mine = option.value === value;
        const waiting = busy && chosen === option.value;
        return (
          <button
            key={option.value}
            type="button"
            className="pui-poll-option"
            aria-pressed={mine}
            aria-busy={waiting || undefined}
            disabled={disabled}
            onClick={() => {
              if (busy || mine) return;
              setChosen(option.value);
              void run(() => onChange(option.value));
            }}
          >
            <span className="pui-poll-bar" style={{ width: `${percent}%` }} />
            <span className="pui-poll-mark">{waiting ? <Spinner size={16} /> : mine && <Icon name="check" size={14} />}</span>
            <span className="pui-poll-label">
              {option.label}
              {mine && <span className="pui-poll-mine">Ваш голос</span>}
            </span>
            {option.voters && <AvatarGroup className="pui-poll-voters" people={option.voters} />}
            <span className="pui-poll-percent">{percent}%</span>
          </button>
        );
      })}
    </div>
  );
}
