import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";

export interface SpinnerProps extends Base<HTMLSpanElement> {
  /** Сторона в пикселях. @default 16 */
  size?: 16 | 18 | 20 | 24;
}

/** Крутящийся кружок, пока что-то загружается. Появляется не сразу, чтобы быстрый ответ не мигал. */
export function Spinner({ size = 16, className, style, id, ref }: SpinnerProps) {
  return <span ref={ref} id={id} className={cx("pui-spinner", className)} style={{ width: size, height: size, ...style }} role="img" aria-label="Загрузка" />;
}
