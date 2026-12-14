import { useContext, useState } from "react";
import { useFileSrc } from "../files.js";
import { Icon } from "./Icon.js";
import type { IconName } from "./icons.js";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";
import { usePlace } from "./internal/place.js";
import { presenceOf, presenceText } from "./internal/presence.js";
import { TipContext, useTip } from "./internal/tip.js";

export interface AvatarProps extends Base<HTMLSpanElement> {
  /** Имя: из него буквы и цвет, у одного имени цвет всегда один */
  name: string;
  /** Адрес картинки, например из `ctx.files.url`: новый адрес того же файла не перекачивает картинку. Без неё и когда она не загрузилась, видны буквы */
  src?: string | null;
  /** Сторона в пикселях: 20 в строке текста, 36 в списке, 60 в карточке сотрудника, 88 в форме профиля, 112 в профиле чата, 240 в профиле сотрудника. @default 112 в `media` у `Sheet` и `Heading`, иначе 36 */
  size?: 20 | 28 | 36 | 48 | 60 | 88 | 112 | 240;
  /** `circle` для сотрудников, чатов и ботов, `square` для приложений. @default "circle" */
  shape?: "circle" | "square";
  /** Значок вместо букв: `bot` для бота, `key-round` для токена */
  icon?: IconName;
  /** Цвет плашки со значком, как у `Badge`: значок в строке настроек или в шапке блока. Без него плашка в цвете пространства */
  tone?: "gray" | "blue" | "green" | "yellow" | "red" | "purple";
  /** В сети: `online` зелёная точка, `away` жёлтая (в сети, но нет на месте), `offline` без точки. Под точкой вырез в аватаре, как в Пачке. Только у круглого аватара */
  presence?: "online" | "away" | "offline";
  /** Имя написано рядом: экранный диктор не прочитает его второй раз. @default false */
  decorative?: boolean;
}

// У 112 и 240 значок крупнее набора Icon: 40 и 80 задаёт 60-data.css, здесь только начальный размер
const ICON_SIZES = { 20: 12, 28: 16, 36: 20, 48: 28, 60: 28, 88: 28, 112: 28, 240: 28 } as const;

/** Номер цвета по имени: правило то же, что в Пачке, поэтому цвет у сотрудника тот же. */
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
export function Avatar({ name, src, size: askedSize, shape = "circle", icon, tone, presence, decorative = false, className, style, id, ref }: AvatarProps) {
  const place = usePlace();
  const size = askedSize ?? (place === "media" ? 112 : 36);
  const [shown, setShown] = useState<string>();
  const [failed, setFailed] = useState<string>();
  // Адрес файла приложения держит useFileSrc: истёкший он обновит сам, а не покажет буквы
  const file = useFileSrc(src);
  const picture = file.src && file.src !== failed ? file.src : undefined;
  // Точка в сети только у круглого: у квадратного аватара приложения её в Пачке не бывает
  const dot = shape === "circle" ? presenceOf(presence) : undefined;
  // Имя в подсказке Пачки под указателем, а не в системной `title`. Внутри `Tooltip` и `PersonCard` своей подсказки нет
  const inTip = useContext(TipContext);
  const [tip, hint] = useTip(decorative || inTip ? null : name, false);
  return (
    <>
      <span
        ref={ref}
        id={id}
        style={style}
        className={cx("pui-avatar", `pui-avatar-${size}`, shape === "square" && "pui-avatar-square", className)}
        data-presence={dot}
        {...(decorative ? { "aria-hidden": true } : { role: "img", "aria-label": dot ? `${name}, ${presenceText(dot)}` : name, ...tip })}
      >
        {/* Лицо отдельно от корня: вырез под точку маскирует только его, а точка рисуется корнем поверх */}
        <span className={cx("pui-avatar-face", picture ? "pui-avatar-picture" : icon ? cx("pui-avatar-icon", tone && `pui-avatar-tone-${tone}`) : `pui-avatar-c${colorOf(name)}`)}>
          {picture ? (
            <img
              key={picture}
              src={picture}
              alt=""
              loading="lazy"
              draggable={false}
              className={picture === shown ? "pui-shown" : undefined}
              onLoad={() => setShown(picture)}
              onError={(event) => {
                if (!file.onError(event)) setFailed(picture);
              }}
            />
          ) : icon ? (
            <Icon name={icon} size={ICON_SIZES[size]} />
          ) : (
            lettersOf(name, shape === "square" ? 1 : 2)
          )}
        </span>
      </span>
      {hint}
    </>
  );
}
