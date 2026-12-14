import type { ReactNode } from "react";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";

export interface BubbleProps extends Base<HTMLDivElement> {
  /** Текст, `Markdown`, `Attachment`, кнопки */
  children: ReactNode;
  /** Вид по тому, чьё сообщение: `own` своё (цвет приложения), `other` чужое (серый фон, как плашки и код в ленте Пачки), `plain` без фона во всю ширину, для ответа ассистента. @default "other" */
  variant?: "own" | "other" | "plain";
}

/** Пузырь сообщения: фон и скругление, без автора и времени. Нужен, когда `Message` не подходит: ответ, который печатается по буквам. */
export function Bubble({ children, variant: tone = "other", className, style, id, ref }: BubbleProps) {
  return (
    <div ref={ref} id={id} className={cx("pui-bubble", `pui-bubble-${tone}`, className)} style={style}>
      {children}
    </div>
  );
}
