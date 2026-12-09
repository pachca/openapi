import type { ReactNode } from "react";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";

export interface BubbleProps extends Base<HTMLDivElement> {
  /** Текст, `Markdown`, `Attachment`, кнопки */
  children: ReactNode;
  /** Чьё: `own` своё (цвет приложения), `other` чужое, `plain` без фона, для ответа ассистента на всю ширину. @default "other" */
  tone?: "own" | "other" | "plain";
}

/** Пузырь сообщения: фон и скругление, без автора и времени. Нужен, когда `Message` не подходит: ответ, который печатается по буквам. */
export function Bubble({ children, tone = "other", className, style, id, ref }: BubbleProps) {
  return (
    <div ref={ref} id={id} className={cx("pui-bubble", `pui-bubble-${tone}`, className)} style={style}>
      {children}
    </div>
  );
}
