import { Avatar } from "./Avatar.js";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";

export interface AvatarGroupPerson {
  /** Имя сотрудника */
  name: string;
  /** Адрес картинки */
  src?: string | null;
}

export interface AvatarGroupProps extends Base<HTMLSpanElement> {
  /** Сотрудники, первый сверху */
  people: readonly AvatarGroupPerson[];
  /** Сколько показать, остальные числом «+2». @default 3 */
  max?: number;
  /** Сторона аватара в пикселях. @default 20 */
  size?: 20 | 28 | 36;
}

/** Несколько сотрудников внахлёст: участники, исполнители, кто проголосовал. Имена видны только в подсказке под указателем, на телефоне подсказки нет: если важно, кто это, напишите имена текстом там, где запись открывается. */
export function AvatarGroup({ people, max = 3, size = 20, className, style, id, ref }: AvatarGroupProps) {
  if (people.length === 0) return null;
  const rest = people.slice(max);
  return (
    <span
      ref={ref}
      id={id}
      style={style}
      className={cx("pui-avatars", `pui-avatars-${size}`, className)}
      role="img"
      aria-label={people.map((person) => person.name).join(", ")}
    >
      {people.slice(0, max).map((person, index) => (
        <span key={index} className="pui-avatars-item" style={{ zIndex: max - index }} title={person.name}>
          <Avatar name={person.name} src={person.src} size={size} decorative />
        </span>
      ))}
      {rest.length > 0 && (
        <span className="pui-avatars-rest" title={rest.map((person) => person.name).join(", ")}>
          +{rest.length}
        </span>
      )}
    </span>
  );
}
