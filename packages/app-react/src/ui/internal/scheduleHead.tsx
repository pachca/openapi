import { type ReactNode } from "react";
import { Button } from "../Button.js";
import { ButtonGroup } from "../ButtonGroup.js";
import { IconButton } from "../IconButton.js";
import { cx } from "./cx.js";

/** Стрелки одного шага: месяц, неделя или день. `className` прячет их в узком или широком виде. */
export interface ScheduleStep {
  prev: string;
  next: string;
  onPrev: () => void;
  onNext: () => void;
  className?: string | undefined;
}

interface ScheduleHeadProps {
  titleId: string;
  /** Заголовок: месяц и год */
  title: ReactNode;
  /** Вторая строка под заголовком: какие дни видны. Два вида с классами, если узкий вид пишет другое */
  range?: ReactNode;
  steps: readonly ScheduleStep[];
  /** «Сегодня» между стрелками */
  onToday: () => void;
  actions?: ReactNode;
}

/** Панель над календарём, строка как в настройках: слева месяц и видимые дни, справа «‹ Сегодня ›» и кнопки.
 *  Всё управление прижато к правому краю и не сдвигается, когда подписи меняют длину. */
export function ScheduleHead({ titleId, title, range, steps, onToday, actions }: ScheduleHeadProps) {
  return (
    <div className="pui-sched-head">
      <span className="pui-sched-name">
        <span id={titleId} className="pui-sched-title" aria-live="polite">
          {title}
        </span>
        {range && <span className="pui-sched-range">{range}</span>}
      </span>
      <div className="pui-sched-tools">
        {/* У недели по часам два набора: стрелки листают недели, в узком месте дни. Лишний прячет CSS */}
        {steps.map((step) => (
          <ButtonGroup key={step.prev} ariaLabel="Период" className={cx("pui-sched-nav", step.className)}>
            <IconButton icon="chevron-left" label={step.prev} size={36} onClick={step.onPrev} />
            <Button className="pui-sched-today" onClick={onToday}>
              Сегодня
            </Button>
            <IconButton icon="chevron-right" label={step.next} size={36} onClick={step.onNext} />
          </ButtonGroup>
        ))}
        {actions && <div className="pui-sched-actions">{actions}</div>}
      </div>
    </div>
  );
}
