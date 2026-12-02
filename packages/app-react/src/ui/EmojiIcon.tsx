import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";

export interface EmojiIconProps extends Base<HTMLSpanElement> {
  /** Один эмодзи */
  emoji: string;
  /** Сторона в пикселях. @default 36 */
  size?: 20 | 28 | 36 | 48;
}

/** Квадрат с эмодзи в начале строки или карточки: раздел, категория, проект. */
export function EmojiIcon({ emoji, size = 36, className, style, id, ref }: EmojiIconProps) {
  return (
    <span ref={ref} id={id} style={style} className={cx("pui-emoji", `pui-emoji-${size}`, className)} aria-hidden="true">
      {emoji}
    </span>
  );
}
