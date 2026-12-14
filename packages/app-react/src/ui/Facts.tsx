import type { MouseEvent, ReactNode } from "react";
import { Icon } from "./Icon.js";
import type { IconName } from "./icons.js";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";
import { copyText } from "./internal/clipboard.js";
import { isEmpty } from "./internal/empty.js";
import { toast } from "./toast.js";

export interface Fact {
  /** Что это: «Срок», «Сумма» */
  label: string;
  /** Поле без названия: значение говорит само за себя, как автор с аватаром или плашка категории. `label` слышит диктор */
  hideLabel?: boolean;
  /** Значение: текст, ссылка, `Person`, `Badge`, несколько `Tag` массивом. Пустое показано как «—» */
  value: ReactNode;
  /** Значок слева, как у телефона и почты в профиле: `clock`, `phone`, `mail`, `building-2` */
  icon?: IconName;
  /** Нажатие на поле копирует значение и говорит «Скопировано», как телефон в профиле. Только у значения строкой или числом */
  copy?: boolean;
}

export interface FactsProps extends Base<HTMLDListElement> {
  /** Строки «что: значение» */
  items: readonly Fact[];
}

const copy = (value: string, event: MouseEvent<HTMLButtonElement>) =>
  void copyText(value, event.currentTarget).then(
    () => toast("Скопировано", { tone: "success" }),
    () => toast("Не удалось скопировать", { tone: "error" })
  );

/** Поля записи, как в профиле Пачки: подпись сверху мелким серым, значение под ней, слева необязательный значок. Значок ставьте короткому значению (сумма, срок, статус, категория). Длинному тексту, значению с аватаром или картинкой (`Person`, `Attachment`), метками (`Tag`, `Badge`) значок не нужен. Группы полей разделяйте `Divider`. */
export function Facts({ items, className, ...rest }: FactsProps) {
  return (
    <dl {...rest} className={cx("pui-facts", className)}>
      {items.map((item, index) => {
        const empty = isEmpty(item.value);
        const copied = item.copy && !empty && (typeof item.value === "string" || typeof item.value === "number") ? String(item.value) : undefined;
        return (
          <div key={index} className={cx("pui-fact", item.hideLabel && "pui-fact-nameless", item.icon && "pui-fact-with-icon", copied !== undefined && "pui-fact-copyable")}>
            <dt>
              {item.icon && <Icon name={item.icon} size={20} />}
              {item.hideLabel ? <span className="pui-hidden">{item.label}</span> : item.label}
            </dt>
            <dd>
              {copied !== undefined ? (
                <button type="button" className="pui-fact-copy" onClick={(event) => copy(copied, event)}>
                  {copied}
                  <span className="pui-hidden">, скопировать</span>
                  <Icon name="copy" size={20} />
                </button>
              ) : empty ? (
                "—"
              ) : (
                item.value
              )}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
