import type { ReactNode } from "react";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";

export interface MessageDividerProps extends Base<HTMLDivElement> {
  /** Подпись: «Сегодня», «Новые сообщения» */
  children: ReactNode;
  /** `neutral` плашка с датой по центру, как «Сегодня» в Пачке: в `MessageList` она прилипает к верху ленты, пока листают её день. `primary` подпись цвета приложения с линиями по бокам на границе непрочитанных, как «Новые комментарии» в тредах Пачки: «Новые сообщения». @default "neutral" */
  tone?: "neutral" | "primary";
}

/** Разделитель в ленте: плашка с датой или линия с подписью на границе непрочитанных. Дату диктор читает в потоке, как текст, а границу непрочитанных объявляет разделителем с её подписью. */
export function MessageDivider({ children, tone = "neutral", className, style, id, ref }: MessageDividerProps) {
  const primary = tone === "primary";
  return (
    <div
      ref={ref}
      id={id}
      role={primary ? "separator" : undefined}
      aria-label={primary && typeof children === "string" ? children : undefined}
      className={cx("pui-marker", primary && "pui-marker-primary", className)}
      style={style}
    >
      <span>{children}</span>
    </div>
  );
}
