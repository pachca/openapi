import type { ComponentProps, MouseEvent, ReactElement, ReactNode } from "react";
import { Icon } from "./Icon.js";
import { Spinner } from "./Spinner.js";
import type { IconName } from "./icons.js";
import { useBusy } from "./internal/busy.js";
import { cx } from "./internal/cx.js";
import { withRender } from "./internal/slot.js";

export interface ButtonProps extends Omit<ComponentProps<"button">, "onClick" | "type"> {
  /** Текст: глагол или существительное, «Сохранить», «Заявка». Не помещается в узком месте: кончается многоточием, у `link` переносится */
  children: ReactNode;
  /** `primary` одна на экран или окно, `secondary` обычная, `ghost` без фона и обводки: строка-действие в `footer` карточки или тихая кнопка рядом с текстом, `link` ссылка в тексте. @default "secondary" */
  variant?: "primary" | "secondary" | "ghost" | "link";
  /** Красная, для удаления и других необратимых действий: с `variant="primary"` залита красным (главная кнопка окна удаления), у остальных красная подпись без рамки, как «Удалить бота» в вебе Пачки. Белой кнопки с рамкой и красной подписью в Пачке нет, поэтому `secondary` с `danger` выглядит как `ghost` */
  danger?: boolean;
  /** `sm` для строк списка и таблицы. @default "md" */
  size?: "md" | "sm";
  /** Значок перед текстом */
  icon?: IconName;
  /** Значок для узкой шапки `Page`: в широкой кнопка только с текстом, в узкой от неё остаётся этот значок (подпись для диктора сохраняется). Вне шапки не виден. Вместе с `icon` не нужен */
  compactIcon?: IconName;
  /** Показать, что действие идёт. Если `onClick` вернул промис, кнопка показывает это сама */
  busy?: boolean;
  /** Во всю ширину */
  wide?: boolean;
  /** Видна, но не нажимается */
  disabled?: boolean;
  /** `submit` для отправки своей формы. В `Form` кнопка уже есть. @default "button" */
  type?: "button" | "submit";
  /** Может вернуть промис: пока он не завершится, второй раз не нажать, отказ покажет уведомление */
  onClick?: (event: MouseEvent<HTMLButtonElement>) => unknown;
  /** Ссылка роутера вместо кнопки: `render={<Link to="/new" />}` */
  render?: ReactElement;
}

/** Кнопка с текстом. Сама показывает, что действие идёт, и сообщает об отказе. */
export function Button({
  children,
  variant = "secondary",
  danger = false,
  size = "md",
  icon,
  compactIcon,
  busy = false,
  wide = false,
  type = "button",
  disabled,
  onClick,
  render,
  className,
  ...rest
}: ButtonProps) {
  const [running, run] = useBusy();
  const waiting = busy || running;
  // Белой кнопки с рамкой и красной подписью в Пачке нет: красная без заливки стоит без рамки
  const look = danger && variant === "secondary" ? "ghost" : variant;
  const props = {
    ...rest,
    className: cx("pui-button", `pui-button-${look}`, danger && "pui-button-danger", `pui-button-${size}`, icon && "pui-button-with-icon", !icon && compactIcon && "pui-button-compact", wide && "pui-wide", className),
    "aria-busy": waiting || undefined,
    onClick: (event: MouseEvent<HTMLButtonElement>) => {
      if (waiting) return event.preventDefault();
      if (onClick) void run(() => onClick(event));
    },
    children: (
      <>
        <span className="pui-button-label">
          {icon && <Icon name={icon} size={size === "sm" ? 16 : 20} />}
          {!icon && compactIcon && <Icon name={compactIcon} size={size === "sm" ? 16 : 20} className="pui-compact-icon" />}
          <span className="pui-button-text">{children}</span>
        </span>
        {waiting && <Spinner size={18} className="pui-button-spinner" />}
      </>
    ),
  };
  // Недоступной ссылки не бывает, её место занимает недоступная кнопка
  return render && !disabled ? withRender(render, props as never) : <button {...props} type={type} disabled={disabled} />;
}
