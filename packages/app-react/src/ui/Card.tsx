import { useId, type ReactElement, type ReactNode } from "react";
import { IconButton } from "./IconButton.js";
import { Spinner } from "./Spinner.js";
import type { Base } from "./internal/base.js";
import { useBusy } from "./internal/busy.js";
import { cx } from "./internal/cx.js";
import { Open } from "./internal/open.js";
import { warnOnce } from "./internal/warn.js";

export interface CardProps extends Base {
  /** Содержимое: блоки идут друг под другом с отступами. Строки `SettingsRow` ложатся по краям, строки `List` плашками, а с `padding="none"` от края до края */
  children?: ReactNode;
  /** Заголовок в шапке карточки */
  title?: ReactNode;
  /** Пояснение под заголовком */
  description?: ReactNode;
  /** Кнопки справа в шапке */
  actions?: ReactNode;
  /** Ссылка роутера назад к списку: `back={<Link to="/notes" />}`. Слева от заголовка серая стрелка «Назад», как на экране бота в вебе Пачки. Нужен `title` */
  back?: ReactElement;
  /** Строки-действия внизу карточки под чертой, как «Перейти в базу знаний» и «Удалить бота» в вебе Пачки: `<Button variant="ghost" icon="book-open">`, красная с `danger`. Каждая кнопка во всю ширину, подпись слева */
  footer?: ReactNode;
  /** `none` убирает отступы вокруг содержимого: для таблицы или картинки во всю ширину. @default "md" */
  padding?: "md" | "none";
  /** Открыть по нажатию в любом месте карточки. Нужен `title`, кнопки внутри нажимаются отдельно */
  onClick?: () => unknown;
  /** Ссылка роутера вместо `onClick`: `render={<Link to="/ideas/1" />}` */
  render?: ReactElement;
}

/** Карточка: блок на белом фоне с заголовком и кнопками или без них. С `onClick` или `render` открывается целиком, с `back` ведёт назад к списку, `footer` кладёт строки-действия под черту внизу. */
export function Card({ children, title, description, actions, back, footer, padding = "md", onClick, render, className, id, ref, ...rest }: CardProps) {
  const [busy, run] = useBusy();
  const titleId = useId();
  const opens = !!title && !!(onClick || render);
  if ((onClick || render) && !title) warnOnce("Card: onClick и render работают только вместе с title. Без заголовка карточка не открывается");
  if (back && !title) warnOnce("Card: back работает только вместе с title. Без заголовка стрелку «Назад» не к чему поставить");
  const Tag = title ? "section" : "div";
  const filled = children !== undefined && children !== null && children !== false && children !== "";
  const heading = (
    <div className="pui-card-heading">
      {title && (
        <h2 id={titleId} className="pui-card-title">
          {opens ? (
            <Open busy={busy} onOpen={onClick && (() => void run(onClick))} render={render} className="pui-card-open">
              {title}
            </Open>
          ) : (
            title
          )}
        </h2>
      )}
      {description && <div className="pui-card-description">{description}</div>}
    </div>
  );
  return (
    <Tag
      {...rest}
      id={id}
      ref={ref as never}
      className={cx("pui-card", `pui-card-${padding}`, opens && "pui-card-opens", className)}
      aria-labelledby={title ? titleId : undefined}
    >
      {(title || description || actions) && (
        <div className="pui-card-head">
          {back && title ? (
            // Стрелка как на экране бота в вебе: серый IconButton 28 с chevron-left на строке заголовка, через 12 от него
            <div className="pui-card-lead">
              <IconButton icon="chevron-left" label="Назад" render={back} className="pui-card-back" />
              {heading}
            </div>
          ) : (
            heading
          )}
          {busy && <Spinner />}
          {actions && <div className="pui-card-actions">{actions}</div>}
        </div>
      )}
      {filled && <div className="pui-card-body">{children}</div>}
      {footer && <div className="pui-card-footer">{footer}</div>}
    </Tag>
  );
}
