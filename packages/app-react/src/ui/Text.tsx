import type { ReactNode } from "react";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";

export interface TextProps extends Base {
  /** Текст. Переводы строк внутри строки сохраняются */
  children?: ReactNode;
  /** Цвет: `muted` для пояснений, `primary` цветом ссылок для отметки вроде роли «админ», `red` для ошибки или просрочки, `green` для успеха. @default "default" */
  tone?: "default" | "muted" | "primary" | "red" | "green";
  /** Размер: `sm` 13, `md` 14, `lg` 16. Главный текст записи в панели `Sheet` это её `heading`. @default "md" */
  size?: "sm" | "md" | "lg";
  /** Выделить насыщенностью */
  strong?: boolean;
  /** Показать не больше стольких строк, остальное заменит многоточие */
  lines?: 1 | 2 | 3 | 4;
  /** `span`, когда текст стоит внутри другого текста. @default "p" */
  as?: "p" | "span";
}

/** Текст: абзац, пояснение, сообщение об ошибке. */
export function Text({ children, tone = "default", size = "md", strong = false, lines, as: Tag = "p", className, style, id, ref }: TextProps) {
  return (
    <Tag
      ref={ref as never}
      id={id}
      className={cx("pui-text", tone !== "default" && `pui-text-${tone}`, size !== "md" && `pui-text-${size}`, strong && "pui-text-strong", lines && "pui-lines", className)}
      style={lines ? { WebkitLineClamp: lines, ...style } : style}
    >
      {children}
    </Tag>
  );
}
