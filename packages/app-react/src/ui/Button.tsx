import { useContext, type ComponentProps, type MouseEvent, type ReactElement, type ReactNode } from "react";
import { Icon } from "./Icon.js";
import { Spinner } from "./Spinner.js";
import type { IconName } from "./icons.js";
import { useBusy } from "./internal/busy.js";
import { cx } from "./internal/cx.js";
import { GroupContext, InlineContext } from "./internal/group.js";
import { usePlace } from "./internal/place.js";
import { withRender } from "./internal/slot.js";

export interface ButtonProps extends Omit<ComponentProps<"button">, "onClick" | "type"> {
  /** Текст: глагол или существительное, «Сохранить», «Заявка». Не помещается в узком месте: кончается многоточием, у `link` переносится */
  children: ReactNode;
  /** `primary` одна на экран или окно, `secondary` обычная, `ghost` без фона и обводки, всегда во всю ширину и одного размера: строка-действие внизу панели `Sheet` или в `footer` карточки, `link` ссылка в тексте. @default "ghost" в `footer` у `Card` и `Sheet`, иначе "secondary" */
  variant?: "primary" | "secondary" | "ghost" | "link";
  /** Красная, для удаления и других необратимых действий: кнопка залита красным, как в Пачке. Строка «Удалить …» внизу панели или карточки записи это `variant="ghost"` или `wide`: красная подпись без фона во всю ширину. Красной ссылки нет: `link` с `danger` это такая же залитая кнопка */
  danger?: boolean;
  /** Маленькая 28 пикселей в высоту, обычная 36. У строки без фона (`ghost`) не действует. @default "sm" в строке `List` и `Table` и в `actions` у `Banner`, иначе "md" */
  size?: "md" | "sm";
  /** Значок перед текстом */
  icon?: IconName;
  /** Значок для узкой шапки `Page` (не шире 700 пикселей): в широкой кнопка только с текстом, в узкой от неё остаётся этот значок (подпись для диктора сохраняется). Вне шапки не виден. Вместе с `icon` не действует: в шапке без `title` значком и так становится кнопка с `icon`, а под `title` только кнопка с `narrowIcon` без `icon` */
  narrowIcon?: IconName;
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
  /** Кнопка-ссылка наружу: чат Пачки `href="https://app.pachca.com/chats/123"` или сайт. Экраны своего приложения открывают через `render` */
  href?: string;
  /** Ссылка роутера вместо кнопки: `render={<Link to="/new" />}` */
  render?: ReactElement;
}

/** Кнопка с текстом. Сама показывает, что действие идёт, и сообщает об отказе. */
export function Button({
  children,
  variant: askedVariant,
  danger = false,
  size: askedSize,
  icon,
  narrowIcon,
  busy = false,
  wide = false,
  type = "button",
  disabled,
  onClick,
  href,
  render,
  className,
  ...rest
}: ButtonProps) {
  const [running, run] = useBusy();
  const waiting = busy || running;
  // В группе кнопок красной бывает только главная часть
  const grouped = useContext(GroupContext);
  const inline = useContext(InlineContext);
  const place = usePlace();
  const variant = askedVariant ?? (place === "footer" ? "ghost" : "secondary");
  const asked = askedSize ?? (place === "row" || place === "banner" ? "sm" : "md");
  const red = danger && !(grouped && variant === "secondary");
  // Как в Пачке: без фона только строка во всю ширину, красная кнопка не во всю ширину залита. Белой с рамкой и красной подписью нет, красной ссылки тоже
  const look = red && (variant === "secondary" || variant === "link") ? (wide ? "ghost" : "primary") : variant;
  // Строка без фона одного размера. Маленькая бывает там, где кнопка стоит по своей подписи: в группе, поле и среди номеров страниц
  const size = look === "ghost" && !grouped && !inline ? "md" : asked;
  const props = {
    ...rest,
    className: cx("pui-button", `pui-button-${look}`, red && "pui-button-danger", `pui-button-${size}`, icon && "pui-button-with-icon", !icon && narrowIcon && "pui-button-compact", (wide || look === "ghost") && "pui-wide", className),
    "aria-busy": waiting || undefined,
    onClick: (event: MouseEvent<HTMLButtonElement>) => {
      if (waiting) return event.preventDefault();
      if (onClick) void run(() => onClick(event));
    },
    children: (
      <>
        <span className="pui-button-label">
          {icon && <Icon name={icon} size={size === "sm" ? 16 : 20} />}
          {!icon && narrowIcon && <Icon name={narrowIcon} size={size === "sm" ? 16 : 20} className="pui-compact-icon" />}
          <span className="pui-button-text">{children}</span>
        </span>
        {waiting && <Spinner size={18} className="pui-button-spinner" />}
      </>
    ),
  };
  // Недоступной ссылки не бывает, её место занимает недоступная кнопка
  const link = render ?? (href === undefined ? undefined : <a href={href} />);
  return link && !disabled ? withRender(link, props as never) : <button {...props} type={type} disabled={disabled} />;
}
