import { useId, type ReactNode } from "react";
import { Icon } from "./Icon.js";
import { Spinner } from "./Spinner.js";
import type { Base } from "./internal/base.js";
import { usePending } from "./internal/choice.js";
import { cx } from "./internal/cx.js";
import { FieldFrame, useField, type FieldBase } from "./internal/field.js";
import { toOptions } from "./internal/options.js";
import { useOwnRef } from "./internal/refs.js";
import { useRowScroll } from "./internal/rowScroll.js";
import { useTip } from "./internal/tip.js";

/** Вариант `Segments`. */
export interface SegmentsOption<V extends string = string> {
  /** Значение, его получает `onChange` */
  value: V;
  /** Текст варианта */
  label: string;
  /** Значок или аватар перед текстом: `<Icon name="list" />`, `<Avatar name={имя} size={20} />` */
  start?: ReactNode;
  /** Число справа: сколько записей под вариантом */
  count?: number;
  /** Видно, но не выбрать */
  disabled?: boolean;
}

interface ToggleBase<V extends string> extends FieldBase, Base<HTMLDivElement> {
  /** Варианты словарём `{ week: "Неделя" }` или массивом `{ value, label, start, count }`, от двух коротких. Ключи-числа (id записей) словарь ставит первыми по возрастанию, поэтому варианты из записей передавайте массивом */
  options: readonly SegmentsOption<V>[] | Readonly<Record<V, string>>;
  /** Имя поля, его передаёт `form.field` */
  name?: string;
  /** Показывать только `start` (значок) каждого варианта. `label` остаётся именем для диктора и подсказкой под указателем, от касания подсказка не открывается */
  iconOnly?: boolean;
  /** Переносить чипы на новую строку, когда не помещаются. `false` держит их в один ряд, он прокручивается вбок. Сегменты на общей подложке и значки (`iconOnly`) всегда в один ряд: не помещаются, ряд прокручивается. Чипы в `Toolbar` в узком окне (сайдбар, телефон) идут одним рядом и без `false`: строка фильтров закреплена наверху и не должна занимать пол-экрана. @default true */
  wrap?: boolean;
}

interface ToggleSingle<V extends string> extends ToggleBase<V> {
  /** Можно выбрать несколько. Последний выбранный не снимается. Несколько вариантов всегда стоят отдельными кнопками (`chips`): сегменты в ряд значат «один из». У выбранного слева галочка: по ней видно, что выбрать можно несколько, а не один */
  multiple?: false;
  /** `segments` варианты в один ряд на общей серой подложке, выбранный белой плашкой с тенью, для двух–шести: вид, период, срок. На строки ряд не делится: в тесном месте он прокручивается вбок и сам показывает выбранный вариант. Ряд с текстом скруглён, как кнопки, ряд из одних значков (`iconOnly`) с малыми углами. `chips` отдельные скруглённые кнопки с обводкой, когда вариантов больше: отбор по сотрудникам, по разделам. Выбранный чип залит основным цветом, как выбранный чат в меню Пачки. Чип не шире 240px, длинное название обрезано. @default "segments" */
  variant?: "segments" | "chips";
  /** Выбранное значение */
  value: V | "";
  /** Выбрали другое значение. Вернули промис: вариант сам покажет, что сохраняет, и сообщит об отказе */
  onChange: (value: V) => unknown;
}

interface ToggleMultiple<V extends string> extends ToggleBase<V> {
  multiple: true;
  /** С `multiple` варианты всегда отдельными кнопками */
  variant?: "chips";
  /** Выбранные значения в порядке вариантов, не меньше одного */
  value: readonly V[];
  /** Отметили или сняли вариант: новый список. Вернули промис: вариант сам покажет, что сохраняет, и сообщит об отказе */
  onChange: (value: V[]) => unknown;
}

export type SegmentsProps<V extends string = string> = ToggleSingle<V> | ToggleMultiple<V>;

