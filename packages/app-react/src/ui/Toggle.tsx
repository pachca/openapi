import type { MouseEvent } from "react";
import { Button, type ButtonProps } from "./Button.js";
import { IconButton } from "./IconButton.js";
import type { IconName } from "./icons.js";
import { cx } from "./internal/cx.js";

export interface ToggleProps extends Omit<ButtonProps, "variant" | "onClick" | "render" | "type" | "icon" | "children"> {
  /** Включена ли кнопка */
  pressed: boolean;
  /** Нажали: новое состояние. Вернули промис: кнопка сама покажет, что сохраняет, и сообщит об отказе */
  onPressedChange: (pressed: boolean) => unknown;
  /** Название. Без него кнопка из одного значка, тогда нужен `label` */
  children?: string;
  /** Значок перед названием или вместо него */
  icon?: IconName;
  /** Имя кнопки из одного значка для диктора и подсказки */
  label?: string;
}

/** Кнопка, которая включается и выключается: жирный текст, закрепить, показывать только мои. Для настройки, которая действует сразу, берите `Switch`. */
export function Toggle({ pressed, onPressedChange, children, icon, label, size = "md", className, ...rest }: ToggleProps) {
  const own = cx("pui-toggle", className);
  if (children === undefined && icon) {
    // Ширина и значок для узкой шапки бывают только у кнопки с текстом
    const { wide: _wide, compactIcon: _compactIcon, ...button } = rest;
    return <IconButton {...button} icon={icon} label={label ?? ""} size={size} className={own} aria-pressed={pressed} onClick={() => onPressedChange(!pressed)} />;
  }
  return (
    <Button {...rest} size={size} icon={icon} className={own} aria-pressed={pressed} onClick={(_: MouseEvent) => onPressedChange(!pressed)}>
      {children}
    </Button>
  );
}
