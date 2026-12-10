import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Popover } from "../Popover.js";
import { cx } from "./cx.js";
import { peekMeta, spanLabel, toneClass, type Span } from "./schedule.js";

interface SchedulePeekProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "type" | "title" | "children"> {
  /** Название события */
  name: string;
  /** Когда событие */
  span: Span;
  /** Цвет */
  tone: string | undefined;
  /** Вид события, тот же, что у кнопки с onEventClick */
  children: ReactNode;
}

/** Событие без onEventClick под пальцем: касание открывает у события панель с названием целиком и временем, как строку списка по дням. */
export function SchedulePeek({ name, span, tone, children, ...button }: SchedulePeekProps) {
  return (
    <Popover
      width={280}
      trigger={
        <button type="button" aria-label={spanLabel(name, span)} {...button}>
          {children}
        </button>
      }
    >
      <div className="pui-sched-peek">
        <span className={cx("pui-sched-peek-mark", toneClass(tone))} />
        <span className="pui-sched-peek-text">
          <span className="pui-sched-peek-title">{name}</span>
          <span className="pui-sched-peek-meta">{peekMeta(span)}</span>
        </span>
      </div>
    </Popover>
  );
}
