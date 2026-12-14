import { useRef, type ReactNode } from "react";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";
import { HeadingRow } from "./internal/headingRow.js";

export interface HeadingProps extends Base<HTMLDivElement> {
  /** Текст заголовка без точки в конце */
  children: ReactNode;
  /** 1 для экрана одной записи, 2 для части экрана: размер у них один, 18, крупнее в Пачке бывают только цифры (`Stat`), первый уровень жирнее. 3 для группы внутри части, размер 14: в панели `Sheet` это серая подпись, как у поля. @default 2 */
  level?: 1 | 2 | 3;
  /** Кнопки справа от заголовка */
  actions?: ReactNode;
  /** Кнопки под заголовком, как под именем в профиле Пачки: `Button` со значком и `Menu` с `IconButton size={36}`, она круглая, а меню встаёт под кнопками по их левому краю */
  below?: boolean;
  /** Подпись под названием серым: «Открытая беседа, 18 участников». Можно несколько `Tag` массивом: они встают в строку */
  description?: ReactNode;
  /** Картинка над названием: `<Avatar size={112} />`, квадратная с `shape="square"`. С ней всё встаёт по центру, а кнопки под названием, как в профиле чата в Пачке */
  media?: ReactNode;
}

/** Заголовок части экрана: называет раздел или запись, а не приложение. */
export function Heading({ children, level = 2, actions, below = false, description, media, className, id, ...rest }: HeadingProps) {
  const Tag = `h${level}` as const;
  const row = useRef<HTMLDivElement>(null);
  const under = below || Boolean(media);
  const title = (
    <Tag id={id} className="pui-heading-text">
      {children}
    </Tag>
  );
  return (
    <div {...rest} className={cx("pui-heading", `pui-heading-${level}`, under && "pui-heading-below", !!media && "pui-heading-media", className)}>
      {media && <div className="pui-heading-picture">{media}</div>}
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
            {actions}
          </div>
        </HeadingRow.Provider>
      )}
    </div>
  );
}
