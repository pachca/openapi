import { Icon } from "../Icon.js";
import type { IconName } from "../icons.js";

/** Что написано на событии, одинаково во всех видах календаря: значок и `text`, а без него название. */
export function EventWords({ event, size = 12 }: { event: { title: string; text?: string; icon?: IconName }; size?: 12 | 16 }) {
  return (
    <span className="pui-sched-words">
      {event.icon && <Icon name={event.icon} size={size} />}
      {event.text ?? event.title}
    </span>
  );
}
