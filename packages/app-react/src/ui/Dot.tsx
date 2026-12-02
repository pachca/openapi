import type { CSSProperties } from "react";
import type { Base, Tone } from "./internal/base.js";
import { cx } from "./internal/cx.js";

export interface DotProps extends Base<HTMLSpanElement> {
  /** Цвет по смыслу. @default "blue" */
  tone?: Tone;
  /** Свой цвет вместо `tone`, для категорий из данных */
  color?: string;
  /** Что значит кружок, когда рядом этого не написано: «Непрочитано». Его прочитает экранный диктор и покажет подсказка под указателем, на телефоне подсказки нет: важное, например «Просрочено», пишите текстом рядом */
  label?: string;
}

/** Цветной кружок: непрочитанное, категория, состояние. */
export function Dot({ tone = "blue", color, label, className, style, id, ref }: DotProps) {
  return (
    <span
      ref={ref}
      id={id}
      className={cx("pui-dot", !color && `pui-dot-${tone}`, className)}
      style={color ? ({ "--pui-own": color, ...style } as CSSProperties) : style}
      {...(label ? { role: "img", "aria-label": label, title: label } : { "aria-hidden": true })}
    />
  );
}
