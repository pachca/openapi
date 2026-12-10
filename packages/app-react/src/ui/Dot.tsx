import { useContext, type CSSProperties, type ReactNode } from "react";
import type { Base, Tone } from "./internal/base.js";
import { cx } from "./internal/cx.js";
import { TipContext, useTip } from "./internal/tip.js";

export interface DotProps extends Base<HTMLSpanElement> {
  /** Цвет по смыслу. @default "blue" */
  tone?: Tone;
  /** Свой цвет вместо `tone`, для категорий из данных */
  color?: string;
  /** Без подписи: `md` кружок 8 пикселей в поле 20, как отметка непрочитанного в Пачке, `lg` 20 пикселей, каким Пачка рисует цвет тега. @default "md" */
  size?: "md" | "lg";
  /** Что значит кружок, когда рядом этого не написано: «Непрочитано». Его прочитает экранный диктор и покажет подсказка под указателем, на телефоне подсказки нет: важное, например «Просрочено», пишите текстом рядом */
  label?: string;
  /** Подпись рядом: «В сети». С ней кружок 12 пикселей через 6 от текста, как строка «В сети» в профиле Пачки; `size` и `label` тогда не нужны */
  children?: ReactNode;
}

/** Цветной кружок: непрочитанное, состояние, «В сети» с подписью. Сотрудника в сети показывает `presence` у `Person` и `Avatar`. */
export function Dot({ tone = "blue", color, size = "md", label, children, className, style, id, ref }: DotProps) {
  const inTip = useContext(TipContext);
  const labelled = children !== undefined && children !== null && children !== false && children !== "";
  const [tip, hint] = useTip(inTip || labelled ? null : label, false);
  const own = color ? ({ "--pui-own": color, ...style } as CSSProperties) : style;
  if (labelled) {
    return (
      <span ref={ref} id={id} className={cx("pui-dot", "pui-dot-text", !color && `pui-dot-${tone}`, className)} style={own}>
        <span className="pui-dot-label">{children}</span>
      </span>
    );
  }
  return (
    <>
      <span
        ref={ref}
        id={id}
        className={cx("pui-dot", !color && `pui-dot-${tone}`, size === "lg" && "pui-dot-lg", className)}
        style={own}
        {...(label ? { role: "img", "aria-label": label, ...tip } : { "aria-hidden": true })}
      />
      {hint}
    </>
  );
}
