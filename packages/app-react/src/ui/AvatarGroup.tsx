import { useContext, type CSSProperties, type ReactNode } from "react";
import { Avatar } from "./Avatar.js";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";
import { TipContext, useTip } from "./internal/tip.js";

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
        <Hinted key={index} className="pui-avatars-item" style={{ zIndex: max - index }} hint={person.name}>
          <Avatar name={person.name} src={person.src} size={size} decorative />
        </Hinted>
      ))}
      {rest.length > 0 && (
        <Hinted className="pui-avatars-rest" hint={rest.map((person) => person.name).join(", ")}>
          +{rest.length}
        </Hinted>
      )}
    </span>
  );
}

/** Часть группы с именем в подсказке Пачки под указателем. */
function Hinted({ hint, className, style, children }: { hint: string; className: string; style?: CSSProperties; children: ReactNode }) {
  const inTip = useContext(TipContext);
  const [tip, shown] = useTip(inTip ? null : hint, false);
  return (
    <>
      <span {...tip} className={className} style={style}>
        {children}
      </span>
      {shown}
    </>
  );
}