/** Переключатель из двух и больше коротких вариантов: вид («Карточки», «Таблица»), период, дни недели. Один вариант из нескольких, с `multiple` несколько, но хотя бы один выбран всегда. Слева у варианта значок или аватар, справа число. Сегментами в ряд держите до шести коротких вариантов, больше показывайте с `variant="chips"`, несколько сразу всегда стоят чипами. Над списком, таблицей или календарём его место справа в строке фильтров, `<Toolbar count="24 заявки" actions={<Segments hideLabel … />} />`, а не отдельным блоком экрана. Чипы (`variant="chips"`) кладите прямо в `<Toolbar>`. Для «включено или выключено» берите `Switch`, для длинного списка `Select` или `MultiSelect`. */
export function Segments<V extends string>(props: ToggleMultiple<V>): ReactNode;
export function Segments<V extends string>(props: ToggleSingle<V>): ReactNode;
export function Segments<V extends string>(props: SegmentsProps<V>): ReactNode {
  const { value, onChange, options, name, multiple = false, iconOnly = false, wrap = true, variant = "segments", className, style, id, ref, ...field } = props;
  // Сегменты в ряд читаются как «один из»: две плашки рядом выглядят сломанным выбором, поэтому несколько вариантов всегда чипы
  const chips = multiple || variant === "chips";
  const ids = useField(field, id);
  const group = useId();
  const [pending, choose] = usePending(onChange as (next: V | V[]) => unknown);
  const [row, attach] = useOwnRef(ref);
  const all = toOptions(options) as readonly SegmentsOption<V>[];
  const picked: readonly string[] = typeof value === "string" ? [value] : value;
  useRowScroll(row, picked.join(","));
  const pick = (next: V) => {
    if (!multiple) return choose(next);
    const set = new Set(picked);
    if (!set.delete(next)) set.add(next);
    // Хотя бы один вариант выбран всегда
    if (set.size) choose(all.filter((option) => set.has(option.value)).map((option) => option.value));
  };
  const busy = (option: V) => {
    if (pending === undefined) return false;
    return Array.isArray(pending) ? pending.includes(option) !== picked.includes(option) : pending === option;
  };
  return (
    <FieldFrame {...field} ids={ids} group className={className} style={style}>
      <div {...ids.control} ref={attach} role={multiple ? "group" : "radiogroup"} aria-labelledby={ids.labelId} aria-busy={pending !== undefined || undefined} className={cx("pui-segments", wrap && chips && !iconOnly && "pui-segments-wrap", iconOnly && "pui-segments-icons", chips && "pui-segments-chips")} data-multiple={multiple || undefined} data-disabled={field.disabled || undefined}>
        {all.map((option) => (
          <Segment
            full={chips && !iconOnly}
            key={option.value}
            option={option}
            kind={multiple ? "checkbox" : "radio"}
            name={name ?? group}
            checked={picked.includes(option.value)}
            required={multiple ? undefined : field.required}
            disabled={field.disabled || option.disabled}
            busy={busy(option.value)}
            iconOnly={iconOnly}
            mark={multiple && !iconOnly}
            onPick={() => pick(option.value)}
          />
        ))}
      </div>
    </FieldFrame>
  );
}

interface SegmentProps {
  option: SegmentsOption;
  kind: "radio" | "checkbox";
  name: string;
  checked: boolean;
  required: boolean | undefined;
  disabled: boolean | undefined;
  busy: boolean;
  iconOnly: boolean;
  /** Чип обрезает длинное название, полное в подсказке под указателем */
  full: boolean;
  onPick: () => void;
  /** Галочка у выбранного: варианты, которых можно выбрать несколько */
  mark: boolean;
}

/** Один вариант переключателя. Без подписи на экране её показывает подсказка. */
function Segment({ option, kind, name, checked, required, disabled, busy, iconOnly, full, mark, onPick }: SegmentProps) {
  const [tip, hint] = useTip(iconOnly ? option.label : null, false);
  return (
    <>
      <label className="pui-segment-place" title={full ? option.label : undefined} onPointerOver={tip.onPointerOver} onPointerOut={tip.onPointerOut} onPointerDown={tip.onPointerDown} onFocus={tip.onFocus} onBlur={tip.onBlur}>
        <input type={kind} className="pui-segment-input" name={name} value={option.value} checked={checked} required={required} disabled={disabled} aria-label={iconOnly ? option.label : undefined} onChange={onPick} />
        <span className="pui-segment" data-busy={busy || undefined}>
          <span className="pui-segment-label">
            {mark && (
              <span className="pui-segment-check" aria-hidden="true">
                <Icon name="check" size={14} />
              </span>
            )}
            {option.start}
            {!iconOnly && <span className="pui-segment-text">{option.label}</span>}
            {!iconOnly && option.count !== undefined && <span className="pui-segment-count">{option.count}</span>}
          </span>
          {busy && <Spinner size={16} className="pui-check-spinner" />}
        </span>
      </label>
      {hint}
    </>
  );
}
