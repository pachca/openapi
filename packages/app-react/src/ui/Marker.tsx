import type { ReactNode } from "react";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";

export interface MarkerProps extends Base<HTMLDivElement> {
  /** Подпись по центру линии: «Сегодня», «Новые сообщения» */
  children: ReactNode;
  /** `neutral` плашка с датой по центру, как «Сегодня» в Пачке; `primary` строка с линиями по бокам для границы прочитанного: «Новые сообщения». @default "neutral" */
  tone?: "neutral" | "primary";
}

/** Разделитель в ленте: плашка с датой или линия с подписью на границе непрочитанных. */
export function Marker({ children, tone = "neutral", className, style, id, ref }: MarkerProps) {
  return (
    <div ref={ref} id={id} role="separator" className={cx("pui-marker", tone === "primary" && "pui-marker-primary", className)} style={style}>
      <span>{children}</span>
    </div>
  );
}
