import type { ReactNode } from "react";
import { IconButton } from "./IconButton.js";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";

export interface NoteProps extends Base {
  /** Текст стикера */
  children: ReactNode;
  /** Цвет бумаги. Без него цвета идут по кругу в порядке стикеров */
  tone?: "yellow" | "blue" | "green" | "red";
  /** Нижняя строка: `Avatar` слева, `Reaction` справа */
  footer?: ReactNode;
  /** Крестик на углу: виден под указателем и с клавиатуры, на телефоне всегда */
  onRemove?: () => unknown;
  /** Подпись крестика для диктора. @default "Удалить" */
  removeLabel?: string;
}

/** Стикер на доске: идеи, заметки с ретро, пожелания. Стикеры кладут в `Grid min={220}`: там они встают с лёгким наклоном. */
export function Note({ children, tone, footer, onRemove, removeLabel = "Удалить", className, style, id, ref }: NoteProps) {
  return (
    <article ref={ref as never} id={id} style={style} className={cx("pui-note", tone && `pui-note-${tone}`, className)}>
      <div className="pui-note-text">{children}</div>
      {footer && <div className="pui-note-footer">{footer}</div>}
      {onRemove && <IconButton className="pui-note-remove" icon="x" label={removeLabel} size="sm" onClick={onRemove} />}
    </article>
  );
}
