import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";

export interface SkeletonProps extends Base<HTMLDivElement> {
  /** Сколько строк текста. @default 3 */
  lines?: number;
  /** Кружок слева: так грузится строка списка сотрудников. @default false */
  avatar?: boolean;
}

/** Серые полоски на месте текста, который загружается. Появляются не сразу, чтобы быстрый ответ не мигал. */
export function Skeleton({ lines = 3, avatar = false, className, style, id, ref }: SkeletonProps) {
  return (
    <div ref={ref} id={id} style={style} className={cx("pui-skeleton", className)} role="img" aria-label="Загрузка">
      {avatar && <span className="pui-skeleton-circle" />}
      <div className="pui-skeleton-lines">
        {Array.from({ length: lines }, (_, index) => (
          <span key={index} className="pui-skeleton-line" />
        ))}
      </div>
    </div>
  );
}
