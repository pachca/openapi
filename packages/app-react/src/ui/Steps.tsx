import type { ReactNode } from "react";
import { Person } from "./Person.js";
import { PersonCard, type PersonCardPerson } from "./PersonCard.js";
import { Badge, type BadgeProps } from "./Badge.js";
import { Icon } from "./Icon.js";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";
import { whenText } from "./internal/schedule.js";
import { warnOnce } from "./internal/warn.js";

/** Состояние шага: `done` пройден, `current` идёт сейчас, `waiting` впереди, `rejected` отказ, `skipped` пропущен. */
export type StepState = "done" | "current" | "waiting" | "rejected" | "skipped";

/** Кто согласует или делает шаг. */
export interface StepPerson {
  /** Имя и фамилия */
  name: string;
  /** Адрес фото */
  src?: string | null;
  /** Карточка сотрудника по наведению на имя, как в Пачке: ник, должность, почта, теги. Без неё имя не открывается */
  card?: Omit<PersonCardPerson, "name" | "src">;
}

/** Шаг цепочки. */
export interface StepItem {
  /** Шаг: «Руководитель», «Бухгалтерия», «Оплата» */
  title: string;
  /** Состояние шага */
  state: StepState;
  /** Кто согласует или делает */
  person?: StepPerson;
  /** Когда: `YYYY-MM-DD` или `YYYY-MM-DDTHH:MM` */
  date?: string;
  /** Комментарий: причина отказа, замечание. Длинный обрезан до четырёх строк и весь виден в подсказке под указателем, на телефоне виден целиком */
  note?: ReactNode;
  /** Своё слово состояния вместо обычного */
  status?: string;
}

export interface StepsProps extends Base<HTMLDivElement> {
  /** Название цепочки для экранного диктора: «Согласование заявки» */
  label: string;
  /** Шаги по порядку */
  items: readonly StepItem[];
  /** Слова состояний: согласование или процесс. @default "approval" */
  kind?: "approval" | "process";
}

/** Сотрудник шага: `Person`, имя 500 как везде; с `card` наведение на имя открывает карточку сотрудника */
function StepWho({ person }: { person: StepPerson }) {
  const who = <Person className="pui-steps-person" name={person.name} src={person.src} />;
  return person.card ? <PersonCard person={{ name: person.name, src: person.src, ...person.card }}>{who}</PersonCard> : who;
}

/** Статус шага значком: цвет по состоянию */
const TONES: Record<StepState, NonNullable<BadgeProps["tone"]>> = { done: "green", current: "blue", rejected: "red", waiting: "gray", skipped: "gray" };

const WORDS: Record<"approval" | "process", Record<StepState, string>> = {
  approval: { done: "Согласовано", current: "На согласовании", waiting: "Ожидает", rejected: "Отклонено", skipped: "Пропущено" },
  process: { done: "Готово", current: "В работе", waiting: "Ожидает", rejected: "Остановлено", skipped: "Пропущено" },
};
/** В строку помещается столько шагов, больше всегда столбиком. */
const IN_ROW = 6;

function marker(state: StepState, number: number) {
  if (state === "done") return <Icon name="check" size={14} />;
  if (state === "rejected") return <Icon name="x" size={14} />;
  if (state === "skipped") return <Icon name="minus" size={14} />;
  if (state === "current") return <span className="pui-steps-pin" />;
  return number;
}

/** Цепочка согласования или этапы процесса: кто, когда и с каким итогом. В узком месте столбиком, в широком в строку. */
export function Steps({ label, items, kind = "approval", className, style, id, ref }: StepsProps) {
  if (items.length === 0) {
    warnOnce("Steps: items пуст, цепочка не показана");
    return null;
  }
  const words = WORDS[kind] ?? WORDS.approval;
  return (
    <div ref={ref} id={id} style={style} className={cx("pui-steps", className)} data-count={items.length} data-many={items.length > IN_ROW || undefined}>
      <ol className="pui-steps-list" aria-label={label}>
        {items.map((item, index) => {
          const state: StepState = Object.hasOwn(words, item.state) ? item.state : "waiting";
          const date = item.date ? whenText(item.date) : "";
          if (item.date && !date) warnOnce(`Steps: date шага «${item.title}» принимает «YYYY-MM-DD» или «YYYY-MM-DDTHH:MM», а получил «${item.date}». Дата не показана`);
          return (
            <li key={index} className={cx("pui-steps-item", `pui-steps-${state}`)} aria-current={state === "current" ? "step" : undefined}>
              <span className="pui-steps-rail" aria-hidden="true">
                <span className="pui-steps-marker">{marker(state, index + 1)}</span>
                <span className="pui-steps-line" />
              </span>
              <div className="pui-steps-body">
                <p className="pui-steps-head">
                  <span className="pui-steps-title">{item.title}</span> <Badge tone={TONES[state]} className="pui-steps-status">{item.status ?? words[state]}</Badge>
                </p>
                {(item.person || date) && (
                  <p className="pui-steps-meta">
                    {item.person && (
                      <StepWho person={item.person} />
                    )}
                    {item.person && date && (
                      <>
                        {" "}
                        <span className="pui-steps-dot" aria-hidden="true">
                          ·
                        </span>{" "}
                      </>
                    )}
                    {date && <span className="pui-steps-date">{date}</span>}
                  </p>
                )}
                {item.note != null && item.note !== "" && (
                  <div className={cx("pui-steps-note", state === "rejected" && "pui-steps-note-red")} title={typeof item.note === "string" ? item.note : undefined}>
                    <div className="pui-steps-note-text">{item.note}</div>
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
