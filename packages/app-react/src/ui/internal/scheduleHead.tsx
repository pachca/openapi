import type { ReactNode } from "react";
import { Button } from "../Button.js";
import { Icon } from "../Icon.js";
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

/** Строка над календарём: стрелки, заголовок, «Сегодня» и кнопки приложения справа.
 *  Стрелки как у месяца в выборе даты веба и у `Calendar`: значок 24 в коробке 32, приглушённый цвет. */
export function ScheduleHead({ titleId, title, steps, today, actions }: ScheduleHeadProps) {
  return (
    <div className="pui-sched-head">
      <div className="pui-sched-nav">
        {steps.map((step) => (
          <button key={step.prev} type="button" className={cx("pui-calendar-arrow", step.className)} aria-label={step.prev} onClick={step.onPrev}>
            <Icon name="chevron-left" size={24} />
          </button>
        ))}
        <span id={titleId} className="pui-sched-title" aria-live="polite">
          {title}
        </span>
        {steps.map((step) => (
          <button key={step.next} type="button" className={cx("pui-calendar-arrow", step.className)} aria-label={step.next} onClick={step.onNext}>
            <Icon name="chevron-right" size={24} />
          </button>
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
