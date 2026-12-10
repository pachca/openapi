import type { ReactNode } from "react";
import { Spinner } from "./Spinner.js";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";

export interface LoadingProps extends Base<HTMLDivElement> {
  /** Что происходит, если это дольше пары секунд: «Считаем отчёт» */
  children?: ReactNode;
}

/** Загрузка экрана или карточки: кружок 16 по центру, на экране посередине свободной высоты. Появляется не сразу, чтобы быстрый ответ не мигал. */
export function Loading({ children, className, style, id, ref }: LoadingProps) {
  return (
    <div ref={ref} id={id} style={style} className={cx("pui-loading", className)} role="status">
      <Spinner />
      {children && <p>{children}</p>}
    </div>
  );
}
