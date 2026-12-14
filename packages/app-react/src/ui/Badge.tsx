import type { ReactNode } from "react";
import { Icon } from "./Icon.js";
import type { IconName } from "./icons.js";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";

export interface BadgeProps extends Base<HTMLSpanElement> {
  /** Одно или два слова: «Черновик», «В работе» */
  children: ReactNode;
  /** Смысл: `gray` нейтрально, `blue` идёт, `green` готово, `yellow` ждёт, `red` отказ, `purple` особое. @default "gray" */
  tone?: "gray" | "blue" | "green" | "yellow" | "red" | "purple";
  /** `md` выше на 4 пикселя: рядом с крупным заголовком, как «Гость» под именем в профиле Пачки. В списках и таблицах `sm`, сколько бы слов ни было. @default "sm" */
  size?: "sm" | "md";
  /** Значок перед текстом: `clock` у срока, `check` у «Вы ответили». Только когда без него смысл теряется */
  icon?: IconName;
}

/** Бейдж: статус или роль. Категорию с цветом рисует `Tag`. Не нажимается, для выбора берите `Segments`. */
export function Badge({ children, tone = "gray", size = "sm", icon, className, style, id, ref }: BadgeProps) {
  return (
    <span ref={ref} id={id} className={cx("pui-badge", `pui-badge-${tone}`, size === "md" && "pui-badge-md", className)} style={style}>
      {icon && <Icon name={icon} size={12} />}
      <span className="pui-badge-text">{children}</span>
    </span>
  );
}
