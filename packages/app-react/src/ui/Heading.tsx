import { useRef, type ReactNode } from "react";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";
import { isEmpty } from "./internal/empty.js";
import { HeadingRow } from "./internal/headingRow.js";
import { Info } from "./internal/info.js";
import { PlaceContext, usePlace } from "./internal/place.js";

export interface HeadingProps extends Base<HTMLDivElement> {
  /** Текст заголовка без точки в конце. Переводы строк внутри строки сохраняются */
  children: ReactNode;
  /** 1 для заголовка всего экрана, 2 для части экрана: размер у них один, 18, крупнее в Пачке бывают только цифры (`Stat`), первый уровень жирнее. 3 для группы внутри части, размер 14: в панели `Sheet` это серая подпись, как у поля. @default 3 в панели `Sheet`, иначе 2 */
  level?: 1 | 2 | 3;
  /** Кнопки справа от заголовка */
  actions?: ReactNode;
  /** Кнопки под заголовком, а не справа: так его рисует панель `Sheet`. @internal */
  below?: boolean;
  /** Подпись под названием серым: «Открытая беседа, 18 участников». Можно несколько `Tag` массивом: они встают в строку */
  description?: ReactNode;
  /** Пояснение за значком «i» справа от названия: правило или оговорка, которая нужна не каждому. Строка текста показана подсказкой, разметка светлой панелью. То, без чего часть экрана не понять, пишите в `description` */
  info?: ReactNode;
  /** Картинка над названием: `<Avatar name src />`, он здесь сам 112 пикселей, квадратная с `shape="square"`. С ней всё встаёт по центру, а кнопки под названием, как в профиле чата в Пачке */
  media?: ReactNode;
}

/** Заголовок части экрана: называет раздел или запись, а не приложение. Верх панели записи рисует сама `Sheet`: её `heading` и `actions`. */
export function Heading({ children, level: askedLevel, actions, below = false, description, info, media, className, id, ...rest }: HeadingProps) {
  const place = usePlace();
  const level = askedLevel ?? (place === "sheet" && !below ? 3 : 2);
  const Tag = `h${level}` as const;
  const row = useRef<HTMLDivElement>(null);
  const under = below || Boolean(media);
  const text = (
    <Tag id={id} className="pui-heading-text">
      {children}
    </Tag>
  );
  const title = isEmpty(info) ? (
    text
  ) : (
    <div className="pui-heading-line">
      {text}
      <Info label={typeof children === "string" ? children : ""} className="pui-heading-info">
        {info}
      </Info>
    </div>
  );
  return (
    <div {...rest} className={cx("pui-heading", `pui-heading-${level}`, under && "pui-heading-below", !!media && "pui-heading-media", className)}>
      {media && <div className="pui-heading-picture"><PlaceContext value="media">{media}</PlaceContext></div>}
      {description ? (
        <div className="pui-heading-main">
          {title}
          <div className="pui-heading-description">{description}</div>
        </div>
      ) : (
        title
      )}
      {actions && (
        <HeadingRow.Provider value={under ? row : null}>
          <div ref={row} className="pui-heading-actions">
            <PlaceContext value={under ? "record" : null}>{actions}</PlaceContext>
          </div>
        </HeadingRow.Provider>
      )}
    </div>
  );
}
