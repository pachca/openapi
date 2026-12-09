import type { ReactNode } from "react";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";

export interface MarkerProps extends Base<HTMLDivElement> {
  /** Подпись по центру линии: «Сегодня», «Новые сообщения» */
  children: ReactNode;
  /** `primary` выделяет границу прочитанного. @default "neutral" */
  tone?: "neutral" | "primary";
}

/** Линия с подписью между сообщениями: начало дня, граница непрочитанных. */
export function Marker({ children, tone = "neutral", className, style, id, ref }: MarkerProps) {
  return (
    <div ref={ref} id={id} role="separator" className={cx("pui-marker", tone === "primary" && "pui-marker-primary", className)} style={style}>
      <span>{children}</span>
    </div>
  );
}
