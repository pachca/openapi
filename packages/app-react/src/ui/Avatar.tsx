import { useContext, useState } from "react";
import { Icon } from "./Icon.js";
import type { IconName } from "./icons.js";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";
import { TipContext, useTip } from "./internal/tip.js";

export interface AvatarProps extends Base<HTMLSpanElement> {
  /** Имя: из него буквы и цвет, у одного имени цвет всегда один */
  name: string;
  /** Адрес картинки. Без неё и когда она не загрузилась, видны буквы */
  src?: string | null;
  /** Сторона в пикселях: 20 в строке текста, 36 в списке, 88 в карточке сотрудника. @default 36 */
  size?: 20 | 28 | 36 | 48 | 88;
  /** `circle` для сотрудников, чатов и ботов, `square` для приложений. @default "circle" */
  shape?: "circle" | "square";
  /** Значок вместо букв: `bot` для бота, `key-round` для токена */
  icon?: IconName;
  /** Имя написано рядом: экранный диктор не прочитает его второй раз. @default false */
  decorative?: boolean;
}

const ICON_SIZES = { 20: 12, 28: 16, 36: 20, 48: 28, 88: 28 } as const;

/** Номер цвета по имени: то же правило, что у веба, поэтому цвета совпадают. */
function colorOf(name: string): number {
  let hash = 0;
  for (const char of name.trim()) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return hash % 8;
}

/** Первые буквы двух первых слов, у квадратного аватара одна буква. */
function lettersOf(name: string, count: number): string {
  const words = name.trim().split(/\s+/).slice(0, count);
  return words.map((word) => word.match(/[\p{L}\p{N}]/u)?.[0] ?? [...word][0] ?? "").join("").toUpperCase();
}

/** Картинка сотрудника, чата, бота или приложения. Без картинки рисует буквы на цветном фоне. Имя видно в подсказке под указателем, на телефоне подсказки нет: аватар сотрудника без имени рядом оберните в `PersonCard`, она открывается и касанием. */
export function Avatar({ name, src, size = 36, shape = "circle", icon, decorative = false, className, style, id, ref }: AvatarProps) {
  const [shown, setShown] = useState<string>();
  const [failed, setFailed] = useState<string>();
  const picture = src && src !== failed ? src : undefined;
  // Имя в подсказке Пачки под указателем, а не в системной `title`. Внутри `Tooltip` и `PersonCard` своей подсказки нет
  const inTip = useContext(TipContext);
  const [tip, hint] = useTip(decorative || inTip ? null : name, false);
  return (
    <>
      <span
        ref={ref}
        id={id}
        style={style}
        className={cx(
          "pui-avatar",
          `pui-avatar-${size}`,
          shape === "square" && "pui-avatar-square",
          picture ? "pui-avatar-picture" : icon ? "pui-avatar-icon" : `pui-avatar-c${colorOf(name)}`,
          className
        )}
        {...(decorative ? { "aria-hidden": true } : { role: "img", "aria-label": name, ...tip })}
      >
        {picture ? (
          <img
            key={picture}
            src={picture}
            alt=""
            loading="lazy"
            draggable={false}
            className={picture === shown ? "pui-shown" : undefined}
            onLoad={() => setShown(picture)}
            onError={() => setFailed(picture)}
          />
        ) : icon ? (
          <Icon name={icon} size={ICON_SIZES[size]} />
        ) : (
          lettersOf(name, shape === "square" ? 1 : 2)
        )}
      </span>
      {hint}
    </>
  );
}
