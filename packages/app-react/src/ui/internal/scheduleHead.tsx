import type { ReactNode } from "react";
import { Button } from "../Button.js";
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
  /** Заголовок: месяц, неделя, день. Два вида с классами, если узкий вид пишет другое */
  title: ReactNode;
  steps: readonly ScheduleStep[];
  /** Кнопка «Сегодня», когда сегодняшний день не виден */
  today?: { onClick: () => void; className?: string | undefined } | undefined;
  actions?: ReactNode;
}

/** Строка над календарём: стрелки, заголовок, «Сегодня» и кнопки приложения справа. */
export function ScheduleHead({ titleId, title, steps, today, actions }: ScheduleHeadProps) {
  return (
    <div className="pui-sched-head">
      <div className="pui-sched-nav">
        {steps.map((step) => (
          <IconButton key={step.prev} icon="chevron-left" label={step.prev} className={step.className} onClick={step.onPrev} />
        ))}
        <span id={titleId} className="pui-sched-title" aria-live="polite">
          {title}
        </span>
        {steps.map((step) => (
          <IconButton key={step.next} icon="chevron-right" label={step.next} className={step.className} onClick={step.onNext} />
        ))}
      </div>
      {today && (
        <Button size="sm" className={cx("pui-sched-today", today.className)} onClick={today.onClick}>
          Сегодня
        </Button>
      )}
      {actions && <div className="pui-sched-actions">{actions}</div>}
    </div>
  );
}
