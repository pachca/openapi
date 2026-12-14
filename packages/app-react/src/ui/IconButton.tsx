import { useContext, type ComponentProps, type FocusEvent, type MouseEvent, type PointerEvent, type ReactElement } from "react";
import { Icon } from "./Icon.js";
import { Spinner } from "./Spinner.js";
import type { IconName } from "./icons.js";
import { useBusy } from "./internal/busy.js";
import { cx } from "./internal/cx.js";
import { usePlace } from "./internal/place.js";
import { withRender } from "./internal/slot.js";
import { TipContext, useTip } from "./internal/tip.js";

export interface IconButtonProps extends Omit<ComponentProps<"button">, "onClick" | "type" | "children"> {
  /** Значок */
  icon: IconName;
  /** Что делает кнопка: подсказка под указателем и имя для экранного диктора */
  label: string;
  /** Цвет значка: `muted` серый для действий в строке, `default` цвета текста для меню и очистки поиска, `primary` основной для отмеченного. @default "muted" */
  tone?: "muted" | "default" | "primary";
  /** Опасное действие, например удаление: значок красный, как у `<Button danger>` */
  danger?: boolean;
  /** Сторона кнопки в пикселях: 24 для плотных строк, 28, 36 рядом с полем или кнопкой обычной высоты, как `<Button>`. @default 36 под названием записи (`actions` у `Sheet` и у `Heading` с `media`), иначе 28 */
  size?: 24 | 28 | 36;
  /** Показать, что действие идёт. Если `onClick` вернул промис, кнопка показывает это сама */
  busy?: boolean;
  /** Видна, но не нажимается */
  disabled?: boolean;
  /** Может вернуть промис: пока он не завершится, второй раз не нажать, отказ покажет уведомление */
  onClick?: (event: MouseEvent<HTMLButtonElement>) => unknown;
  /** Кнопка-ссылка наружу: чат Пачки или сайт. Экраны своего приложения открывают через `render` */
  href?: string;
  /** Ссылка роутера вместо кнопки: `render={<Link to="/settings" />}` */
  render?: ReactElement;
}

const SIZES = { 24: "sm", 28: "md", 36: "lg" } as const;

/** Кнопка из одного значка: действие в строке, закрыть, ещё. Подпись видна подсказкой под указателем, от касания подсказка не открывается. */
export function IconButton({
  icon,
  label,
  tone = "muted",
  danger = false,
  size: askedSize,
  busy = false,
  disabled,
  onClick,
  onPointerOver,
  onPointerOut,
  onPointerDown,
  onFocus,
  onBlur,
  href,
  render,
  className,
  ...rest
}: IconButtonProps) {
  const [running, run] = useBusy();
  const waiting = busy || running;
  const place = usePlace();
  const size = askedSize ?? (place === "record" ? 36 : 28);
  const inTooltip = useContext(TipContext);
  const [tip, hint] = useTip(inTooltip ? null : label, false);
  const props = {
    ...rest,
    className: cx("pui-icon-button", `pui-icon-button-${SIZES[size]}`, danger ? "pui-icon-button-danger" : tone !== "muted" && `pui-icon-button-${tone}`, className),
    "aria-label": label,
    "aria-busy": waiting || undefined,
    onClick: (event: MouseEvent<HTMLButtonElement>) => {
      if (waiting) return event.preventDefault();
      if (onClick) void run(() => onClick(event));
    },
    onPointerOver: (event: PointerEvent<HTMLButtonElement>) => (onPointerOver?.(event), tip.onPointerOver(event)),
    onPointerOut: (event: PointerEvent<HTMLButtonElement>) => (onPointerOut?.(event), tip.onPointerOut(event)),
    onPointerDown: (event: PointerEvent<HTMLButtonElement>) => (tip.onPointerDown(), onPointerDown?.(event)),
    onFocus: (event: FocusEvent<HTMLButtonElement>) => (onFocus?.(event), tip.onFocus(event)),
    onBlur: (event: FocusEvent<HTMLButtonElement>) => (onBlur?.(event), tip.onBlur()),
    children: (
      <>
        <span className="pui-button-label">
          <Icon name={icon} size={20} />
        </span>
        {waiting && <Spinner size={18} className="pui-button-spinner" />}
      </>
    ),
  };
  const link = render ?? (href === undefined ? undefined : <a href={href} />);
  return (
    <>
      {link && !disabled ? withRender(link, props as never) : <button {...props} type="button" disabled={disabled} />}
      {hint}
    </>
  );
}
