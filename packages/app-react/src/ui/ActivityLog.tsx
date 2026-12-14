import type { ReactNode } from "react";
import { Collapsible } from "./Collapsible.js";
import { Icon } from "./Icon.js";
import { Spinner } from "./Spinner.js";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";

export interface ActivityLogItem {
  /** Что делали: «Искал заявки за неделю» */
  title: string;
  /** Подробность в строке под названием: запрос, число найденного */
  note?: ReactNode;
  /** `current` идёт, `done` готово, `failed` не получилось. Слова те же, что у шагов `Steps` */
  state: "current" | "done" | "failed";
}

export interface ActivityLogProps extends Base<HTMLDetailsElement> {
  /** Заголовок: «Ход работы» */
  title?: string;
  /** Шаги по порядку */
  items: readonly ActivityLogItem[];
  /** Раскрыт сначала. По умолчанию раскрыт, пока что-то идёт, и свёрнут, когда всё закончилось */
  defaultOpen?: boolean;
}

const WORDS = { current: "идёт", done: "готово", failed: "не получилось" } as const;

/** Ход работы ассистента или длинной операции: что уже сделано, что идёт, что не вышло. Сворачивается под заголовок, чтобы не мешать ответу. */
export function ActivityLog({ title = "Ход работы", items, defaultOpen, className, style, id, ref }: ActivityLogProps) {
  const active = items.some((step) => step.state === "current");
  const failed = items.filter((step) => step.state === "failed").length;
  const meta = active ? "идёт" : failed ? `ошибок: ${failed}` : `шагов: ${items.length}`;
  return (
    <Collapsible title={title} meta={meta} defaultOpen={defaultOpen ?? active} ref={ref} id={id} className={cx("pui-trace", className)} style={style}>
      <ol className="pui-trace-list">
        {items.map((step, index) => (
          <li key={index} className={cx("pui-trace-step", `pui-trace-${step.state}`)}>
            <span className="pui-trace-marker" aria-hidden="true">
              {step.state === "current" ? <Spinner size={16} /> : <Icon name={step.state === "done" ? "check" : "x"} size={14} />}
            </span>
            <span className="pui-trace-text">
              <span className="pui-trace-title">
                {step.title}
                <span className="pui-hidden"> — {WORDS[step.state]}</span>
              </span>
              {step.note && <span className="pui-trace-detail">{step.note}</span>}
            </span>
          </li>
        ))}
      </ol>
    </Collapsible>
  );
}
